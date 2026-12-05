import difflib
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Tuple
from fastapi import APIRouter, Depends, Query, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_, and_, cast, String
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import get_session_and_user
from apps.api.src.database import get_db
from apps.api.src.models.follow import Follow
from apps.api.src.models.public_event import PublicEvent
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.space import Space
from apps.api.src.models.membership import Membership
from apps.api.src.models.user import User
from apps.api.src.models.post import Post

router = APIRouter(prefix="/discover", tags=["Unified Discover & Search"])


def _fuzzy_token_match(target_text: Optional[str], query: str, threshold: float = 0.72) -> bool:
    if not target_text or not query:
        return False
    target_clean = target_text.lower()
    query_clean = query.lower()
    if query_clean in target_clean:
        return True
    words = target_clean.replace("-", " ").replace("_", " ").split()
    for w in words:
        if len(w) >= 3 and difflib.SequenceMatcher(None, query_clean, w).ratio() >= threshold:
            return True
    return False


def _compute_relevance(title_or_name: str, body_or_desc: Optional[str], query: str) -> int:
    score = 0
    q = query.lower()
    t = (title_or_name or "").lower()
    b = (body_or_desc or "").lower()

    if t == q:
        score += 100
    elif t.startswith(q):
        score += 80
    elif q in t:
        score += 60
    elif _fuzzy_token_match(t, q):
        score += 40

    if q in b:
        score += 20
    elif _fuzzy_token_match(b, q):
        score += 10

    return score


class DiscoveredEvent(BaseModel):
    id: str
    slug: str
    title: str
    short_description: Optional[str] = None
    category: Optional[str] = None
    tags: List[str] = []
    banner_url: Optional[str] = None
    starts_at: datetime
    ends_at: datetime
    time_zone: str
    venue_name: Optional[str] = None
    city: Optional[str] = None
    associated_space_id: Optional[str] = None
    registration_policy: Optional[str] = None


class DiscoveredCommunity(BaseModel):
    id: str
    slug: str
    custom_slug: Optional[str] = None
    title: str
    description: Optional[str] = None
    event_type: str
    cover_color: Optional[str] = None
    cover_asset_id: Optional[str] = None
    member_count: int = 0
    created_at: datetime


class DiscoveredPerson(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    bio: Optional[str] = None
    skills: List[str] = []
    interests: List[str] = []
    is_private: bool = False
    is_following: bool = False
    follow_status: Optional[str] = None


class DiscoveredPostAuthor(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None


class DiscoveredContent(BaseModel):
    id: str
    author: DiscoveredPostAuthor
    type: str
    visibility: str
    title: Optional[str] = None
    body: Optional[str] = None
    media_asset_ids: List[Any] = []
    video_asset_id: Optional[str] = None
    thumbnail_asset_id: Optional[str] = None
    likes_count: int = 0
    upvotes_count: int = 0
    comments_count: int = 0
    created_at: datetime


class UnifiedSearchResponse(BaseModel):
    query: Optional[str] = None
    category: Optional[str] = None
    type: str = "all"
    events: List[DiscoveredEvent] = []
    communities: List[DiscoveredCommunity] = []
    people: List[DiscoveredPerson] = []
    content: List[DiscoveredContent] = []
    total_matches: int = 0


@router.get("/search", response_model=UnifiedSearchResponse)
async def search_discover(
    q: Optional[str] = Query(None, description="Search term"),
    category: Optional[str] = Query(None, description="Category filter (e.g. hackathons, tech, music, ai)"),
    search_type: str = Query("all", alias="type", description="Result type: events, communities, people, content, all"),
    city: Optional[str] = Query(None, description="Filter by city/location"),
    starts_after: Optional[datetime] = Query(None, description="Events starting after date"),
    starts_before: Optional[datetime] = Query(None, description="Events starting before date"),
    limit: int = Query(20, ge=1, le=50, description="Max results per category"),
    db: AsyncSession = Depends(get_db),
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
) -> UnifiedSearchResponse:
    """
    Unified search across Public Events, Communities, People, and Public Content.
    """
    viewer_id = session_user[1].id if session_user else None
    search_type_clean = search_type.lower().strip()
    if search_type_clean not in {"all", "events", "communities", "people", "content"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail={"code": "invalid_type", "message": "type must be one of: events, communities, people, content, all"},
        )

    clean_q = q.strip() if q else None
    clean_cat = category.strip().lower() if category else None
    clean_city = city.strip() if city else None
    q_tokens = [tok.lower() for tok in clean_q.split() if len(tok) >= 2] if clean_q else []

    # Map friendly category names to keywords if applicable
    category_keywords = [clean_cat] if clean_cat else []
    if clean_cat:
        if "hackathon" in clean_cat:
            category_keywords.extend(["hackathon", "hackathons", "builder", "coding"])
        elif "fest" in clean_cat or "show" in clean_cat:
            category_keywords.extend(["fest", "show", "concert", "performance", "party"])
        elif "tech" in clean_cat:
            category_keywords.extend(["tech", "software", "ai", "hardware", "engineering"])

    discovered_events: List[DiscoveredEvent] = []
    discovered_communities: List[DiscoveredCommunity] = []
    discovered_people: List[DiscoveredPerson] = []
    discovered_content: List[DiscoveredContent] = []

    # 1. Search Public Events (title, description, tags, city/location, category)
    if search_type_clean in {"all", "events"}:
        stmt_ev = select(PublicEvent).where(
            PublicEvent.publication_status.in_(["published", "scheduled"]),
            PublicEvent.lifecycle_status != "cancelled",
        )
        if clean_q:
            base_ev_clauses = [
                PublicEvent.title.ilike(f"%{clean_q}%"),
                PublicEvent.short_description.ilike(f"%{clean_q}%"),
                PublicEvent.description.ilike(f"%{clean_q}%"),
                PublicEvent.city.ilike(f"%{clean_q}%"),
                PublicEvent.venue_name.ilike(f"%{clean_q}%"),
                PublicEvent.category.ilike(f"%{clean_q}%"),
                cast(PublicEvent.tags, String).ilike(f"%{clean_q}%"),
            ]
            if len(q_tokens) > 1:
                token_ev_clauses = and_(*[
                    or_(
                        PublicEvent.title.ilike(f"%{tok}%"),
                        PublicEvent.short_description.ilike(f"%{tok}%"),
                        PublicEvent.description.ilike(f"%{tok}%"),
                        PublicEvent.city.ilike(f"%{tok}%"),
                        PublicEvent.category.ilike(f"%{tok}%"),
                        cast(PublicEvent.tags, String).ilike(f"%{tok}%"),
                    )
                    for tok in q_tokens
                ])
                stmt_ev = stmt_ev.where(or_(*base_ev_clauses, token_ev_clauses))
            else:
                stmt_ev = stmt_ev.where(or_(*base_ev_clauses))
        if category_keywords:
            cat_clauses = [
                or_(
                    PublicEvent.category.ilike(f"%{kw}%"),
                    cast(PublicEvent.tags, String).ilike(f"%{kw}%"),
                    PublicEvent.title.ilike(f"%{kw}%"),
                    PublicEvent.short_description.ilike(f"%{kw}%"),
                )
                for kw in category_keywords
            ]
            stmt_ev = stmt_ev.where(or_(*cat_clauses))
        if clean_city:
            stmt_ev = stmt_ev.where(PublicEvent.city.ilike(f"%{clean_city}%"))
        if starts_after:
            stmt_ev = stmt_ev.where(PublicEvent.starts_at >= starts_after)
        if starts_before:
            stmt_ev = stmt_ev.where(PublicEvent.starts_at <= starts_before)

        stmt_ev = stmt_ev.order_by(PublicEvent.starts_at.asc()).limit(limit)
        res_ev = await db.execute(stmt_ev)
        events_found = list(res_ev.scalars().all())

        # Fuzzy typo-tolerant fallback if zero results found
        if len(events_found) == 0 and clean_q and len(clean_q) >= 4:
            fuzzy_ev_stmt = select(PublicEvent).where(
                PublicEvent.publication_status.in_(["published", "scheduled"]),
                PublicEvent.lifecycle_status != "cancelled",
            ).order_by(PublicEvent.starts_at.asc()).limit(30)
            candidates = (await db.execute(fuzzy_ev_stmt)).scalars().all()
            for cand in candidates:
                if _fuzzy_token_match(cand.title, clean_q) or _fuzzy_token_match(cand.category, clean_q) or _fuzzy_token_match(cand.short_description, clean_q):
                    events_found.append(cand)

        for ev in events_found:
            discovered_events.append(
                DiscoveredEvent(
                    id=ev.id,
                    slug=ev.slug,
                    title=ev.title,
                    short_description=ev.short_description,
                    category=ev.category,
                    tags=ev.tags if isinstance(ev.tags, list) else [],
                    banner_url=ev.banner_url,
                    starts_at=ev.starts_at,
                    ends_at=ev.ends_at,
                    time_zone=ev.time_zone,
                    venue_name=ev.venue_name,
                    city=ev.city,
                    associated_space_id=ev.associated_space_id,
                    registration_policy=ev.registration_policy,
                )
            )

        if clean_q:
            discovered_events.sort(
                key=lambda e: _compute_relevance(e.title, e.short_description, clean_q),
                reverse=True,
            )
        else:
            # Place upcoming/live events before past events when browsing without a query
            now_utc = datetime.now(timezone.utc)

            def _event_browse_key(ev: DiscoveredEvent) -> tuple:
                ends = ev.ends_at if ev.ends_at.tzinfo else ev.ends_at.replace(tzinfo=timezone.utc)
                starts = ev.starts_at if ev.starts_at.tzinfo else ev.starts_at.replace(tzinfo=timezone.utc)
                is_past = ends < now_utc
                return (1 if is_past else 0, -starts.timestamp() if is_past else starts.timestamp())

            discovered_events.sort(key=_event_browse_key)

    # 2. Search Communities (Space where space_type='community' and is_public=True)
    if search_type_clean in {"all", "communities"}:
        stmt_comm = select(Space).where(
            Space.space_type == "community",
            Space.is_public == True,
            Space.status != "archived",
        )
        if clean_q:
            base_comm_clauses = [
                Space.title.ilike(f"%{clean_q}%"),
                Space.description.ilike(f"%{clean_q}%"),
                Space.slug.ilike(f"%{clean_q}%"),
                Space.event_type.ilike(f"%{clean_q}%"),
            ]
            if len(q_tokens) > 1:
                token_comm_clauses = and_(*[
                    or_(
                        Space.title.ilike(f"%{tok}%"),
                        Space.description.ilike(f"%{tok}%"),
                        Space.event_type.ilike(f"%{tok}%"),
                    )
                    for tok in q_tokens
                ])
                stmt_comm = stmt_comm.where(or_(*base_comm_clauses, token_comm_clauses))
            else:
                stmt_comm = stmt_comm.where(or_(*base_comm_clauses))
        if category_keywords:
            cat_comm_clauses = [
                or_(
                    Space.event_type.ilike(f"%{kw}%"),
                    Space.title.ilike(f"%{kw}%"),
                    Space.description.ilike(f"%{kw}%"),
                )
                for kw in category_keywords
            ]
            stmt_comm = stmt_comm.where(or_(*cat_comm_clauses))

        stmt_comm = stmt_comm.order_by(Space.created_at.desc()).limit(limit)
        res_comm = await db.execute(stmt_comm)
        communities_found = list(res_comm.scalars().all())

        # Fuzzy typo-tolerant fallback if zero results found
        if len(communities_found) == 0 and clean_q and len(clean_q) >= 4:
            fuzzy_comm_stmt = select(Space).where(
                Space.space_type == "community",
                Space.is_public == True,
                Space.status != "archived",
            ).order_by(Space.created_at.desc()).limit(30)
            candidates = (await db.execute(fuzzy_comm_stmt)).scalars().all()
            for cand in candidates:
                if _fuzzy_token_match(cand.title, clean_q) or _fuzzy_token_match(cand.description, clean_q) or _fuzzy_token_match(cand.event_type, clean_q):
                    communities_found.append(cand)

        for comm in communities_found:
            m_count_stmt = select(func.count(Membership.user_id)).where(
                Membership.space_id == comm.id,
                Membership.removed_at.is_(None),
            )
            m_count_res = await db.execute(m_count_stmt)
            m_count = m_count_res.scalar_one() or 0

            discovered_communities.append(
                DiscoveredCommunity(
                    id=comm.id,
                    slug=comm.slug,
                    custom_slug=comm.custom_slug,
                    title=comm.title,
                    description=comm.description,
                    event_type=comm.event_type,
                    cover_color=comm.cover_color,
                    cover_asset_id=comm.cover_asset_id,
                    member_count=m_count,
                    created_at=comm.created_at,
                )
            )

        if clean_q:
            discovered_communities.sort(
                key=lambda c: _compute_relevance(c.title, c.description, clean_q),
                reverse=True,
            )

    # 3. Search People (User: username, display_name, skills, interests, bio)
    if search_type_clean in {"all", "people"}:
        stmt_people = select(User).where(
            User.status == "active",
            User.is_guest == False,
        )
        if clean_q:
            stripped_q = clean_q.lstrip("@").lower()
            base_people_clauses = [
                User.username.ilike(f"%{stripped_q}%"),
                User.display_name.ilike(f"%{clean_q}%"),
                User.bio.ilike(f"%{clean_q}%"),
                cast(User.skills, String).ilike(f"%{clean_q}%"),
                cast(User.interests, String).ilike(f"%{clean_q}%"),
            ]
            if len(q_tokens) > 1:
                token_people_clauses = and_(*[
                    or_(
                        User.username.ilike(f"%{tok}%"),
                        User.display_name.ilike(f"%{tok}%"),
                        User.bio.ilike(f"%{tok}%"),
                        cast(User.skills, String).ilike(f"%{tok}%"),
                        cast(User.interests, String).ilike(f"%{tok}%"),
                    )
                    for tok in q_tokens
                ])
                stmt_people = stmt_people.where(or_(*base_people_clauses, token_people_clauses))
            else:
                stmt_people = stmt_people.where(or_(*base_people_clauses))
        if category_keywords:
            cat_people_clauses = [
                or_(
                    User.bio.ilike(f"%{kw}%"),
                    cast(User.skills, String).ilike(f"%{kw}%"),
                    cast(User.interests, String).ilike(f"%{kw}%"),
                )
                for kw in category_keywords
            ]
            stmt_people = stmt_people.where(or_(*cat_people_clauses))

        pool_limit = limit if clean_q else min(limit * 3, 60)
        stmt_people = stmt_people.order_by(User.created_at.desc()).limit(pool_limit)
        res_people = await db.execute(stmt_people)
        people_found = list(res_people.scalars().all())

        # Fuzzy typo-tolerant fallback if zero results found
        if len(people_found) == 0 and clean_q and len(clean_q) >= 4:
            fuzzy_ppl_stmt = select(User).where(
                User.status == "active",
                User.is_guest == False,
            ).order_by(User.created_at.desc()).limit(30)
            candidates = (await db.execute(fuzzy_ppl_stmt)).scalars().all()
            for cand in candidates:
                if _fuzzy_token_match(cand.username, clean_q) or _fuzzy_token_match(cand.display_name, clean_q) or _fuzzy_token_match(cand.bio, clean_q):
                    people_found.append(cand)

        if not clean_q:
            # Surface profiles with handles/bios/skills ahead of incomplete bare accounts
            def _profile_completeness(u: User) -> tuple:
                has_skills = bool(isinstance(u.skills, list) and len(u.skills) > 0) or bool(
                    isinstance(u.interests, list) and len(u.interests) > 0
                )
                score = (
                    (4 if u.username else 0)
                    + (3 if u.bio else 0)
                    + (2 if has_skills else 0)
                    + (1 if u.avatar_asset_id else 0)
                )
                created_ts = u.created_at.timestamp() if u.created_at else 0.0
                return (score, created_ts)

            people_found.sort(key=_profile_completeness, reverse=True)
            people_found = people_found[:limit]

        follow_map: Dict[str, str] = {}
        if viewer_id and people_found:
            target_ids = [p.id for p in people_found]
            f_stmt = select(Follow.following_id, Follow.status).where(
                Follow.follower_id == viewer_id,
                Follow.following_id.in_(target_ids),
            )
            f_rows = (await db.execute(f_stmt)).all()
            for f_id, f_status in f_rows:
                follow_map[f_id] = f_status

        for p in people_found:
            skills_list = p.skills if isinstance(p.skills, list) else []
            interests_list = p.interests if isinstance(p.interests, list) else []
            f_status = follow_map.get(p.id)

            discovered_people.append(
                DiscoveredPerson(
                    id=p.id,
                    username=p.username,
                    display_name=p.display_name,
                    avatar_asset_id=p.avatar_asset_id,
                    bio=p.bio,
                    skills=skills_list,
                    interests=interests_list,
                    is_private=p.is_private,
                    is_following=f_status in {"accepted", "pending"},
                    follow_status=f_status,
                )
            )

        if not clean_q and viewer_id:
            # In browse mode, rank unfollowed complete profiles first for Instagram-style suggestions
            discovered_people.sort(
                key=lambda dp: (
                    1 if (dp.username and not dp.is_following and dp.id != viewer_id) else 0,
                    1 if dp.username else 0,
                    1 if dp.bio else 0,
                ),
                reverse=True,
            )

        if clean_q:
            discovered_people.sort(
                key=lambda p: _compute_relevance(p.display_name, p.username or p.bio, clean_q),
                reverse=True,
            )

    # 4. Search Content (Post where visibility='public': title, body, type)
    if search_type_clean in {"all", "content"}:
        stmt_content = (
            select(Post)
            .options(selectinload(Post.author))
            .where(
                Post.visibility == "public",
                Post.author.has(and_(User.status == "active", User.is_guest == False)),
            )
        )
        if clean_q:
            base_post_clauses = [
                Post.title.ilike(f"%{clean_q}%"),
                Post.body.ilike(f"%{clean_q}%"),
                Post.type.ilike(f"%{clean_q}%"),
            ]
            if len(q_tokens) > 1:
                token_post_clauses = and_(*[
                    or_(
                        Post.title.ilike(f"%{tok}%"),
                        Post.body.ilike(f"%{tok}%"),
                    )
                    for tok in q_tokens
                ])
                stmt_content = stmt_content.where(or_(*base_post_clauses, token_post_clauses))
            else:
                stmt_content = stmt_content.where(or_(*base_post_clauses))
        if category_keywords:
            cat_post_clauses = [
                or_(
                    Post.title.ilike(f"%{kw}%"),
                    Post.body.ilike(f"%{kw}%"),
                )
                for kw in category_keywords
            ]
            stmt_content = stmt_content.where(or_(*cat_post_clauses))

        stmt_content = stmt_content.order_by(
            (func.coalesce(Post.likes_count, 0) + func.coalesce(Post.upvotes_count, 0)).desc(),
            Post.created_at.desc(),
        ).limit(limit)
        res_content = await db.execute(stmt_content)
        content_found = list(res_content.scalars().all())

        # Fuzzy typo-tolerant fallback if zero results found
        if len(content_found) == 0 and clean_q and len(clean_q) >= 4:
            fuzzy_post_stmt = (
                select(Post)
                .options(selectinload(Post.author))
                .where(
                    Post.visibility == "public",
                    Post.author.has(and_(User.status == "active", User.is_guest == False)),
                )
                .order_by(Post.created_at.desc())
                .limit(30)
            )
            candidates = (await db.execute(fuzzy_post_stmt)).scalars().all()
            for cand in candidates:
                if _fuzzy_token_match(cand.title, clean_q) or _fuzzy_token_match(cand.body, clean_q):
                    content_found.append(cand)

        for post in content_found:
            if not post.author:
                continue
            discovered_content.append(
                DiscoveredContent(
                    id=post.id,
                    author=DiscoveredPostAuthor(
                        id=post.author.id,
                        username=post.author.username,
                        display_name=post.author.display_name,
                        avatar_asset_id=post.author.avatar_asset_id,
                    ),
                    type=post.type,
                    visibility=post.visibility,
                    title=post.title,
                    body=post.body,
                    media_asset_ids=post.media_asset_ids if isinstance(post.media_asset_ids, list) else [],
                    video_asset_id=post.video_asset_id,
                    thumbnail_asset_id=post.thumbnail_asset_id,
                    likes_count=post.likes_count or 0,
                    upvotes_count=post.upvotes_count or 0,
                    comments_count=post.comments_count or 0,
                    created_at=post.created_at,
                )
            )

        if clean_q:
            discovered_content.sort(
                key=lambda p: _compute_relevance(p.title or "", p.body, clean_q),
                reverse=True,
            )

    total_matches = (
        len(discovered_events)
        + len(discovered_communities)
        + len(discovered_people)
        + len(discovered_content)
    )

    return UnifiedSearchResponse(
        query=clean_q,
        category=clean_cat,
        type=search_type_clean,
        events=discovered_events,
        communities=discovered_communities,
        people=discovered_people,
        content=discovered_content,
        total_matches=total_matches,
    )

