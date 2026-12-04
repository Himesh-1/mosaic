from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    display_name: str = Field(..., min_length=1, max_length=100)
    device_label: Optional[str] = Field(None, max_length=255)
    device_id: Optional[str] = Field(None, max_length=36)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    device_label: Optional[str] = Field(None, max_length=255)
    device_id: Optional[str] = Field(None, max_length=36)


class GuestJoinRequest(BaseModel):
    display_name: str = Field(..., min_length=1, max_length=100)
    device_label: Optional[str] = Field(None, max_length=255)
    device_id: Optional[str] = Field(None, max_length=36)
    avatar_asset_id: Optional[str] = None


class UserProfile(BaseModel):
    id: str
    username: Optional[str] = None
    email: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    bio: Optional[str] = None
    skills: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    links: List[str] = Field(default_factory=list)
    is_private: bool = False
    is_guest: bool
    email_verified: bool = False
    status: str
    created_at: datetime


class DeviceSessionInfo(BaseModel):
    id: str
    token: Optional[str] = None
    device_id: Optional[str] = None
    device_label: Optional[str] = None
    last_seen_at: datetime
    expires_at: datetime


class SessionDetailResponse(BaseModel):
    id: str
    device_id: Optional[str] = None
    device_label: Optional[str] = None
    user_agent: Optional[str] = None
    last_seen_at: datetime
    expires_at: datetime
    is_current: bool = False


class SessionListResponse(BaseModel):
    sessions: List[SessionDetailResponse]
    total_count: int


class MeResponse(BaseModel):
    user: UserProfile
    session: DeviceSessionInfo


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str = Field(..., min_length=16)
    new_password: str = Field(..., min_length=8)


class VerifyEmailRequest(BaseModel):
    email: Optional[EmailStr] = None


class VerifyEmailConfirmRequest(BaseModel):
    token: str = Field(..., min_length=16)


class StatusMessageResponse(BaseModel):
    message: str
    success: bool = True
