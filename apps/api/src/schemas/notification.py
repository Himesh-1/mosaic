from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel
from apps.api.src.schemas.activity import EventActorInfo


class NotificationResponse(BaseModel):
    id: str
    user_id: str
    space_id: Optional[str] = None
    actor_id: Optional[str] = None
    type: str
    title: str
    body: str
    reference_id: Optional[str] = None
    is_read: bool
    created_at: datetime
    actor: Optional[EventActorInfo] = None


class NotificationListResponse(BaseModel):
    notifications: List[NotificationResponse]
    unread_count: int
    total_count: int


class MarkReadResponse(BaseModel):
    updated_count: int
    success: bool = True
