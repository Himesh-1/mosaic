import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm.attributes import flag_modified

from apps.api.src.auth.permissions import get_active_membership, get_host_membership
from apps.api.src.database import get_db
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.orchestra import (
    AcknowledgeActionRequest,
    CreateOrchestraSessionRequest,
    DeviceCapabilityListResponse,
    DeviceCapabilityRecord,
    OrchestraAction,
    OrchestraSessionResponse,
    RegisterCapabilitiesRequest,
    UpdateOrchestraStatusRequest,
)
from apps.api.src.services.activity import connection_manager, record_activity_event

router = APIRouter(prefix="/spaces/{space_id}/orchestra", tags=["Device Orchestra"])


async def ensure_space_accessible(space_id: str, db: AsyncSession) -> Space:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    return space


# -------------------------------------------------------------
# CAPABILITY REGISTRY
# -------------------------------------------------------------

@router.post("/capabilities", response_model=DeviceCapabilityRecord)
async def register_device_capabilities(
    space_id: str,
    payload: RegisterCapabilitiesRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    now = datetime.now(timezone.utc)

    # Find existing capability artifact for this device and user
    query = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "orchestra_capability",
        Artifact.status != "deleted",
    )
    result = await db.execute(query)
    existing_artifacts = result.scalars().all()

    target_artifact = None
    for art in existing_artifacts:
        content = art.content or {}
        if content.get("device_id") == payload.device_id and content.get("user_id") == membership.user_id:
            target_artifact = art
            break

    caps_dict = {k: v.model_dump() for k, v in payload.capabilities.items()}

    if target_artifact:
        target_artifact.content = {
            "device_id": payload.device_id,
            "user_id": membership.user_id,
            "device_label": payload.device_label,
            "client_type": payload.client_type,
            "capabilities": caps_dict,
            "last_reported_at": now.isoformat(),
        }
        target_artifact.updated_at = now
    else:
        target_artifact = Artifact(
            id=str(uuid.uuid4()),
            space_id=space_id,
            type="orchestra_capability",
            created_by=membership.user_id,
            status="active",
            version=1,
            content={
                "device_id": payload.device_id,
                "user_id": membership.user_id,
                "device_label": payload.device_label,
                "client_type": payload.client_type,
                "capabilities": caps_dict,
                "last_reported_at": now.isoformat(),
            },
            created_at=now,
            updated_at=now,
        )
        db.add(target_artifact)

    await db.commit()
    await db.refresh(target_artifact)

    # Realtime notification
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "orchestra.capability_updated",
            "space_id": space_id,
            "device_id": payload.device_id,
            "user_id": membership.user_id,
        },
    )

    c = target_artifact.content
    return DeviceCapabilityRecord(
        device_id=c["device_id"],
        user_id=c["user_id"],
        device_label=c.get("device_label"),
        client_type=c.get("client_type", "browser"),
        capabilities=c.get("capabilities", {}),
        last_reported_at=datetime.fromisoformat(c["last_reported_at"]),
    )


@router.get("/capabilities", response_model=DeviceCapabilityListResponse)
async def list_device_capabilities(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    query = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "orchestra_capability",
        Artifact.status != "deleted",
    )
    result = await db.execute(query)
    artifacts = result.scalars().all()

    records = []
    for art in artifacts:
        c = art.content or {}
        try:
            records.append(
                DeviceCapabilityRecord(
                    device_id=c.get("device_id", "unknown"),
                    user_id=c.get("user_id", art.created_by),
                    device_label=c.get("device_label"),
                    client_type=c.get("client_type", "browser"),
                    capabilities=c.get("capabilities", {}),
                    last_reported_at=datetime.fromisoformat(c.get("last_reported_at", art.updated_at.isoformat())),
                )
            )
        except Exception:
            continue

    return DeviceCapabilityListResponse(devices=records, total_count=len(records))


# -------------------------------------------------------------
# ORCHESTRA SESSIONS
# -------------------------------------------------------------

def _to_orchestra_response(artifact: Artifact) -> OrchestraSessionResponse:
    c = artifact.content or {}
    actions = [OrchestraAction(**act) for act in c.get("action_plan", [])]
    return OrchestraSessionResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        title=c.get("title", "Orchestra Session"),
        description=c.get("description"),
        status=c.get("status", "created"),
        host_user_id=c.get("host_user_id", artifact.created_by),
        action_plan=actions,
        current_action_index=c.get("current_action_index", 0),
        action_states=c.get("action_states", {}),
        created_at=artifact.created_at,
        started_at=datetime.fromisoformat(c["started_at"]) if c.get("started_at") else None,
        completed_at=datetime.fromisoformat(c["completed_at"]) if c.get("completed_at") else None,
    )


@router.post("/sessions", response_model=OrchestraSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_orchestra_session(
    space_id: str,
    payload: CreateOrchestraSessionRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    now = datetime.now(timezone.utc)

    session_id = str(uuid.uuid4())
    actions_data = [act.model_dump() for act in payload.action_plan]

    session_content = {
        "title": payload.title,
        "description": payload.description,
        "status": "ready" if actions_data else "configuring",
        "host_user_id": membership.user_id,
        "action_plan": actions_data,
        "current_action_index": 0,
        "action_states": {},
        "started_at": None,
        "completed_at": None,
    }

    artifact = Artifact(
        id=session_id,
        space_id=space_id,
        type="orchestra_session",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=session_content,
        created_at=now,
        updated_at=now,
    )

    db.add(artifact)

    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="orchestra.session_created",
        payload={"session_id": session_id, "title": payload.title},
    )

    await db.commit()
    await db.refresh(artifact)

    return _to_orchestra_response(artifact)


@router.get("/sessions", response_model=List[OrchestraSessionResponse])
async def list_orchestra_sessions(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    query = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "orchestra_session",
            Artifact.status != "deleted",
        )
        .order_by(Artifact.created_at.desc())
    )
    result = await db.execute(query)
    artifacts = result.scalars().all()
    return [_to_orchestra_response(a) for a in artifacts]


@router.get("/sessions/{session_id}", response_model=OrchestraSessionResponse)
async def get_orchestra_session(
    space_id: str,
    session_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "orchestra_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Orchestra session not found.")
    return _to_orchestra_response(artifact)


@router.post("/sessions/{session_id}/dispatch", response_model=OrchestraSessionResponse)
async def dispatch_orchestra_action(
    space_id: str,
    session_id: str,
    action_index: Optional[int] = Query(None, description="Index of action to dispatch"),
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "orchestra_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Orchestra session not found.")

    c = artifact.content or {}
    action_plan = c.get("action_plan", [])
    if not action_plan:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No actions in action plan.")

    idx = action_index if action_index is not None else c.get("current_action_index", 0)
    if idx < 0 or idx >= len(action_plan):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Action index {idx} out of range.")

    action_to_dispatch = action_plan[idx]
    now = datetime.now(timezone.utc)

    c["status"] = "running"
    if not c.get("started_at"):
        c["started_at"] = now.isoformat()
    c["current_action_index"] = idx

    artifact.content = dict(c)
    artifact.updated_at = now
    flag_modified(artifact, "content")

    await db.commit()
    await db.refresh(artifact)

    # Broadcast action dispatch to connected participants
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "orchestra.action_dispatched",
            "space_id": space_id,
            "session_id": session_id,
            "action": action_to_dispatch,
            "dispatched_at": now.isoformat(),
        },
    )

    return _to_orchestra_response(artifact)


@router.post("/sessions/{session_id}/actions/{action_id}/ack", status_code=status.HTTP_200_OK)
async def acknowledge_orchestra_action(
    space_id: str,
    session_id: str,
    action_id: str,
    payload: AcknowledgeActionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "orchestra_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Orchestra session not found.")

    c = artifact.content or {}
    action_states = c.get("action_states", {})
    if action_id not in action_states:
        action_states[action_id] = {}

    action_states[action_id][payload.device_id] = payload.status
    c["action_states"] = action_states
    artifact.content = dict(c)
    artifact.updated_at = datetime.now(timezone.utc)
    flag_modified(artifact, "content")

    await db.commit()

    # Broadcast ack
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "orchestra.action_ack",
            "space_id": space_id,
            "session_id": session_id,
            "action_id": action_id,
            "device_id": payload.device_id,
            "status": payload.status,
        },
    )

    return {"message": "Action status recorded", "status": payload.status}


@router.patch("/sessions/{session_id}/status", response_model=OrchestraSessionResponse)
async def update_orchestra_session_status(
    space_id: str,
    session_id: str,
    payload: UpdateOrchestraStatusRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "orchestra_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Orchestra session not found.")

    now = datetime.now(timezone.utc)
    c = artifact.content or {}
    c["status"] = payload.status
    if payload.status in ("completed", "cancelled") and not c.get("completed_at"):
        c["completed_at"] = now.isoformat()
    elif payload.status == "running" and not c.get("started_at"):
        c["started_at"] = now.isoformat()

    artifact.content = dict(c)
    artifact.updated_at = now
    flag_modified(artifact, "content")

    await db.commit()
    await db.refresh(artifact)

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "orchestra.session_status_changed",
            "space_id": space_id,
            "session_id": session_id,
            "status": payload.status,
        },
    )

    return _to_orchestra_response(artifact)
