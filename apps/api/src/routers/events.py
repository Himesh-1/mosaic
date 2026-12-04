from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
import uuid

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.attributes import flag_modified

from apps.api.src.auth.permissions import get_active_membership
from apps.api.src.database import get_db
from apps.api.src.models.activity import ActivityEvent
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.asset import Asset
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.event import (
    CheckInResponse,
    CreateCheckInRequest,
    CreateExpenseRequest,
    CreateItineraryStopRequest,
    CreateMeetingPointRequest,
    CreateScheduleItemRequest,
    EmergencyContact,
    EmergencyPlanResponse,
    EventOverviewResponse,
    EventRecapResponse,
    ExpenseItemResponse,
    ExpenseSummaryResponse,
    ItineraryStopResponse,
    LocationSessionResponse,
    MeetingPointResponse,
    ParticipantBalance,
    ReorderItineraryRequest,
    RSVPEntry,
    RSVPRequest,
    RSVPSummary,
    ScheduleItemResponse,
    SettlementSuggestion,
    StartLocationSessionRequest,
    UpdateItineraryStopRequest,
    UpdateLocationRequest,
    UpdateScheduleItemRequest,
)
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.storage import storage_service
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/spaces/{space_id}/event", tags=["EventOS & TripOS"])


async def ensure_space_active(space_id: str, db: AsyncSession) -> Space:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"space_read_only: This Space is {space.status} and read-only.",
        )
    if space.ends_at:
        now = datetime.now(timezone.utc)
        ends_at = space.ends_at if space.ends_at.tzinfo else space.ends_at.replace(tzinfo=timezone.utc)
        if ends_at <= now:
            space.status = "expired"
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="space_expired: This Space has expired and is read-only.",
            )
    return space


# =========================================================================
# 1. Event Overview
# =========================================================================

@router.get("/overview", response_model=EventOverviewResponse)
async def get_event_overview(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> EventOverviewResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # Member count
    mem_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space_id,
        Membership.removed_at.is_(None),
    )
    mem_count = (await db.execute(mem_stmt)).scalar() or 0

    # Fetch active artifacts
    art_stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.status == "active",
    )
    art_res = await db.execute(art_stmt)
    artifacts = art_res.scalars().all()

    schedules: List[Artifact] = []
    meeting_points_count = 0
    pending_tasks = 0
    completed_tasks = 0
    pending_decisions = 0
    active_location_shares = 0

    now_utc = datetime.now(timezone.utc)

    for a in artifacts:
        if a.type == "schedule":
            schedules.append(a)
        elif a.type == "meeting_point":
            meeting_points_count += 1
        elif a.type == "checklist":
            items = a.content.get("items", [])
            for it in items:
                if it.get("completed"):
                    completed_tasks += 1
                else:
                    pending_tasks += 1
        elif a.type == "poll":
            if not a.content.get("closed", False):
                pending_decisions += 1
        elif a.type == "location_session":
            if a.content.get("active"):
                exp_str = a.content.get("expires_at")
                if exp_str:
                    try:
                        exp = datetime.fromisoformat(exp_str)
                        if exp.tzinfo is None:
                            exp = exp.replace(tzinfo=timezone.utc)
                        if exp > now_utc and not a.content.get("revoked_at"):
                            active_location_shares += 1
                    except Exception:
                        pass

    # Sort schedules by start_time to find next upcoming item
    def parse_time(item: Artifact) -> datetime:
        st = item.content.get("start_time")
        if isinstance(st, str):
            dt = datetime.fromisoformat(st)
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
        return datetime.min.replace(tzinfo=timezone.utc)

    schedules.sort(key=parse_time)

    next_item_response: Optional[ScheduleItemResponse] = None
    today_count = 0
    for s in schedules:
        st = parse_time(s)
        if st >= now_utc and next_item_response is None:
            next_item_response = ScheduleItemResponse(
                id=s.id,
                space_id=s.space_id,
                title=s.content.get("title", ""),
                description=s.content.get("description"),
                start_time=st,
                end_time=datetime.fromisoformat(s.content["end_time"]) if isinstance(s.content.get("end_time"), str) else st,
                timezone=s.content.get("timezone", "UTC"),
                venue_name=s.content.get("venue_name"),
                venue_address=s.content.get("venue_address"),
                organizer_id=s.content.get("organizer_id"),
                linked_task_id=s.content.get("linked_task_id"),
                status=s.content.get("status", "scheduled"),
                version=getattr(s, "version", 1),
                created_by=s.created_by,
                created_at=s.created_at,
                updated_at=s.updated_at,
            )
        if st.date() == now_utc.date():
            today_count += 1

    return EventOverviewResponse(
        space_id=space.id,
        title=space.title,
        description=space.description,
        template=space.template or "custom",
        status=space.status,
        starts_at=space.starts_at,
        ends_at=space.ends_at,
        member_count=mem_count,
        next_schedule_item=next_item_response,
        today_schedule_count=today_count,
        pending_tasks_count=pending_tasks,
        completed_tasks_count=completed_tasks,
        pending_decisions_count=pending_decisions,
        meeting_points_count=meeting_points_count,
        active_location_shares_count=active_location_shares,
    )


# =========================================================================
# 2. Event Schedule & Timeline
# =========================================================================

def build_schedule_response(artifact: Artifact, current_user_id: Optional[str] = None) -> ScheduleItemResponse:
    content = artifact.content
    st = content.get("start_time")
    et = content.get("end_time")
    st_dt = datetime.fromisoformat(st) if isinstance(st, str) else st
    et_dt = datetime.fromisoformat(et) if isinstance(et, str) else et

    rsvp_enabled = bool(content.get("rsvp_enabled", False))
    rsvps_dict = content.get("rsvps", {})
    rsvps_list: List[RSVPEntry] = []
    going = 0
    maybe = 0
    not_going = 0
    for uid, rdata in rsvps_dict.items():
        st_val = rdata.get("status", "maybe")
        if st_val == "going":
            going += 1
        elif st_val == "maybe":
            maybe += 1
        elif st_val == "not_going":
            not_going += 1
        up_dt = rdata.get("updated_at")
        if isinstance(up_dt, str):
            up_dt = datetime.fromisoformat(up_dt)
        elif not up_dt:
            up_dt = datetime.now(timezone.utc)
        rsvps_list.append(
            RSVPEntry(
                user_id=uid,
                display_name=rdata.get("display_name", "Member"),
                status=st_val,
                updated_at=up_dt,
            )
        )
    my_rsvp = rsvps_dict.get(current_user_id, {}).get("status") if current_user_id else None
    summary = RSVPSummary(going=going, maybe=maybe, not_going=not_going, total=len(rsvps_list))

    return ScheduleItemResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        title=content.get("title", ""),
        description=content.get("description"),
        start_time=st_dt,
        end_time=et_dt,
        timezone=content.get("timezone", "UTC"),
        venue_name=content.get("venue_name"),
        venue_address=content.get("venue_address"),
        organizer_id=content.get("organizer_id"),
        linked_task_id=content.get("linked_task_id"),
        status=content.get("status", "scheduled"),
        rsvp_enabled=rsvp_enabled,
        rsvps=rsvps_list,
        rsvp_summary=summary,
        my_rsvp=my_rsvp,
        version=getattr(artifact, "version", 1),
        created_by=artifact.created_by,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


@router.post("/schedule", response_model=ScheduleItemResponse, status_code=status.HTTP_201_CREATED)
async def create_schedule_item(
    space_id: str,
    payload: CreateScheduleItemRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ScheduleItemResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/event/schedule", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return ScheduleItemResponse(**existing)

    item_id = str(uuid.uuid4())
    content = {
        "title": payload.title,
        "description": payload.description,
        "start_time": payload.start_time.isoformat(),
        "end_time": payload.end_time.isoformat(),
        "timezone": payload.timezone,
        "venue_name": payload.venue_name,
        "venue_address": payload.venue_address,
        "organizer_id": payload.organizer_id or membership.user_id,
        "linked_task_id": payload.linked_task_id,
        "status": payload.status,
        "rsvp_enabled": bool(payload.rsvp_enabled),
        "rsvps": {},
    }
    artifact = Artifact(
        id=item_id,
        space_id=space_id,
        type="schedule",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="schedule_item_created",
        payload={"schedule_id": item_id, "title": payload.title, "start_time": content["start_time"]},
        artifact_id=item_id,
    )
    resp = build_schedule_response(artifact, membership.user_id)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/schedule", response_model=List[ScheduleItemResponse])
async def list_schedule_items(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[ScheduleItemResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "schedule",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.asc())
    )
    res = await db.execute(stmt)
    items = res.scalars().all()
    resp_items = [build_schedule_response(a, membership.user_id) for a in items]
    resp_items.sort(key=lambda s: s.start_time)
    return resp_items


@router.patch("/schedule/{item_id}", response_model=ScheduleItemResponse)
async def update_schedule_item(
    space_id: str,
    item_id: str,
    payload: UpdateScheduleItemRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ScheduleItemResponse:
    await ensure_space_active(space_id, db)
    artifact = await db.get(Artifact, item_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "schedule" or artifact.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule item not found.")

    content = dict(artifact.content)
    if payload.title is not None:
        content["title"] = payload.title
    if payload.description is not None:
        content["description"] = payload.description
    if payload.start_time is not None:
        content["start_time"] = payload.start_time.isoformat()
    if payload.end_time is not None:
        content["end_time"] = payload.end_time.isoformat()
    if payload.timezone is not None:
        content["timezone"] = payload.timezone
    if payload.venue_name is not None:
        content["venue_name"] = payload.venue_name
    if payload.venue_address is not None:
        content["venue_address"] = payload.venue_address
    if payload.organizer_id is not None:
        content["organizer_id"] = payload.organizer_id
    if payload.linked_task_id is not None:
        content["linked_task_id"] = payload.linked_task_id
    if payload.status is not None:
        content["status"] = payload.status
    if payload.rsvp_enabled is not None:
        content["rsvp_enabled"] = payload.rsvp_enabled

    # Validate that end_time >= start_time
    st = datetime.fromisoformat(content["start_time"])
    et = datetime.fromisoformat(content["end_time"])
    if et < st:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="end_time must be greater than or equal to start_time",
        )

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="schedule_item_updated",
        payload={"schedule_id": item_id, "title": content.get("title")},
        artifact_id=item_id,
    )
    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_schedule_response(artifact, membership.user_id)


@router.post("/schedule/{item_id}/rsvp", response_model=ScheduleItemResponse)
async def rsvp_schedule_item(
    space_id: str,
    item_id: str,
    payload: RSVPRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ScheduleItemResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(
        f"/spaces/{space_id}/event/schedule/{item_id}/rsvp",
        payload.model_dump(),
    )
    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return ScheduleItemResponse(**existing)

    artifact = await db.get(Artifact, item_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "schedule" or artifact.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule item not found.")

    if not artifact.content.get("rsvp_enabled", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="rsvp_disabled: RSVP is not enabled for this schedule item.",
        )

    user = await db.get(User, membership.user_id)
    display_name = user.display_name if user else "Member"

    rsvps = artifact.content.setdefault("rsvps", {})
    now_iso = datetime.now(timezone.utc).isoformat()
    rsvps[membership.user_id] = {
        "status": payload.status,
        "updated_at": now_iso,
        "display_name": display_name,
    }

    artifact.version = (artifact.version or 1) + 1
    flag_modified(artifact, "content")

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="schedule_item_rsvp",
        payload={
            "schedule_id": item_id,
            "status": payload.status,
            "title": artifact.content.get("title", ""),
        },
        artifact_id=item_id,
    )
    resp = build_schedule_response(artifact, membership.user_id)

    if mutation_id:
        await save_idempotency_receipt(
            db,
            space_id,
            membership.user_id,
            mutation_id,
            fingerprint,
            resp.model_dump(mode="json"),
        )

    await db.commit()
    if user:
        await connection_manager.broadcast_to_space(
            space_id,
            build_event_envelope(event, user),
        )
    return resp


@router.delete("/schedule/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_schedule_item(
    space_id: str,
    item_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    artifact = await db.get(Artifact, item_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "schedule":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Schedule item not found.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="schedule_item_deleted",
        payload={"schedule_id": item_id},
        artifact_id=item_id,
    )
    await db.commit()


# =========================================================================
# 3. TripOS Itinerary Stops
# =========================================================================

def build_itinerary_response(artifact: Artifact) -> ItineraryStopResponse:
    content = artifact.content
    arr = content.get("arrival_time")
    dep = content.get("departure_time")
    arr_dt = datetime.fromisoformat(arr) if isinstance(arr, str) else arr
    dep_dt = datetime.fromisoformat(dep) if isinstance(dep, str) else dep
    return ItineraryStopResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        day_number=content.get("day_number", 1),
        order_index=content.get("order_index", 0),
        title=content.get("title", ""),
        destination=content.get("destination", ""),
        address=content.get("address"),
        arrival_time=arr_dt,
        departure_time=dep_dt,
        transport_mode=content.get("transport_mode"),
        notes=content.get("notes"),
        version=getattr(artifact, "version", 1),
        created_by=artifact.created_by,
        created_at=artifact.created_at,
        updated_at=artifact.updated_at,
    )


@router.post("/itinerary", response_model=ItineraryStopResponse, status_code=status.HTTP_201_CREATED)
async def create_itinerary_stop(
    space_id: str,
    payload: CreateItineraryStopRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ItineraryStopResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/event/itinerary", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return ItineraryStopResponse(**existing)

    stop_id = str(uuid.uuid4())
    content = {
        "day_number": payload.day_number,
        "order_index": payload.order_index,
        "title": payload.title,
        "destination": payload.destination,
        "address": payload.address,
        "arrival_time": payload.arrival_time.isoformat() if payload.arrival_time else None,
        "departure_time": payload.departure_time.isoformat() if payload.departure_time else None,
        "transport_mode": payload.transport_mode,
        "notes": payload.notes,
    }
    artifact = Artifact(
        id=stop_id,
        space_id=space_id,
        type="itinerary",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="itinerary_stop_created",
        payload={"stop_id": stop_id, "title": payload.title, "day_number": payload.day_number},
        artifact_id=stop_id,
    )
    resp = build_itinerary_response(artifact)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/itinerary", response_model=List[ItineraryStopResponse])
async def list_itinerary_stops(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[ItineraryStopResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "itinerary",
            Artifact.status == "active",
        )
    )
    res = await db.execute(stmt)
    stops = [build_itinerary_response(a) for a in res.scalars().all()]
    stops.sort(key=lambda s: (s.day_number, s.order_index))
    return stops


@router.patch("/itinerary/{stop_id}", response_model=ItineraryStopResponse)
async def update_itinerary_stop(
    space_id: str,
    stop_id: str,
    payload: UpdateItineraryStopRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ItineraryStopResponse:
    await ensure_space_active(space_id, db)
    artifact = await db.get(Artifact, stop_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "itinerary" or artifact.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary stop not found.")

    content = dict(artifact.content)
    if payload.day_number is not None:
        content["day_number"] = payload.day_number
    if payload.order_index is not None:
        content["order_index"] = payload.order_index
    if payload.title is not None:
        content["title"] = payload.title
    if payload.destination is not None:
        content["destination"] = payload.destination
    if payload.address is not None:
        content["address"] = payload.address
    if payload.arrival_time is not None:
        content["arrival_time"] = payload.arrival_time.isoformat()
    if payload.departure_time is not None:
        content["departure_time"] = payload.departure_time.isoformat()
    if payload.transport_mode is not None:
        content["transport_mode"] = payload.transport_mode
    if payload.notes is not None:
        content["notes"] = payload.notes

    artifact.content = content
    artifact.version = getattr(artifact, "version", 1) + 1
    artifact.updated_at = datetime.now(timezone.utc)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="itinerary_stop_updated",
        payload={"stop_id": stop_id, "title": content.get("title")},
        artifact_id=stop_id,
    )
    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return build_itinerary_response(artifact)


@router.delete("/itinerary/{stop_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_itinerary_stop(
    space_id: str,
    stop_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    artifact = await db.get(Artifact, stop_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "itinerary":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Itinerary stop not found.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="itinerary_stop_deleted",
        payload={"stop_id": stop_id},
        artifact_id=stop_id,
    )
    await db.commit()


@router.post("/itinerary/reorder", response_model=List[ItineraryStopResponse])
async def reorder_itinerary_stops(
    space_id: str,
    payload: ReorderItineraryRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[ItineraryStopResponse]:
    await ensure_space_active(space_id, db)
    updated_stops = []
    for idx, stop_id in enumerate(payload.stop_ids):
        art = await db.get(Artifact, stop_id)
        if art and art.space_id == space_id and art.type == "itinerary" and art.status == "active":
            content = dict(art.content)
            content["day_number"] = payload.day_number
            content["order_index"] = idx
            art.content = content
            art.version = getattr(art, "version", 1) + 1
            art.updated_at = datetime.now(timezone.utc)
            updated_stops.append(build_itinerary_response(art))

    await db.commit()
    updated_stops.sort(key=lambda s: s.order_index)
    return updated_stops


# =========================================================================
# 4. TripOS Shared Expenses & Deterministic Balance Calculations
# =========================================================================

@router.post("/expenses", response_model=ExpenseItemResponse, status_code=status.HTTP_201_CREATED)
async def create_expense(
    space_id: str,
    payload: CreateExpenseRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ExpenseItemResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/event/expenses", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return ExpenseItemResponse(**existing)

    # 1. Validate that payer_id belongs to space
    payer_mem = await db.execute(
        select(Membership).options(selectinload(Membership.user)).where(
            Membership.space_id == space_id,
            Membership.user_id == payload.payer_id,
            Membership.removed_at.is_(None),
        )
    )
    payer_row = payer_mem.scalar_one_or_none()
    if not payer_row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"payer_id {payload.payer_id} is not an active member of this space",
        )
    payer_name = payer_row.user.display_name if payer_row.user else "Unknown"

    # 2. Validate all participants belong to space
    part_stmt = select(Membership.user_id).where(
        Membership.space_id == space_id,
        Membership.user_id.in_(payload.participants),
        Membership.removed_at.is_(None),
    )
    valid_participants = set((await db.execute(part_stmt)).scalars().all())
    for p in payload.participants:
        if p not in valid_participants:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Participant {p} is not an active member of this space",
            )

    # 3. Deterministic Integer-Minor-Unit Split Calculation
    shares: Dict[str, int] = {}
    if payload.split_method == "equal":
        # Sort participant IDs deterministically
        sorted_p = sorted(payload.participants)
        n = len(sorted_p)
        base_share = payload.amount_minor // n
        remainder = payload.amount_minor % n

        for i, p_id in enumerate(sorted_p):
            # Remainder minor units (e.g. indivisible cents) are allocated to the first i < remainder participants
            shares[p_id] = base_share + (1 if i < remainder else 0)
    else:
        # Exact split, validated by Pydantic model validator
        shares = payload.shares or {}

    assert sum(shares.values()) == payload.amount_minor, "Reconciliation failed: shares sum must match amount_minor"

    expense_id = str(uuid.uuid4())
    content = {
        "description": payload.description,
        "amount_minor": payload.amount_minor,
        "currency": payload.currency,
        "payer_id": payload.payer_id,
        "payer_name": payer_name,
        "split_method": payload.split_method,
        "participants": payload.participants,
        "shares": shares,
        "category": payload.category,
        "notes": payload.notes,
    }

    artifact = Artifact(
        id=expense_id,
        space_id=space_id,
        type="expense",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="expense_recorded",
        payload={
            "expense_id": expense_id,
            "description": payload.description,
            "amount_minor": payload.amount_minor,
            "currency": payload.currency,
        },
        artifact_id=expense_id,
    )

    resp = ExpenseItemResponse(
        id=artifact.id,
        space_id=space_id,
        description=payload.description,
        amount_minor=payload.amount_minor,
        currency=payload.currency,
        payer_id=payload.payer_id,
        payer_name=payer_name,
        split_method=payload.split_method,
        participants=payload.participants,
        shares=shares,
        category=payload.category or "other",
        notes=payload.notes,
        created_by=membership.user_id,
        created_at=datetime.now(timezone.utc),
    )

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/expenses", response_model=List[ExpenseItemResponse])
async def list_expenses(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[ExpenseItemResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "expense",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    res = await db.execute(stmt)
    items = []
    for a in res.scalars().all():
        c = a.content
        items.append(
            ExpenseItemResponse(
                id=a.id,
                space_id=a.space_id,
                description=c.get("description", ""),
                amount_minor=c.get("amount_minor", 0),
                currency=c.get("currency", "USD"),
                payer_id=c.get("payer_id", ""),
                payer_name=c.get("payer_name", ""),
                split_method=c.get("split_method", "equal"),
                participants=c.get("participants", []),
                shares=c.get("shares", {}),
                category=c.get("category", "other"),
                notes=c.get("notes"),
                created_by=a.created_by,
                created_at=a.created_at,
            )
        )
    return items


@router.get("/expenses/summary", response_model=ExpenseSummaryResponse)
async def get_expense_summary(
    space_id: str,
    currency: str = Query("USD", min_length=3, max_length=3),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> ExpenseSummaryResponse:
    target_currency = currency.upper()

    # 1. Fetch active members for display names
    mem_stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
        )
    )
    mem_res = await db.execute(mem_stmt)
    members_map = {m.user_id: (m.user.display_name if m.user else "Member") for m in mem_res.scalars().all()}

    # 2. Fetch expenses
    stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "expense",
        Artifact.status == "active",
    )
    art_res = await db.execute(stmt)
    expenses = art_res.scalars().all()

    total_minor = 0
    paid_map: Dict[str, int] = {uid: 0 for uid in members_map}
    owed_map: Dict[str, int] = {uid: 0 for uid in members_map}
    expense_items: List[ExpenseItemResponse] = []

    for a in expenses:
        c = a.content
        if c.get("currency", "USD").upper() != target_currency:
            continue
        amt = c.get("amount_minor", 0)
        total_minor += amt
        payer_id = c.get("payer_id")
        if payer_id in paid_map:
            paid_map[payer_id] += amt
        else:
            paid_map[payer_id] = amt

        shares = c.get("shares", {})
        for u_id, u_share in shares.items():
            if u_id in owed_map:
                owed_map[u_id] += u_share
            else:
                owed_map[u_id] = u_share

        expense_items.append(
            ExpenseItemResponse(
                id=a.id,
                space_id=a.space_id,
                description=c.get("description", ""),
                amount_minor=amt,
                currency=target_currency,
                payer_id=payer_id or "",
                payer_name=c.get("payer_name", members_map.get(payer_id, "Member")),
                split_method=c.get("split_method", "equal"),
                participants=c.get("participants", []),
                shares=shares,
                category=c.get("category", "other"),
                notes=c.get("notes"),
                created_by=a.created_by,
                created_at=a.created_at,
            )
        )

    # 3. Calculate net balances
    balances: List[ParticipantBalance] = []
    all_users = set(paid_map.keys()).union(set(owed_map.keys()))
    net_map: Dict[str, int] = {}
    for uid in sorted(all_users):
        p = paid_map.get(uid, 0)
        o = owed_map.get(uid, 0)
        net = p - o
        net_map[uid] = net
        balances.append(
            ParticipantBalance(
                user_id=uid,
                user_name=members_map.get(uid, f"User {uid[:6]}"),
                total_paid_minor=p,
                total_owed_minor=o,
                net_balance_minor=net,
            )
        )

    # 4. Debt Simplification Settlement Greedy Algorithm
    # Debtors: net < 0 (owe money)
    # Creditors: net > 0 (owed money)
    debtors = [[uid, -net] for uid, net in net_map.items() if net < 0]
    creditors = [[uid, net] for uid, net in net_map.items() if net > 0]
    debtors.sort(key=lambda x: x[1], reverse=True)
    creditors.sort(key=lambda x: x[1], reverse=True)

    settlements: List[SettlementSuggestion] = []
    d_idx = 0
    c_idx = 0
    while d_idx < len(debtors) and c_idx < len(creditors):
        d_uid, d_amt = debtors[d_idx]
        c_uid, c_amt = creditors[c_idx]

        settle_amt = min(d_amt, c_amt)
        if settle_amt > 0:
            settlements.append(
                SettlementSuggestion(
                    from_user_id=d_uid,
                    from_user_name=members_map.get(d_uid, f"User {d_uid[:6]}"),
                    to_user_id=c_uid,
                    to_user_name=members_map.get(c_uid, f"User {c_uid[:6]}"),
                    amount_minor=settle_amt,
                    currency=target_currency,
                )
            )

        debtors[d_idx][1] -= settle_amt
        creditors[c_idx][1] -= settle_amt

        if debtors[d_idx][1] == 0:
            d_idx += 1
        if creditors[c_idx][1] == 0:
            c_idx += 1

    return ExpenseSummaryResponse(
        space_id=space_id,
        currency=target_currency,
        total_expenses_minor=total_minor,
        balances=balances,
        suggested_settlements=settlements,
        expenses=expense_items,
    )


# =========================================================================
# 5. WalkTogether Meeting Points & Check-Ins
# =========================================================================

def build_meeting_point_response(artifact: Artifact) -> MeetingPointResponse:
    c = artifact.content
    mt = c.get("meeting_time")
    mt_dt = datetime.fromisoformat(mt) if isinstance(mt, str) else mt
    return MeetingPointResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        name=c.get("name", ""),
        description=c.get("description"),
        address=c.get("address"),
        latitude=c.get("latitude"),
        longitude=c.get("longitude"),
        meeting_time=mt_dt,
        instructions=c.get("instructions"),
        created_by=artifact.created_by,
        created_at=artifact.created_at,
    )


@router.post("/meeting-points", response_model=MeetingPointResponse, status_code=status.HTTP_201_CREATED)
async def create_meeting_point(
    space_id: str,
    payload: CreateMeetingPointRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> MeetingPointResponse:
    await ensure_space_active(space_id, db)
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}/event/meeting-points", payload.model_dump())

    if mutation_id:
        existing = await check_idempotency(db, space_id, membership.user_id, mutation_id, fingerprint)
        if existing:
            return MeetingPointResponse(**existing)

    mp_id = str(uuid.uuid4())
    content = {
        "name": payload.name,
        "description": payload.description,
        "address": payload.address,
        "latitude": payload.latitude,
        "longitude": payload.longitude,
        "meeting_time": payload.meeting_time.isoformat() if payload.meeting_time else None,
        "instructions": payload.instructions,
    }
    artifact = Artifact(
        id=mp_id,
        space_id=space_id,
        type="meeting_point",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="meeting_point_created",
        payload={"meeting_point_id": mp_id, "name": payload.name},
        artifact_id=mp_id,
    )
    resp = build_meeting_point_response(artifact)

    if mutation_id:
        await save_idempotency_receipt(db, space_id, membership.user_id, mutation_id, fingerprint, resp.model_dump(mode="json"))

    await db.commit()
    await db.refresh(artifact)

    actor = await db.get(User, membership.user_id)
    if actor:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor))

    return resp


@router.get("/meeting-points", response_model=List[MeetingPointResponse])
async def list_meeting_points(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[MeetingPointResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "meeting_point",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.asc())
    )
    res = await db.execute(stmt)
    return [build_meeting_point_response(a) for a in res.scalars().all()]


@router.delete("/meeting-points/{point_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_meeting_point(
    space_id: str,
    point_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    await ensure_space_active(space_id, db)
    artifact = await db.get(Artifact, point_id)
    if not artifact or artifact.space_id != space_id or artifact.type != "meeting_point":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting point not found.")

    artifact.status = "deleted"
    artifact.updated_at = datetime.now(timezone.utc)
    await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="meeting_point_deleted",
        payload={"meeting_point_id": point_id},
        artifact_id=point_id,
    )
    await db.commit()


@router.post("/check-ins", response_model=CheckInResponse, status_code=status.HTTP_201_CREATED)
async def create_check_in(
    space_id: str,
    payload: CreateCheckInRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> CheckInResponse:
    await ensure_space_active(space_id, db)

    # Validate meeting point belongs to space
    mp = await db.get(Artifact, payload.meeting_point_id)
    if not mp or mp.space_id != space_id or mp.type != "meeting_point" or mp.status != "active":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Meeting point not found in this space.")

    user = await db.get(User, membership.user_id)
    user_name = user.display_name if user else "Member"

    check_in_id = str(uuid.uuid4())
    now_utc = datetime.now(timezone.utc)
    content = {
        "meeting_point_id": payload.meeting_point_id,
        "meeting_point_name": mp.content.get("name", "Meeting Point"),
        "user_id": membership.user_id,
        "user_name": user_name,
        "checked_in_at": now_utc.isoformat(),
        "note": payload.note,
    }

    artifact = Artifact(
        id=check_in_id,
        space_id=space_id,
        type="check_in",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=content,
    )
    db.add(artifact)

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="participant_checked_in",
        payload={
            "meeting_point_id": payload.meeting_point_id,
            "meeting_point_name": mp.content.get("name"),
            "user_id": membership.user_id,
            "user_name": user_name,
        },
        artifact_id=check_in_id,
    )

    await db.commit()
    await db.refresh(artifact)

    if user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))

    return CheckInResponse(
        id=artifact.id,
        space_id=space_id,
        meeting_point_id=payload.meeting_point_id,
        user_id=membership.user_id,
        user_name=user_name,
        checked_in_at=now_utc,
        note=payload.note,
    )


@router.get("/check-ins", response_model=List[CheckInResponse])
async def list_check_ins(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[CheckInResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "check_in",
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    res = await db.execute(stmt)
    items = []
    for a in res.scalars().all():
        c = a.content
        dt = c.get("checked_in_at")
        dt_val = datetime.fromisoformat(dt) if isinstance(dt, str) else a.created_at
        items.append(
            CheckInResponse(
                id=a.id,
                space_id=space_id,
                meeting_point_id=c.get("meeting_point_id", ""),
                user_id=c.get("user_id", a.created_by),
                user_name=c.get("user_name", "Member"),
                checked_in_at=dt_val,
                note=c.get("note"),
            )
        )
    return items


# =========================================================================
# 6. WalkTogether Opt-in & Consent-Controlled Location Sessions
# =========================================================================

def build_location_session_response(artifact: Artifact) -> LocationSessionResponse:
    c = artifact.content
    exp = c.get("expires_at")
    exp_dt = datetime.fromisoformat(exp) if isinstance(exp, str) else datetime.now(timezone.utc)
    rev = c.get("revoked_at")
    rev_dt = datetime.fromisoformat(rev) if isinstance(rev, str) else None
    upd = c.get("last_updated_at")
    upd_dt = datetime.fromisoformat(upd) if isinstance(upd, str) else None

    return LocationSessionResponse(
        id=artifact.id,
        space_id=artifact.space_id,
        user_id=c.get("user_id", artifact.created_by),
        user_name=c.get("user_name", "Member"),
        active=bool(c.get("active", False)),
        expires_at=exp_dt,
        revoked_at=rev_dt,
        latitude=c.get("latitude"),
        longitude=c.get("longitude"),
        last_updated_at=upd_dt,
    )


@router.post("/location/start", response_model=LocationSessionResponse)
async def start_location_sharing(
    space_id: str,
    payload: StartLocationSessionRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> LocationSessionResponse:
    await ensure_space_active(space_id, db)

    # Deactivate existing active location sessions for this user in this space
    stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "location_session",
        Artifact.created_by == membership.user_id,
        Artifact.status == "active",
    )
    existing_sessions = (await db.execute(stmt)).scalars().all()
    now_utc = datetime.now(timezone.utc)
    for s in existing_sessions:
        content = dict(s.content)
        content["active"] = False
        content["revoked_at"] = now_utc.isoformat()
        s.content = content
        s.updated_at = now_utc

    user = await db.get(User, membership.user_id)
    user_name = user.display_name if user else "Member"

    expires_at = now_utc + timedelta(minutes=payload.duration_minutes)
    session_id = str(uuid.uuid4())
    session_content = {
        "user_id": membership.user_id,
        "user_name": user_name,
        "active": True,
        "consent_given": True,
        "expires_at": expires_at.isoformat(),
        "revoked_at": None,
        "latitude": payload.initial_latitude,
        "longitude": payload.initial_longitude,
        "last_updated_at": now_utc.isoformat() if payload.initial_latitude is not None else None,
    }

    artifact = Artifact(
        id=session_id,
        space_id=space_id,
        type="location_session",
        created_by=membership.user_id,
        status="active",
        version=1,
        content=session_content,
    )
    db.add(artifact)

    # Privacy: record activity event WITHOUT exposing exact coordinates
    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="location_sharing_started",
        payload={
            "session_id": session_id,
            "user_id": membership.user_id,
            "duration_minutes": payload.duration_minutes,
        },
        artifact_id=session_id,
    )

    await db.commit()
    await db.refresh(artifact)

    if user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))

    return build_location_session_response(artifact)


@router.post("/location/stop", response_model=LocationSessionResponse)
async def stop_location_sharing(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> LocationSessionResponse:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "location_session",
            Artifact.created_by == membership.user_id,
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    session = (await db.execute(stmt)).scalars().first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active location sharing session found to stop.",
        )

    now_utc = datetime.now(timezone.utc)
    content = dict(session.content)
    content["active"] = False
    content["revoked_at"] = now_utc.isoformat()
    session.content = content
    session.updated_at = now_utc

    event = await record_activity_event(
        db=db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="location_sharing_stopped",
        payload={"session_id": session.id, "user_id": membership.user_id},
        artifact_id=session.id,
    )

    await db.commit()
    await db.refresh(session)

    user = await db.get(User, membership.user_id)
    if user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, user))

    return build_location_session_response(session)


@router.post("/location/update", response_model=LocationSessionResponse)
async def update_location_coordinates(
    space_id: str,
    payload: UpdateLocationRequest,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> LocationSessionResponse:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "location_session",
            Artifact.created_by == membership.user_id,
            Artifact.status == "active",
        )
        .order_by(Artifact.created_at.desc())
    )
    session = (await db.execute(stmt)).scalars().first()
    if not session:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="No active location session found. You must explicitly start location sharing first.",
        )

    content = dict(session.content)
    if not content.get("active") or content.get("revoked_at"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Location sharing has been revoked or is inactive.",
        )

    now_utc = datetime.now(timezone.utc)
    exp = content.get("expires_at")
    if exp:
        exp_dt = datetime.fromisoformat(exp)
        if exp_dt.tzinfo is None:
            exp_dt = exp_dt.replace(tzinfo=timezone.utc)
        if exp_dt <= now_utc:
            content["active"] = False
            session.content = content
            await db.commit()
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Location session has expired.",
            )

    content["latitude"] = payload.latitude
    content["longitude"] = payload.longitude
    content["last_updated_at"] = now_utc.isoformat()
    session.content = content
    session.updated_at = now_utc

    await db.commit()
    await db.refresh(session)
    return build_location_session_response(session)


@router.get("/location/active", response_model=List[LocationSessionResponse])
async def list_active_location_sessions(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> List[LocationSessionResponse]:
    stmt = (
        select(Artifact)
        .where(
            Artifact.space_id == space_id,
            Artifact.type == "location_session",
            Artifact.status == "active",
        )
    )
    res = await db.execute(stmt)
    sessions = res.scalars().all()
    now_utc = datetime.now(timezone.utc)

    active_list = []
    for s in sessions:
        c = s.content
        if not c.get("active") or c.get("revoked_at"):
            continue
        exp = c.get("expires_at")
        if exp:
            exp_dt = datetime.fromisoformat(exp)
            if exp_dt.tzinfo is None:
                exp_dt = exp_dt.replace(tzinfo=timezone.utc)
            if exp_dt <= now_utc:
                continue
        active_list.append(build_location_session_response(s))

    return active_list


# =========================================================================
# 7. Event Resilience & Emergency Coordination
# =========================================================================

@router.get("/emergency", response_model=EmergencyPlanResponse)
async def get_emergency_plan(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> EmergencyPlanResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # 1. Fetch meeting points
    mp_stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "meeting_point",
        Artifact.status == "active",
    ).order_by(Artifact.created_at.asc())
    mps = (await db.execute(mp_stmt)).scalars().all()
    primary_meeting_points = [build_meeting_point_response(a) for a in mps]

    # 2. Fetch essential contacts (Space Host and active members)
    mem_stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
        )
        .order_by(Membership.role.desc(), Membership.joined_at.asc())
    )
    members = (await db.execute(mem_stmt)).scalars().all()
    contacts = [
        EmergencyContact(
            user_id=m.user_id,
            name=m.user.display_name if m.user else "Member",
            role=m.role,
            contact_info=m.user.email if m.user else None,
        )
        for m in members
    ]


    # 3. Upcoming schedule items
    sched_stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.type == "schedule",
        Artifact.status == "active",
    )
    scheds = (await db.execute(sched_stmt)).scalars().all()
    upcoming_schedule = [build_schedule_response(s) for s in scheds]
    upcoming_schedule.sort(key=lambda s: s.start_time)

    # 4. Emergency notes (extracted from space description and meeting points)
    notes = []
    if space.description:
        notes.append(f"Space note: {space.description}")
    for p in primary_meeting_points:
        if p.instructions:
            notes.append(f"Point '{p.name}': {p.instructions}")

    return EmergencyPlanResponse(
        space_id=space.id,
        space_title=space.title,
        template=space.template or "custom",
        primary_meeting_points=primary_meeting_points,
        essential_contacts=contacts,
        upcoming_schedule=upcoming_schedule[:5],
        emergency_notes=notes,
        last_synced_at=datetime.now(timezone.utc),
    )


# =========================================================================
# 8. Post-Event Memories & Recap
# =========================================================================

@router.get("/recap", response_model=EventRecapResponse)
async def get_event_recap(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> EventRecapResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # Artifacts
    art_stmt = select(Artifact).where(
        Artifact.space_id == space_id,
        Artifact.status == "active",
    )
    artifacts = (await db.execute(art_stmt)).scalars().all()

    total_schedule_items = 0
    completed_tasks: List[str] = []
    recorded_decisions: List[Dict[str, Any]] = []
    poll_results: List[Dict[str, Any]] = []
    total_expenses_minor = 0

    for a in artifacts:
        if a.type == "schedule":
            total_schedule_items += 1
        elif a.type == "checklist":
            for it in a.content.get("items", []):
                if it.get("completed"):
                    completed_tasks.append(it.get("text", "Completed item"))
        elif a.type == "decision":
            recorded_decisions.append({
                "title": a.content.get("title", ""),
                "outcome": a.content.get("outcome", ""),
                "decided_at": a.created_at.isoformat(),
            })
        elif a.type == "poll":
            opts = a.content.get("options", [])
            winning = max(opts, key=lambda o: len(o.get("votes", [])), default=None)
            win_label = winning.get("label") if winning and winning.get("votes") else None
            tot_votes = sum(len(o.get("votes", [])) for o in opts)
            poll_results.append({
                "poll_id": a.id,
                "question": a.content.get("question", ""),
                "winning_option": win_label,
                "total_votes": tot_votes,
                "closed": a.content.get("closed", False),
            })
        elif a.type == "expense":
            total_expenses_minor += a.content.get("amount_minor", 0)

    # Assets
    asset_stmt = select(Asset).where(
        Asset.space_id == space_id,
        Asset.status == "ready",
    )
    assets_res = await db.execute(asset_stmt)
    all_assets = assets_res.scalars().all()
    total_media_count = len(all_assets)
    media_previews = []
    for a in all_assets[:12]:
        download_url = storage_service.generate_presigned_download_url(
            storage_key=a.storage_key,
            original_name=a.original_name,
            expires_in_seconds=900,
        )
        thumbnail_url = (
            storage_service.generate_presigned_download_url(
                storage_key=a.thumbnail_key,
                original_name=f"thumb_{a.original_name}.webp",
                expires_in_seconds=900,
            )
            if a.thumbnail_key
            else None
        )
        media_previews.append({
            "id": a.id,
            "original_name": a.original_name,
            "mime_type": a.mime_type,
            "thumbnail_url": thumbnail_url or download_url,
            "download_url": download_url,
            "size_bytes": a.size_bytes,
        })

    return EventRecapResponse(
        space_id=space.id,
        title=space.title,
        template=space.template or "custom",
        status=space.status,
        starts_at=space.starts_at,
        ends_at=space.ends_at,
        completed_at=space.completed_at,
        total_schedule_items=total_schedule_items,
        completed_tasks=completed_tasks,
        recorded_decisions=recorded_decisions,
        poll_results=poll_results,
        media_previews=media_previews,
        total_media_count=total_media_count,
        total_expenses_minor=total_expenses_minor,
        currency="USD",
        recap_generated_at=datetime.now(timezone.utc),
    )
