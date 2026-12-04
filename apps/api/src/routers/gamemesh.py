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
from apps.api.src.schemas.gamemesh import (
    CreateGameMeshSessionRequest,
    GameMeshActionOutcome,
    GameMeshActionRequest,
    GameMeshParticipant,
    GameMeshSessionResponse,
    JoinGameMeshSessionRequest,
    ReconcileGameMeshRequest,
    ReconcileGameMeshResponse,
    UpdateGameMeshStatusRequest,
)
from apps.api.src.services.activity import connection_manager, record_activity_event
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/spaces/{space_id}/gamemesh", tags=["GameMesh Multiplayer Engine"])


async def ensure_space_accessible(space_id: str, db: AsyncSession) -> Space:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    return space


def _to_gamemesh_response(artifact: Artifact) -> GameMeshSessionResponse:
    c = artifact.content or {}
    participants = []
    for p in c.get("participants", []):
        try:
            participants.append(
                GameMeshParticipant(
                    user_id=p["user_id"],
                    display_name=p.get("display_name", "Player"),
                    team=p.get("team"),
                    role=p.get("role", "player"),
                    score=p.get("score", 0),
                    status=p.get("status", "active"),
                    device_id=p.get("device_id"),
                    last_active_at=datetime.fromisoformat(p["last_active_at"]),
                )
            )
        except Exception:
            continue

    return GameMeshSessionResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        game_id=c.get("game_id", ""),
        game_version=c.get("game_version", "v1.0"),
        title=c.get("title", "Multiplayer Game Session"),
        status=c.get("status", "preparing"),
        host_user_id=c.get("host_user_id", artifact.created_by),
        team_mode=c.get("team_mode", False),
        state_version=c.get("state_version", 1),
        current_stage_id=c.get("current_stage_id"),
        current_stage_index=c.get("current_stage_index", 0),
        participants=participants,
        team_scores=c.get("team_scores", {}),
        unlocked_clues=c.get("unlocked_clues", []),
        created_at=artifact.created_at,
        started_at=datetime.fromisoformat(c["started_at"]) if c.get("started_at") else None,
        completed_at=datetime.fromisoformat(c["completed_at"]) if c.get("completed_at") else None,
    )


@router.post("/sessions", response_model=GameMeshSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_gamemesh_session(
    space_id: str,
    payload: CreateGameMeshSessionRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)

    # Verify game artifact exists in this space or is a published template
    game_artifact = await db.get(Artifact, payload.game_id)
    if not game_artifact or game_artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Referenced game definition not found.")

    now = datetime.now(timezone.utc)
    session_id = str(uuid.uuid4())

    game_content = game_artifact.content or {}
    stages = game_content.get("stages", [])
    initial_stage_id = stages[0].get("id") if stages else None

    team_scores = {team: 0 for team in (payload.teams or [])} if payload.team_mode else {}

    session_content = {
        "game_id": payload.game_id,
        "game_version": payload.game_version,
        "title": payload.title,
        "status": "preparing",
        "host_user_id": membership.user_id,
        "team_mode": payload.team_mode,
        "state_version": 1,
        "current_stage_id": initial_stage_id,
        "current_stage_index": 0,
        "participants": [],
        "team_scores": team_scores,
        "unlocked_clues": [],
        "missed_events": [],
        "started_at": None,
        "completed_at": None,
    }

    artifact = Artifact(
        id=session_id,
        space_id=space_id,
        type="gamemesh_session",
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
        event_type="gamemesh.session_created",
        payload={"session_id": session_id, "title": payload.title, "game_id": payload.game_id},
    )

    await db.commit()
    await db.refresh(artifact)

    return _to_gamemesh_response(artifact)


@router.get("/sessions", response_model=List[GameMeshSessionResponse])
async def list_gamemesh_sessions(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    await ensure_space_accessible(space_id, db)
    query = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "gamemesh_session",
            Artifact.status != "deleted",
        )
        .order_by(Artifact.created_at.desc())
    )
    result = await db.execute(query)
    artifacts = result.scalars().all()
    return [_to_gamemesh_response(a) for a in artifacts]


@router.get("/sessions/{session_id}", response_model=GameMeshSessionResponse)
async def get_gamemesh_session(
    space_id: str,
    session_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "gamemesh_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="GameMesh session not found.")
    return _to_gamemesh_response(artifact)


@router.post("/sessions/{session_id}/join", response_model=GameMeshSessionResponse)
async def join_gamemesh_session(
    space_id: str,
    session_id: str,
    payload: JoinGameMeshSessionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "gamemesh_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="GameMesh session not found.")

    user = await db.get(User, membership.user_id)
    display_name = user.display_name if user else "Participant"
    now = datetime.now(timezone.utc)

    c = artifact.content or {}
    participants = c.get("participants", [])

    existing_idx = None
    for i, p in enumerate(participants):
        if p["user_id"] == membership.user_id:
            existing_idx = i
            break

    if existing_idx is not None:
        if payload.team:
            participants[existing_idx]["team"] = payload.team
        if payload.role:
            participants[existing_idx]["role"] = payload.role
        if payload.device_id:
            participants[existing_idx]["device_id"] = payload.device_id
        participants[existing_idx]["last_active_at"] = now.isoformat()
    else:
        participants.append({
            "user_id": membership.user_id,
            "display_name": display_name,
            "team": payload.team,
            "role": payload.role or "player",
            "score": 0,
            "status": "active",
            "device_id": payload.device_id,
            "last_active_at": now.isoformat(),
        })

    c["participants"] = participants
    c["state_version"] = c.get("state_version", 1) + 1
    artifact.content = dict(c)
    artifact.updated_at = now
    flag_modified(artifact, "content")

    await db.commit()
    await db.refresh(artifact)

    # Broadcast join
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "gamemesh.participant_joined",
            "space_id": space_id,
            "session_id": session_id,
            "user_id": membership.user_id,
            "team": payload.team,
            "state_version": c["state_version"],
        },
    )

    return _to_gamemesh_response(artifact)


@router.post("/sessions/{session_id}/action", response_model=GameMeshActionOutcome)
async def submit_gamemesh_action(
    space_id: str,
    session_id: str,
    payload: GameMeshActionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "gamemesh_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="GameMesh session not found.")

    c = artifact.content or {}
    if c.get("status") not in ("preparing", "active"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Cannot submit action: session is {c.get('status')}.",
        )

    # Check idempotency if client_mutation_id provided
    fingerprint = None
    if payload.client_mutation_id:
        fingerprint = compute_request_fingerprint(
            f"/spaces/{space_id}/gamemesh/sessions/{session_id}/action",
            {"session_id": session_id, "action_type": payload.action_type, "target_id": payload.target_id, "payload": payload.payload},
        )
        is_applied, existing = await check_idempotency(
            db=db,
            actor_id=membership.user_id,
            space_id=space_id,
            client_mutation_id=payload.client_mutation_id,
            fingerprint=fingerprint,
        )
        if is_applied and existing:
            return GameMeshActionOutcome(**existing)

    game_id = c.get("game_id")
    game_artifact = await db.get(Artifact, game_id)
    if not game_artifact or game_artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Game definition not found.")

    game_content = game_artifact.content or {}
    stages = game_content.get("stages", [])

    points_to_award = 0
    message = "Action processed."
    stage_unlocked = False
    unlocked_stage_id = None
    unlocked_clue = None

    now = datetime.now(timezone.utc)

    # Process action types
    if payload.action_type == "submit_answer":
        submitted_answer = str(payload.payload.get("answer", "")).strip().lower()
        target_challenge_id = payload.target_id

        # Search for challenge in game definition
        found_challenge = None
        for s in stages:
            for ch in s.get("challenges", []):
                if ch.get("id") == target_challenge_id:
                    found_challenge = ch
                    break
            if found_challenge:
                break

        if not found_challenge:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Challenge not found.")

        expected_answer = str(found_challenge.get("secret_answer", "")).strip().lower()
        if submitted_answer == expected_answer:
            points_to_award = found_challenge.get("points", 20)
            message = "Correct answer!"
            unlocked_clue = found_challenge.get("clue")
        else:
            return GameMeshActionOutcome(success=False, message="Incorrect answer. Try again.")

    elif payload.action_type == "buzzer_press":
        points_to_award = 10
        message = "Buzzer recorded first!"
    elif payload.action_type == "checkpoint_checkin":
        points_to_award = 30
        message = "Checkpoint verified!"
    else:
        message = f"Action '{payload.action_type}' recorded."

    # Update participant and team scores
    participants = c.get("participants", [])
    user_team = None
    for p in participants:
        if p["user_id"] == membership.user_id:
            p["score"] = p.get("score", 0) + points_to_award
            p["last_active_at"] = now.isoformat()
            user_team = p.get("team")
            break

    if user_team and user_team in c.get("team_scores", {}):
        c["team_scores"][user_team] += points_to_award

    if unlocked_clue and unlocked_clue not in c.get("unlocked_clues", []):
        c.setdefault("unlocked_clues", []).append(unlocked_clue)

    # Stage progression logic
    cur_idx = c.get("current_stage_index", 0)
    if points_to_award > 0 and cur_idx + 1 < len(stages):
        next_stage = stages[cur_idx + 1]
        c["current_stage_index"] = cur_idx + 1
        c["current_stage_id"] = next_stage.get("id")
        stage_unlocked = True
        unlocked_stage_id = next_stage.get("id")

    c["state_version"] = c.get("state_version", 1) + 1
    artifact.content = dict(c)
    artifact.updated_at = now
    flag_modified(artifact, "content")

    outcome = GameMeshActionOutcome(
        success=True,
        message=message,
        points_awarded=points_to_award,
        new_stage_unlocked=stage_unlocked,
        unlocked_stage_id=unlocked_stage_id,
        unlocked_clue=unlocked_clue,
    )

    if payload.client_mutation_id and fingerprint:
        await save_idempotency_receipt(
            db=db,
            actor_id=membership.user_id,
            space_id=space_id,
            client_mutation_id=payload.client_mutation_id,
            fingerprint=fingerprint,
            response_payload=outcome.model_dump(),
        )

    await db.commit()
    await db.refresh(artifact)

    # Realtime broadcast
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "gamemesh.state_update",
            "space_id": space_id,
            "session_id": session_id,
            "actor_id": membership.user_id,
            "action_type": payload.action_type,
            "points_awarded": points_to_award,
            "state_version": c["state_version"],
            "team_scores": c.get("team_scores", {}),
        },
    )

    return outcome


@router.post("/sessions/{session_id}/reconcile", response_model=ReconcileGameMeshResponse)
async def reconcile_gamemesh_session(
    space_id: str,
    session_id: str,
    payload: ReconcileGameMeshRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "gamemesh_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="GameMesh session not found.")

    c = artifact.content or {}
    current_version = c.get("state_version", 1)
    is_in_sync = payload.known_state_version == current_version

    response_data = _to_gamemesh_response(artifact)
    return ReconcileGameMeshResponse(
        is_in_sync=is_in_sync,
        state_version=current_version,
        session=response_data,
        missed_events=[],
    )


@router.patch("/sessions/{session_id}/status", response_model=GameMeshSessionResponse)
async def update_gamemesh_session_status(
    space_id: str,
    session_id: str,
    payload: UpdateGameMeshStatusRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    artifact = await db.get(Artifact, session_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "gamemesh_session" or artifact.status == "deleted":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="GameMesh session not found.")

    now = datetime.now(timezone.utc)
    c = artifact.content or {}
    c["status"] = payload.status
    if payload.status == "active" and not c.get("started_at"):
        c["started_at"] = now.isoformat()
    elif payload.status in ("completed", "cancelled") and not c.get("completed_at"):
        c["completed_at"] = now.isoformat()

    c["state_version"] = c.get("state_version", 1) + 1
    artifact.content = dict(c)
    artifact.updated_at = now
    flag_modified(artifact, "content")

    await db.commit()
    await db.refresh(artifact)

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "gamemesh.status_changed",
            "space_id": space_id,
            "session_id": session_id,
            "status": payload.status,
            "state_version": c["state_version"],
        },
    )

    return _to_gamemesh_response(artifact)
