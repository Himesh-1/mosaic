import logging
from typing import List, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload
from sqlalchemy.orm.attributes import flag_modified

from apps.api.src.auth.permissions import get_active_membership
from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.channel import Channel, ChannelMessage
from apps.api.src.models.membership import Membership
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.space import Space
from apps.api.src.models.user import User
from apps.api.src.schemas.channel import (
    ChannelCreateRequest,
    ChannelMessageResponse,
    ChannelResponse,
    CreateChannelMessageRequest,
    SenderProfile,
    ToggleReactionRequest,
)
from apps.api.src.services.activity import connection_manager
from apps.api.src.services.channels import seed_space_channels

logger = logging.getLogger("mosaic.channels")

router = APIRouter(prefix="/spaces/{space_id}/channels", tags=["Channels"])


async def _get_space_and_verify_access(
    space_id: str,
    user: User,
    db: AsyncSession,
) -> Tuple[Space, Optional[Membership]]:
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    membership = res.scalars().first()

    # If not a member, check if space is public or event/community allowing viewing
    if not membership and not (space.is_public or space.space_type in ("event", "community")):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have access to this Space.",
        )

    return space, membership


@router.get("", response_model=List[ChannelResponse])
async def list_channels(
    space_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[ChannelResponse]:
    """List all channels for a space, ordered by position and creation date."""
    _, user = current
    space, _ = await _get_space_and_verify_access(space_id, user, db)

    stmt = select(Channel).where(Channel.space_id == space_id).order_by(Channel.position.asc(), Channel.created_at.asc())
    res = await db.execute(stmt)
    channels = res.scalars().all()

    if not channels:
        # Seed default channels dynamically if none exist
        seeded = await seed_space_channels(db, space)
        await db.commit()
        channels = seeded

    return [ChannelResponse.model_validate(c) for c in channels]


@router.post("", response_model=ChannelResponse, status_code=status.HTTP_201_CREATED)
async def create_channel(
    space_id: str,
    payload: ChannelCreateRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ChannelResponse:
    """Create a topic channel in a space. Requires host or active member."""
    _, user = current
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Space is completed and read-only.",
        )

    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    membership = res.scalars().first()
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Must be an active member or host to create a channel.",
        )

    clean_name = payload.name.strip().lstrip("#").lower().replace(" ", "-")
    if not clean_name:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Channel name cannot be empty.")

    ch_type = payload.type or "chat"
    if ch_type == "announcement" and membership.role != "host":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only space hosts can create announcement channels.",
        )

    # Check for duplicate channel name within this space
    dup = await db.scalar(
        select(Channel.id).where(Channel.space_id == space_id, Channel.name == clean_name)
    )
    if dup:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Channel #{clean_name} already exists in this space.",
        )

    # Determine position if not given
    pos = payload.position
    if pos is None or pos == 0:
        max_pos = await db.scalar(select(func.coalesce(func.max(Channel.position), 0)).where(Channel.space_id == space_id))
        pos = (max_pos or 0) + 1

    channel = Channel(
        space_id=space_id,
        name=clean_name,
        type=ch_type,
        topic=payload.topic,
        position=pos,
        is_private=bool(payload.is_private),
    )
    db.add(channel)
    await db.commit()
    await db.refresh(channel)

    resp = ChannelResponse.model_validate(channel)
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "channel_created",
            "space_id": space_id,
            "data": resp.model_dump(mode="json"),
        },
    )
    return resp


@router.get("/{channel_id}/messages", response_model=List[ChannelMessageResponse])
async def list_channel_messages(
    space_id: str,
    channel_id: str,
    limit: int = Query(50, ge=1, le=100),
    before: Optional[str] = Query(None, description="Fetch messages before this message ID"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> List[ChannelMessageResponse]:
    """Fetch paginated messages for a channel with sender profile details."""
    _, user = current
    await _get_space_and_verify_access(space_id, user, db)

    channel = await db.get(Channel, channel_id)
    if not channel or channel.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found in this space.")

    stmt = (
        select(ChannelMessage)
        .options(joinedload(ChannelMessage.sender))
        .where(ChannelMessage.channel_id == channel_id)
    )

    if before:
        before_msg = await db.get(ChannelMessage, before)
        if before_msg:
            stmt = stmt.where(ChannelMessage.created_at < before_msg.created_at)

    # Fetch newest messages first, then reverse to chronological order for client display
    stmt = stmt.order_by(ChannelMessage.created_at.desc()).limit(limit)
    res = await db.execute(stmt)
    messages = list(reversed(res.scalars().all()))

    result = []
    for msg in messages:
        sender_profile = None
        if msg.sender:
            sender_profile = SenderProfile(
                id=msg.sender.id,
                display_name=msg.sender.display_name,
                username=msg.sender.username,
                avatar_asset_id=msg.sender.avatar_asset_id,
            )
        result.append(
            ChannelMessageResponse(
                id=msg.id,
                channel_id=msg.channel_id,
                sender_id=msg.sender_id,
                sender=sender_profile,
                body=msg.body,
                media_asset_ids=msg.media_asset_ids or [],
                reactions=msg.reactions or {},
                reply_to_id=msg.reply_to_id,
                created_at=msg.created_at,
                updated_at=msg.updated_at,
            )
        )
    return result


@router.post("/{channel_id}/messages", response_model=ChannelMessageResponse, status_code=status.HTTP_201_CREATED)
async def send_channel_message(
    space_id: str,
    channel_id: str,
    payload: CreateChannelMessageRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> ChannelMessageResponse:
    """Send a message to a channel with WebSocket broadcast. Enforces announcement permissions."""
    _, user = current
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Space is completed and read-only.",
        )

    channel = await db.get(Channel, channel_id)
    if not channel or channel.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found in this space.")

    # Membership verification
    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    membership = res.scalars().first()
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Must be a member to send messages.")

    # Permission check: In announcement channels, only hosts can post
    if channel.type == "announcement" and membership.role != "host":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only event organizers and hosts can post announcements.",
        )

    if not payload.body or not payload.body.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Message body cannot be empty.")

    # Verify reply_to if specified
    if payload.reply_to_id:
        reply_msg = await db.get(ChannelMessage, payload.reply_to_id)
        if not reply_msg or reply_msg.channel_id != channel_id:
            payload.reply_to_id = None

    msg = ChannelMessage(
        channel_id=channel_id,
        sender_id=user.id,
        body=payload.body.strip(),
        media_asset_ids=payload.media_asset_ids or [],
        reactions={},
        reply_to_id=payload.reply_to_id,
    )
    db.add(msg)
    await db.commit()
    await db.refresh(msg)

    sender_profile = SenderProfile(
        id=user.id,
        display_name=user.display_name,
        username=user.username,
        avatar_asset_id=user.avatar_asset_id,
    )

    resp = ChannelMessageResponse(
        id=msg.id,
        channel_id=msg.channel_id,
        sender_id=msg.sender_id,
        sender=sender_profile,
        body=msg.body,
        media_asset_ids=msg.media_asset_ids or [],
        reactions=msg.reactions or {},
        reply_to_id=msg.reply_to_id,
        created_at=msg.created_at,
        updated_at=msg.updated_at,
    )

    # Broadcast via WebSocket
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "channel_message",
            "space_id": space_id,
            "channel_id": channel_id,
            "data": resp.model_dump(mode="json"),
        },
    )

    return resp


@router.post("/{channel_id}/messages/{message_id}/reactions")
async def toggle_channel_reaction(
    space_id: str,
    channel_id: str,
    message_id: str,
    payload: ToggleReactionRequest,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    """Toggle emoji reaction on a channel message."""
    _, user = current
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Space is completed and read-only.",
        )

    channel = await db.get(Channel, channel_id)
    if not channel or channel.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found.")

    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    if not res.scalars().first():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Must be a space member to react.")

    msg = await db.get(ChannelMessage, message_id)
    if not msg or msg.channel_id != channel_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    emoji = payload.emoji.strip() if payload.emoji else ""
    if not emoji:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Emoji cannot be empty.")

    reactions = dict(msg.reactions or {})
    user_list = list(reactions.get(emoji, []))

    if user.id in user_list:
        user_list.remove(user.id)
        if user_list:
            reactions[emoji] = user_list
        else:
            reactions.pop(emoji, None)
    else:
        user_list.append(user.id)
        reactions[emoji] = user_list

    msg.reactions = reactions
    flag_modified(msg, "reactions")
    await db.commit()
    await db.refresh(msg)

    # Broadcast reaction change
    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "channel_reaction",
            "space_id": space_id,
            "channel_id": channel_id,
            "message_id": message_id,
            "reactions": msg.reactions,
        },
    )

    return {"reactions": msg.reactions}


@router.delete("/{channel_id}/messages/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_channel_message(
    space_id: str,
    channel_id: str,
    message_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
):
    """Delete a channel message (allowed for message author or Space host)."""
    _, user = current
    space = await db.get(Space, space_id)
    if not space:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Space not found.")

    if space.status in ("completed", "archived", "expired"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Space is completed and read-only.",
        )

    channel = await db.get(Channel, channel_id)
    if not channel or channel.space_id != space_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Channel not found.")

    stmt = select(Membership).where(
        Membership.space_id == space_id,
        Membership.user_id == user.id,
        Membership.removed_at.is_(None),
    )
    res = await db.execute(stmt)
    membership = res.scalars().first()
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Must be a space member.")

    msg = await db.get(ChannelMessage, message_id)
    if not msg or msg.channel_id != channel_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Message not found.")

    if msg.sender_id != user.id and membership.role != "host":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the sender or Space host can delete this message.",
        )

    from sqlalchemy import update
    await db.execute(
        update(ChannelMessage)
        .where(ChannelMessage.channel_id == channel_id, ChannelMessage.reply_to_id == message_id)
        .values(reply_to_id=None)
    )
    await db.delete(msg)
    await db.commit()

    await connection_manager.broadcast_to_space(
        space_id,
        {
            "type": "channel_message_deleted",
            "space_id": space_id,
            "channel_id": channel_id,
            "message_id": message_id,
        },
    )
    return None
