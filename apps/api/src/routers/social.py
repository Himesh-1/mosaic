import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Dict, Any, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select, or_, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.conversation import ConversationParticipant
from apps.api.src.models.follow import Follow
from apps.api.src.models.membership import Membership
from apps.api.src.models.post import Post
from apps.api.src.models.privacy import UserBlock
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.social import (
    Highlight,
    HighlightItem,
    Story,
    StoryInteraction,
    UserStatusNote,
    generate_id,
    utc_now,
)
from apps.api.src.models.space import Space
from apps.api.src.models.user import User

logger = logging.getLogger("mosaic.social")

router = APIRouter(prefix="/social", tags=["Stories, Moments, Highlights & Notes"])


# --- Schemas ---

class SocialAuthorSummary(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None


class CreateStoryRequest(BaseModel):
    media_url: str = Field(..., min_length=1)
    mime_type: str = "image/jpeg"
    caption: Optional[str] = Field(None, max_length=280)
    visibility: str = "followers"  # public, followers, space
    story_kind: str = "story"  # story, instant
    space_id: Optional[str] = None
    is_archived: bool = True


class StoryItemResponse(BaseModel):
    id: str
    author_id: str
    author: SocialAuthorSummary
    space_id: Optional[str] = None
    space_title: Optional[str] = None
    visibility: str
    story_kind: str
    media_url: str
    mime_type: str
    caption: Optional[str] = None
    is_archived: bool
    likes_count: int = 0
    views_count: int = 0
    viewed_by_me: bool = False
    liked_by_me: bool = False
    expires_at: datetime
    created_at: datetime


class StoryGroupResponse(BaseModel):
    group_key: str  # user:{id} or space:{id}
    group_type: str  # user, space
    label: str
    subtitle: Optional[str] = None
    user: Optional[SocialAuthorSummary] = None
    space_id: Optional[str] = None
    has_unviewed: bool = False
    items: List[StoryItemResponse] = []


class CreateHighlightRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=80)
    space_id: Optional[str] = None
    cover_url: Optional[str] = None
    story_ids: List[str] = []
    media_items: List[Dict[str, Optional[str]]] = []  # [{media_url, caption, mime_type}]


class AddHighlightItemRequest(BaseModel):
    story_id: Optional[str] = None
    media_url: Optional[str] = None
    mime_type: str = "image/jpeg"
    caption: Optional[str] = Field(None, max_length=280)


class HighlightItemResponse(BaseModel):
    id: str
    highlight_id: str
    story_id: Optional[str] = None
    media_url: str
    mime_type: str
    caption: Optional[str] = None
    position: int
    created_at: datetime


class HighlightResponse(BaseModel):
    id: str
    owner_user_id: Optional[str] = None
    space_id: Optional[str] = None
    title: str
    cover_url: Optional[str] = None
    items: List[HighlightItemResponse] = []
    created_at: datetime


class CreateMomentsRecapRequest(BaseModel):
    story_ids: List[str] = Field(..., min_length=1, max_length=8)
    title: Optional[str] = Field(None, max_length=200)
    body: Optional[str] = None
    visibility: str = "followers"  # public, followers, space
    target_space_id: Optional[str] = None


class MomentsRecapResponse(BaseModel):
    post_id: str
    media_count: int
    created_at: datetime


class UpsertStatusNoteRequest(BaseModel):
    note_text: str = Field(..., min_length=1, max_length=80)
    emoji: Optional[str] = Field(None, max_length=16)


class StatusNoteResponse(BaseModel):
    user_id: str
    user: SocialAuthorSummary
    note_text: str
    emoji: Optional[str] = None
    expires_at: datetime
    updated_at: datetime


# --- Helpers ---

async def _get_blocked_user_ids(db: AsyncSession, current_user_id: str) -> set[str]:
    res = await db.execute(
        select(UserBlock).where(
            or_(
                UserBlock.blocker_id == current_user_id,
                UserBlock.blocked_id == current_user_id,
            )
        )
    )
    blocked: set[str] = set()
    for blk in res.scalars().all():
        blocked.add(blk.blocker_id if blk.blocked_id == current_user_id else blk.blocked_id)
    return blocked


async def _get_active_space_ids(db: AsyncSession, user_id: str) -> set[str]:
    res = await db.execute(
        select(Membership.space_id).where(
            Membership.user_id == user_id,
            Membership.removed_at.is_(None),
        )
    )
    return {row[0] for row in res.all()}


async def _get_accepted_following_ids(db: AsyncSession, user_id: str) -> set[str]:
    res = await db.execute(
        select(Follow.following_id).where(
            Follow.follower_id == user_id,
            Follow.status == "accepted",
        )
    )
    return {row[0] for row in res.all()}


async def _get_dm_contact_ids(db: AsyncSession, user_id: str) -> set[str]:
    my_convs = select(ConversationParticipant.conversation_id).where(
        ConversationParticipant.user_id == user_id
    )
    res = await db.execute(
        select(ConversationParticipant.user_id).where(
            ConversationParticipant.conversation_id.in_(my_convs),
            ConversationParticipant.user_id != user_id,
        )
    )
    return {row[0] for row in res.all()}


def _to_author_summary(user: User) -> SocialAuthorSummary:
    return SocialAuthorSummary(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        avatar_asset_id=user.avatar_asset_id,
    )


def _format_story_item(
    story: Story,
    viewed_ids: set[str],
    liked_ids: set[str],
) -> StoryItemResponse:
    return StoryItemResponse(
        id=story.id,
        author_id=story.author_id,
        author=_to_author_summary(story.author),
        space_id=story.space_id,
        space_title=story.space.title if story.space else None,
        visibility=story.visibility,
        story_kind=story.story_kind,
        media_url=story.media_url,
        mime_type=story.mime_type,
        caption=story.caption,
        is_archived=story.is_archived,
        likes_count=story.likes_count,
        views_count=story.views_count,
        viewed_by_me=story.id in viewed_ids,
        liked_by_me=story.id in liked_ids,
        expires_at=story.expires_at,
        created_at=story.created_at,
    )


async def _load_user_story_flags(
    db: AsyncSession, user_id: str, story_ids: List[str]
) -> tuple[set[str], set[str]]:
    if not story_ids:
        return set(), set()
    res = await db.execute(
        select(StoryInteraction.story_id, StoryInteraction.kind).where(
            StoryInteraction.user_id == user_id,
            StoryInteraction.story_id.in_(story_ids),
        )
    )
    viewed: set[str] = set()
    liked: set[str] = set()
    for sid, kind in res.all():
        if kind == "view":
            viewed.add(sid)
        elif kind == "like":
            liked.add(sid)
    return viewed, liked


# --- Stories & Moments Endpoints ---

@router.post("/stories", response_model=StoryItemResponse, status_code=status.HTTP_201_CREATED)
async def create_story(
    payload: CreateStoryRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> StoryItemResponse:
    """Publish a 24-hour Story or candid Moment Snap."""
    _, current_user = current
    visibility = payload.visibility if payload.visibility in ("public", "followers", "space") else "followers"
    story_kind = payload.story_kind if payload.story_kind in ("story", "instant") else "story"
    space_title: Optional[str] = None

    if payload.space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == payload.space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You must be an active member of this Space to share a Story there.",
            )
        space = await db.get(Space, payload.space_id)
        if not space:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
        if space.status in ("completed", "archived", "expired"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Completed or archived Spaces are read-only.",
            )
        space_title = space.title
        visibility = "space"

    now = utc_now()
    story = Story(
        id=generate_id(),
        author_id=current_user.id,
        space_id=payload.space_id,
        visibility=visibility,
        story_kind=story_kind,
        media_url=payload.media_url.strip(),
        mime_type=(payload.mime_type or "image/jpeg")[:80],
        caption=payload.caption.strip() if payload.caption and payload.caption.strip() else None,
        is_archived=payload.is_archived,
        likes_count=0,
        views_count=0,
        expires_at=now + timedelta(hours=24),
        created_at=now,
    )
    db.add(story)
    await db.commit()
    await db.refresh(story)

    return StoryItemResponse(
        id=story.id,
        author_id=story.author_id,
        author=_to_author_summary(current_user),
        space_id=story.space_id,
        space_title=space_title,
        visibility=story.visibility,
        story_kind=story.story_kind,
        media_url=story.media_url,
        mime_type=story.mime_type,
        caption=story.caption,
        is_archived=story.is_archived,
        likes_count=0,
        views_count=0,
        viewed_by_me=True,
        liked_by_me=False,
        expires_at=story.expires_at,
        created_at=story.created_at,
    )


@router.get("/stories", response_model=List[StoryGroupResponse])
async def list_stories(
    space_id: Optional[str] = Query(None),
    scope: str = Query("feed"),  # feed, contacts, self
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[StoryGroupResponse]:
    """List active 24h Stories grouped by user or Space."""
    _, current_user = current
    now = utc_now()
    blocked_ids = await _get_blocked_user_ids(db, current_user.id)

    base_stmt = (
        select(Story)
        .options(selectinload(Story.author), selectinload(Story.space))
        .where(Story.expires_at > now)
        .order_by(Story.created_at.asc())
    )

    if space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Space members can view Space Stories.",
            )
        base_stmt = base_stmt.where(Story.space_id == space_id)
    elif scope == "self":
        base_stmt = base_stmt.where(Story.author_id == current_user.id)
    elif scope == "contacts":
        contact_ids = await _get_dm_contact_ids(db, current_user.id)
        follow_ids = await _get_accepted_following_ids(db, current_user.id)
        visible_authors = (contact_ids | follow_ids | {current_user.id}) - blocked_ids
        base_stmt = base_stmt.where(
            Story.space_id.is_(None),
            Story.author_id.in_(visible_authors),
        )
    else:
        follow_ids = await _get_accepted_following_ids(db, current_user.id)
        space_ids = await _get_active_space_ids(db, current_user.id)
        conds = [Story.author_id == current_user.id]
        if follow_ids:
            conds.append(
                and_(
                    Story.space_id.is_(None),
                    Story.author_id.in_(follow_ids),
                    Story.visibility.in_(("public", "followers")),
                )
            )
        if space_ids:
            conds.append(Story.space_id.in_(space_ids))
        base_stmt = base_stmt.where(or_(*conds))

    res = await db.execute(base_stmt)
    stories = [s for s in res.scalars().all() if s.author_id not in blocked_ids]

    viewed_ids, liked_ids = await _load_user_story_flags(
        db, current_user.id, [s.id for s in stories]
    )

    groups_map: Dict[str, StoryGroupResponse] = {}
    for st in stories:
        item = _format_story_item(st, viewed_ids, liked_ids)
        if st.space_id and not space_id and scope == "feed":
            key = f"space:{st.space_id}"
            if key not in groups_map:
                groups_map[key] = StoryGroupResponse(
                    group_key=key,
                    group_type="space",
                    label=st.space.title if st.space else "Space Roll",
                    subtitle="Space 24h roll",
                    space_id=st.space_id,
                    has_unviewed=False,
                    items=[],
                )
            grp = groups_map[key]
        else:
            key = f"user:{st.author_id}"
            if key not in groups_map:
                groups_map[key] = StoryGroupResponse(
                    group_key=key,
                    group_type="user",
                    label="Your Story" if st.author_id == current_user.id else st.author.display_name,
                    subtitle=f"@{st.author.username}" if st.author.username else None,
                    user=_to_author_summary(st.author),
                    has_unviewed=False,
                    items=[],
                )
            grp = groups_map[key]

        grp.items.append(item)
        if not item.viewed_by_me and st.author_id != current_user.id:
            grp.has_unviewed = True

    groups = list(groups_map.values())
    # Sort: current user's personal group first, then unviewed, then viewed
    groups.sort(
        key=lambda g: (
            0 if g.group_key == f"user:{current_user.id}" else 1,
            0 if g.has_unviewed else 1,
            g.group_type,
        )
    )
    return groups


async def _get_accessible_story(
    db: AsyncSession, story_id: str, current_user: User
) -> Story:
    res = await db.execute(
        select(Story)
        .options(selectinload(Story.author), selectinload(Story.space))
        .where(Story.id == story_id)
    )
    story = res.scalars().first()
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    if story.author_id == current_user.id:
        return story

    blocked = await _get_blocked_user_ids(db, current_user.id)
    if story.author_id in blocked:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Unavailable.")

    if story.space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == story.space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
    elif story.visibility == "followers":
        follow_res = await db.execute(
            select(Follow).where(
                Follow.follower_id == current_user.id,
                Follow.following_id == story.author_id,
                Follow.status == "accepted",
            )
        )
        if not follow_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Followers only.")

    return story


@router.post("/stories/{story_id}/view")
async def mark_story_viewed(
    story_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, current_user = current
    story = await _get_accessible_story(db, story_id, current_user)

    existing = await db.execute(
        select(StoryInteraction).where(
            StoryInteraction.story_id == story.id,
            StoryInteraction.user_id == current_user.id,
            StoryInteraction.kind == "view",
        )
    )
    if not existing.scalars().first():
        db.add(
            StoryInteraction(
                story_id=story.id,
                user_id=current_user.id,
                kind="view",
                created_at=utc_now(),
            )
        )
        if story.author_id != current_user.id:
            story.views_count = (story.views_count or 0) + 1
        await db.commit()

    return {"story_id": story.id, "views_count": story.views_count}


@router.post("/stories/{story_id}/like")
async def toggle_story_like(
    story_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, current_user = current
    story = await _get_accessible_story(db, story_id, current_user)

    res = await db.execute(
        select(StoryInteraction).where(
            StoryInteraction.story_id == story.id,
            StoryInteraction.user_id == current_user.id,
            StoryInteraction.kind == "like",
        )
    )
    existing = res.scalars().first()
    if existing:
        await db.delete(existing)
        story.likes_count = max(0, (story.likes_count or 0) - 1)
        liked = False
    else:
        db.add(
            StoryInteraction(
                story_id=story.id,
                user_id=current_user.id,
                kind="like",
                created_at=utc_now(),
            )
        )
        story.likes_count = (story.likes_count or 0) + 1
        liked = True

    await db.commit()
    return {"story_id": story.id, "liked": liked, "likes_count": story.likes_count}


@router.delete("/stories/{story_id}", status_code=status.HTTP_200_OK)
async def delete_story(
    story_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, current_user = current
    story = await db.get(Story, story_id)
    if not story:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Story not found.")

    allowed = story.author_id == current_user.id
    if not allowed and story.space_id:
        host_res = await db.execute(
            select(Membership).where(
                Membership.space_id == story.space_id,
                Membership.user_id == current_user.id,
                Membership.role == "host",
                Membership.removed_at.is_(None),
            )
        )
        allowed = host_res.scalars().first() is not None

    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot delete this Story.")

    await db.delete(story)
    await db.commit()
    return {"deleted": True, "story_id": story_id}


# --- Moments Archive & Recap ---

@router.get("/moments/archive", response_model=List[StoryItemResponse])
async def get_my_moments_archive(
    space_id: Optional[str] = Query(None),
    limit: int = Query(48, ge=1, le=100),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[StoryItemResponse]:
    """Fetch archived candid Moments/Stories (even past 24h) for Recaps and Highlights."""
    _, current_user = current
    stmt = (
        select(Story)
        .options(selectinload(Story.author), selectinload(Story.space))
        .where(Story.is_archived.is_(True))
        .order_by(Story.created_at.desc())
        .limit(limit)
    )

    if space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of this Space.")
        stmt = stmt.where(Story.space_id == space_id)
    else:
        stmt = stmt.where(Story.author_id == current_user.id)

    res = await db.execute(stmt)
    stories = res.scalars().all()
    viewed_ids, liked_ids = await _load_user_story_flags(
        db, current_user.id, [s.id for s in stories]
    )
    return [_format_story_item(s, viewed_ids, liked_ids) for s in stories]


@router.post("/moments/recap", response_model=MomentsRecapResponse, status_code=status.HTTP_201_CREATED)
async def create_moments_recap_post(
    payload: CreateMomentsRecapRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MomentsRecapResponse:
    """Compile selected archived Moments/Instants into a shared recap post on the Feed."""
    _, current_user = current
    res = await db.execute(
        select(Story).where(
            Story.id.in_(payload.story_ids),
            Story.author_id == current_user.id,
        )
    )
    found = {s.id: s for s in res.scalars().all()}
    ordered_urls = [found[sid].media_url for sid in payload.story_ids if sid in found]
    if not ordered_urls:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Select at least one archived Moment you captured.",
        )

    vis = payload.visibility if payload.visibility in ("public", "followers", "space") else "followers"
    if payload.target_space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == payload.target_space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a Space member.")
        vis = "space"

    now = utc_now()
    post = Post(
        id=generate_id(),
        author_id=current_user.id,
        type="post",
        visibility=vis,
        target_space_id=payload.target_space_id,
        title=payload.title.strip() if payload.title and payload.title.strip() else "Moments Recap",
        body=payload.body.strip() if payload.body and payload.body.strip() else "Captured moments recap.",
        media_asset_ids=ordered_urls,
        created_at=now,
    )
    db.add(post)
    await db.commit()

    return MomentsRecapResponse(
        post_id=post.id,
        media_count=len(ordered_urls),
        created_at=now,
    )


# --- Permanent Highlights (User Profiles & Spaces) ---

def _format_highlight(h: Highlight) -> HighlightResponse:
    return HighlightResponse(
        id=h.id,
        owner_user_id=h.owner_user_id,
        space_id=h.space_id,
        title=h.title,
        cover_url=h.cover_url or (h.items[0].media_url if h.items else None),
        items=[
            HighlightItemResponse(
                id=it.id,
                highlight_id=it.highlight_id,
                story_id=it.story_id,
                media_url=it.media_url,
                mime_type=it.mime_type,
                caption=it.caption,
                position=it.position,
                created_at=it.created_at,
            )
            for it in h.items
        ],
        created_at=h.created_at,
    )


@router.get("/highlights", response_model=List[HighlightResponse])
async def list_highlights(
    user_id: Optional[str] = Query(None),
    space_id: Optional[str] = Query(None),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[HighlightResponse]:
    """Fetch permanent Highlight collections for a Space or User profile."""
    _, current_user = current

    stmt = (
        select(Highlight)
        .options(selectinload(Highlight.items))
        .order_by(Highlight.created_at.desc())
    )

    if space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of this Space.")
        stmt = stmt.where(Highlight.space_id == space_id)
    else:
        target_uid = user_id or current_user.id
        if target_uid != current_user.id:
            blocked = await _get_blocked_user_ids(db, current_user.id)
            if target_uid in blocked:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Profile unavailable.")
            target_user = await db.get(User, target_uid)
            if not target_user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
            if target_user.is_private:
                f_res = await db.execute(
                    select(Follow).where(
                        Follow.follower_id == current_user.id,
                        Follow.following_id == target_uid,
                        Follow.status == "accepted",
                    )
                )
                if not f_res.scalars().first():
                    return []
        stmt = stmt.where(Highlight.owner_user_id == target_uid, Highlight.space_id.is_(None))

    res = await db.execute(stmt)
    return [_format_highlight(h) for h in res.scalars().all()]


@router.post("/highlights", response_model=HighlightResponse, status_code=status.HTTP_201_CREATED)
async def create_highlight(
    payload: CreateHighlightRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> HighlightResponse:
    """Create a permanent Highlight album on a Space or User profile."""
    _, current_user = current
    owner_user_id: Optional[str] = current_user.id
    space_id: Optional[str] = None

    if payload.space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == payload.space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of this Space.")
        space = await db.get(Space, payload.space_id)
        if not space:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")
        if space.status in ("completed", "archived", "expired"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Space is read-only.")
        space_id = space.id

    now = utc_now()
    highlight = Highlight(
        id=generate_id(),
        owner_user_id=owner_user_id,
        space_id=space_id,
        title=payload.title.strip(),
        cover_url=payload.cover_url,
        created_at=now,
    )
    db.add(highlight)
    await db.flush()

    pos = 0
    if payload.story_ids:
        st_res = await db.execute(select(Story).where(Story.id.in_(payload.story_ids)))
        st_map = {s.id: s for s in st_res.scalars().all()}
        for sid in payload.story_ids:
            st = st_map.get(sid)
            if not st:
                continue
            if st.space_id and st.space_id != space_id and st.author_id != current_user.id:
                continue
            if not st.space_id and st.author_id != current_user.id:
                continue
            db.add(
                HighlightItem(
                    id=generate_id(),
                    highlight_id=highlight.id,
                    story_id=st.id,
                    media_url=st.media_url,
                    mime_type=st.mime_type,
                    caption=st.caption,
                    position=pos,
                    created_at=now,
                )
            )
            if not highlight.cover_url:
                highlight.cover_url = st.media_url
            pos += 1

    for raw_item in payload.media_items:
        m_url = (raw_item.get("media_url") or "").strip()
        if not m_url:
            continue
        db.add(
            HighlightItem(
                id=generate_id(),
                highlight_id=highlight.id,
                story_id=None,
                media_url=m_url,
                mime_type=(raw_item.get("mime_type") or "image/jpeg")[:80],
                caption=(raw_item.get("caption") or "").strip()[:280] or None,
                position=pos,
                created_at=now,
            )
        )
        if not highlight.cover_url:
            highlight.cover_url = m_url
        pos += 1

    await db.commit()
    res = await db.execute(
        select(Highlight).options(selectinload(Highlight.items)).where(Highlight.id == highlight.id)
    )
    return _format_highlight(res.scalars().one())


@router.post("/highlights/{highlight_id}/items", response_model=HighlightResponse)
async def add_highlight_item(
    highlight_id: str,
    payload: AddHighlightItemRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> HighlightResponse:
    _, current_user = current
    res = await db.execute(
        select(Highlight).options(selectinload(Highlight.items)).where(Highlight.id == highlight_id)
    )
    highlight = res.scalars().first()
    if not highlight:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Highlight not found.")

    if highlight.space_id:
        mem_res = await db.execute(
            select(Membership).where(
                Membership.space_id == highlight.space_id,
                Membership.user_id == current_user.id,
                Membership.removed_at.is_(None),
            )
        )
        if not mem_res.scalars().first():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")
        space = await db.get(Space, highlight.space_id)
        if space and space.status in ("completed", "archived", "expired"):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Space is read-only.")
    elif highlight.owner_user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    media_url = (payload.media_url or "").strip()
    caption = payload.caption.strip() if payload.caption and payload.caption.strip() else None
    mime_type = payload.mime_type or "image/jpeg"
    story_id = payload.story_id

    if story_id and not media_url:
        st = await _get_accessible_story(db, story_id, current_user)
        media_url = st.media_url
        mime_type = st.mime_type
        caption = caption or st.caption

    if not media_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Media URL or story_id required.")

    next_pos = len(highlight.items)
    db.add(
        HighlightItem(
            id=generate_id(),
            highlight_id=highlight.id,
            story_id=story_id,
            media_url=media_url,
            mime_type=mime_type[:80],
            caption=caption,
            position=next_pos,
            created_at=utc_now(),
        )
    )
    if not highlight.cover_url:
        highlight.cover_url = media_url

    await db.commit()
    res2 = await db.execute(
        select(Highlight).options(selectinload(Highlight.items)).where(Highlight.id == highlight.id)
    )
    return _format_highlight(res2.scalars().one())


@router.delete("/highlights/{highlight_id}", status_code=status.HTTP_200_OK)
async def delete_highlight(
    highlight_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, current_user = current
    highlight = await db.get(Highlight, highlight_id)
    if not highlight:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Highlight not found.")

    allowed = highlight.owner_user_id == current_user.id
    if not allowed and highlight.space_id:
        host_res = await db.execute(
            select(Membership).where(
                Membership.space_id == highlight.space_id,
                Membership.user_id == current_user.id,
                Membership.role == "host",
                Membership.removed_at.is_(None),
            )
        )
        allowed = host_res.scalars().first() is not None

    if not allowed:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Forbidden.")

    await db.delete(highlight)
    await db.commit()
    return {"deleted": True, "highlight_id": highlight_id}


# --- Status Notes (24h Mood / Thought Bubbles) ---

@router.get("/notes", response_model=List[StatusNoteResponse])
async def list_active_notes(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[StatusNoteResponse]:
    """List active 24h Notes from self, DM contacts, and followed friends."""
    _, current_user = current
    now = utc_now()
    blocked = await _get_blocked_user_ids(db, current_user.id)
    contacts = await _get_dm_contact_ids(db, current_user.id)
    following = await _get_accepted_following_ids(db, current_user.id)
    visible_users = (contacts | following | {current_user.id}) - blocked

    res = await db.execute(
        select(UserStatusNote)
        .options(selectinload(UserStatusNote.user))
        .where(
            UserStatusNote.expires_at > now,
            UserStatusNote.user_id.in_(visible_users),
        )
        .order_by(desc(UserStatusNote.updated_at))
    )
    notes = res.scalars().all()
    # pyrefly: ignore[missing-attribute]
    notes.sort(key=lambda n: (0 if n.user_id == current_user.id else 1,))

    return [
        StatusNoteResponse(
            user_id=n.user_id,
            user=_to_author_summary(n.user),
            note_text=n.note_text,
            emoji=n.emoji,
            expires_at=n.expires_at,
            updated_at=n.updated_at,
        )
        for n in notes
    ]


@router.put("/notes/me", response_model=StatusNoteResponse)
async def upsert_my_note(
    payload: UpsertStatusNoteRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> StatusNoteResponse:
    """Create or update your 24h status Note."""
    _, current_user = current
    now = utc_now()
    expires = now + timedelta(hours=24)

    note = await db.get(UserStatusNote, current_user.id)
    if note:
        note.note_text = payload.note_text.strip()
        note.emoji = payload.emoji.strip() if payload.emoji and payload.emoji.strip() else None
        note.expires_at = expires
        note.updated_at = now
    else:
        note = UserStatusNote(
            user_id=current_user.id,
            note_text=payload.note_text.strip(),
            emoji=payload.emoji.strip() if payload.emoji and payload.emoji.strip() else None,
            expires_at=expires,
            updated_at=now,
        )
        db.add(note)

    await db.commit()
    return StatusNoteResponse(
        user_id=current_user.id,
        user=_to_author_summary(current_user),
        note_text=note.note_text,
        emoji=note.emoji,
        expires_at=note.expires_at,
        updated_at=note.updated_at,
    )


@router.delete("/notes/me", status_code=status.HTTP_200_OK)
async def clear_my_note(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, current_user = current
    note = await db.get(UserStatusNote, current_user.id)
    if note:
        await db.delete(note)
        await db.commit()
    return {"cleared": True}
