import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select, func, or_, and_, desc
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.conversation import (
    Conversation,
    ConversationParticipant,
    ConversationMessage,
    generate_id,
    utc_now,
)
from apps.api.src.models.privacy import UserBlock
from apps.api.src.models.user import User
from apps.api.src.models.post import Post
from apps.api.src.models.space import Space
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.notification import Notification
from apps.api.src.services.activity import connection_manager

logger = logging.getLogger("mosaic.conversations")

router = APIRouter(prefix="/conversations", tags=["Conversations"])


# --- Schemas ---

class ParticipantUser(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    role: str = "member"
    joined_at: datetime
    last_read_message_id: Optional[str] = None


class MessageSender(BaseModel):
    id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None


class SharedPostPreview(BaseModel):
    id: str
    title: Optional[str] = None
    body: Optional[str] = None
    type: str
    author_id: str
    author_display_name: Optional[str] = None
    author_username: Optional[str] = None
    media_asset_ids: List[str] = []


class SharedEventPreview(BaseModel):
    id: str
    title: str
    slug: str
    template: str
    space_type: str = "personal"
    cover_color: Optional[str] = None
    starts_at: Optional[str] = None


class ConversationMessageResponse(BaseModel):
    id: str
    conversation_id: str
    sender_id: str
    sender: MessageSender
    body: str
    media_asset_ids: List[str] = []
    shared_post_id: Optional[str] = None
    shared_post: Optional[SharedPostPreview] = None
    shared_event_id: Optional[str] = None
    shared_event: Optional[SharedEventPreview] = None
    snap_mode: str = "none"
    snap_view_count: int = 0
    snap_viewed_at: Optional[datetime] = None
    snap_expired: bool = False
    created_at: datetime


class ConversationResponse(BaseModel):
    id: str
    type: str  # direct, group
    title: Optional[str] = None
    created_by: str
    last_message_at: Optional[datetime] = None
    created_at: datetime
    participants: List[ParticipantUser] = []
    last_message: Optional[ConversationMessageResponse] = None
    unread_count: int = 0


class CreateConversationRequest(BaseModel):
    type: str = "direct"  # direct, group
    participant_ids: List[str]  # User IDs or @usernames
    title: Optional[str] = None


class CreateMessageRequest(BaseModel):
    body: Optional[str] = ""
    media_asset_ids: Optional[List[str]] = []
    shared_post_id: Optional[str] = None
    shared_event_id: Optional[str] = None
    snap_mode: Optional[str] = "none"  # none, view_once, allow_replay


class OpenSnapResponse(BaseModel):
    message_id: str
    conversation_id: str
    snap_mode: str
    snap_view_count: int
    snap_viewed_at: datetime
    snap_expired: bool
    media_asset_ids: List[str] = []
    body: str = ""


class MarkReadRequest(BaseModel):
    last_read_message_id: Optional[str] = None


class MarkReadResponse(BaseModel):
    success: bool
    conversation_id: str
    last_read_message_id: Optional[str] = None


# --- Helpers ---

def format_message_dict(
    msg: ConversationMessage,
    sender: User,
    shared_post: Optional[Post] = None,
    shared_event: Optional[Space] = None,
    viewer_user_id: Optional[str] = None,
) -> dict:
    post_data = None
    if shared_post:
        post_data = {
            "id": shared_post.id,
            "title": shared_post.title,
            "body": shared_post.body,
            "type": shared_post.type,
            "author_id": shared_post.author_id,
            "author_display_name": getattr(shared_post.author, "display_name", None) if getattr(shared_post, "author", None) else None,
            "author_username": getattr(shared_post.author, "username", None) if getattr(shared_post, "author", None) else None,
            "media_asset_ids": shared_post.media_asset_ids or [],
        }
    event_data = None
    if shared_event:
        event_data = {
            "id": shared_event.id,
            "title": shared_event.title,
            "slug": shared_event.slug,
            "template": shared_event.template,
            "space_type": getattr(shared_event, "space_type", "personal"),
            "cover_color": shared_event.cover_color,
            "starts_at": shared_event.starts_at.isoformat() if shared_event.starts_at else None,
        }

    snap_mode = getattr(msg, "snap_mode", "none") or "none"
    snap_view_count = getattr(msg, "snap_view_count", 0) or 0
    snap_viewed_at = getattr(msg, "snap_viewed_at", None)
    max_views = 1 if snap_mode == "view_once" else (2 if snap_mode == "allow_replay" else 0)
    snap_expired = snap_mode != "none" and max_views > 0 and snap_view_count >= max_views

    raw_media = msg.media_asset_ids or []
    # Keep View-Once / Replay Snap media hidden until opened via /open-snap.
    if snap_mode != "none" and viewer_user_id != msg.sender_id:
        exposed_media: List[str] = []
    elif snap_mode != "none" and snap_expired:
        exposed_media = []
    else:
        exposed_media = raw_media

    return {
        "id": msg.id,
        "conversation_id": msg.conversation_id,
        "sender_id": msg.sender_id,
        "sender": {
            "id": sender.id,
            "username": sender.username,
            "display_name": sender.display_name,
            "avatar_asset_id": sender.avatar_asset_id,
        },
        "body": msg.body or "",
        "media_asset_ids": exposed_media,
        "shared_post_id": msg.shared_post_id,
        "shared_post": post_data,
        "shared_event_id": msg.shared_event_id,
        "shared_event": event_data,
        "snap_mode": snap_mode,
        "snap_view_count": snap_view_count,
        "snap_viewed_at": snap_viewed_at,
        "snap_expired": snap_expired,
        "created_at": msg.created_at,
    }


async def build_conversation_response(
    db: AsyncSession,
    conv: Conversation,
    current_user_id: str,
) -> ConversationResponse:
    # 1. Fetch participants with their user details
    p_stmt = (
        select(ConversationParticipant, User)
        .join(User, ConversationParticipant.user_id == User.id)
        .where(ConversationParticipant.conversation_id == conv.id)
        .order_by(ConversationParticipant.joined_at.asc())
    )
    p_res = await db.execute(p_stmt)
    participants_list: List[ParticipantUser] = []
    current_participant: Optional[ConversationParticipant] = None

    for part, u in p_res.all():
        if u.id == current_user_id:
            current_participant = part
        participants_list.append(
            ParticipantUser(
                id=u.id,
                username=u.username,
                display_name=u.display_name,
                avatar_asset_id=u.avatar_asset_id,
                role=part.role,
                joined_at=part.joined_at,
                last_read_message_id=part.last_read_message_id,
            )
        )

    # 2. Fetch last message
    lm_stmt = (
        select(ConversationMessage)
        .options(
            selectinload(ConversationMessage.sender),
            selectinload(ConversationMessage.shared_post).selectinload(Post.author),
            selectinload(ConversationMessage.shared_event),
        )
        .where(ConversationMessage.conversation_id == conv.id)
        .order_by(ConversationMessage.created_at.desc())
        .limit(1)
    )
    lm_res = await db.execute(lm_stmt)
    last_msg = lm_res.scalars().first()
    last_message_resp = None
    if last_msg:
        formatted = format_message_dict(
            last_msg,
            last_msg.sender,
            last_msg.shared_post,
            last_msg.shared_event,
            viewer_user_id=current_user_id,
        )
        last_message_resp = ConversationMessageResponse(**formatted)

    # 3. Calculate unread count
    unread_count = 0
    if current_participant:
        if current_participant.last_read_message_id:
            # find created_at of last read message
            read_msg_stmt = select(ConversationMessage.created_at).where(
                ConversationMessage.id == current_participant.last_read_message_id
            )
            read_msg_res = await db.execute(read_msg_stmt)
            read_created_at = read_msg_res.scalar()
            if read_created_at:
                count_stmt = select(func.count(ConversationMessage.id)).where(
                    ConversationMessage.conversation_id == conv.id,
                    ConversationMessage.sender_id != current_user_id,
                    ConversationMessage.created_at > read_created_at,
                )
                unread_res = await db.execute(count_stmt)
                unread_count = unread_res.scalar() or 0
            else:
                # message id might have been deleted, count all from others
                count_stmt = select(func.count(ConversationMessage.id)).where(
                    ConversationMessage.conversation_id == conv.id,
                    ConversationMessage.sender_id != current_user_id,
                )
                unread_res = await db.execute(count_stmt)
                unread_count = unread_res.scalar() or 0
        else:
            count_stmt = select(func.count(ConversationMessage.id)).where(
                ConversationMessage.conversation_id == conv.id,
                ConversationMessage.sender_id != current_user_id,
            )
            unread_res = await db.execute(count_stmt)
            unread_count = unread_res.scalar() or 0

    return ConversationResponse(
        id=conv.id,
        type=conv.type,
        title=conv.title,
        created_by=conv.created_by,
        last_message_at=conv.last_message_at,
        created_at=conv.created_at,
        participants=participants_list,
        last_message=last_message_resp,
        unread_count=unread_count,
    )


# --- Endpoints ---

@router.get("", response_model=List[ConversationResponse])
async def list_conversations(
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[ConversationResponse]:
    """List all conversations for the current user, ordered by last activity."""
    _, current_user = current

    # Find conversation IDs user participates in
    subq = (
        select(ConversationParticipant.conversation_id)
        .where(ConversationParticipant.user_id == current_user.id)
    )
    stmt = (
        select(Conversation)
        .where(Conversation.id.in_(subq))
        .order_by(func.coalesce(Conversation.last_message_at, Conversation.created_at).desc())
    )
    res = await db.execute(stmt)
    conversations = res.scalars().all()

    items = []
    for conv in conversations:
        c_resp = await build_conversation_response(db, conv, current_user.id)
        items.append(c_resp)

    return items


@router.post("", response_model=ConversationResponse)
async def create_or_get_conversation(
    payload: CreateConversationRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ConversationResponse:
    """
    Start a 1:1 DM (finding existing or creating new) or create a group chat.
    Enforces privacy blocking (HTTP 403 Forbidden).
    """
    _, current_user = current

    # Resolve target users
    other_users: List[User] = []
    seen_ids = set()

    for p_id in payload.participant_ids:
        clean = p_id.strip().lower().lstrip("@")
        if not clean:
            continue
        u_stmt = select(User).where(
            or_(User.id == p_id, User.id == clean, func.lower(User.username) == clean)
        )
        u_res = await db.execute(u_stmt)
        user_row = u_res.scalars().first()
        if not user_row:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"User '{p_id}' not found.")
        if user_row.id != current_user.id and user_row.id not in seen_ids:
            seen_ids.add(user_row.id)
            other_users.append(user_row)

    if not other_users:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="At least one other participant is required.",
        )

    if payload.type not in ("direct", "group"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conversation type must be 'direct' or 'group'.",
        )

    # Check 1:1 DM vs Group
    if payload.type == "direct":
        if len(other_users) != 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Direct conversations require exactly one other participant.",
            )
        other_user = other_users[0]

        # Check blocking
        block_stmt = select(UserBlock).where(
            or_(
                (UserBlock.blocker_id == current_user.id) & (UserBlock.blocked_id == other_user.id),
                (UserBlock.blocker_id == other_user.id) & (UserBlock.blocked_id == current_user.id),
            )
        )
        block_res = await db.execute(block_stmt)
        if block_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot message this user due to privacy settings or block.",
            )

        # Check existing 1:1 conversation between these two users
        existing_stmt = (
            select(Conversation)
            .join(ConversationParticipant, Conversation.id == ConversationParticipant.conversation_id)
            .where(
                Conversation.type == "direct",
                ConversationParticipant.user_id.in_([current_user.id, other_user.id]),
            )
            .group_by(Conversation.id)
            .having(func.count(ConversationParticipant.user_id) == 2)
        )
        existing_res = await db.execute(existing_stmt)
        existing_conv = existing_res.scalars().first()
        if existing_conv:
            return await build_conversation_response(db, existing_conv, current_user.id)

        # Create new 1:1 conversation
        conv_id = generate_id()
        now = utc_now()
        conv = Conversation(
            id=conv_id,
            type="direct",
            title=None,
            created_by=current_user.id,
            created_at=now,
        )
        db.add(conv)
        p1 = ConversationParticipant(
            conversation_id=conv_id,
            user_id=current_user.id,
            role="member",
            joined_at=now,
        )
        p2 = ConversationParticipant(
            conversation_id=conv_id,
            user_id=other_user.id,
            role="member",
            joined_at=now,
        )
        db.add_all([p1, p2])
        await db.commit()
        await db.refresh(conv)

        return await build_conversation_response(db, conv, current_user.id)

    else:
        # Group conversation
        # Check blocking for all participants against each other
        other_user_ids = [u.id for u in other_users]
        all_member_ids = [current_user.id] + other_user_ids
        block_stmt = select(UserBlock).where(
            UserBlock.blocker_id.in_(all_member_ids),
            UserBlock.blocked_id.in_(all_member_ids),
        )
        block_res = await db.execute(block_stmt)
        if block_res.scalars().first():
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Cannot create group conversation: one or more participants have blocked each other.",
            )

        conv_id = generate_id()
        now = utc_now()
        group_title = payload.title.strip() if payload.title and payload.title.strip() else ", ".join([u.display_name for u in [current_user] + other_users])
        conv = Conversation(
            id=conv_id,
            type="group",
            title=group_title[:100],
            created_by=current_user.id,
            created_at=now,
        )
        db.add(conv)

        # Current user is admin
        participants = [
            ConversationParticipant(
                conversation_id=conv_id,
                user_id=current_user.id,
                role="admin",
                joined_at=now,
            )
        ]
        for u in other_users:
            participants.append(
                ConversationParticipant(
                    conversation_id=conv_id,
                    user_id=u.id,
                    role="member",
                    joined_at=now,
                )
            )
        db.add_all(participants)
        await db.commit()
        await db.refresh(conv)

        return await build_conversation_response(db, conv, current_user.id)


@router.get("/{conversation_id}", response_model=ConversationResponse)
async def get_conversation(
    conversation_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ConversationResponse:
    """Fetch details of a single conversation."""
    _, current_user = current

    # Verify membership
    part_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
        ConversationParticipant.user_id == current_user.id,
    )
    part_res = await db.execute(part_stmt)
    if not part_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    conv_stmt = select(Conversation).where(Conversation.id == conversation_id)
    conv_res = await db.execute(conv_stmt)
    conv = conv_res.scalars().first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    return await build_conversation_response(db, conv, current_user.id)


@router.get("/{conversation_id}/messages", response_model=List[ConversationMessageResponse])
async def list_conversation_messages(
    conversation_id: str,
    limit: int = Query(50, ge=1, le=100),
    before: Optional[str] = Query(None),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[ConversationMessageResponse]:
    """Paginated message history for a conversation with `before` cursor."""
    _, current_user = current

    # Verify membership
    part_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
        ConversationParticipant.user_id == current_user.id,
    )
    part_res = await db.execute(part_stmt)
    if not part_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    query = (
        select(ConversationMessage)
        .options(
            selectinload(ConversationMessage.sender),
            selectinload(ConversationMessage.shared_post).selectinload(Post.author),
            selectinload(ConversationMessage.shared_event),
        )
        .where(ConversationMessage.conversation_id == conversation_id)
    )

    if before:
        # Get cursor message timestamp
        cursor_stmt = select(ConversationMessage.created_at).where(ConversationMessage.id == before)
        cursor_res = await db.execute(cursor_stmt)
        cursor_time = cursor_res.scalar()
        if cursor_time:
            query = query.where(ConversationMessage.created_at < cursor_time)

    query = query.order_by(ConversationMessage.created_at.desc()).limit(limit)
    res = await db.execute(query)
    messages = res.scalars().all()

    # Convert to ascending chronological order
    formatted_messages = []
    for msg in reversed(messages):
        formatted = format_message_dict(
            msg,
            msg.sender,
            msg.shared_post,
            msg.shared_event,
            viewer_user_id=current_user.id,
        )
        formatted_messages.append(ConversationMessageResponse(**formatted))

    return formatted_messages


@router.post("/{conversation_id}/messages", response_model=ConversationMessageResponse)
async def send_conversation_message(
    conversation_id: str,
    payload: CreateMessageRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ConversationMessageResponse:
    """Send a message to a conversation with WebSocket push to other participants."""
    _, current_user = current

    # 1. Verify membership
    part_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
        ConversationParticipant.user_id == current_user.id,
    )
    part_res = await db.execute(part_stmt)
    my_participant = part_res.scalars().first()
    if not my_participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    # 2. Verify conversation and blocking
    conv_stmt = select(Conversation).where(Conversation.id == conversation_id)
    conv_res = await db.execute(conv_stmt)
    conv = conv_res.scalars().first()
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Conversation not found.")

    # In 1:1 conversation, check blocking
    if conv.type == "direct":
        other_part_stmt = select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id != current_user.id,
        )
        other_part_res = await db.execute(other_part_stmt)
        other_part = other_part_res.scalars().first()
        if other_part:
            block_stmt = select(UserBlock).where(
                or_(
                    (UserBlock.blocker_id == current_user.id) & (UserBlock.blocked_id == other_part.user_id),
                    (UserBlock.blocker_id == other_part.user_id) & (UserBlock.blocked_id == current_user.id),
                )
            )
            block_res = await db.execute(block_stmt)
            if block_res.scalars().first():
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Cannot message this user due to privacy settings or block.",
                )

    # 3. Validate content
    body = (payload.body or "").strip()
    if not body and not payload.media_asset_ids and not payload.shared_post_id and not payload.shared_event_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Message content cannot be empty.",
        )

    shared_post = None
    if payload.shared_post_id:
        p_stmt = (
            select(Post)
            .options(selectinload(Post.author))
            .where(Post.id == payload.shared_post_id)
        )
        p_res = await db.execute(p_stmt)
        shared_post = p_res.scalars().first()
        if not shared_post:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Shared post not found.",
            )

    shared_event = None
    if payload.shared_event_id:
        e_stmt = select(Space).where(Space.id == payload.shared_event_id)
        e_res = await db.execute(e_stmt)
        shared_event = e_res.scalars().first()
        if not shared_event:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Shared event not found.",
            )

    # 4. Create message
    snap_mode = (payload.snap_mode or "none").strip().lower()
    if snap_mode not in ("none", "view_once", "allow_replay"):
        snap_mode = "none"

    msg_id = generate_id()
    now = utc_now()
    new_msg = ConversationMessage(
        id=msg_id,
        conversation_id=conversation_id,
        sender_id=current_user.id,
        body=body,
        media_asset_ids=payload.media_asset_ids or [],
        shared_post_id=payload.shared_post_id,
        shared_event_id=payload.shared_event_id,
        snap_mode=snap_mode,
        snap_view_count=0,
        snap_viewed_at=None,
        created_at=now,
    )
    db.add(new_msg)

    # Update conversation last_message_at and participant last_read_message_id
    conv.last_message_at = now
    my_participant.last_read_message_id = msg_id

    # Create notifications for other participants
    all_parts_stmt = select(ConversationParticipant.user_id).where(
        ConversationParticipant.conversation_id == conversation_id,
    )
    all_parts_res = await db.execute(all_parts_stmt)
    all_user_ids = all_parts_res.scalars().all()

    preview_text = (
        "Sent a Snap"
        if snap_mode != "none"
        else ((body[:100] + "...") if len(body) > 100 else (body or "Sent an attachment"))
    )
    for uid in all_user_ids:
        if uid != current_user.id:
            db.add(
                Notification(
                    user_id=uid,
                    actor_id=current_user.id,
                    type="direct_message",
                    title=f"New message from {current_user.display_name}",
                    body=preview_text,
                    reference_id=conversation_id,
                )
            )

    await db.commit()
    await db.refresh(new_msg)

    # 5. Format message response for sender
    formatted_sender = format_message_dict(
        new_msg, current_user, shared_post, shared_event, viewer_user_id=current_user.id
    )
    response_obj = ConversationMessageResponse(**formatted_sender)

    # 6. WebSocket push to all conversation participants (mask snap payload for recipients)
    for uid in all_user_ids:
        formatted_for_uid = format_message_dict(
            new_msg, current_user, shared_post, shared_event, viewer_user_id=uid
        )
        ws_payload = {
            "type": "conversation.message",
            "conversation_id": conversation_id,
            "message": {
                **formatted_for_uid,
                "created_at": now.isoformat(),
                "snap_viewed_at": (
                    formatted_for_uid["snap_viewed_at"].isoformat()
                    if formatted_for_uid.get("snap_viewed_at")
                    else None
                ),
            },
        }
        await connection_manager.publish_to_user(uid, ws_payload)

    return response_obj


@router.post("/{conversation_id}/read", response_model=MarkReadResponse)
async def mark_conversation_read(
    conversation_id: str,
    payload: Optional[MarkReadRequest] = None,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MarkReadResponse:
    """Mark conversation read up to `last_read_message_id`."""
    _, current_user = current

    # Verify participant
    part_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
        ConversationParticipant.user_id == current_user.id,
    )
    part_res = await db.execute(part_stmt)
    my_part = part_res.scalars().first()
    if not my_part:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    last_read_id = payload.last_read_message_id if payload else None
    if not last_read_id:
        # Default to latest message in conversation
        latest_stmt = (
            select(ConversationMessage.id)
            .where(ConversationMessage.conversation_id == conversation_id)
            .order_by(ConversationMessage.created_at.desc())
            .limit(1)
        )
        latest_res = await db.execute(latest_stmt)
        last_read_id = latest_res.scalar()

    if last_read_id:
        my_part.last_read_message_id = last_read_id
        await db.commit()

        # Notify participants of read update via WebSocket
        all_parts_stmt = select(ConversationParticipant.user_id).where(
            ConversationParticipant.conversation_id == conversation_id,
        )
        all_parts_res = await db.execute(all_parts_stmt)
        read_payload = {
            "type": "conversation.read",
            "conversation_id": conversation_id,
            "user_id": current_user.id,
            "last_read_message_id": last_read_id,
        }
        for uid in all_parts_res.scalars().all():
            await connection_manager.publish_to_user(uid, read_payload)

    return MarkReadResponse(
        success=True,
        conversation_id=conversation_id,
        last_read_message_id=last_read_id,
    )


@router.delete("/{conversation_id}/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation_message(
    conversation_id: str,
    message_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    """Delete a direct/group conversation message sent by the current user."""
    _, current_user = current

    part_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
        ConversationParticipant.user_id == current_user.id,
    )
    part_res = await db.execute(part_stmt)
    if not part_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    msg = await db.get(ConversationMessage, message_id)
    if not msg or msg.conversation_id != conversation_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    if msg.sender_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own messages.",
        )

    # Clear participant read pointers referencing this message before deleting
    all_parts_stmt = select(ConversationParticipant).where(
        ConversationParticipant.conversation_id == conversation_id,
    )
    all_parts = (await db.execute(all_parts_stmt)).scalars().all()
    all_user_ids = [p.user_id for p in all_parts]
    for p in all_parts:
        if p.last_read_message_id == message_id:
            p.last_read_message_id = None

    await db.delete(msg)
    await db.commit()

    del_payload = {
        "type": "conversation.message_deleted",
        "conversation_id": conversation_id,
        "message_id": message_id,
    }
    for uid in all_user_ids:
        await connection_manager.publish_to_user(uid, del_payload)

    return None


@router.post("/{conversation_id}/messages/{message_id}/open-snap", response_model=OpenSnapResponse)
async def open_conversation_snap(
    conversation_id: str,
    message_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> OpenSnapResponse:
    """Open an ephemeral View-Once or Allow-Replay Snap message, consuming one view."""
    _, current_user = current

    part_res = await db.execute(
        select(ConversationParticipant).where(
            ConversationParticipant.conversation_id == conversation_id,
            ConversationParticipant.user_id == current_user.id,
        )
    )
    if not part_res.scalars().first():
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not a participant in this conversation.",
        )

    msg = await db.get(ConversationMessage, message_id)
    if not msg or msg.conversation_id != conversation_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Snap message not found.")

    snap_mode = getattr(msg, "snap_mode", "none") or "none"
    if snap_mode == "none":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message is not an ephemeral Snap.")

    max_views = 1 if snap_mode == "view_once" else 2
    current_views = getattr(msg, "snap_view_count", 0) or 0
    if current_views >= max_views:
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="This Snap has already been opened and expired.")

    now = utc_now()
    if msg.sender_id == current_user.id:
        media_urls = list(msg.media_asset_ids or [])
        return OpenSnapResponse(
            message_id=message_id,
            conversation_id=conversation_id,
            snap_mode=snap_mode,
            snap_view_count=current_views,
            snap_viewed_at=msg.snap_viewed_at or now,
            snap_expired=current_views >= max_views,
            media_asset_ids=media_urls,
            body=msg.body or "",
        )

    msg.snap_view_count = current_views + 1
    msg.snap_viewed_at = now
    media_urls = list(msg.media_asset_ids or [])
    new_expired = msg.snap_view_count >= max_views

    # Clear stored media once consumed so it cannot be recovered later
    if new_expired:
        msg.media_asset_ids = []

    await db.commit()

    all_parts_res = await db.execute(
        select(ConversationParticipant.user_id).where(
            ConversationParticipant.conversation_id == conversation_id,
        )
    )
    snap_ws = {
        "type": "conversation.snap_opened",
        "conversation_id": conversation_id,
        "message_id": message_id,
        "opened_by": current_user.id,
        "snap_view_count": msg.snap_view_count,
        "snap_viewed_at": now.isoformat(),
        "snap_expired": new_expired,
    }
    for uid in all_parts_res.scalars().all():
        await connection_manager.publish_to_user(uid, snap_ws)

    return OpenSnapResponse(
        message_id=message_id,
        conversation_id=conversation_id,
        snap_mode=snap_mode,
        snap_view_count=msg.snap_view_count,
        snap_viewed_at=now,
        snap_expired=new_expired,
        media_asset_ids=media_urls,
        body=msg.body or "",
    )
