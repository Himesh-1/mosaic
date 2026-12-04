from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class ValidationIssue(BaseModel):
    level: str = Field(..., description="error or warning")
    path: str
    message: str


class ValidationResult(BaseModel):
    is_valid: bool
    errors: List[ValidationIssue] = Field(default_factory=list)
    warnings: List[ValidationIssue] = Field(default_factory=list)


class CreateCreatorDraftRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    template_type: str = Field("custom", description="scavenger_hunt, mystery_trail, trivia_trail, team_competition, multi_stage_adventure, photo_challenge, custom")
    stages: List[Dict[str, Any]] = Field(default_factory=list)
    rules: List[Dict[str, Any]] = Field(default_factory=list)
    visibility: str = Field("members", description="private, members, community")


class UpdateCreatorDraftRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = None
    template_type: Optional[str] = None
    stages: Optional[List[Dict[str, Any]]] = None
    rules: Optional[List[Dict[str, Any]]] = None
    visibility: Optional[str] = None


class PublishGameVersionRequest(BaseModel):
    version_tag: str = Field(..., min_length=1, max_length=20, description="e.g. v1.0, v1.1")
    release_notes: Optional[str] = Field(None, max_length=500)


class PublishedGameVersionResponse(BaseModel):
    id: str
    game_id: str
    space_id: str
    version_tag: str
    title: str
    description: Optional[str] = None
    template_type: str
    stages: List[Dict[str, Any]]
    rules: List[Dict[str, Any]]
    visibility: str
    created_by: str
    published_at: datetime
    version_hash: str


class CreatorTemplateResponse(BaseModel):
    template_type: str
    name: str
    description: str
    category: str
    required_capabilities: List[str]
    default_stages: List[Dict[str, Any]]
    default_rules: List[Dict[str, Any]]


class CloneGameRequest(BaseModel):
    target_space_id: str
    new_title: Optional[str] = None


class GameDiscoveryItem(BaseModel):
    game_id: str
    title: str
    description: Optional[str] = None
    template_type: str
    latest_version: str
    creator_name: str
    published_at: datetime
    play_count: int = 0
