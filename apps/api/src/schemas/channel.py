from datetime import datetime
from typing import Optional, List, Dict
from pydantic import BaseModel, ConfigDict, Field


class SenderProfile(BaseModel):
    id: str
    display_name: str
    username: Optional[str] = None
    avatar_asset_id: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ChannelCreateRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    type: str = Field("chat", description="chat, announcement, voice, forum")
    topic: Optional[str] = None
    position: Optional[int] = 0
    is_private: Optional[bool] = False


class ChannelResponse(BaseModel):
    id: str
    space_id: str
    name: str
    type: str
    topic: Optional[str] = None
    position: int = 0
    is_private: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class CreateChannelMessageRequest(BaseModel):
    body: str = Field(..., min_length=1)
    media_asset_ids: Optional[List[str]] = Field(default_factory=list)
    reply_to_id: Optional[str] = None


class ChannelMessageResponse(BaseModel):
    id: str
    channel_id: str
    sender_id: str
    sender: Optional[SenderProfile] = None
    body: str
    media_asset_ids: List[str] = Field(default_factory=list)
    reactions: Dict[str, List[str]] = Field(default_factory=dict)
    reply_to_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ToggleReactionRequest(BaseModel):
    emoji: str = Field(..., min_length=1, max_length=32)


class TeamMemberInfo(BaseModel):
    user_id: str
    role: str
    display_name: str
    username: Optional[str] = None
    avatar_asset_id: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class CreateTeamRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = None
    member_ids: Optional[List[str]] = Field(default_factory=list)


class TeamSummaryResponse(BaseModel):
    id: str
    parent_space_id: Optional[str] = None
    title: str
    description: Optional[str] = None
    space_type: str = "team"
    created_by: str
    created_at: datetime
    members: List[TeamMemberInfo] = Field(default_factory=list)

    model_config = ConfigDict(from_attributes=True)
