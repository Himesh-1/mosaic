from typing import Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, update, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from apps.api.src.auth.session import get_current_user_and_session
from apps.api.src.database import get_db
from apps.api.src.models.notification import Notification
from apps.api.src.models.session import DeviceSession
from apps.api.src.models.user import User
from apps.api.src.schemas.activity import EventActorInfo
from apps.api.src.schemas.notification import (
    MarkReadResponse,
    NotificationListResponse,
    NotificationResponse,
)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


def build_notification_response(notification: Notification) -> NotificationResponse:
    actor_info = None
    if notification.actor:
        actor_info = EventActorInfo(
            id=notification.actor.id,
            display_name=notification.actor.display_name,
            avatar_asset_id=notification.actor.avatar_asset_id,
        )
    return NotificationResponse(
        id=notification.id,
        user_id=notification.user_id,
        space_id=notification.space_id,
        actor_id=notification.actor_id,
        type=notification.type,
        title=notification.title,
        body=notification.body,
        reference_id=notification.reference_id,
        is_read=notification.is_read,
        created_at=notification.created_at,
        actor=actor_info,
    )


@router.get("", response_model=NotificationListResponse)
async def list_notifications(
    space_id: Optional[str] = Query(None, description="Optional space filter"),
    unread_only: bool = Query(False, description="Filter for unread notifications only"),
    limit: int = Query(50, ge=1, le=100),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> NotificationListResponse:
    _, user = current

    stmt = (
        select(Notification)
        .options(selectinload(Notification.actor))
        .where(Notification.user_id == user.id)
    )
    if space_id:
        stmt = stmt.where(Notification.space_id == space_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))

    stmt = stmt.order_by(Notification.created_at.desc()).limit(limit)
    result = await db.execute(stmt)
    notifications = result.scalars().all()

    # Count unread
    count_stmt = select(func.count(Notification.id)).where(
        Notification.user_id == user.id,
        Notification.is_read.is_(False),
    )
    if space_id:
        count_stmt = count_stmt.where(Notification.space_id == space_id)
    count_res = await db.execute(count_stmt)
    unread_count = count_res.scalar_one()

    items = [build_notification_response(n) for n in notifications]
    return NotificationListResponse(
        notifications=items,
        unread_count=unread_count,
        total_count=len(items),
    )


@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: str,
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> NotificationResponse:
    _, user = current
    stmt = (
        select(Notification)
        .options(selectinload(Notification.actor))
        .where(
            Notification.id == notification_id,
            Notification.user_id == user.id,
        )
    )
    result = await db.execute(stmt)
    notification = result.scalars().first()

    if not notification:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")

    notification.is_read = True
    await db.commit()
    await db.refresh(notification)

    return build_notification_response(notification)


@router.post("/mark-all-read", response_model=MarkReadResponse)
async def mark_all_notifications_read(
    space_id: Optional[str] = Query(None, description="Optional space filter"),
    current: Tuple[DeviceSession, User] = Depends(get_current_user_and_session),
    db: AsyncSession = Depends(get_db),
) -> MarkReadResponse:
    _, user = current

    stmt = (
        update(Notification)
        .where(
            Notification.user_id == user.id,
            Notification.is_read.is_(False),
        )
        .values(is_read=True)
    )
    if space_id:
        stmt = stmt.where(Notification.space_id == space_id)

    result = await db.execute(stmt)
    await db.commit()

    return MarkReadResponse(updated_count=result.rowcount or 0, success=True)
