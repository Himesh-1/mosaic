from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field


class CapabilityStatus(BaseModel):
    supported: bool = True
    permitted: bool = True
    status: str = Field("ready", description="ready, unavailable, or restricted")
    details: Optional[Dict[str, Any]] = None


class RegisterCapabilitiesRequest(BaseModel):
    device_id: str = Field(..., min_length=1, max_length=64)
    device_label: Optional[str] = Field(None, max_length=100)
    client_type: str = Field("browser", max_length=50)
    capabilities: Dict[str, CapabilityStatus] = Field(
        default_factory=dict,
        description="Dictionary of capability types (e.g. display, audio, vibrate, countdown, sensors) mapped to status"
    )


class DeviceCapabilityRecord(BaseModel):
    device_id: str
    user_id: str
    device_label: Optional[str] = None
    client_type: str = "browser"
    capabilities: Dict[str, CapabilityStatus]
    last_reported_at: datetime


class DeviceCapabilityListResponse(BaseModel):
    devices: List[DeviceCapabilityRecord]
    total_count: int


class OrchestraAction(BaseModel):
    id: str = Field(..., description="Unique action identifier")
    action_type: str = Field(..., description="visual_cue, audio_chime, vibration, countdown_sync, role_prompt")
    target_type: str = Field("all", description="all, device, role, or team")
    target_id: Optional[str] = Field(None, description="Target device ID, role name, or team name")
    parameters: Dict[str, Any] = Field(default_factory=dict)
    sequence: int = 1
    timeout_seconds: int = Field(30, ge=1, le=600)


class CreateOrchestraSessionRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    action_plan: List[OrchestraAction] = Field(default_factory=list)


class AcknowledgeActionRequest(BaseModel):
    device_id: str
    status: str = Field(..., description="delivered, acknowledged, executed, failed")
    client_time: Optional[datetime] = None
    error_message: Optional[str] = None


class UpdateOrchestraStatusRequest(BaseModel):
    status: str = Field(..., description="configuring, ready, running, paused, completed, cancelled")


class OrchestraSessionResponse(BaseModel):
    id: str
    space_id: str
    title: str
    description: Optional[str] = None
    status: str = "created"
    host_user_id: str
    action_plan: List[OrchestraAction]
    current_action_index: int = 0
    action_states: Dict[str, Dict[str, str]] = Field(
        default_factory=dict,
        description="action_id -> {device_id -> status}"
    )
    created_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
