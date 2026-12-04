from datetime import datetime
from typing import Optional, List
from pydantic import BaseModel, Field


class RegisterDeviceRequest(BaseModel):
    device_id: Optional[str] = Field(None, max_length=36, description="Client generated installation UUID")
    device_label: Optional[str] = Field(None, max_length=255)
    client_type: str = Field("browser", max_length=50)
    app_version: Optional[str] = Field(None, max_length=50)


class UpdateDeviceRequest(BaseModel):
    device_label: Optional[str] = Field(None, max_length=255)


class DeviceResponse(BaseModel):
    id: str
    user_id: str
    device_label: Optional[str] = None
    client_type: str
    app_version: Optional[str] = None
    status: str
    registered_at: datetime
    last_active_at: datetime
    revoked_at: Optional[datetime] = None


class DeviceListResponse(BaseModel):
    devices: List[DeviceResponse]
    total_count: int
