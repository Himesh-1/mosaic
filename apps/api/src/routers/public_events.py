import re
import secrets
from datetime import datetime, timezone
from typing import Literal, Optional, Tuple

from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.membership import Membership
from apps.api.src.models.public_event import PublicEvent
from apps.api.src.models.space import Space
from apps.api.src.models.event_registration import EventRegistration
from apps.api.src.models.notification import Notification
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.ticketing import Ticket
from apps.api.src.models.user import User
from apps.api.src.models.channel import Channel
from apps.api.src.services.channels import seed_space_channels
from apps.api.src.schemas.public_event import (
    CreatePublicEventRequest,
    EventRegistrationResponse,
    MyRegistrationItem,
    MyRegistrationListResponse,
    OrganizerEventListResponse,
    OrganizerEventResponse,
    OrganizerRegistrationItem,
    OrganizerRegistrationListResponse,
    RegistrationCounts,
    PublicEventListResponse,
    PublicEventResponse,
    UpdatePublicEventRequest,
)
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/events", tags=["Public Events"])


def slugify(title: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")[:140].strip("-") or "event"
    return f"{base}-{secrets.token_hex(4)}"


def _aware_utc(value: datetime) -> datetime:
    # SQLite returns timezone-aware columns as naive values; they were saved as UTC.
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def event_status(event: PublicEvent, now: Optional[datetime] = None) -> str:
    if event.lifecycle_status == "cancelled":
        return "cancelled"
    if event.lifecycle_status == "completed":
        return "completed"
    current = now or datetime.now(timezone.utc)
    starts_at = _aware_utc(event.starts_at)
    ends_at = _aware_utc(event.ends_at)
    if current < starts_at:
        return "upcoming"
    if current < ends_at:
        return "ongoing"
    return "completed"


def public_response(event: PublicEvent) -> PublicEventResponse:
    # Deliberately serialize only public Event fields; no associated_space_id or Space data.
    return PublicEventResponse(
        id=event.id,
        slug=event.slug,
        title=event.title,
        short_description=event.short_description,
        description=event.description,
        category=event.category,
        tags=event.tags or [],
        banner_url=event.banner_url,
        starts_at=_aware_utc(event.starts_at),
        ends_at=_aware_utc(event.ends_at),
        time_zone=event.time_zone,
        venue_name=event.venue_name,
        address=event.address,
        city=event.city,
        region=event.region,
        country=event.country,
        organizer_name=event.organizer.display_name,
        status=event_status(event),
        registration_policy=event.registration_policy,
        registration_open=(
            event.registration_policy != "disabled"
            and event.visibility == "public"
            and event.publication_status == "published"
            and event.lifecycle_status == "scheduled"
            and _aware_utc(event.starts_at) > datetime.now(timezone.utc)
        ),
    )


def organizer_response(event: PublicEvent) -> OrganizerEventResponse:
    return OrganizerEventResponse(
        **public_response(event).model_dump(),
        visibility=event.visibility,
        publication_status=event.publication_status,
        lifecycle_status=event.lifecycle_status,
        associated_space_id=event.associated_space_id,
    )


def _require_registered_user(user: User) -> None:
    if user.is_guest:
        raise HTTPException(status_code=403, detail="Register an account to organize public Events.")


async def _validate_associated_space(db: AsyncSession, user_id: str, space_id: Optional[str]) -> None:
    if not space_id:
        return
    membership = await db.execute(
        select(Membership.id).where(
            Membership.space_id == space_id,
            Membership.user_id == user_id,
            Membership.role == "host",
            Membership.removed_at.is_(None),
        )
    )
    if membership.scalar_one_or_none() is None:
        raise HTTPException(status_code=403, detail="You must be an active host of the associated Space.")


async def _owned_event(
    db: AsyncSession, event_id: str, user_id: str, *, for_update: bool = False
) -> PublicEvent:
    statement = (
        select(PublicEvent)
        .options(joinedload(PublicEvent.organizer))
        .where(PublicEvent.id == event_id, PublicEvent.organizer_id == user_id)
    )
    if for_update:
        statement = statement.with_for_update(of=PublicEvent)
    result = await db.execute(statement)
    event = result.scalars().first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return event


async def _ensure_event_space(db: AsyncSession, event: PublicEvent, organizer_id: str) -> Space:
    if event.associated_space_id:
        space = await db.get(Space, event.associated_space_id)
        if space:
            return space
    space_slug = slugify(event.title)
    existing = await db.execute(select(Space).where(Space.slug == space_slug))
    if existing.scalars().first():
        space_slug = f"{space_slug}-{secrets.token_hex(2)}"

    space = Space(
        slug=space_slug,
        space_type="event",
        event_type="gathering",
        title=event.title,
        description=event.description or event.short_description,
        template="event",
        cover_color="#246A5A",
        created_by=organizer_id,
        starts_at=event.starts_at,
        ends_at=event.ends_at,
        is_public=True,
        enabled_capabilities=[
            "timeline", "chat", "gallery", "intelligence", "organize", "foodrun",
            "people", "event", "qa", "trivia", "games", "expo", "sponsors", "focus", "orchestra"
        ],
        status="active",
    )
    db.add(space)
    await db.flush()
    await seed_space_channels(db, space)

    organizer_membership = await db.execute(
        select(Membership).where(
            Membership.space_id == space.id,
            Membership.user_id == organizer_id,
        )
    )
    if not organizer_membership.scalars().first():
        db.add(
            Membership(
                space_id=space.id,
                user_id=organizer_id,
                role="host",
                role_tag="organizer",
            )
        )
    event.associated_space_id = space.id
    return space


def _registration_response(
    registration: EventRegistration, associated_space_id: Optional[str] = None
) -> EventRegistrationResponse:
    space_id = associated_space_id
    if not space_id and getattr(registration, "event", None):
        space_id = getattr(registration.event, "associated_space_id", None)
    return EventRegistrationResponse(
        id=registration.id,
        event_id=registration.event_id,
        status=registration.status,
        created_at=registration.created_at,
        updated_at=registration.updated_at,
        reviewed_at=registration.reviewed_at,
        cancelled_at=registration.cancelled_at,
        associated_space_id=space_id,
    )


async def _public_registration_event(db: AsyncSession, event_id: str) -> PublicEvent:
    result = await db.execute(
        select(PublicEvent)
        .options(joinedload(PublicEvent.organizer))
        .where(
            PublicEvent.id == event_id,
            PublicEvent.visibility == "public",
            PublicEvent.publication_status == "published",
        )
        .with_for_update(of=PublicEvent)
    )
    event = result.scalars().first()
    if event is None:
        raise HTTPException(status_code=404, detail="Event not found.")
    return event


def _require_open_registration(event: PublicEvent) -> None:
    if event.lifecycle_status == "cancelled":
        raise HTTPException(status_code=409, detail="This Event has been cancelled.")
    if event.lifecycle_status == "completed" or _aware_utc(event.starts_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Registration is closed because this Event has started or ended.")
    if event.registration_policy == "disabled":
        raise HTTPException(status_code=409, detail="Registration is closed for this Event.")


async def _mutation_replay(
    db: AsyncSession, user: User, mutation_id: str, fingerprint: str
) -> Optional[dict]:
    applied, response_payload = await check_idempotency(db, user.id, None, mutation_id, fingerprint)
    return response_payload if applied else None


async def _save_registration_mutation(
    db: AsyncSession,
    user: User,
    registration: EventRegistration,
    mutation_id: str,
    fingerprint: str,
    operation: str,
    associated_space_id: Optional[str] = None,
) -> EventRegistrationResponse:
    response = _registration_response(registration, associated_space_id=associated_space_id)
    await save_idempotency_receipt(
        db,
        user.id,
        None,
        mutation_id,
        fingerprint,
        response.model_dump(mode="json"),
        operation=operation,
    )
    await db.commit()
    await db.refresh(registration)
    return _registration_response(registration, associated_space_id=associated_space_id)


def _require_registration_account(user: User) -> None:
    if user.is_guest:
        raise HTTPException(status_code=403, detail="Create or sign in to a registered account to register for Events.")


async def _idempotent_response(
    db: AsyncSession, user: User, mutation_id: str, fingerprint: str
) -> Optional[dict]:
    applied, response_payload = await check_idempotency(db, user.id, None, mutation_id, fingerprint)
    return response_payload if applied else None


async def _save_event_mutation(
    db: AsyncSession,
    user: User,
    event: PublicEvent,
    mutation_id: str,
    fingerprint: str,
    operation: str,
) -> OrganizerEventResponse:
    response = organizer_response(event)
    await save_idempotency_receipt(
        db,
        user.id,
        None,
        mutation_id,
        fingerprint,
        response.model_dump(mode="json"),
        operation=operation,
    )
    await db.commit()
    await db.refresh(event)
    return response


@router.get("", response_model=PublicEventListResponse)
async def discover_events(
    q: Optional[str] = Query(default=None, max_length=120),
    city: Optional[str] = Query(default=None, max_length=120),
    category: Optional[str] = Query(default=None, max_length=80),
    starts_after: Optional[datetime] = None,
    starts_before: Optional[datetime] = None,
    timeframe: Literal["upcoming", "past", "all"] = "upcoming",
    limit: int = Query(default=20, ge=1, le=50),
    offset: int = Query(default=0, ge=0, le=10000),
    db: AsyncSession = Depends(get_db),
) -> PublicEventListResponse:
    public_filter = (
        PublicEvent.visibility == "public",
        PublicEvent.publication_status == "published",
    )
    filters = list(public_filter)
    now = datetime.now(timezone.utc)
    if (starts_after is not None and starts_after.tzinfo is None) or (
        starts_before is not None and starts_before.tzinfo is None
    ):
        raise HTTPException(status_code=422, detail="Date filters must include a time zone offset.")
    if timeframe == "upcoming":
        filters.extend((PublicEvent.ends_at >= now, PublicEvent.lifecycle_status != "cancelled"))
    elif timeframe == "past":
        filters.append(or_(PublicEvent.ends_at < now, PublicEvent.lifecycle_status.in_(["completed", "cancelled"])))
    if q and q.strip():
        pattern = f"%{q.strip()}%"
        filters.append(
            or_(
                PublicEvent.title.ilike(pattern),
                PublicEvent.short_description.ilike(pattern),
                PublicEvent.description.ilike(pattern),
                PublicEvent.category.ilike(pattern),
            )
        )
    if city and city.strip():
        filters.append(PublicEvent.city.ilike(f"%{city.strip()}%"))
    if category and category.strip():
        filters.append(func.lower(PublicEvent.category) == category.strip().lower())
    if starts_after is not None:
        filters.append(PublicEvent.starts_at >= starts_after)
    if starts_before is not None:
        filters.append(PublicEvent.starts_at <= starts_before)
    if starts_after and starts_before and starts_before <= starts_after:
        raise HTTPException(status_code=422, detail="starts_before must be later than starts_after.")

    total_result = await db.execute(select(func.count(PublicEvent.id)).where(*filters))
    total = int(total_result.scalar_one())
    order = PublicEvent.starts_at.desc() if timeframe == "past" else PublicEvent.starts_at.asc()
    result = await db.execute(
        select(PublicEvent)
        .options(joinedload(PublicEvent.organizer))
        .where(*filters)
        .order_by(order, PublicEvent.id.asc())
        .offset(offset)
        .limit(limit)
    )
    categories_result = await db.execute(
        select(PublicEvent.category)
        .where(*public_filter, PublicEvent.category.is_not(None), PublicEvent.category != "")
        .distinct()
        .order_by(func.lower(PublicEvent.category))
    )
    categories = [category_name for (category_name,) in categories_result.all() if category_name]
    return PublicEventListResponse(
        items=[public_response(event) for event in result.scalars().all()],
        categories=categories,
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/mine", response_model=OrganizerEventListResponse)
async def list_my_events(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventListResponse:
    _, user = current
    _require_registered_user(user)
    count = await db.execute(select(func.count(PublicEvent.id)).where(PublicEvent.organizer_id == user.id))
    result = await db.execute(
        select(PublicEvent)
        .options(joinedload(PublicEvent.organizer))
        .where(PublicEvent.organizer_id == user.id)
        .order_by(PublicEvent.updated_at.desc())
        .offset(offset)
        .limit(limit)
    )
    return OrganizerEventListResponse(
        items=[organizer_response(event) for event in result.scalars().all()],
        total=int(count.scalar_one()),
    )


@router.get("/mine/{event_id}", response_model=OrganizerEventResponse)
async def get_my_event(
    event_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    _, user = current
    _require_registered_user(user)
    return organizer_response(await _owned_event(db, event_id, user.id))


@router.get("/by-slug/{slug}", response_model=PublicEventResponse)
async def get_public_event(slug: str, db: AsyncSession = Depends(get_db)) -> PublicEventResponse:
    result = await db.execute(
        select(PublicEvent)
        .options(joinedload(PublicEvent.organizer))
        .where(
            PublicEvent.slug == slug,
            PublicEvent.visibility == "public",
            PublicEvent.publication_status == "published",
        )
    )
    event = result.scalars().first()
    if event is None:
        # Drafts and unpublished records do not reveal their existence by slug.
        raise HTTPException(status_code=404, detail="Event not found.")
    return public_response(event)


@router.post("", response_model=OrganizerEventResponse, status_code=status.HTTP_201_CREATED)
async def create_event(
    payload: CreatePublicEventRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    _, user = current
    _require_registered_user(user)
    fields = payload.model_dump()
    fingerprint = compute_request_fingerprint("POST:/events", fields)
    cached = await _idempotent_response(db, user, mutation_id, fingerprint)
    if cached is not None:
        return OrganizerEventResponse.model_validate(cached)
    await _validate_associated_space(db, user.id, payload.associated_space_id)
    fields.pop("associated_space_id", None)
    event = PublicEvent(
        **fields,
        slug=slugify(payload.title),
        organizer_id=user.id,
        associated_space_id=payload.associated_space_id,
        publication_status="draft",
        lifecycle_status="scheduled",
    )
    db.add(event)
    await db.flush()
    if not event.associated_space_id:
        await _ensure_event_space(db, event, user.id)
    event.organizer = user
    return await _save_event_mutation(db, user, event, mutation_id, fingerprint, "public_event.create")


@router.patch("/{event_id}", response_model=OrganizerEventResponse)
async def update_event(
    event_id: str,
    payload: UpdatePublicEventRequest,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    _, user = current
    _require_registered_user(user)
    fingerprint = compute_request_fingerprint(f"PATCH:/events/{event_id}", payload.model_dump(exclude_unset=True))
    cached = await _idempotent_response(db, user, mutation_id, fingerprint)
    if cached is not None:
        return OrganizerEventResponse.model_validate(cached)
    event = await _owned_event(db, event_id, user.id, for_update=True)
    cached = await _idempotent_response(db, user, mutation_id, fingerprint)
    if cached is not None:
        return OrganizerEventResponse.model_validate(cached)
    changes = payload.model_dump(exclude_unset=True)
    if "associated_space_id" in changes:
        await _validate_associated_space(db, user.id, changes["associated_space_id"])
    merged_start = changes.get("starts_at", _aware_utc(event.starts_at))
    merged_end = changes.get("ends_at", _aware_utc(event.ends_at))
    if merged_start.tzinfo is None or merged_end.tzinfo is None:
        raise HTTPException(status_code=422, detail="Event start and end times must include a time zone offset.")
    if _aware_utc(merged_end) <= _aware_utc(merged_start):
        raise HTTPException(status_code=422, detail="Event end time must be after its start time.")
    for key, value in changes.items():
        if key in {"title", "short_description", "description", "category", "time_zone", "venue_name", "address", "city", "region", "country"} and isinstance(value, str):
            value = value.strip() or None
        if key == "tags" and value is not None:
            value = [tag.strip() for tag in value]
        setattr(event, key, value)
    if event.associated_space_id:
        space = await db.get(Space, event.associated_space_id)
        if space:
            if "starts_at" in changes:
                space.starts_at = event.starts_at
            if "ends_at" in changes:
                space.ends_at = event.ends_at
            if "title" in changes:
                space.title = event.title
    event.updated_at = datetime.now(timezone.utc)
    return await _save_event_mutation(db, user, event, mutation_id, fingerprint, "public_event.update")


async def _change_state(
    event_id: str,
    action: Literal["publish", "unpublish", "cancel"],
    mutation_id: str,
    current: Tuple[DeviceSession, User],
    db: AsyncSession,
) -> OrganizerEventResponse:
    _, user = current
    _require_registered_user(user)
    fingerprint = compute_request_fingerprint(f"POST:/events/{event_id}/{action}")
    cached = await _idempotent_response(db, user, mutation_id, fingerprint)
    if cached is not None:
        return OrganizerEventResponse.model_validate(cached)
    event = await _owned_event(db, event_id, user.id, for_update=True)
    cached = await _idempotent_response(db, user, mutation_id, fingerprint)
    if cached is not None:
        return OrganizerEventResponse.model_validate(cached)
    was_cancelled = event.lifecycle_status == "cancelled"
    if action == "publish":
        if event.lifecycle_status == "cancelled":
            raise HTTPException(status_code=409, detail="A cancelled Event cannot be published.")
        event.publication_status = "published"
        if not event.associated_space_id:
            await _ensure_event_space(db, event, user.id)
    elif action == "unpublish":
        event.publication_status = "unpublished"
    else:
        event.lifecycle_status = "cancelled"
        if not was_cancelled:
            ticket_holders = await db.execute(
                select(Ticket.attendee_id)
                .where(Ticket.event_id == event_id, Ticket.status.in_(["issued", "used"]))
                .distinct()
            )
            for attendee_id in ticket_holders.scalars().all():
                db.add(
                    Notification(
                        user_id=attendee_id,
                        space_id=None,
                        actor_id=user.id,
                        type="event_cancelled",
                        title="An Event you have a ticket for was cancelled",
                        body=f"{event.title} has been cancelled. Your ticket remains in My Plans for reference.",
                        reference_id=event_id,
                    )
                )
    event.updated_at = datetime.now(timezone.utc)
    return await _save_event_mutation(db, user, event, mutation_id, fingerprint, f"public_event.{action}")


@router.post("/{event_id}/publish", response_model=OrganizerEventResponse)
async def publish_event(
    event_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    return await _change_state(event_id, "publish", mutation_id, current, db)


@router.post("/{event_id}/unpublish", response_model=OrganizerEventResponse)
async def unpublish_event(
    event_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    return await _change_state(event_id, "unpublish", mutation_id, current, db)


@router.post("/{event_id}/cancel", response_model=OrganizerEventResponse)
async def cancel_event(
    event_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerEventResponse:
    return await _change_state(event_id, "cancel", mutation_id, current, db)


@router.post("/{event_id}/registrations", response_model=EventRegistrationResponse, status_code=status.HTTP_201_CREATED)
async def register_for_event(
    event_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> EventRegistrationResponse:
    _, user = current
    _require_registration_account(user)
    fingerprint = compute_request_fingerprint(f"POST:/events/{event_id}/registrations")
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)

    event = await _public_registration_event(db, event_id)
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    _require_open_registration(event)
    existing = await db.execute(
        select(EventRegistration).where(
            EventRegistration.event_id == event_id,
            EventRegistration.user_id == user.id,
        )
    )
    if existing.scalars().first() is not None:
        raise HTTPException(status_code=409, detail="You already have a registration record for this Event.")

    if not event.associated_space_id:
        await _ensure_event_space(db, event, event.organizer_id)

    now = datetime.now(timezone.utc)
    reg_status = "pending" if event.registration_policy == "approval" else "registered"
    registration = EventRegistration(
        event_id=event_id,
        user_id=user.id,
        status=reg_status,
        created_at=now,
        updated_at=now,
    )
    db.add(registration)
    if reg_status == "registered" and event.associated_space_id:
        mem_check = await db.execute(
            select(Membership).where(
                Membership.space_id == event.associated_space_id,
                Membership.user_id == user.id,
            )
        )
        mem = mem_check.scalars().first()
        if mem:
            mem.removed_at = None
            if mem.role != "host":
                mem.role = "member"
            if not mem.role_tag or mem.role_tag == "visitor":
                mem.role_tag = "attendee"
        else:
            db.add(
                Membership(
                    space_id=event.associated_space_id,
                    user_id=user.id,
                    role="member",
                    role_tag="attendee",
                )
            )
    try:
        await db.flush()
        return await _save_registration_mutation(
            db,
            user,
            registration,
            mutation_id,
            fingerprint,
            "event_registration.create",
            associated_space_id=event.associated_space_id,
        )
    except IntegrityError as exc:
        await db.rollback()
        # The unique event/user constraint is the final guard against concurrent retries.
        duplicate = await db.execute(
            select(EventRegistration.id).where(
                EventRegistration.event_id == event_id,
                EventRegistration.user_id == user.id,
            )
        )
        if duplicate.scalar_one_or_none() is not None:
            raise HTTPException(status_code=409, detail="You already have a registration record for this Event.") from exc
        raise


@router.get("/{event_id}/registration", response_model=Optional[EventRegistrationResponse])
async def get_my_event_registration(
    event_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> Optional[EventRegistrationResponse]:
    _, user = current
    _require_registration_account(user)
    result = await db.execute(
        select(EventRegistration, PublicEvent.associated_space_id)
        .join(PublicEvent, PublicEvent.id == EventRegistration.event_id)
        .where(
            EventRegistration.event_id == event_id,
            EventRegistration.user_id == user.id,
        )
    )
    row = result.first()
    if not row:
        return None
    registration, space_id = row
    return _registration_response(registration, associated_space_id=space_id)


@router.post("/{event_id}/registration/cancel", response_model=EventRegistrationResponse)
async def cancel_my_event_registration(
    event_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> EventRegistrationResponse:
    _, user = current
    _require_registration_account(user)
    fingerprint = compute_request_fingerprint(f"POST:/events/{event_id}/registration/cancel")
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    result = await db.execute(
        select(EventRegistration)
        .join(PublicEvent, PublicEvent.id == EventRegistration.event_id)
        .options(joinedload(EventRegistration.event))
        .where(
            EventRegistration.event_id == event_id,
            EventRegistration.user_id == user.id,
        )
        .with_for_update(of=EventRegistration)
    )
    registration = result.scalars().first()
    if registration is None:
        raise HTTPException(status_code=404, detail="Registration not found.")
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    if registration.status not in {"pending", "registered"}:
        raise HTTPException(status_code=409, detail="This registration can no longer be cancelled.")
    if _aware_utc(registration.event.starts_at) <= datetime.now(timezone.utc):
        raise HTTPException(status_code=409, detail="Registration cancellation is closed because this Event has started.")
    now = datetime.now(timezone.utc)
    registration.status = "cancelled"
    registration.updated_at = now
    registration.cancelled_at = now
    registration.cancelled_by_id = user.id
    if registration.event and registration.event.associated_space_id:
        mem_check = await db.execute(
            select(Membership).where(
                Membership.space_id == registration.event.associated_space_id,
                Membership.user_id == user.id,
                Membership.removed_at.is_(None),
            )
        )
        mem = mem_check.scalars().first()
        if mem:
            mem.removed_at = now
    return await _save_registration_mutation(
        db,
        user,
        registration,
        mutation_id,
        fingerprint,
        "event_registration.cancel",
        associated_space_id=registration.event.associated_space_id if registration.event else None,
    )


@router.get("/my-registrations", response_model=MyRegistrationListResponse)
async def list_my_registrations(
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MyRegistrationListResponse:
    _, user = current
    _require_registration_account(user)
    filters = (EventRegistration.user_id == user.id,)
    count = await db.execute(select(func.count(EventRegistration.id)).where(*filters))
    result = await db.execute(
        select(EventRegistration)
        .join(PublicEvent, PublicEvent.id == EventRegistration.event_id)
        .options(joinedload(EventRegistration.event).joinedload(PublicEvent.organizer))
        .where(*filters)
        .order_by(PublicEvent.starts_at.asc(), EventRegistration.created_at.desc())
        .offset(offset)
        .limit(limit)
    )
    items = [
        MyRegistrationItem(
            registration=_registration_response(registration, registration.event.associated_space_id),
            event=public_response(registration.event),
        )
        for registration in result.scalars().all()
    ]
    return MyRegistrationListResponse(items=items, total=int(count.scalar_one()), limit=limit, offset=offset)


@router.get("/{event_id}/registrations", response_model=OrganizerRegistrationListResponse)
async def list_event_registrations(
    event_id: str,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=10000),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OrganizerRegistrationListResponse:
    _, user = current
    _require_registered_user(user)
    await _owned_event(db, event_id, user.id)
    count_result = await db.execute(
        select(func.count(EventRegistration.id)).where(EventRegistration.event_id == event_id)
    )
    grouped_result = await db.execute(
        select(EventRegistration.status, func.count(EventRegistration.id))
        .where(EventRegistration.event_id == event_id)
        .group_by(EventRegistration.status)
    )
    counts = {key: 0 for key in ("pending", "registered", "rejected", "cancelled")}
    counts.update({key: int(value) for key, value in grouped_result.all()})
    result = await db.execute(
        select(EventRegistration, User.display_name)
        .join(User, User.id == EventRegistration.user_id)
        .where(EventRegistration.event_id == event_id)
        .order_by(EventRegistration.created_at.desc(), EventRegistration.id.asc())
        .offset(offset)
        .limit(limit)
    )
    items = [
        OrganizerRegistrationItem(
            id=registration.id,
            attendee_name=display_name,
            status=registration.status,
            created_at=registration.created_at,
            updated_at=registration.updated_at,
            reviewed_at=registration.reviewed_at,
            cancelled_at=registration.cancelled_at,
        )
        for registration, display_name in result.all()
    ]
    return OrganizerRegistrationListResponse(
        items=items,
        total=int(count_result.scalar_one()),
        counts=RegistrationCounts(**counts),
        limit=limit,
        offset=offset,
    )


async def _organizer_registration_action(
    event_id: str,
    registration_id: str,
    action: Literal["approve", "reject", "cancel"],
    mutation_id: str,
    current: Tuple[DeviceSession, User],
    db: AsyncSession,
) -> EventRegistrationResponse:
    _, user = current
    _require_registered_user(user)
    fingerprint = compute_request_fingerprint(
        f"POST:/events/{event_id}/registrations/{registration_id}/{action}"
    )
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    event = await _owned_event(db, event_id, user.id, for_update=True)
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    result = await db.execute(
        select(EventRegistration)
        .where(EventRegistration.id == registration_id, EventRegistration.event_id == event_id)
        .with_for_update(of=EventRegistration)
    )
    registration = result.scalars().first()
    if registration is None:
        raise HTTPException(status_code=404, detail="Registration not found.")
    cached = await _mutation_replay(db, user, mutation_id, fingerprint)
    if cached is not None:
        return EventRegistrationResponse.model_validate(cached)
    now = datetime.now(timezone.utc)
    if action in {"approve", "reject"}:
        if registration.status != "pending":
            raise HTTPException(status_code=409, detail="Only pending registrations can be reviewed.")
        registration.status = "registered" if action == "approve" else "rejected"
        registration.reviewed_at = now
        registration.reviewed_by_id = user.id
        if action == "approve" and event.associated_space_id:
            mem_check = await db.execute(
                select(Membership).where(
                    Membership.space_id == event.associated_space_id,
                    Membership.user_id == registration.user_id,
                )
            )
            mem = mem_check.scalars().first()
            if mem:
                mem.removed_at = None
                if mem.role != "host":
                    mem.role = "member"
                if not mem.role_tag or mem.role_tag == "visitor":
                    mem.role_tag = "attendee"
            else:
                db.add(
                    Membership(
                        space_id=event.associated_space_id,
                        user_id=registration.user_id,
                        role="member",
                        role_tag="attendee",
                    )
                )
    else:
        if registration.status not in {"pending", "registered"}:
            raise HTTPException(status_code=409, detail="This registration can no longer be cancelled.")
        registration.status = "cancelled"
        registration.cancelled_at = now
        registration.cancelled_by_id = user.id
        if event.associated_space_id:
            mem_check = await db.execute(
                select(Membership).where(
                    Membership.space_id == event.associated_space_id,
                    Membership.user_id == registration.user_id,
                    Membership.removed_at.is_(None),
                )
            )
            mem = mem_check.scalars().first()
            if mem:
                mem.removed_at = now
    registration.updated_at = now
    return await _save_registration_mutation(
        db,
        user,
        registration,
        mutation_id,
        fingerprint,
        f"event_registration.{action}",
        associated_space_id=event.associated_space_id,
    )


@router.post("/{event_id}/registrations/{registration_id}/approve", response_model=EventRegistrationResponse)
async def approve_event_registration(
    event_id: str,
    registration_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> EventRegistrationResponse:
    return await _organizer_registration_action(event_id, registration_id, "approve", mutation_id, current, db)


@router.post("/{event_id}/registrations/{registration_id}/reject", response_model=EventRegistrationResponse)
async def reject_event_registration(
    event_id: str,
    registration_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> EventRegistrationResponse:
    return await _organizer_registration_action(event_id, registration_id, "reject", mutation_id, current, db)


@router.post("/{event_id}/registrations/{registration_id}/cancel", response_model=EventRegistrationResponse)
async def cancel_event_registration(
    event_id: str,
    registration_id: str,
    mutation_id: str = Header(..., alias="X-Client-Mutation-Id", min_length=1, max_length=64),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> EventRegistrationResponse:
    return await _organizer_registration_action(event_id, registration_id, "cancel", mutation_id, current, db)
