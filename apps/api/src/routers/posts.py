from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, Header, status
from pydantic import BaseModel, Field
from sqlalchemy import select, func, and_, or_, delete
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import (
    get_current_user_and_session,
    get_session_and_user,
)
from apps.api.src.database import get_db
from apps.api.src.models.user import User
from apps.api.src.models.post import Post, Comment, PostInteraction
from apps.api.src.models.follow import Follow
from apps.api.src.models.privacy import UserBlock
from apps.api.src.models.membership import Membership
from apps.api.src.models.space import Space
from apps.api.src.models.session import DeviceSession
from apps.api.src.services.idempotency import (
    check_idempotency,
    save_idempotency_receipt,
    compute_request_fingerprint,
)

router = APIRouter(prefix="/posts", tags=["Social Feed & Posts"])


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


# Pydantic Schemas
class AuthorProfile(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None


class CommentResponse(BaseModel):
    id: str
    post_id: str
    author_id: str
    author: AuthorProfile
    parent_comment_id: Optional[str] = None
    body: str
    upvotes_count: int = 0
    created_at: datetime
    replies: List["CommentResponse"] = []


class CreateCommentRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=5000)
    parent_comment_id: Optional[str] = None


class PostResponse(BaseModel):
    id: str
    author_id: str
    author: AuthorProfile
    type: str  # "post", "reel", "discussion"
    visibility: str  # "public", "followers", "space"
    target_space_id: Optional[str] = None
    title: Optional[str] = None
    body: Optional[str] = None
    media_asset_ids: List[Any] = []
    video_asset_id: Optional[str] = None
    thumbnail_asset_id: Optional[str] = None
    likes_count: int = 0
    upvotes_count: int = 0
    downvotes_count: int = 0
    comments_count: int = 0
    created_at: datetime
    is_liked: bool = False
    user_vote: Optional[int] = None  # 1 for upvote, -1 for downvote, None
    is_saved: bool = False
    is_following_author: bool = False


class CreatePostRequest(BaseModel):
    type: str = Field("post", pattern="^(post|reel|discussion)$")
    visibility: str = Field("public", pattern="^(public|followers|space)$")
    target_space_id: Optional[str] = None
    title: Optional[str] = Field(None, max_length=200)
    body: Optional[str] = None
    media_asset_ids: List[Any] = []
    video_asset_id: Optional[str] = None
    thumbnail_asset_id: Optional[str] = None


class PostInteractionRequest(BaseModel):
    type: str = Field(..., pattern="^(like|upvote|downvote|save)$")
    action: Optional[str] = None  # e.g., "like", "unlike", "upvote", "downvote", "unvote", "save", "unsave"


class PostInteractionResponse(BaseModel):
    likes_count: int
    upvotes_count: int
    downvotes_count: int
    is_liked: bool
    user_vote: Optional[int]
    is_saved: bool


async def check_post_accessible(
    post: Post,
    author: User,
    viewer_id: Optional[str],
    db: AsyncSession,
) -> bool:
    """Check if viewer_id is authorized to view this post."""
    # Author can always view own posts
    if viewer_id and viewer_id == post.author_id:
        return True

    # 1. Space-scoped post
    if post.visibility == "space":
        if not viewer_id or not post.target_space_id:
            return False
        stmt_mem = select(Membership).where(
            Membership.space_id == post.target_space_id,
            Membership.user_id == viewer_id,
            Membership.removed_at.is_(None),
        )
        res_mem = await db.execute(stmt_mem)
        return res_mem.scalars().first() is not None

    # Check if viewer follows author
    is_following = False
    if viewer_id:
        # If either author or viewer blocked each other, post is not accessible
        stmt_b = select(UserBlock).where(
            or_(
                (UserBlock.blocker_id == author.id) & (UserBlock.blocked_id == viewer_id),
                (UserBlock.blocker_id == viewer_id) & (UserBlock.blocked_id == author.id),
            )
        )
        res_b = await db.execute(stmt_b)
        if res_b.scalars().first():
            return False

        stmt_f = select(Follow).where(
            Follow.follower_id == viewer_id,
            Follow.following_id == post.author_id,
            Follow.status == "accepted",
        )
        res_f = await db.execute(stmt_f)
        is_following = res_f.scalars().first() is not None

    # 2. Author account privacy: if author is private, only followers can see their posts
    if author.is_private and not is_following:
        return False

    # 3. Follower-only post
    if post.visibility == "followers":
        return is_following

    # 4. Public post
    return True


@router.get("", response_model=List[PostResponse])
async def list_posts(
    feed_type: Optional[str] = Query(None, pattern="^(for_you|following|communities|reels)$"),
    sort: Optional[str] = Query("hot", pattern="^(hot|top|new)$"),
    author_id: Optional[str] = None,
    username: Optional[str] = None,
    space_id: Optional[str] = None,
    type: Optional[str] = Query(None, pattern="^(post|reel|discussion)$"),
    limit: int = Query(30, ge=1, le=100),
    offset: int = Query(0, ge=0),
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> List[PostResponse]:
    viewer_id = session_user[1].id if session_user else None

    # If neither feed_type nor targeted filters provided, default to for_you
    if not feed_type and not author_id and not username and not space_id:
        feed_type = "for_you"

    # If following feed requested but unauthenticated
    if feed_type == "following" and not viewer_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for following feed.",
        )

    # Base query joining author
    query = select(Post, User).join(User, Post.author_id == User.id)

    # If username provided, resolve to author_id
    if username:
        user_res = await db.execute(select(User).where(func.lower(User.username) == username.strip().lower().lstrip("@")))
        target_user = user_res.scalars().first()
        if not target_user:
            return []
        author_id = target_user.id

    if author_id:
        query = query.where(Post.author_id == author_id)

    if space_id:
        query = query.where(Post.target_space_id == space_id)

    if type:
        query = query.where(Post.type == type)

    # Feed type filtering
    if feed_type == "reels":
        query = query.where(Post.type == "reel")
    elif feed_type == "communities":
        query = query.where(Post.type == "discussion")
    elif feed_type == "following":
        # Posts authored by followed users OR viewer themselves
        followed_subquery = select(Follow.following_id).where(
            Follow.follower_id == viewer_id,
            Follow.status == "accepted",
        )
        query = query.where(
            or_(
                Post.author_id.in_(followed_subquery),
                Post.author_id == viewer_id,
            )
        )
    elif feed_type == "for_you":
        # For You feed delivers public content, excluding private spaces and follower-only posts
        query = query.where(Post.visibility == "public")
        if not viewer_id:
            query = query.where(User.is_private.is_(False))
        else:
            followed_subquery = select(Follow.following_id).where(
                Follow.follower_id == viewer_id,
                Follow.status == "accepted",
            )
            query = query.where(
                or_(
                    User.is_private.is_(False),
                    Post.author_id == viewer_id,
                    Post.author_id.in_(followed_subquery),
                )
            )

    # Sorting
    if author_id or username or space_id:
        query = query.order_by(Post.created_at.desc())
    elif feed_type == "communities":
        if sort == "top":
            query = query.order_by((Post.upvotes_count - Post.downvotes_count).desc(), Post.created_at.desc())
        elif sort == "new":
            query = query.order_by(Post.created_at.desc())
        else:  # hot
            query = query.order_by((Post.upvotes_count * 2 + Post.comments_count).desc(), Post.created_at.desc())
    elif feed_type == "for_you":
        query = query.order_by((Post.likes_count + Post.upvotes_count).desc(), Post.created_at.desc())
    else:
        query = query.order_by(Post.created_at.desc())

    # Limit and offset
    query = query.limit(limit * 2).offset(offset)
    result = await db.execute(query)
    rows = result.all()

    # Pre-fetch viewer interactions for these posts if viewer is authenticated
    post_ids = [row[0].id for row in rows]
    author_ids = list({row[0].author_id for row in rows})

    liked_post_ids = set()
    upvoted_post_ids = set()
    downvoted_post_ids = set()
    saved_post_ids = set()
    following_author_ids = set()
    viewer_space_ids = set()

    if viewer_id and post_ids:
        # Interactions
        inter_stmt = select(PostInteraction).where(
            PostInteraction.user_id == viewer_id,
            PostInteraction.post_id.in_(post_ids),
        )
        inter_res = await db.execute(inter_stmt)
        for inter in inter_res.scalars().all():
            if inter.type == "like":
                liked_post_ids.add(inter.post_id)
            elif inter.type == "upvote":
                upvoted_post_ids.add(inter.post_id)
            elif inter.type == "downvote":
                downvoted_post_ids.add(inter.post_id)
            elif inter.type == "save":
                saved_post_ids.add(inter.post_id)

        # Follows
        follow_stmt = select(Follow.following_id).where(
            Follow.follower_id == viewer_id,
            Follow.following_id.in_(author_ids),
            Follow.status == "accepted",
        )
        follow_res = await db.execute(follow_stmt)
        following_author_ids = set(follow_res.scalars().all())

        # Space memberships
        mem_stmt = select(Membership.space_id).where(
            Membership.user_id == viewer_id,
            Membership.removed_at.is_(None),
        )
        mem_res = await db.execute(mem_stmt)
        viewer_space_ids = set(mem_res.scalars().all())

    # Filter accessible posts
    accessible_posts: List[PostResponse] = []
    for post, author in rows:
        # Check accessibility
        is_following = author.id in following_author_ids
        if viewer_id and viewer_id == author.id:
            accessible = True
        elif post.visibility == "space":
            accessible = bool(viewer_id and post.target_space_id in viewer_space_ids)
        elif author.is_private and not is_following:
            accessible = False
        elif post.visibility == "followers":
            accessible = is_following
        else:
            accessible = True

        if not accessible:
            continue

        user_vote = None
        if post.id in upvoted_post_ids:
            user_vote = 1
        elif post.id in downvoted_post_ids:
            user_vote = -1

        accessible_posts.append(
            PostResponse(
                id=post.id,
                author_id=post.author_id,
                author=AuthorProfile(
                    id=author.id,
                    username=author.username,
                    display_name=author.display_name,
                    avatar_asset_id=author.avatar_asset_id,
                ),
                type=post.type,
                visibility=post.visibility,
                target_space_id=post.target_space_id,
                title=post.title,
                body=post.body,
                media_asset_ids=post.media_asset_ids or [],
                video_asset_id=post.video_asset_id,
                thumbnail_asset_id=post.thumbnail_asset_id,
                likes_count=post.likes_count,
                upvotes_count=post.upvotes_count,
                downvotes_count=post.downvotes_count,
                comments_count=post.comments_count,
                created_at=post.created_at,
                is_liked=(post.id in liked_post_ids),
                user_vote=user_vote,
                is_saved=(post.id in saved_post_ids),
                is_following_author=is_following,
            )
        )
        if len(accessible_posts) >= limit:
            break

    return accessible_posts


@router.post("", response_model=PostResponse, status_code=status.HTTP_201_CREATED)
async def create_post(
    payload: CreatePostRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> PostResponse:
    _, author = current

    fingerprint = compute_request_fingerprint("/posts", payload.model_dump())
    is_applied, prev_response = await check_idempotency(
        db,
        actor_id=author.id,
        space_id=payload.target_space_id or "",
        client_mutation_id=x_client_mutation_id,
        fingerprint=fingerprint,
    )
    if is_applied and prev_response:
        return PostResponse(**prev_response)

    # Space visibility validation
    target_space_id = (payload.target_space_id or "").strip() or None
    if payload.visibility == "space":
        if not target_space_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="target_space_id is required for space-scoped posts.",
            )
        mem_stmt = select(Membership).where(
            Membership.space_id == target_space_id,
            Membership.user_id == author.id,
            Membership.removed_at.is_(None),
        )
        mem_res = await db.execute(mem_stmt)
        if not mem_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not a member of the target space.",
            )

    # Post content validation
    if payload.type == "discussion" and (not payload.title or not payload.title.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Discussions require a title.",
        )

    if payload.type == "reel" and not payload.video_asset_id and not payload.media_asset_ids and (not payload.body or not payload.body.strip()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Reels require a video asset or media attachment.",
        )

    if payload.type == "post" and (not payload.body or not payload.body.strip()) and not payload.media_asset_ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Posts require text content or media attachment.",
        )

    post = Post(
        author_id=author.id,
        type=payload.type,
        visibility=payload.visibility,
        target_space_id=target_space_id,
        title=payload.title.strip() if payload.title else None,
        body=payload.body.strip() if payload.body else None,
        media_asset_ids=payload.media_asset_ids or [],
        video_asset_id=payload.video_asset_id,
        thumbnail_asset_id=payload.thumbnail_asset_id,
        created_at=utc_now(),
    )
    db.add(post)
    await db.flush()

    resp = PostResponse(
        id=post.id,
        author_id=author.id,
        author=AuthorProfile(
            id=author.id,
            username=author.username,
            display_name=author.display_name,
            avatar_asset_id=author.avatar_asset_id,
        ),
        type=post.type,
        visibility=post.visibility,
        target_space_id=post.target_space_id,
        title=post.title,
        body=post.body,
        media_asset_ids=post.media_asset_ids or [],
        video_asset_id=post.video_asset_id,
        thumbnail_asset_id=post.thumbnail_asset_id,
        likes_count=0,
        upvotes_count=0,
        downvotes_count=0,
        comments_count=0,
        created_at=post.created_at,
        is_liked=False,
        user_vote=None,
        is_saved=False,
        is_following_author=False,
    )

    if x_client_mutation_id:
        await save_idempotency_receipt(
            db,
            actor_id=author.id,
            space_id=target_space_id or "",
            client_mutation_id=x_client_mutation_id,
            fingerprint=fingerprint,
            response_payload=resp.model_dump(mode="json"),
            operation="create_post",
        )

    await db.commit()
    await db.refresh(post)
    return resp


@router.get("/{id}", response_model=PostResponse)
async def get_post(
    id: str,
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> PostResponse:
    viewer_id = session_user[1].id if session_user else None

    stmt = select(Post, User).join(User, Post.author_id == User.id).where(Post.id == id)
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    post, author = row
    accessible = await check_post_accessible(post, author, viewer_id, db)
    if not accessible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view this post.",
        )

    # Check interactions and following
    is_liked = False
    user_vote = None
    is_saved = False
    is_following = False

    if viewer_id:
        inter_stmt = select(PostInteraction).where(
            PostInteraction.user_id == viewer_id,
            PostInteraction.post_id == post.id,
        )
        inter_res = await db.execute(inter_stmt)
        for inter in inter_res.scalars().all():
            if inter.type == "like":
                is_liked = True
            elif inter.type == "upvote":
                user_vote = 1
            elif inter.type == "downvote":
                user_vote = -1
            elif inter.type == "save":
                is_saved = True

        f_stmt = select(Follow).where(
            Follow.follower_id == viewer_id,
            Follow.following_id == author.id,
            Follow.status == "accepted",
        )
        f_res = await db.execute(f_stmt)
        is_following = f_res.scalars().first() is not None

    return PostResponse(
        id=post.id,
        author_id=post.author_id,
        author=AuthorProfile(
            id=author.id,
            username=author.username,
            display_name=author.display_name,
            avatar_asset_id=author.avatar_asset_id,
        ),
        type=post.type,
        visibility=post.visibility,
        target_space_id=post.target_space_id,
        title=post.title,
        body=post.body,
        media_asset_ids=post.media_asset_ids or [],
        video_asset_id=post.video_asset_id,
        thumbnail_asset_id=post.thumbnail_asset_id,
        likes_count=post.likes_count,
        upvotes_count=post.upvotes_count,
        downvotes_count=post.downvotes_count,
        comments_count=post.comments_count,
        created_at=post.created_at,
        is_liked=is_liked,
        user_vote=user_vote,
        is_saved=is_saved,
        is_following_author=is_following,
    )


@router.post("/{id}/interact", response_model=PostInteractionResponse)
async def interact_post(
    id: str,
    payload: PostInteractionRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> PostInteractionResponse:
    _, user = current

    fingerprint = compute_request_fingerprint(f"/posts/{id}/interact", payload.model_dump())
    is_applied, prev_response = await check_idempotency(
        db,
        actor_id=user.id,
        space_id="",
        client_mutation_id=x_client_mutation_id,
        fingerprint=fingerprint,
    )
    if is_applied and prev_response:
        return PostInteractionResponse(**prev_response)

    # Refresh post and lock row
    stmt = select(Post, User).join(User, Post.author_id == User.id).where(Post.id == id)
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    post, author = row
    accessible = await check_post_accessible(post, author, user.id, db)
    if not accessible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to interact with this post.",
        )

    action_type = payload.type
    action = payload.action  # "like", "unlike", "upvote", "downvote", "unvote", "save", "unsave", or None

    # Fetch existing interactions for this user and post
    existing_stmt = select(PostInteraction).where(
        PostInteraction.user_id == user.id,
        PostInteraction.post_id == post.id,
    )
    existing_res = await db.execute(existing_stmt)
    existing_map = {item.type: item for item in existing_res.scalars().all()}

    if action_type == "like":
        if action == "like":
            if "like" not in existing_map:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="like", created_at=utc_now()))
                post.likes_count += 1
        elif action == "unlike":
            if "like" in existing_map:
                await db.delete(existing_map["like"])
                post.likes_count = max(0, post.likes_count - 1)
        else:  # toggle
            if "like" in existing_map:
                await db.delete(existing_map["like"])
                post.likes_count = max(0, post.likes_count - 1)
            else:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="like", created_at=utc_now()))
                post.likes_count += 1

    elif action_type == "upvote":
        if action == "upvote":
            if "downvote" in existing_map:
                await db.delete(existing_map["downvote"])
                post.downvotes_count = max(0, post.downvotes_count - 1)
            if "upvote" not in existing_map:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="upvote", created_at=utc_now()))
                post.upvotes_count += 1
        elif action == "unvote":
            if "upvote" in existing_map:
                await db.delete(existing_map["upvote"])
                post.upvotes_count = max(0, post.upvotes_count - 1)
        else:  # toggle
            if "upvote" in existing_map:
                await db.delete(existing_map["upvote"])
                post.upvotes_count = max(0, post.upvotes_count - 1)
            else:
                if "downvote" in existing_map:
                    await db.delete(existing_map["downvote"])
                    post.downvotes_count = max(0, post.downvotes_count - 1)
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="upvote", created_at=utc_now()))
                post.upvotes_count += 1

    elif action_type == "downvote":
        if action == "downvote":
            if "upvote" in existing_map:
                await db.delete(existing_map["upvote"])
                post.upvotes_count = max(0, post.upvotes_count - 1)
            if "downvote" not in existing_map:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="downvote", created_at=utc_now()))
                post.downvotes_count += 1
        elif action == "unvote":
            if "downvote" in existing_map:
                await db.delete(existing_map["downvote"])
                post.downvotes_count = max(0, post.downvotes_count - 1)
        else:  # toggle
            if "downvote" in existing_map:
                await db.delete(existing_map["downvote"])
                post.downvotes_count = max(0, post.downvotes_count - 1)
            else:
                if "upvote" in existing_map:
                    await db.delete(existing_map["upvote"])
                    post.upvotes_count = max(0, post.upvotes_count - 1)
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="downvote", created_at=utc_now()))
                post.downvotes_count += 1

    elif action_type == "save":
        if action == "save":
            if "save" not in existing_map:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="save", created_at=utc_now()))
        elif action == "unsave":
            if "save" in existing_map:
                await db.delete(existing_map["save"])
        else:  # toggle
            if "save" in existing_map:
                await db.delete(existing_map["save"])
            else:
                db.add(PostInteraction(user_id=user.id, post_id=post.id, type="save", created_at=utc_now()))

    await db.flush()

    # Query current user interactions
    cur_stmt = select(PostInteraction).where(
        PostInteraction.user_id == user.id,
        PostInteraction.post_id == post.id,
    )
    cur_res = await db.execute(cur_stmt)
    cur_types = {item.type for item in cur_res.scalars().all()}

    user_vote = None
    if "upvote" in cur_types:
        user_vote = 1
    elif "downvote" in cur_types:
        user_vote = -1

    resp = PostInteractionResponse(
        likes_count=post.likes_count,
        upvotes_count=post.upvotes_count,
        downvotes_count=post.downvotes_count,
        is_liked=("like" in cur_types),
        user_vote=user_vote,
        is_saved=("save" in cur_types),
    )

    if x_client_mutation_id:
        await save_idempotency_receipt(
            db,
            actor_id=user.id,
            space_id=post.target_space_id or "",
            client_mutation_id=x_client_mutation_id,
            fingerprint=fingerprint,
            response_payload=resp.model_dump(mode="json"),
            operation="interact_post",
        )

    await db.commit()
    await db.refresh(post)
    return resp


@router.get("/{id}/comments", response_model=List[CommentResponse])
async def list_post_comments(
    id: str,
    session_user: Optional[Tuple[DeviceSession, User]] = Depends(get_session_and_user),
    db: AsyncSession = Depends(get_db),
) -> List[CommentResponse]:
    viewer_id = session_user[1].id if session_user else None

    # Check post existence and accessibility
    stmt = select(Post, User).join(User, Post.author_id == User.id).where(Post.id == id)
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    post, author = row
    accessible = await check_post_accessible(post, author, viewer_id, db)
    if not accessible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to view comments for this post.",
        )

    # Fetch all comments for this post with author info
    c_stmt = (
        select(Comment, User)
        .join(User, Comment.author_id == User.id)
        .where(Comment.post_id == id)
        .order_by(Comment.created_at.asc())
    )
    c_res = await db.execute(c_stmt)
    all_rows = c_res.all()

    # Build threaded tree
    comment_responses: Dict[str, CommentResponse] = {}
    top_level_comments: List[CommentResponse] = []

    for comment, c_author in all_rows:
        resp = CommentResponse(
            id=comment.id,
            post_id=comment.post_id,
            author_id=comment.author_id,
            author=AuthorProfile(
                id=c_author.id,
                username=c_author.username,
                display_name=c_author.display_name,
                avatar_asset_id=c_author.avatar_asset_id,
            ),
            parent_comment_id=comment.parent_comment_id,
            body=comment.body,
            upvotes_count=comment.upvotes_count,
            created_at=comment.created_at,
            replies=[],
        )
        comment_responses[comment.id] = resp

    for comment, _ in all_rows:
        resp = comment_responses[comment.id]
        if comment.parent_comment_id and comment.parent_comment_id in comment_responses:
            comment_responses[comment.parent_comment_id].replies.append(resp)
        else:
            top_level_comments.append(resp)

    return top_level_comments


@router.post("/{id}/comments", response_model=CommentResponse, status_code=status.HTTP_201_CREATED)
async def create_comment(
    id: str,
    payload: CreateCommentRequest,
    x_client_mutation_id: Optional[str] = Header(None, alias="X-Client-Mutation-Id"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> CommentResponse:
    _, author = current

    fingerprint = compute_request_fingerprint(f"/posts/{id}/comments", payload.model_dump())
    is_applied, prev_response = await check_idempotency(
        db,
        actor_id=author.id,
        space_id="",
        client_mutation_id=x_client_mutation_id,
        fingerprint=fingerprint,
    )
    if is_applied and prev_response:
        return CommentResponse(**prev_response)

    stmt = select(Post, User).join(User, Post.author_id == User.id).where(Post.id == id)
    res = await db.execute(stmt)
    row = res.first()
    if not row:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    post, post_author = row
    accessible = await check_post_accessible(post, post_author, author.id, db)
    if not accessible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to comment on this post.",
        )

    parent_comment_id = payload.parent_comment_id.strip() if payload.parent_comment_id and payload.parent_comment_id.strip() else None

    # Check parent_comment_id if provided
    if parent_comment_id:
        p_res = await db.execute(select(Comment).where(Comment.id == parent_comment_id, Comment.post_id == id))
        if not p_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Parent comment not found on this post.",
            )

    new_comment = Comment(
        post_id=id,
        author_id=author.id,
        parent_comment_id=parent_comment_id,
        body=payload.body.strip(),
        created_at=utc_now(),
    )
    db.add(new_comment)
    post.comments_count = post.comments_count + 1
    await db.flush()

    resp = CommentResponse(
        id=new_comment.id,
        post_id=new_comment.post_id,
        author_id=author.id,
        author=AuthorProfile(
            id=author.id,
            username=author.username,
            display_name=author.display_name,
            avatar_asset_id=author.avatar_asset_id,
        ),
        parent_comment_id=new_comment.parent_comment_id,
        body=new_comment.body,
        upvotes_count=0,
        created_at=new_comment.created_at,
        replies=[],
    )

    if x_client_mutation_id:
        await save_idempotency_receipt(
            db,
            actor_id=author.id,
            space_id=post.target_space_id or "",
            client_mutation_id=x_client_mutation_id,
            fingerprint=fingerprint,
            response_payload=resp.model_dump(mode="json"),
            operation="create_comment",
        )

    await db.commit()
    await db.refresh(new_comment)
    return resp


@router.delete("/{id}", status_code=status.HTTP_200_OK)
async def delete_post(
    id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> Dict[str, str]:
    _, user = current

    stmt = select(Post).where(Post.id == id)
    res = await db.execute(stmt)
    post = res.scalars().first()
    if not post:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Post not found.")

    if post.author_id != user.id:
        # Check if space host
        is_space_host = False
        if post.target_space_id:
            mem_stmt = select(Membership).where(
                Membership.space_id == post.target_space_id,
                Membership.user_id == user.id,
                Membership.role == "host",
                Membership.removed_at.is_(None),
            )
            mem_res = await db.execute(mem_stmt)
            if mem_res.scalars().first():
                is_space_host = True

        if not is_space_host:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only delete your own posts.",
            )

    await db.execute(delete(PostInteraction).where(PostInteraction.post_id == id))
    await db.execute(delete(Comment).where(Comment.post_id == id))
    await db.delete(post)
    await db.commit()

    return {"status": "deleted", "id": id}
