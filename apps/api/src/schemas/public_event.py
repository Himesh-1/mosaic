from datetime import datetime
from typing import Literal, Optional
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import BaseModel, ConfigDict, Field, model_validator


def _sanitize_banner_url(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    cleaned = value.strip()
    if not cleaned:
        return None
    lower = cleaned.lower()
    allowed_prefixes = (
        "https://",
        "http://",
        "/",
        "data:image/png",
        "data:image/jpeg",
        "data:image/jpg",
        "data:image/webp",
        "data:image/gif",
    )
    if not lower.startswith(allowed_prefixes):
        raise ValueError(
            "Banner image must be an http(s) URL, relative asset path, or PNG/JPEG/WebP/GIF image."
        )
    return cleaned


class PublicEventFields(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: str = Field(min_length=2, max_length=200)
    short_description: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=10000)
    category: Optional[str] = Field(default=None, max_length=80)
    tags: list[str] = Field(default_factory=list, max_length=8)
    banner_url: Optional[str] = Field(default=None, max_length=1_500_000)
    starts_at: datetime
    ends_at: datetime
    time_zone: str = Field(min_length=1, max_length=64)
    venue_name: Optional[str] = Field(default=None, max_length=200)
    address: Optional[str] = Field(default=None, max_length=300)
    city: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, max_length=120)
    country: Optional[str] = Field(default=None, max_length=120)
    associated_space_id: Optional[str] = Field(default=None, min_length=36, max_length=36)
    visibility: Literal["public", "private"] = "public"
    registration_policy: Literal["disabled", "open", "approval"] = "disabled"

    @model_validator(mode="after")
    def validate_event_fields(self):
        if self.starts_at.tzinfo is None or self.ends_at.tzinfo is None:
            raise ValueError("Event start and end times must include a time zone offset.")
        if self.ends_at <= self.starts_at:
            raise ValueError("Event end time must be after its start time.")
        try:
            ZoneInfo(self.time_zone)
        except ZoneInfoNotFoundError as exc:
            raise ValueError("Enter a valid IANA time zone, such as Asia/Kolkata.") from exc
        if any(not tag.strip() or len(tag.strip()) > 40 for tag in self.tags):
            raise ValueError("Each tag must contain 1 to 40 characters.")
        self.title = self.title.strip()
        if len(self.title) < 2:
            raise ValueError("Event title must contain at least 2 characters.")
        for field_name in (
            "short_description", "description", "category", "venue_name", "address", "city", "region", "country"
        ):
            value = getattr(self, field_name)
            if value is not None:
                setattr(self, field_name, value.strip() or None)
        self.tags = [tag.strip() for tag in self.tags]
        self.banner_url = _sanitize_banner_url(self.banner_url)
        return self


class CreatePublicEventRequest(PublicEventFields):
    pass


class UpdatePublicEventRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    short_description: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=10000)
    category: Optional[str] = Field(default=None, max_length=80)
    tags: Optional[list[str]] = Field(default=None, max_length=8)
    banner_url: Optional[str] = Field(default=None, max_length=1_500_000)
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    time_zone: Optional[str] = Field(default=None, min_length=1, max_length=64)
    venue_name: Optional[str] = Field(default=None, max_length=200)
    address: Optional[str] = Field(default=None, max_length=300)
    city: Optional[str] = Field(default=None, max_length=120)
    region: Optional[str] = Field(default=None, max_length=120)
    country: Optional[str] = Field(default=None, max_length=120)
    associated_space_id: Optional[str] = Field(default=None, min_length=36, max_length=36)
    visibility: Optional[Literal["public", "private"]] = None
    registration_policy: Optional[Literal["disabled", "open", "approval"]] = None

    @model_validator(mode="after")
    def validate_supplied_fields(self):
        if not self.model_fields_set:
            raise ValueError("At least one Event field must be supplied.")
        if self.starts_at is not None and self.starts_at.tzinfo is None:
            raise ValueError("Event start time must include a time zone offset.")
        if self.ends_at is not None and self.ends_at.tzinfo is None:
            raise ValueError("Event end time must include a time zone offset.")
        if self.starts_at is not None and self.ends_at is not None and self.ends_at <= self.starts_at:
            raise ValueError("Event end time must be after its start time.")
        if self.time_zone is not None:
            try:
                ZoneInfo(self.time_zone)
            except ZoneInfoNotFoundError as exc:
                raise ValueError("Enter a valid IANA time zone, such as Asia/Kolkata.") from exc
        if self.tags is not None and any(not tag.strip() or len(tag.strip()) > 40 for tag in self.tags):
            raise ValueError("Each tag must contain 1 to 40 characters.")
        if self.title is not None:
            self.title = self.title.strip()
            if len(self.title) < 2:
                raise ValueError("Event title must contain at least 2 characters.")
        for field_name in (
            "short_description", "description", "category", "venue_name", "address", "city", "region", "country"
        ):
            value = getattr(self, field_name)
            if value is not None:
                setattr(self, field_name, value.strip() or None)
        if self.tags is not None:
            self.tags = [tag.strip() for tag in self.tags]
        if "banner_url" in self.model_fields_set:
            self.banner_url = _sanitize_banner_url(self.banner_url)
        return self


class PublicEventResponse(BaseModel):
    id: str
    slug: str
    title: str
    short_description: Optional[str]
    description: Optional[str]
    category: Optional[str]
    tags: list[str]
    banner_url: Optional[str] = None
    starts_at: datetime
    ends_at: datetime
    time_zone: str
    venue_name: Optional[str]
    address: Optional[str]
    city: Optional[str]
    region: Optional[str]
    country: Optional[str]
    organizer_name: str
    status: Literal["upcoming", "ongoing", "completed", "cancelled"]
    registration_policy: Literal["disabled", "open", "approval"]
    registration_open: bool


class OrganizerEventResponse(PublicEventResponse):
    visibility: Literal["public", "private"]
    publication_status: Literal["draft", "published", "unpublished"]
    lifecycle_status: Literal["scheduled", "cancelled", "completed"]
    associated_space_id: Optional[str]


class PublicEventListResponse(BaseModel):
    items: list[PublicEventResponse]
    categories: list[str]
    total: int
    limit: int
    offset: int


class OrganizerEventListResponse(BaseModel):
    items: list[OrganizerEventResponse]
    total: int


class EventRegistrationResponse(BaseModel):
    id: str
    event_id: str
    status: Literal["pending", "registered", "rejected", "cancelled"]
    created_at: datetime
    updated_at: datetime
    reviewed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None
    associated_space_id: Optional[str] = None


class OrganizerRegistrationItem(BaseModel):
    id: str
    attendee_name: str
    status: Literal["pending", "registered", "rejected", "cancelled"]
    created_at: datetime
    updated_at: datetime
    reviewed_at: Optional[datetime] = None
    cancelled_at: Optional[datetime] = None


class RegistrationCounts(BaseModel):
    pending: int = 0
    registered: int = 0
    rejected: int = 0
    cancelled: int = 0


class OrganizerRegistrationListResponse(BaseModel):
    items: list[OrganizerRegistrationItem]
    total: int
    counts: RegistrationCounts
    limit: int
    offset: int


class MyRegistrationItem(BaseModel):
    registration: EventRegistrationResponse
    event: PublicEventResponse


class MyRegistrationListResponse(BaseModel):
    items: list[MyRegistrationItem]
    total: int
    limit: int
    offset: int
