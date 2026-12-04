from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, Header, status
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_
from sqlalchemy.ext.asyncio import AsyncSession

from apps.api.src.auth.session import (
    get_current_user_and_session,
    get_session_and_user,
)
from apps.api.src.database import get_db
from apps.api.src.models.user import User, validate_username
from apps.api.src.models.follow import Follow
from apps.api.src.models.notification import Notification
from apps.api.src.models.privacy import UserBlock, UserMute
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.session import DeviceSession
from apps.api.src.schemas.auth import UserProfile
from apps.api.src.routers.auth import format_user_profile
from apps.api.src.services.idempotency import (
    compute_request_fingerprint,
    check_idempotency,
    save_idempotency_receipt,
)

router = APIRouter(prefix="/users", tags=["Users"])


class CheckUsernameResponse(BaseModel):
    available: bool
    valid: bool
    message: str


class UpdateProfileRequest(BaseModel):
    username: Optional[str] = None
    display_name: Optional[str] = Field(None, min_length=1, max_length=100)
    bio: Optional[str] = None
    skills: Optional[List[str]] = None
    interests: Optional[List[str]] = None
    links: Optional[List[str]] = None
    is_private: Optional[bool] = None
    avatar_asset_id: Optional[str] = None


class FollowResponse(BaseModel):
    following: bool
    status: str  # "accepted", "pending", "none"
    followers_count: int


class BlockResponse(BaseModel):
    blocked: bool
    target_user_id: str


class MuteResponse(BaseModel):
    muted: bool
    target_user_id: str


class FollowRequestActionResponse(BaseModel):
    status: str  # "accepted", "rejected"
    follower_id: str


class PendingFollowRequest(BaseModel):
    follower_id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    created_at: datetime


class PublicUserProfileResponse(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    bio: Optional[str] = None
    skills: List[str] = []
    interests: List[str] = []
    links: List[str] = []
    is_private: bool = False
    created_at: datetime
    followers_count: int = 0
    following_count: int = 0
    is_following: bool = False
    follow_status: Optional[str] = None
    is_blocked: bool = False
    is_muted: bool = False
    attended_events: List[Dict[str, Any]] = []


@router.get("/check-username", response_model=CheckUsernameResponse)
async def check_username(
    username: str = Query(..., min_length=1, max_length=50),
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> CheckUsernameResponse:
    clean = username.strip().lower().lstrip("@")
    valid, message = validate_username(clean)
    if not valid:
        return CheckUsernameResponse(available=False, valid=False, message=message)

    # Check database
    stmt = select(User).where(func.lower(User.username) == clean)
    result = await db.execute(stmt)
    existing_user = result.scalars().first()

    if existing_user:
        if session_user and session_user[1].id == existing_user.id:
            return CheckUsernameResponse(
                available=True,
                valid=True,
                message="This is your current username.",
            )
        return CheckUsernameResponse(
            available=False,
            valid=True,
            message=f"Username '@{clean}' is already taken.",
        )

    return CheckUsernameResponse(
        available=True,
        valid=True,
        message=f"Username '@{clean}' is available!",
    )


@router.patch("/me", response_model=UserProfile)
@router.patch("/profile", response_model=UserProfile)
async def update_profile(
    payload: UpdateProfileRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> UserProfile:
    _, user = current

    # Refresh user in current session
    stmt = select(User).where(User.id == user.id)
    res = await db.execute(stmt)
    db_user = res.scalars().first()
    if not db_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if payload.username is not None:
        clean = payload.username.strip().lower().lstrip("@")
        valid, msg = validate_username(clean)
        if not valid:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)

        # Check collision with other users
        dup_stmt = select(User).where(func.lower(User.username) == clean, User.id != db_user.id)
        dup_res = await db.execute(dup_stmt)
        if dup_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Username '@{clean}' is already taken. Please choose another.",
            )
        db_user.username = clean

    if payload.display_name is not None:
        db_user.display_name = payload.display_name.strip()
    if payload.bio is not None:
        db_user.bio = payload.bio.strip()
    if payload.skills is not None:
        db_user.skills = [s.strip() for s in payload.skills if isinstance(s, str) and s.strip()]
    if payload.interests is not None:
        db_user.interests = [i.strip() for i in payload.interests if isinstance(i, str) and i.strip()]
    if payload.links is not None:
        db_user.links = [l.strip() for l in payload.links if isinstance(l, str) and l.strip()]
    if payload.is_private is not None:
        db_user.is_private = payload.is_private
    if payload.avatar_asset_id is not None:
        db_user.avatar_asset_id = payload.avatar_asset_id

    db_user.updated_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(db_user)

    return format_user_profile(db_user)


@router.get("/follow-requests", response_model=List[PendingFollowRequest])
async def list_follow_requests(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[PendingFollowRequest]:
    _, current_user = current
    stmt = (
        select(Follow, User)
        .join(User, Follow.follower_id == User.id)
        .where(
            Follow.following_id == current_user.id,
            Follow.status == "pending",
        )
        .order_by(Follow.created_at.desc())
    )
    res = await db.execute(stmt)
    items = []
    for follow_row, follower_user in res.all():
        items.append(
            PendingFollowRequest(
                follower_id=follower_user.id,
                username=follower_user.username,
                display_name=follower_user.display_name,
                avatar_asset_id=follower_user.avatar_asset_id,
                created_at=follow_row.created_at,
            )
        )
    return items


@router.post("/follow-requests/{follower_id}/accept", response_model=FollowRequestActionResponse)
async def accept_follow_request(
    follower_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> FollowRequestActionResponse:
    _, current_user = current
    clean_follower = follower_id.strip().lower().lstrip("@")
    u_stmt = select(User.id).where(
        or_(
            User.id == follower_id,
            User.id == clean_follower,
            func.lower(User.username) == clean_follower,
        )
    )
    u_res = await db.execute(u_stmt)
    resolved_id = u_res.scalar() or follower_id

    stmt = select(Follow).where(
        Follow.follower_id == resolved_id,
        Follow.following_id == current_user.id,
        Follow.status == "pending",
    )
    res = await db.execute(stmt)
    follow = res.scalars().first()
    if not follow:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending follow request not found.",
        )

    follow.status = "accepted"
    db.add(
        Notification(
            user_id=resolved_id,
            actor_id=current_user.id,
            type="follow_accepted",
            title=f"{current_user.display_name} accepted your follow request",
            body=f"You are now following @{current_user.username or current_user.display_name}.",
            reference_id=current_user.id,
        )
    )
    await db.commit()
    return FollowRequestActionResponse(status="accepted", follower_id=resolved_id)


@router.post("/follow-requests/{follower_id}/reject", response_model=FollowRequestActionResponse)
async def reject_follow_request(
    follower_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> FollowRequestActionResponse:
    _, current_user = current
    clean_follower = follower_id.strip().lower().lstrip("@")
    u_stmt = select(User.id).where(
        or_(
            User.id == follower_id,
            User.id == clean_follower,
            func.lower(User.username) == clean_follower,
        )
    )
    u_res = await db.execute(u_stmt)
    resolved_id = u_res.scalar() or follower_id

    stmt = select(Follow).where(
        Follow.follower_id == resolved_id,
        Follow.following_id == current_user.id,
        Follow.status == "pending",
    )
    res = await db.execute(stmt)
    follow = res.scalars().first()
    if not follow:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pending follow request not found.",
        )

    await db.delete(follow)
    await db.commit()
    return FollowRequestActionResponse(status="rejected", follower_id=resolved_id)


@router.post("/{user_id}/block", response_model=BlockResponse)
async def toggle_block_user(
    user_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> BlockResponse:
    _, current_user = current
    clean_target = user_id.strip().lower().lstrip("@")

    # Find target user
    stmt = select(User).where(
        or_(
            User.id == user_id,
            User.id == clean_target,
            func.lower(User.username) == clean_target,
        )
    )
    res = await db.execute(stmt)
    target_user = res.scalars().first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot block yourself.",
        )

    # Check if already blocked
    b_stmt = select(UserBlock).where(
        UserBlock.blocker_id == current_user.id,
        UserBlock.blocked_id == target_user.id,
    )
    b_res = await db.execute(b_stmt)
    existing_block = b_res.scalars().first()

    if existing_block:
        await db.delete(existing_block)
        is_blocked = False
    else:
        new_block = UserBlock(
            blocker_id=current_user.id,
            blocked_id=target_user.id,
            created_at=datetime.now(timezone.utc),
        )
        db.add(new_block)
        is_blocked = True

        # When blocking, also remove any active or pending follow in either direction
        f_stmt = select(Follow).where(
            or_(
                (Follow.follower_id == current_user.id) & (Follow.following_id == target_user.id),
                (Follow.follower_id == target_user.id) & (Follow.following_id == current_user.id),
            )
        )
        f_res = await db.execute(f_stmt)
        for f in f_res.scalars().all():
            await db.delete(f)

    await db.commit()
    return BlockResponse(blocked=is_blocked, target_user_id=target_user.id)


@router.post("/{user_id}/mute", response_model=MuteResponse)
async def toggle_mute_user(
    user_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MuteResponse:
    _, current_user = current
    clean_target = user_id.strip().lower().lstrip("@")

    # Find target user
    stmt = select(User).where(
        or_(
            User.id == user_id,
            User.id == clean_target,
            func.lower(User.username) == clean_target,
        )
    )
    res = await db.execute(stmt)
    target_user = res.scalars().first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot mute yourself.",
        )

    # Check if already muted
    m_stmt = select(UserMute).where(
        UserMute.muter_id == current_user.id,
        UserMute.muted_id == target_user.id,
    )
    m_res = await db.execute(m_stmt)
    existing_mute = m_res.scalars().first()

    if existing_mute:
        await db.delete(existing_mute)
        is_muted = False
    else:
        new_mute = UserMute(
            muter_id=current_user.id,
            muted_id=target_user.id,
            created_at=datetime.now(timezone.utc),
        )
        db.add(new_mute)
        is_muted = True

    await db.commit()
    return MuteResponse(muted=is_muted, target_user_id=target_user.id)


@router.post("/{user_id}/follow", response_model=FollowResponse)
async def toggle_follow(
    user_id: str,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> FollowResponse:
    _, current_user = current
    clean_target = user_id.strip().lower().lstrip("@")

    # Find target user by ID or username
    stmt = select(User).where(
        or_(
            User.id == user_id,
            User.id == clean_target,
            func.lower(User.username) == clean_target,
        )
    )
    res = await db.execute(stmt)
    target_user = res.scalars().first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    if target_user.id == current_user.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot follow yourself.",
        )

    # Check if either user is blocked
    block_stmt = select(UserBlock).where(
        or_(
            (UserBlock.blocker_id == current_user.id) & (UserBlock.blocked_id == target_user.id),
            (UserBlock.blocker_id == target_user.id) & (UserBlock.blocked_id == current_user.id),
        )
    )
    block_res = await db.execute(block_stmt)
    if block_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cannot follow this user due to privacy settings or block.",
        )

    # Idempotency check: if mutation ID was provided, return previous result if already executed
    fingerprint = compute_request_fingerprint(f"/users/{target_user.id}/follow")
    if x_client_mutation_id:
        is_applied, cached = await check_idempotency(
            db,
            actor_id=current_user.id,
            space_id=None,
            client_mutation_id=x_client_mutation_id,
            fingerprint=fingerprint,
        )
        if is_applied and cached:
            return FollowResponse(**cached)

    # Check existing follow
    follow_stmt = select(Follow).where(
        Follow.follower_id == current_user.id,
        Follow.following_id == target_user.id,
    )
    follow_res = await db.execute(follow_stmt)
    existing_follow = follow_res.scalars().first()

    if existing_follow:
        # Unfollow
        await db.delete(existing_follow)
        is_following = False
        follow_status = "none"
    else:
        # Follow
        follow_status = "pending" if target_user.is_private else "accepted"
        new_follow = Follow(
            follower_id=current_user.id,
            following_id=target_user.id,
            status=follow_status,
            created_at=datetime.now(timezone.utc),
        )
        db.add(new_follow)
        is_following = (follow_status == "accepted")

        # Notify target user
        if follow_status == "accepted":
            db.add(
                Notification(
                    user_id=target_user.id,
                    actor_id=current_user.id,
                    type="follow",
                    title=f"{current_user.display_name} started following you",
                    body=f"@{current_user.username or current_user.display_name} is now following your updates.",
                    reference_id=current_user.id,
                )
            )
        else:
            db.add(
                Notification(
                    user_id=target_user.id,
                    actor_id=current_user.id,
                    type="follow_request",
                    title=f"{current_user.display_name} requested to follow you",
                    body=f"@{current_user.username or current_user.display_name} requested to follow your private profile.",
                    reference_id=current_user.id,
                )
            )

    await db.flush()

    # Recalculate followers count
    count_stmt = select(func.count(Follow.follower_id)).where(
        Follow.following_id == target_user.id,
        Follow.status == "accepted",
    )
    count_res = await db.execute(count_stmt)
    followers_count = count_res.scalar() or 0

    response_payload = FollowResponse(
        following=is_following,
        status=follow_status,
        followers_count=followers_count,
    )

    if x_client_mutation_id:
        await save_idempotency_receipt(
            db,
            actor_id=current_user.id,
            space_id=None,
            client_mutation_id=x_client_mutation_id,
            fingerprint=fingerprint,
            response_payload=response_payload.model_dump(),
            operation="follow_toggle",
        )

    await db.commit()

    return response_payload


@router.get("/{username}", response_model=PublicUserProfileResponse)
async def get_user_profile(
    username: str,
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> PublicUserProfileResponse:
    clean = username.strip().lower().lstrip("@")
    if not clean:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    # Find user by username or id
    stmt = select(User).where(
        or_(func.lower(User.username) == clean, User.id == username, User.id == clean)
    )
    res = await db.execute(stmt)
    target_user = res.scalars().first()
    if not target_user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    # Followers / Following counts
    followers_stmt = select(func.count(Follow.follower_id)).where(
        Follow.following_id == target_user.id,
        Follow.status == "accepted",
    )
    followers_res = await db.execute(followers_stmt)
    followers_count = followers_res.scalar() or 0

    following_stmt = select(func.count(Follow.following_id)).where(
        Follow.follower_id == target_user.id,
        Follow.status == "accepted",
    )
    following_res = await db.execute(following_stmt)
    following_count = following_res.scalar() or 0

    # Viewer relation
    is_following = False
    follow_status = None
    is_blocked = False
    is_muted = False
    viewer_id = session_user[1].id if session_user else None

    if viewer_id:
        if viewer_id == target_user.id:
            follow_status = "self"
        else:
            rel_stmt = select(Follow).where(
                Follow.follower_id == viewer_id,
                Follow.following_id == target_user.id,
            )
            rel_res = await db.execute(rel_stmt)
            rel = rel_res.scalars().first()
            if rel:
                follow_status = rel.status
                is_following = (rel.status == "accepted")

            # Check if viewer blocked target user
            b_stmt = select(UserBlock).where(
                UserBlock.blocker_id == viewer_id,
                UserBlock.blocked_id == target_user.id,
            )
            b_res = await db.execute(b_stmt)
            if b_res.scalars().first():
                is_blocked = True

            # Check if target user blocked viewer
            target_blk_stmt = select(UserBlock).where(
                UserBlock.blocker_id == target_user.id,
                UserBlock.blocked_id == viewer_id,
            )
            target_blk_res = await db.execute(target_blk_stmt)
            if target_blk_res.scalars().first():
                # Blocked users cannot view private profiles
                if target_user.is_private:
                    raise HTTPException(
                        status_code=status.HTTP_403_FORBIDDEN,
                        detail="Cannot view this private profile because you have been blocked by this user.",
                    )

            # Check if viewer muted target user
            m_stmt = select(UserMute).where(
                UserMute.muter_id == viewer_id,
                UserMute.muted_id == target_user.id,
            )
            m_res = await db.execute(m_stmt)
            if m_res.scalars().first():
                is_muted = True

    # Attended spaces/events
    attended_events: List[Dict[str, Any]] = []
    # If not private or viewer is authorized (self or follower) and neither has blocked the other
    can_view_events = (
        not is_blocked
        and (
            not target_user.is_private
            or viewer_id == target_user.id
            or is_following
        )
    )
    if can_view_events:
        spaces_stmt = (
            select(Space)
            .join(Membership, Membership.space_id == Space.id)
            .where(
                Membership.user_id == target_user.id,
                Membership.removed_at.is_(None),
                or_(
                    Space.is_public.is_(True),
                    Space.space_type == "event",
                    Membership.user_id == viewer_id,
                ),
            )
            .order_by(Space.created_at.desc())
            .limit(10)
        )
        spaces_res = await db.execute(spaces_stmt)
        for sp in spaces_res.scalars().all():
            attended_events.append({
                "id": sp.id,
                "title": sp.title,
                "slug": sp.slug,
                "template": sp.template,
                "space_type": getattr(sp, "space_type", "personal"),
                "cover_color": sp.cover_color,
                "starts_at": sp.starts_at.isoformat() if sp.starts_at else None,
            })

    return PublicUserProfileResponse(
        id=target_user.id,
        username=target_user.username,
        display_name=target_user.display_name,
        avatar_asset_id=target_user.avatar_asset_id,
        bio=target_user.bio,
        skills=target_user.skills or [],
        interests=target_user.interests or [],
        links=target_user.links or [],
        is_private=target_user.is_private,
        created_at=target_user.created_at,
        followers_count=followers_count,
        following_count=following_count,
        is_following=is_following,
        follow_status=follow_status,
        is_blocked=is_blocked,
        is_muted=is_muted,
        attended_events=attended_events,
    )
