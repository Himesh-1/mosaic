import re
import secrets
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Tuple
from fastapi import APIRouter, Depends, Header, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.permissions import get_active_membership, get_host_membership
from apps.api.src.auth.session import get_current_user_and_session, get_session_and_user
from apps.api.src.database import get_db
from apps.api.src.models.invite import Invite, generate_invite_token
from apps.api.src.models.membership import Membership
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.models.public_event import PublicEvent
from apps.api.src.models.event_registration import EventRegistration
from apps.api.src.models.artifact import Artifact
from apps.api.src.models.asset import Asset
from apps.api.src.models.activity import ActivityEvent
from apps.api.src.schemas.invite import CreateInviteRequest, InviteResponse, InviteListResponse, InvitePreviewResponse
from apps.api.src.schemas.membership import MemberListResponse, MemberProfile
from apps.api.src.schemas.space import (
    CreateSpaceRequest,
    ParticipantListResponse,
    ParticipantProfile,
    SpaceResponse,
    SpaceSummary,
    SpaceSummaryDetailResponse,
    SpaceExportResponse,
    UpdateSpaceRequest,
)
from apps.api.src.schemas.channel import (
    CreateTeamRequest,
    TeamMemberInfo,
    TeamSummaryResponse,
)
from apps.api.src.services.channels import seed_space_channels
from apps.api.src.services.activity import build_event_envelope, connection_manager, record_activity_event
from apps.api.src.services.storage import storage_service
from apps.api.src.services.conflict import make_version_conflict_error
from apps.api.src.services.idempotency import (
    check_idempotency,
    compute_request_fingerprint,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/spaces", tags=["Spaces"])


def slugify(title: str) -> str:
    cleaned = re.sub(r"[^\w\s-]", "", title.lower()).strip()
    slug_base = re.sub(r"[-\s]+", "-", cleaned)
    random_suffix = secrets.token_hex(2)
    return f"{slug_base[:40]}-{random_suffix}" if slug_base else f"space-{random_suffix}"


async def get_space_member_count(db: AsyncSession, space_id: str) -> int:
    count_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space_id,
        Membership.removed_at.is_(None),
    )
    count_res = await db.execute(count_stmt)
    return count_res.scalar() or 0


def compute_space_lifecycle(space: Space, now: Optional[datetime] = None) -> str:
    if getattr(space, "status", "active") in ("completed", "archived"):
        return "post_event"
    current = now or datetime.now(timezone.utc)
    if space.starts_at:
        starts = space.starts_at.replace(tzinfo=timezone.utc) if space.starts_at.tzinfo is None else space.starts_at.astimezone(timezone.utc)
        if current < starts:
            return "pre_event"
    if space.ends_at:
        ends = space.ends_at.replace(tzinfo=timezone.utc) if space.ends_at.tzinfo is None else space.ends_at.astimezone(timezone.utc)
        if current > ends:
            return "post_event"
        return "live_event"
    if space.space_type == "event" and not space.starts_at:
        return "pre_event"
    return "live_event"


def build_space_response(space: Space, role: str, member_count: int) -> SpaceResponse:
    return SpaceResponse(
        id=space.id,
        slug=space.slug,
        custom_slug=getattr(space, "custom_slug", None),
        entry_pin=getattr(space, "entry_pin", None),
        space_type=getattr(space, "space_type", "personal") or "personal",
        parent_space_id=getattr(space, "parent_space_id", None),
        is_public=getattr(space, "is_public", False) or False,
        enabled_capabilities=getattr(space, "enabled_capabilities", None) or ["timeline", "chat", "gallery", "organize", "bills"],
        event_type=getattr(space, "event_type", "gathering"),
        title=space.title,
        description=space.description,
        template=space.template,
        cover_asset_id=space.cover_asset_id,
        cover_color=space.cover_color,
        version=getattr(space, "version", 1),
        status=space.status,
        created_by=space.created_by,
        starts_at=space.starts_at,
        ends_at=space.ends_at,
        lifecycle_status=compute_space_lifecycle(space),
        sponsors=getattr(space, "sponsors", []) or [],
        created_at=space.created_at,
        completed_at=space.completed_at,
        current_role=role,
        member_count=member_count,
    )


CORE_SPACE_CAPABILITIES = ["timeline", "chat", "gallery", "organize", "people"]

TEMPLATE_DEFAULT_CAPABILITIES = {
    "wedding": CORE_SPACE_CAPABILITIES + ["wedding_suite", "guestbook", "event", "foodrun"],
    "hackathon": CORE_SPACE_CAPABILITIES + ["teams", "event", "focus", "expo", "qa"],
    "conference": CORE_SPACE_CAPABILITIES + ["event", "qa", "sponsors", "expo"],
    "event": CORE_SPACE_CAPABILITIES + ["event", "expo", "qa", "teams", "sponsors", "orchestra"],
    "trip": CORE_SPACE_CAPABILITIES + ["bills", "foodrun"],
    "team": CORE_SPACE_CAPABILITIES + ["focus"],
    "gathering": CORE_SPACE_CAPABILITIES + ["games", "trivia", "secretsanta", "foodrun", "bills"],
    "custom": CORE_SPACE_CAPABILITIES,
}


@router.post("", response_model=SpaceResponse, status_code=status.HTTP_201_CREATED)
async def create_space(
    payload: CreateSpaceRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    _, user = current
    slug = slugify(payload.title)
    custom_slug = payload.custom_slug.strip().lower() if payload.custom_slug and payload.custom_slug.strip() else None
    entry_pin = payload.entry_pin.strip().upper() if payload.entry_pin and payload.entry_pin.strip() else None

    # Check uniqueness of custom_slug if provided
    if custom_slug:
        existing_slug = await db.execute(select(Space).where(func.lower(Space.custom_slug) == custom_slug))
        if existing_slug.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"The vanity URL '{custom_slug}' is already taken. Please choose another.",
            )

    # Check uniqueness of entry_pin if provided
    if entry_pin:
        existing_pin = await db.execute(select(Space).where(func.upper(Space.entry_pin) == entry_pin))
        if existing_pin.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"The entry PIN '{entry_pin}' is already in use. Please choose another PIN.",
            )

    # Determine space_type and default capabilities if not explicitly provided
    if not payload.space_type or payload.space_type == "personal":
        resolved_type = (
            "team" if payload.template == "team"
            else ("event" if payload.template in ("event", "wedding", "hackathon", "conference")
            else "personal")
        )
    else:
        resolved_type = payload.space_type

    if payload.enabled_capabilities is not None:
        final_caps = list(dict.fromkeys(CORE_SPACE_CAPABILITIES + [c for c in payload.enabled_capabilities if c]))
    else:
        tmpl = payload.template or "gathering"
        final_caps = list(TEMPLATE_DEFAULT_CAPABILITIES.get(tmpl, TEMPLATE_DEFAULT_CAPABILITIES.get("gathering", CORE_SPACE_CAPABILITIES)))

    resolved_event_type = payload.event_type
    if not resolved_event_type or resolved_event_type == "gathering":
        if payload.template in ("wedding", "hackathon", "conference"):
            resolved_event_type = payload.template
        elif not resolved_event_type:
            resolved_event_type = "gathering"

    # 1. Create Space
    new_space = Space(
        slug=slug,
        custom_slug=custom_slug,
        entry_pin=entry_pin,
        space_type=resolved_type,
        parent_space_id=payload.parent_space_id,
        is_public=bool(payload.is_public),
        enabled_capabilities=final_caps,
        event_type=resolved_event_type,
        title=payload.title,
        description=payload.description,
        template=payload.template,
        cover_color=payload.cover_color or "#246A5A",
        created_by=user.id,
        starts_at=payload.starts_at,
        ends_at=payload.ends_at,
        sponsors=[s.model_dump() for s in payload.sponsors] if payload.sponsors else [],
        status="active",
    )
    db.add(new_space)
    await db.flush()

    # 2. Add Host Membership
    host_membership = Membership(
        space_id=new_space.id,
        user_id=user.id,
        role="host",
    )
    db.add(host_membership)

    # 3. Create Default Active Invite
    raw_token, token_hash = generate_invite_token()
    default_invite = Invite(
        space_id=new_space.id,
        token_hash=token_hash,
        mode="link",
        role_on_join="member",
    )
    db.add(default_invite)

    # 4. Record Initial Activity Event
    await record_activity_event(
        db,
        space_id=new_space.id,
        actor_id=user.id,
        event_type="space.created",
        payload={"title": new_space.title, "template": new_space.template},
    )

    # 5. Seed default channels
    await seed_space_channels(db, new_space)

    await db.commit()
    await db.refresh(new_space)

    return build_space_response(new_space, "host", 1)


@router.get("", response_model=List[SpaceSummary])
async def list_my_spaces(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[SpaceSummary]:
    _, user = current

    # Query active memberships for the user
    stmt = (
        select(Space, Membership.role)
        .join(Membership, Membership.space_id == Space.id)
        .where(
            Membership.user_id == user.id,
            Membership.removed_at.is_(None),
        )
        .order_by(Space.created_at.desc())
    )
    results = await db.execute(stmt)
    rows = results.all()

    summaries = []
    for space, role in rows:
        # Count members in space
        count_stmt = select(func.count(Membership.id)).where(
            Membership.space_id == space.id,
            Membership.removed_at.is_(None),
        )
        count_result = await db.execute(count_stmt)
        count = count_result.scalar_one()

        summaries.append(
            SpaceSummary(
                id=space.id,
                slug=space.slug,
                custom_slug=getattr(space, "custom_slug", None),
                entry_pin=getattr(space, "entry_pin", None),
                event_type=getattr(space, "event_type", "gathering"),
                title=space.title,
                template=space.template,
                cover_color=space.cover_color,
                status=space.status,
                starts_at=space.starts_at,
                ends_at=space.ends_at,
                created_at=space.created_at,
                current_role=role,
                member_count=count,
            )
        )
    return summaries


@router.get("/lookup/{code_or_slug}", response_model=InvitePreviewResponse)
async def lookup_space_by_code_or_slug(
    code_or_slug: str,
    db: AsyncSession = Depends(get_db),
) -> InvitePreviewResponse:
    query = code_or_slug.strip().lstrip("#").strip()
    if not query:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid event code or link.",
        )

    # 1. Search for space by entry_pin, custom_slug, slug, or ID
    stmt = (
        select(Space)
        .options(selectinload(Space.creator))
        .where(
            (func.upper(Space.entry_pin) == query.upper())
            | (func.lower(Space.custom_slug) == query.lower())
            | (func.lower(Space.slug) == query.lower())
            | (Space.id == query.lower())
            | (Space.id.startswith(query.lower()))
        )
    )
    result = await db.execute(stmt)
    space = result.scalars().first()
    if not space:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No event or Space found for '{code_or_slug}'. Please check your PIN or event link.",
        )

    if space.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This event has concluded and is read-only.",
        )

    # 2. Generate a valid invite token for this event lookup
    raw_token, token_hash = generate_invite_token()
    invite = Invite(
        space_id=space.id,
        token_hash=token_hash,
        mode="code" if space.entry_pin and space.entry_pin.upper() == query.upper() else "link",
        role_on_join="member",
    )
    db.add(invite)
    await db.commit()

    # 3. Count active members
    count_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space.id,
        Membership.removed_at.is_(None),
    )
    count_res = await db.execute(count_stmt)
    member_count = count_res.scalar() or 0

    return InvitePreviewResponse(
        space_id=space.id,
        space_title=space.title,
        space_template=space.template,
        cover_color=space.cover_color,
        description=space.description,
        host_display_name=space.creator.display_name if space.creator else "Organizer",
        starts_at=space.starts_at,
        ends_at=space.ends_at,
        member_count=member_count,
        is_valid=True,
        status_reason="active",
        custom_slug=space.custom_slug,
        entry_pin=space.entry_pin,
        event_type=getattr(space, "event_type", "gathering"),
        sponsors=getattr(space, "sponsors", []) or [],
        token=raw_token,
    )


@router.get("/{space_id}", response_model=SpaceResponse)
async def get_space(
    space_id: str,
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    stmt = select(Space).where(Space.id == space_id)
    result = await db.execute(stmt)
    space = result.scalars().first()

    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    user = session_user[1] if session_user else None
    membership = None
    if user:
        mem_stmt = select(Membership).where(
            Membership.space_id == space_id,
            Membership.user_id == user.id,
            Membership.removed_at.is_(None),
        )
        membership = (await db.execute(mem_stmt)).scalars().first()

    if not membership:
        if not space.is_public and space.space_type not in ("event", "community"):
            if not user:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this Space.")
        role = "visitor"
    else:
        role = membership.role

    # Get active member count
    count_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space.id,
        Membership.removed_at.is_(None),
    )
    count_res = await db.execute(count_stmt)
    count = count_res.scalar_one()

    return build_space_response(space, role, count)


@router.post("/{space_id}/join", response_model=SpaceResponse)
async def join_public_space(
    space_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    _, user = current
    if user.is_guest:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Register an account to join public Event communities.",
        )
    stmt = select(Space).where(Space.id == space_id)
    result = await db.execute(stmt)
    space = result.scalars().first()

    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
    if not space.is_public and space.space_type not in ("event", "community"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This Space is private and requires an invitation to join.",
        )
    if space.status in ("completed", "archived"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="This Space has concluded and cannot be joined.",
        )

    # If linked to a public event, verify event lifecycle & registration policy
    linked_event = (
        await db.execute(select(PublicEvent).where(PublicEvent.associated_space_id == space_id))
    ).scalars().first()
    if linked_event:
        if linked_event.lifecycle_status == "cancelled":
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This Event has been cancelled.",
            )
        # Check if the user was explicitly rejected by the organizer
        rejected_reg = (
            await db.execute(
                select(EventRegistration).where(
                    EventRegistration.event_id == linked_event.id,
                    EventRegistration.user_id == user.id,
                    EventRegistration.status == "rejected",
                )
            )
        ).scalars().first()
        if rejected_reg:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your registration request for this Event was rejected by the organizer.",
            )

    mem_stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
    )
    membership = (await db.execute(mem_stmt)).scalars().first()
    if membership:
        if membership.removed_at is not None:
            membership.removed_at = None
            if space.created_by == user.id:
                membership.role = "host"
                membership.role_tag = "organizer"
            else:
                if membership.role != "host":
                    membership.role = "member"
                if not membership.role_tag or membership.role_tag == "visitor":
                    membership.role_tag = "attendee"
    else:
        role = "host" if space.created_by == user.id else "member"
        role_tag = "organizer" if space.created_by == user.id else "attendee"
        membership = Membership(
            space_id=space_id,
            user_id=user.id,
            role=role,
            role_tag=role_tag,
        )
        db.add(membership)

    await record_activity_event(
        db,
        space_id=space_id,
        actor_id=user.id,
        event_type="membership.joined",
        payload={"role": membership.role, "display_name": user.display_name},
    )
    await db.commit()
    await db.refresh(space)

    count_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space.id,
        Membership.removed_at.is_(None),
    )
    count_res = await db.execute(count_stmt)
    count = count_res.scalar_one()

    return build_space_response(space, membership.role, count)


@router.patch("/{space_id}", response_model=SpaceResponse)
async def update_space(
    space_id: str,
    payload: UpdateSpaceRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    mutation_id = payload.client_mutation_id or x_client_mutation_id
    fingerprint = compute_request_fingerprint(f"/spaces/{space_id}", payload.model_dump())

    is_applied, prev_response = await check_idempotency(
        db, membership.user_id, space_id, mutation_id, fingerprint
    )
    if is_applied and prev_response:
        return SpaceResponse(**prev_response)

    stmt = select(Space).where(Space.id == space_id)
    result = await db.execute(stmt)
    space = result.scalars().first()

    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    current_ver = getattr(space, "version", 1)
    if payload.base_version is not None and payload.base_version != current_ver:
        if payload.title is not None and payload.title != space.title:
            raise make_version_conflict_error(
                "space",
                space.id,
                current_ver,
                payload.base_version,
                {"title": space.title, "description": space.description},
            )

    if payload.title is not None:
        space.title = payload.title
    if payload.description is not None:
        space.description = payload.description
    if payload.cover_color is not None:
        space.cover_color = payload.cover_color
    if payload.starts_at is not None:
        space.starts_at = payload.starts_at
    if payload.ends_at is not None:
        space.ends_at = payload.ends_at
    if payload.custom_slug is not None:
        new_slug = payload.custom_slug.strip().lower() if payload.custom_slug.strip() else None
        if new_slug and new_slug != space.custom_slug:
            existing_slug = await db.execute(
                select(Space.id).where(func.lower(Space.custom_slug) == new_slug, Space.id != space_id)
            )
            if existing_slug.scalar_one_or_none():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"The vanity URL '{new_slug}' is already taken. Please choose another.",
                )
        space.custom_slug = new_slug
    if payload.entry_pin is not None:
        new_pin = payload.entry_pin.strip().upper() if payload.entry_pin.strip() else None
        if new_pin and new_pin != space.entry_pin:
            existing_pin = await db.execute(
                select(Space.id).where(func.upper(Space.entry_pin) == new_pin, Space.id != space_id)
            )
            if existing_pin.scalar_one_or_none():
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"The entry PIN '{new_pin}' is already in use. Please choose another PIN.",
                )
        space.entry_pin = new_pin
    if payload.event_type is not None:
        space.event_type = payload.event_type
    if payload.space_type is not None:
        space.space_type = payload.space_type
    if payload.parent_space_id is not None:
        space.parent_space_id = payload.parent_space_id
    if payload.is_public is not None:
        space.is_public = payload.is_public
    if payload.enabled_capabilities is not None:
        space.enabled_capabilities = list(dict.fromkeys(CORE_SPACE_CAPABILITIES + [c for c in payload.enabled_capabilities if c]))
    if payload.sponsors is not None:
        space.sponsors = [s.model_dump() for s in payload.sponsors]

    space.version = current_ver + 1

    # Record Activity Event
    event = await record_activity_event(
        db,
        space_id=space.id,
        actor_id=membership.user_id,
        event_type="space.updated",
        payload={
            "title": space.title,
            "description": space.description,
            "version": space.version,
        },
    )

    count_stmt = select(func.count(Membership.id)).where(
        Membership.space_id == space.id,
        Membership.removed_at.is_(None),
    )
    count_res = await db.execute(count_stmt)
    count = count_res.scalar_one()

    response_obj = build_space_response(space, membership.role, count)

    await save_idempotency_receipt(
        db, membership.user_id, space_id, mutation_id, fingerprint, response_obj.model_dump(mode="json")
    )

    await db.commit()
    await db.refresh(space)

    # Post-commit realtime broadcast
    actor_user = await db.get(User, membership.user_id)
    if actor_user:
        await connection_manager.broadcast_to_space(space.id, build_event_envelope(event, actor_user))

    return response_obj


@router.get("/{space_id}/members", response_model=MemberListResponse)
async def list_members(
    space_id: str,
    skill: Optional[str] = Query(None, description="Filter members by skill"),
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> MemberListResponse:
    stmt = select(Space).where(Space.id == space_id)
    space = (await db.execute(stmt)).scalars().first()
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    user = session_user[1] if session_user else None
    if not space.is_public and space.space_type not in ("event", "community"):
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
        mem_check = await db.execute(
            select(Membership.id).where(
                Membership.space_id == space_id,
                Membership.user_id == user.id,
                Membership.removed_at.is_(None),
            )
        )
        if mem_check.scalar_one_or_none() is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this Space.")

    stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
        )
        .order_by(Membership.joined_at.asc())
    )
    result = await db.execute(stmt)
    memberships = result.scalars().all()

    active_user_ids = connection_manager.get_active_user_ids(space_id)

    profiles = []
    for m in memberships:
        if not m.user:
            continue
        skills = getattr(m.user, "skills", []) or []
        if skill and skill.strip():
            target_skill = skill.strip().lower()
            if not any(target_skill in str(s).lower() for s in skills):
                continue

        profiles.append(
            MemberProfile(
                user_id=m.user.id,
                username=m.user.username,
                display_name=m.user.display_name,
                avatar_asset_id=m.user.avatar_asset_id,
                role=m.role,
                role_tag=getattr(m, "role_tag", None),
                bio=m.user.bio,
                skills=skills,
                interests=getattr(m.user, "interests", []) or [],
                joined_at=m.joined_at,
                is_guest=m.user.is_guest,
                presence_status="online" if (m.user.id in active_user_ids or (user and m.user.id == user.id)) else "offline",
            )
        )

    return MemberListResponse(
        space_id=space_id,
        members=profiles,
        total_count=len(profiles),
    )


@router.get("/{space_id}/participants", response_model=ParticipantListResponse)
async def list_space_participants(
    space_id: str,
    skill: Optional[str] = Query(None, description="Filter participants by skill, e.g. React, Python"),
    q: Optional[str] = Query(None, description="Search participants by name, username, or skill"),
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> ParticipantListResponse:
    stmt = select(Space).where(Space.id == space_id)
    space = (await db.execute(stmt)).scalars().first()
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    user = session_user[1] if session_user else None
    if not space.is_public and space.space_type not in ("event", "community"):
        if not user:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Authentication required.")
        mem_check = await db.execute(
            select(Membership.id).where(
                Membership.space_id == space_id,
                Membership.user_id == user.id,
                Membership.removed_at.is_(None),
            )
        )
        if mem_check.scalar_one_or_none() is None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this Space.")

    mem_stmt = (
        select(Membership)
        .options(selectinload(Membership.user))
        .where(
            Membership.space_id == space_id,
            Membership.removed_at.is_(None),
        )
        .order_by(Membership.joined_at.asc())
    )
    result = await db.execute(mem_stmt)
    memberships = result.scalars().all()

    active_user_ids = connection_manager.get_active_user_ids(space_id)
    participants = []

    for m in memberships:
        u = m.user
        if not u:
            continue
        skills = getattr(u, "skills", []) or []
        interests = getattr(u, "interests", []) or []

        if skill and skill.strip():
            target_skill = skill.strip().lower()
            if not any(target_skill in str(s).lower() for s in skills):
                continue

        if q and q.strip():
            query_str = q.strip().lower()
            name_match = query_str in (u.display_name or "").lower()
            username_match = query_str in (u.username or "").lower()
            skill_match = any(query_str in str(s).lower() for s in skills)
            interest_match = any(query_str in str(i).lower() for i in interests)
            role_tag_match = query_str in (m.role_tag or "").lower()
            if not (name_match or username_match or skill_match or interest_match or role_tag_match):
                continue

        is_online = (u.id in active_user_ids) or (user and u.id == user.id)
        participants.append(
            ParticipantProfile(
                user_id=u.id,
                username=u.username,
                display_name=u.display_name,
                avatar_asset_id=u.avatar_asset_id,
                role=m.role,
                role_tag=m.role_tag,
                skills=skills,
                interests=interests,
                bio=u.bio,
                joined_at=m.joined_at,
                presence_status="online" if is_online else "offline",
            )
        )

    return ParticipantListResponse(
        space_id=space_id,
        participants=participants,
        total_count=len(participants),
    )


@router.delete("/{space_id}/members/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    space_id: str,
    user_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    if user_id == membership.user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Host cannot remove themselves from the Space.",
        )

    stmt = select(Membership).options(selectinload(Membership.user)).where(
        Membership.space_id == space_id,
        Membership.user_id == user_id,
        Membership.removed_at.is_(None),
    )
    result = await db.execute(stmt)
    target_membership = result.scalars().first()

    if not target_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this Space.")

    target_membership.removed_at = datetime.now(timezone.utc)

    # Record Activity Event
    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="membership.removed",
        payload={
            "removed_user_id": user_id,
            "removed_display_name": target_membership.user.display_name if target_membership.user else "",
        },
    )

    await db.commit()

    # 1. Sever WebSocket and signaling access immediately
    await connection_manager.evict_user_from_space(space_id, user_id)

    # 2. Broadcast event to remaining members
    actor_user = await db.get(User, membership.user_id)
    if actor_user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor_user))


class UpdateMemberRoleRequest(BaseModel):
    role: Optional[str] = Field(None, description="Membership role: host, curator, member, photographer")
    role_tag: Optional[str] = Field(None, max_length=50, description="Custom community role badge")


@router.patch("/{space_id}/members/{user_id}/role")
async def update_member_role(
    space_id: str,
    user_id: str,
    payload: UpdateMemberRoleRequest,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
):
    """
    Host-only endpoint to assign custom community roles and badges (e.g. Judge, Speaker, Mentor, Photographer).
    """
    stmt = select(Membership).options(selectinload(Membership.user)).where(
        Membership.space_id == space_id,
        Membership.user_id == user_id,
        Membership.removed_at.is_(None),
    )
    result = await db.execute(stmt)
    target_membership = result.scalars().first()
    if not target_membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Member not found in this Space.")

    if payload.role is not None:
        valid_roles = {"host", "curator", "member", "photographer"}
        clean_role = payload.role.strip().lower()
        if clean_role not in valid_roles:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid role. Must be one of {valid_roles}")
        target_membership.role = clean_role

    if payload.role_tag is not None:
        clean_tag = payload.role_tag.strip()
        target_membership.role_tag = clean_tag if clean_tag else None

    await db.commit()
    await db.refresh(target_membership)

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "membership.role_updated",
            "space_id": space_id,
            "user_id": user_id,
            "role": target_membership.role,
            "role_tag": target_membership.role_tag,
        },
    )

    return {
        "status": "updated",
        "user_id": user_id,
        "space_id": space_id,
        "role": target_membership.role,
        "role_tag": target_membership.role_tag,
    }


@router.get("/{space_id}/invites", response_model=InviteListResponse)
async def list_invites(
    space_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> InviteListResponse:
    """
    Host-only endpoint to inspect all invitations created for this Space.
    """
    stmt = select(Invite).where(Invite.space_id == space_id).order_by(Invite.created_at.desc())
    res = await db.execute(stmt)
    invites = res.scalars().all()

    invite_responses = [
        InviteResponse(
            id=inv.id,
            space_id=inv.space_id,
            token=None,  # Raw token is never returned after creation
            mode=inv.mode,
            role_on_join=inv.role_on_join,
            expires_at=inv.expires_at,
            max_uses=inv.max_uses,
            uses_count=inv.uses_count,
            revoked_at=inv.revoked_at,
            created_at=inv.created_at,
            is_valid=inv.is_valid,
        )
        for inv in invites
    ]
    return InviteListResponse(invites=invite_responses, total_count=len(invite_responses))


@router.delete("/{space_id}/invites/{invite_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_invite(
    space_id: str,
    invite_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Host-only endpoint to revoke an invitation immediately.
    """
    stmt = select(Invite).where(Invite.id == invite_id, Invite.space_id == space_id)
    res = await db.execute(stmt)
    invite = res.scalars().first()

    if not invite:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invite not found.")

    invite.revoked_at = datetime.now(timezone.utc)
    await db.commit()


@router.post("/{space_id}/invites", response_model=InviteResponse, status_code=status.HTTP_201_CREATED)
async def create_invite(
    space_id: str,
    payload: CreateInviteRequest = CreateInviteRequest(),
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> InviteResponse:
    space = await db.get(Space, space_id)
    if space and space.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="space_completed_read_only: This Space is completed and read-only.",
        )

    raw_token, token_hash = generate_invite_token()
    now = datetime.now(timezone.utc)

    expires_at = None
    if payload.expires_in_hours:
        expires_at = now + timedelta(hours=payload.expires_in_hours)

    invite = Invite(
        space_id=space_id,
        token_hash=token_hash,
        mode=payload.mode or "link",
        role_on_join=payload.role_on_join or "member",
        expires_at=expires_at,
        max_uses=payload.max_uses,
    )
    db.add(invite)
    await db.commit()
    await db.refresh(invite)

    return InviteResponse(
        id=invite.id,
        space_id=invite.space_id,
        token=raw_token,
        mode=invite.mode,
        role_on_join=invite.role_on_join,
        expires_at=invite.expires_at,
        max_uses=invite.max_uses,
        uses_count=invite.uses_count,
        revoked_at=invite.revoked_at,
        created_at=invite.created_at,
        is_valid=True,
    )


@router.post("/{space_id}/complete", response_model=SpaceResponse)
async def complete_space(
    space_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Space is already completed.")

    now = datetime.now(timezone.utc)
    space.status = "completed"
    space.completed_at = now

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="space.completed",
        payload={"completed_at": now.isoformat()},
    )

    await db.commit()
    await db.refresh(space)

    actor_user = await db.get(User, membership.user_id)
    if actor_user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor_user))

    mem_count = await get_space_member_count(db, space_id)
    return build_space_response(space, membership.role, mem_count)


@router.post("/{space_id}/reopen", response_model=SpaceResponse)
async def reopen_space(
    space_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> SpaceResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status == "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Space is already active.")

    space.status = "active"
    space.completed_at = None

    event = await record_activity_event(
        db,
        space_id=space_id,
        actor_id=membership.user_id,
        event_type="space.reopened",
        payload={},
    )

    await db.commit()
    await db.refresh(space)

    actor_user = await db.get(User, membership.user_id)
    if actor_user:
        await connection_manager.broadcast_to_space(space_id, build_event_envelope(event, actor_user))

    mem_count = await get_space_member_count(db, space_id)
    return build_space_response(space, membership.role, mem_count)


@router.delete("/{space_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_space(
    space_id: str,
    membership: Membership = Depends(get_host_membership),
    db: AsyncSession = Depends(get_db),
) -> None:
    """
    Host-only endpoint to delete a Space and initiate cascading cleanup.
    """
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # 1. Notify connected WebSocket clients of space deletion
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "space.deleted",
            "space_id": space_id,
            "message": "This Space has been deleted by the host.",
        },
    )

    # 2. Detach child team spaces safely (convert to independent personal spaces so work is preserved)
    child_teams_stmt = select(Space).where(Space.parent_space_id == space_id)
    child_teams_res = await db.execute(child_teams_stmt)
    child_teams = child_teams_res.scalars().all()
    for child in child_teams:
        child.parent_space_id = None
        if child.space_type == "team":
            child.space_type = "personal"
    await db.flush()

    # 3. Delete Space record (triggers cascade delete on memberships, invites, artifacts)
    await db.delete(space)
    await db.commit()


@router.get("/{space_id}/summary", response_model=SpaceSummaryDetailResponse)
async def get_space_summary(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> SpaceSummaryDetailResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # 1. Members count
    mem_count = await get_space_member_count(db, space_id)

    # 2. Artifacts count by type
    art_stmt = select(Artifact).where(Artifact.space_id == space_id)
    art_res = await db.execute(art_stmt)
    artifacts = art_res.scalars().all()

    msg_count = sum(1 for a in artifacts if a.type == "message")
    poll_count = sum(1 for a in artifacts if a.type == "poll")
    checklists = [a for a in artifacts if a.type == "checklist"]
    chk_count = len(checklists)
    decision_count = sum(1 for a in artifacts if a.type == "decision")

    completed_items = 0
    for chk in checklists:
        items = chk.content.get("items", [])
        completed_items += sum(1 for it in items if it.get("completed"))

    # 3. Assets count and size
    asset_stmt = select(Asset).where(Asset.space_id == space_id, Asset.status == "ready")
    asset_res = await db.execute(asset_stmt)
    assets = asset_res.scalars().all()
    asset_count = len(assets)
    total_asset_bytes = sum(a.size_bytes for a in assets)

    key_decisions = []
    for a in artifacts:
        if a.type == "decision":
            key_decisions.append({
                "id": a.id,
                "title": a.content.get("title", ""),
                "outcome": a.content.get("outcome", ""),
            })
        elif a.type == "poll" and a.content.get("closed", False):
            opts = a.content.get("options", [])
            winning = max(opts, key=lambda o: len(o.get("votes", [])), default=None)
            win_label = winning.get("label") if winning and winning.get("votes") else None
            key_decisions.append({
                "id": a.id,
                "title": a.content.get("question", "Poll"),
                "outcome": win_label or "Concluded",
            })

    key_tasks = []
    for chk in checklists:
        items = chk.content.get("items", [])
        for it in items:
            if it.get("completed") and len(key_tasks) < 8:
                key_tasks.append(it.get("text", "Task"))

    media_previews = []
    for a in assets[:6]:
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
            "name": a.original_name,
            "mime_type": a.mime_type,
            "thumbnail_url": thumbnail_url or download_url,
            "download_url": download_url,
        })

    duration_seconds = None
    if space.completed_at and space.created_at:
        completed_utc = (
            space.completed_at.replace(tzinfo=timezone.utc)
            if space.completed_at.tzinfo is None
            else space.completed_at.astimezone(timezone.utc)
        )
        created_utc = (
            space.created_at.replace(tzinfo=timezone.utc)
            if space.created_at.tzinfo is None
            else space.created_at.astimezone(timezone.utc)
        )
        duration_seconds = int((completed_utc - created_utc).total_seconds())

    return SpaceSummaryDetailResponse(
        space_id=space.id,
        title=space.title,
        template=space.template,
        status=space.status,
        cover_color=space.cover_color,
        member_count=mem_count,
        message_count=msg_count,
        asset_count=asset_count,
        total_asset_bytes=total_asset_bytes,
        poll_count=poll_count,
        checklist_count=chk_count,
        completed_checklist_items=completed_items,
        decision_count=decision_count,
        key_decisions=key_decisions,
        key_tasks=key_tasks,
        media_previews=media_previews,
        starts_at=space.starts_at,
        ends_at=space.ends_at,
        created_at=space.created_at,
        completed_at=space.completed_at,
        duration_seconds=duration_seconds,
    )


@router.get("/{space_id}/export", response_model=SpaceExportResponse)
async def export_space(
    space_id: str,
    membership: Membership = Depends(get_active_membership),
    db: AsyncSession = Depends(get_db),
) -> SpaceExportResponse:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    mem_count = await get_space_member_count(db, space_id)
    space_resp = build_space_response(space, membership.role, mem_count)

    # Fetch Members
    mem_stmt = select(Membership).options(selectinload(Membership.user)).where(
        Membership.space_id == space_id,
        Membership.removed_at.is_(None),
    )
    mem_res = await db.execute(mem_stmt)
    members_data = [
        {
            "user_id": m.user_id,
            "display_name": m.user.display_name if m.user else "",
            "role": m.role,
            "joined_at": m.joined_at.isoformat(),
        }
        for m in mem_res.scalars().all()
    ]

    # Fetch Ordered Activity Events
    ev_stmt = (
        select(ActivityEvent)
        .options(selectinload(ActivityEvent.actor))
        .where(ActivityEvent.space_id == space_id)
        .order_by(ActivityEvent.sequence.asc())
    )
    ev_res = await db.execute(ev_stmt)
    events_data = [
        {
            "sequence": e.sequence,
            "event_id": e.id,
            "type": e.type,
            "occurred_at": e.occurred_at.isoformat(),
            "actor": {"id": e.actor.id, "display_name": e.actor.display_name} if e.actor else None,
            "payload": e.payload,
        }
        for e in ev_res.scalars().all()
    ]

    # Fetch Artifacts
    art_stmt = select(Artifact).where(Artifact.space_id == space_id).order_by(Artifact.created_at.asc())
    art_res = await db.execute(art_stmt)
    all_artifacts = art_res.scalars().all()
    artifacts_data = [
        {
            "id": a.id,
            "type": a.type,
            "content": a.content,
            "created_by": a.created_by,
            "created_at": a.created_at.isoformat(),
        }
        for a in all_artifacts
    ]

    decisions_data = [
        {
            "id": a.id,
            "title": a.content.get("title", ""),
            "outcome": a.content.get("outcome", ""),
            "poll_id": a.content.get("poll_id"),
            "created_by": a.created_by,
            "created_at": a.created_at.isoformat(),
        }
        for a in all_artifacts if a.type == "decision"
    ]

    # Fetch Assets
    asset_stmt = select(Asset).where(Asset.space_id == space_id, Asset.status == "ready").order_by(Asset.created_at.asc())
    asset_res = await db.execute(asset_stmt)
    assets_data = [
        {
            "id": a.id,
            "original_name": a.original_name,
            "mime_type": a.mime_type,
            "size_bytes": a.size_bytes,
            "created_at": a.created_at.isoformat(),
        }
        for a in asset_res.scalars().all()
    ]

    return SpaceExportResponse(
        space=space_resp,
        members=members_data,
        activity_events=events_data,
        artifacts=artifacts_data,
        decisions=decisions_data,
        assets=assets_data,
        exported_at=datetime.now(timezone.utc),
    )


@router.post("/{space_id}/teams", response_model=TeamSummaryResponse, status_code=status.HTTP_201_CREATED)
async def create_team_in_space(
    space_id: str,
    payload: CreateTeamRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> TeamSummaryResponse:
    """
    Creates a private child Team Space:
    - Space(space_type='team', parent_space_id=parent_space.id, title=..., template='team')
    - Adds creator as role='host', invited teammates as role='member'
    - Seeds #team-chat channel
    """
    _, user = current
    parent_space = await db.get(Space, space_id)
    if not parent_space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Parent space not found.")

    if parent_space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Event space is completed and no new teams can be formed.",
        )

    if not payload.title or not payload.title.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Team title cannot be empty.")

    # Check caller has active membership in parent space
    mem_stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(mem_stmt)
    parent_mem = res.scalars().first()
    if not parent_mem:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Must be a member of the event space to form a team.")

    slug_base = re.sub(r"[^a-z0-9]+", "-", payload.title.lower()).strip("-")[:60] or "team"
    team_slug = f"team-{slug_base}-{secrets.token_hex(3)}"

    # 1. Create Team Space
    team_space = Space(
        slug=team_slug,
        space_type="team",
        parent_space_id=parent_space.id,
        title=payload.title.strip(),
        description=payload.description.strip() if payload.description else None,
        template="team",
        is_public=False,
        cover_color="#0F4C81",
        created_by=user.id,
        status="active",
        enabled_capabilities=["timeline", "chat", "gallery", "organize"],
    )
    db.add(team_space)
    await db.flush()

    # 2. Add creator as host
    creator_membership = Membership(
        space_id=team_space.id,
        user_id=user.id,
        role="host",
    )
    db.add(creator_membership)

    # 3. Add teammates if provided (must be members of parent event space)
    team_members = [
        TeamMemberInfo(
            user_id=user.id,
            role="host",
            display_name=user.display_name,
            username=user.username,
            avatar_asset_id=user.avatar_asset_id,
        )
    ]

    if payload.member_ids:
        for mid in payload.member_ids:
            if mid == user.id:
                continue
            teammate = await db.get(User, mid)
            if teammate:
                teammate_mem = Membership(
                    space_id=team_space.id,
                    user_id=teammate.id,
                    role="member",
                )
                db.add(teammate_mem)
                team_members.append(
                    TeamMemberInfo(
                        user_id=teammate.id,
                        role="member",
                        display_name=teammate.display_name,
                        username=teammate.username,
                        avatar_asset_id=teammate.avatar_asset_id,
                    )
                )
                # Ensure teammate also has active membership in parent event space
                tm_parent_mem = await db.scalar(
                    select(Membership.id).where(
                        Membership.space_id == space_id,
                        Membership.user_id == mid,
                        Membership.removed_at.is_(None),
                    )
                )
                if not tm_parent_mem:
                    parent_tm_mem = Membership(
                        space_id=space_id,
                        user_id=teammate.id,
                        role="member",
                    )
                    db.add(parent_tm_mem)

    # 4. Default active invite for team space
    raw_token, token_hash = generate_invite_token()
    team_invite = Invite(
        space_id=team_space.id,
        token_hash=token_hash,
        mode="link",
        role_on_join="member",
    )
    db.add(team_invite)

    # 5. Seed #team-chat channel
    await seed_space_channels(db, team_space)

    # 6. Record activity event in parent space
    await record_activity_event(
        db,
        space_id=parent_space.id,
        actor_id=user.id,
        event_type="team.created",
        payload={
            "team_space_id": team_space.id,
            "title": team_space.title,
            "creator_id": user.id,
            "member_count": len(team_members),
        },
    )

    await db.commit()
    await db.refresh(team_space)

    resp = TeamSummaryResponse(
        id=team_space.id,
        parent_space_id=parent_space.id,
        title=team_space.title,
        description=team_space.description,
        space_type="team",
        created_by=team_space.created_by,
        created_at=team_space.created_at,
        members=team_members,
    )

    # Broadcast team creation to parent event space
    await connection_manager.broadcast_to_space(
        parent_space.id,
        {
            "type": "team.created",
            "space_id": parent_space.id,
            "data": resp.model_dump(mode="json"),
        },
    )

    return resp


@router.get("/{space_id}/teams", response_model=List[TeamSummaryResponse])
async def list_teams_in_space(
    space_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[TeamSummaryResponse]:
    """List teams formed within an Event Space with team member profiles."""
    _, user = current
    parent_space = await db.get(Space, space_id)
    if not parent_space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    # Check caller has access / membership in parent space
    mem_stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(mem_stmt)
    parent_mem = res.scalars().first()
    if not parent_mem and not (parent_space.is_public or parent_space.space_type in ("event", "community")):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have access to this Space.")

    # Find child spaces with parent_space_id == space_id and space_type == 'team'
    stmt = (
        select(Space)
        .where(
            Space.parent_space_id == space_id,
            Space.space_type == "team",
            Space.status != "deleted",
        )
        .order_by(Space.created_at.desc())
    )
    res = await db.execute(stmt)
    team_spaces = res.scalars().all()

    summaries = []
    for ts in team_spaces:
        mem_stmt = (
            select(Membership)
            .options(selectinload(Membership.user))
            .where(Membership.space_id == ts.id, Membership.removed_at.is_(None))
        )
        mem_res = await db.execute(mem_stmt)
        memberships = mem_res.scalars().all()

        members = []
        for m in memberships:
            u = m.user
            if u:
                members.append(
                    TeamMemberInfo(
                        user_id=u.id,
                        role=m.role,
                        display_name=u.display_name,
                        username=u.username,
                        avatar_asset_id=u.avatar_asset_id,
                    )
                )

        summaries.append(
            TeamSummaryResponse(
                id=ts.id,
                parent_space_id=ts.parent_space_id,
                title=ts.title,
                description=ts.description,
                space_type=ts.space_type,
                created_by=ts.created_by,
                created_at=ts.created_at,
                members=members,
            )
        )

    return summaries


