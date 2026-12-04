from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field


class SponsorItem(BaseModel):
    id: str
    name: str
    tier: str = "partner"  # title, gold, silver, partner
    logo_url: Optional[str] = None
    website_url: Optional[str] = None


class CreateSpaceRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    template: str = Field("gathering", description="Template/purpose: trip, event, team, gathering, custom")
    space_type: Optional[str] = Field(None, description="Space type: personal, event, team, community")
    parent_space_id: Optional[str] = None
    is_public: Optional[bool] = False
    enabled_capabilities: Optional[List[str]] = None
    description: Optional[str] = None
    cover_color: Optional[str] = "#246A5A"
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    custom_slug: Optional[str] = Field(None, max_length=100, description="Custom event vanity slug, e.g. hackfest26")
    entry_pin: Optional[str] = Field(None, max_length=16, description="6-character quick join pin, e.g. FEST26")
    event_type: Optional[str] = Field(None, description="Event type: hackathon, wedding, fest, concert, conference, gathering")
    sponsors: Optional[List[SponsorItem]] = None


class UpdateSpaceRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    description: Optional[str] = None
    space_type: Optional[str] = None
    parent_space_id: Optional[str] = None
    is_public: Optional[bool] = None
    enabled_capabilities: Optional[List[str]] = None
    cover_color: Optional[str] = None
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    custom_slug: Optional[str] = None
    entry_pin: Optional[str] = None
    event_type: Optional[str] = None
    sponsors: Optional[List[SponsorItem]] = None
    client_mutation_id: Optional[str] = None
    base_version: Optional[int] = None


class SpaceResponse(BaseModel):
    id: str
    slug: str
    custom_slug: Optional[str] = None
    entry_pin: Optional[str] = None
    space_type: str = "personal"
    parent_space_id: Optional[str] = None
    is_public: bool = False
    enabled_capabilities: List[str] = ["timeline", "chat", "gallery", "organize", "bills"]
    event_type: str = "gathering"
    title: str
    description: Optional[str] = None
    template: str
    cover_asset_id: Optional[str] = None
    cover_color: Optional[str] = None
    version: int = 1
    status: str
    created_by: str
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    lifecycle_status: str = "live_event"
    sponsors: List[SponsorItem] = []
    created_at: datetime
    completed_at: Optional[datetime] = None
    current_role: str
    member_count: int = 0
    session_token: Optional[str] = None


class ParticipantProfile(BaseModel):
    user_id: str
    username: Optional[str] = None
    display_name: str
    avatar_asset_id: Optional[str] = None
    role: str
    role_tag: Optional[str] = None
    skills: List[str] = []
    interests: List[str] = []
    bio: Optional[str] = None
    joined_at: datetime
    presence_status: str = "offline"


class ParticipantListResponse(BaseModel):
    space_id: str
    participants: List[ParticipantProfile]
    total_count: int


class SpaceSummary(BaseModel):
    id: str
    slug: str
    custom_slug: Optional[str] = None
    entry_pin: Optional[str] = None
    event_type: str = "gathering"
    title: str
    template: str
    cover_color: Optional[str] = None
    status: str
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    created_at: datetime
    current_role: str
    member_count: int


class SpaceSummaryDetailResponse(BaseModel):
    space_id: str
    title: str
    template: str
    status: str
    cover_color: Optional[str] = None
    member_count: int
    message_count: int
    asset_count: int
    total_asset_bytes: int
    poll_count: int
    checklist_count: int
    completed_checklist_items: int
    decision_count: int = 0
    key_decisions: List[Dict[str, Any]] = []
    key_tasks: List[str] = []
    media_previews: List[Dict[str, Any]] = []
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    created_at: datetime
    completed_at: Optional[datetime] = None
    duration_seconds: Optional[int] = None


class SpaceExportResponse(BaseModel):
    space: SpaceResponse
    members: List[Dict[str, Any]]
    activity_events: List[Dict[str, Any]]
    artifacts: List[Dict[str, Any]]
    decisions: List[Dict[str, Any]] = []
    assets: List[Dict[str, Any]]
    exported_at: datetime
