from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, model_validator


# --- Event Schedule Schemas ---

class CreateScheduleItemRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    start_time: datetime
    end_time: datetime
    timezone: str = Field("UTC", max_length=50)
    venue_name: Optional[str] = Field(None, max_length=200)
    venue_address: Optional[str] = Field(None, max_length=500)
    organizer_id: Optional[str] = None
    linked_task_id: Optional[str] = None
    status: str = Field("scheduled", max_length=50)
    rsvp_enabled: Optional[bool] = False
    client_mutation_id: Optional[str] = None

    @model_validator(mode="after")
    def validate_times(self) -> "CreateScheduleItemRequest":
        if self.end_time < self.start_time:
            raise ValueError("end_time must be greater than or equal to start_time")
        return self


class UpdateScheduleItemRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=2000)
    start_time: Optional[datetime] = None
    end_time: Optional[datetime] = None
    timezone: Optional[str] = Field(None, max_length=50)
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    organizer_id: Optional[str] = None
    linked_task_id: Optional[str] = None
    status: Optional[str] = Field(None, max_length=50)
    rsvp_enabled: Optional[bool] = None
    client_mutation_id: Optional[str] = None
    base_version: Optional[int] = None

    @model_validator(mode="after")
    def validate_times_if_both(self) -> "UpdateScheduleItemRequest":
        if self.start_time and self.end_time and self.end_time < self.start_time:
            raise ValueError("end_time must be greater than or equal to start_time")
        return self


class RSVPEntry(BaseModel):
    user_id: str
    display_name: str
    status: str  # "going" | "maybe" | "not_going"
    updated_at: datetime


class RSVPSummary(BaseModel):
    going: int = 0
    maybe: int = 0
    not_going: int = 0
    total: int = 0


class RSVPRequest(BaseModel):
    status: str = Field(..., pattern="^(going|maybe|not_going)$")
    client_mutation_id: Optional[str] = None


class ScheduleItemResponse(BaseModel):
    id: str
    space_id: str
    title: str
    description: Optional[str] = None
    start_time: datetime
    end_time: datetime
    timezone: str = "UTC"
    venue_name: Optional[str] = None
    venue_address: Optional[str] = None
    organizer_id: Optional[str] = None
    linked_task_id: Optional[str] = None
    status: str = "scheduled"
    rsvp_enabled: bool = False
    rsvps: List[RSVPEntry] = Field(default_factory=list)
    rsvp_summary: RSVPSummary = Field(default_factory=RSVPSummary)
    my_rsvp: Optional[str] = None
    version: int = 1
    created_by: str
    created_at: datetime
    updated_at: datetime


# --- TripOS Itinerary Schemas ---

class CreateItineraryStopRequest(BaseModel):
    day_number: int = Field(1, ge=1, le=100)
    order_index: int = Field(0, ge=0)
    title: str = Field(..., min_length=1, max_length=200)
    destination: str = Field(..., min_length=1, max_length=200)
    address: Optional[str] = Field(None, max_length=500)
    arrival_time: Optional[datetime] = None
    departure_time: Optional[datetime] = None
    transport_mode: Optional[str] = Field(None, max_length=50)  # flight, train, drive, walk, etc.
    notes: Optional[str] = Field(None, max_length=2000)
    client_mutation_id: Optional[str] = None


class UpdateItineraryStopRequest(BaseModel):
    day_number: Optional[int] = Field(None, ge=1, le=100)
    order_index: Optional[int] = Field(None, ge=0)
    title: Optional[str] = Field(None, min_length=1, max_length=200)
    destination: Optional[str] = Field(None, min_length=1, max_length=200)
    address: Optional[str] = None
    arrival_time: Optional[datetime] = None
    departure_time: Optional[datetime] = None
    transport_mode: Optional[str] = None
    notes: Optional[str] = None
    client_mutation_id: Optional[str] = None
    base_version: Optional[int] = None


class ReorderItineraryRequest(BaseModel):
    day_number: int = Field(..., ge=1)
    stop_ids: List[str] = Field(..., min_length=1)
    client_mutation_id: Optional[str] = None


class ItineraryStopResponse(BaseModel):
    id: str
    space_id: str
    day_number: int
    order_index: int
    title: str
    destination: str
    address: Optional[str] = None
    arrival_time: Optional[datetime] = None
    departure_time: Optional[datetime] = None
    transport_mode: Optional[str] = None
    notes: Optional[str] = None
    version: int = 1
    created_by: str
    created_at: datetime
    updated_at: datetime


# --- TripOS Shared Expenses Schemas ---

class CreateExpenseRequest(BaseModel):
    description: str = Field(..., min_length=1, max_length=200)
    amount_minor: int = Field(..., gt=0, description="Amount in minor units e.g. cents (1000 = $10.00)")
    currency: str = Field("USD", min_length=3, max_length=3)
    payer_id: str
    split_method: str = Field("equal", pattern="^(equal|exact)$")
    participants: List[str] = Field(..., min_length=1)
    shares: Optional[Dict[str, int]] = None  # Required if split_method == "exact"
    category: Optional[str] = Field("other", max_length=50)  # food, lodging, transport, activities, other
    notes: Optional[str] = Field(None, max_length=1000)
    client_mutation_id: Optional[str] = None

    @model_validator(mode="after")
    def validate_shares(self) -> "CreateExpenseRequest":
        self.currency = self.currency.upper()
        if self.split_method == "exact":
            if not self.shares:
                raise ValueError("shares dict is required for exact split_method")
            if sum(self.shares.values()) != self.amount_minor:
                raise ValueError(
                    f"Sum of shares ({sum(self.shares.values())}) must equal expense amount ({self.amount_minor})"
                )
            for p in self.participants:
                if p not in self.shares:
                    raise ValueError(f"Participant {p} missing in shares map")
        return self


class ExpenseItemResponse(BaseModel):
    id: str
    space_id: str
    description: str
    amount_minor: int
    currency: str
    payer_id: str
    payer_name: str
    split_method: str
    participants: List[str]
    shares: Dict[str, int]
    category: str
    notes: Optional[str] = None
    created_by: str
    created_at: datetime


class ParticipantBalance(BaseModel):
    user_id: str
    user_name: str
    total_paid_minor: int
    total_owed_minor: int
    net_balance_minor: int  # paid - owed (positive = owed money, negative = owes money)


class SettlementSuggestion(BaseModel):
    from_user_id: str
    from_user_name: str
    to_user_id: str
    to_user_name: str
    amount_minor: int
    currency: str


class ExpenseSummaryResponse(BaseModel):
    space_id: str
    currency: str
    total_expenses_minor: int
    balances: List[ParticipantBalance]
    suggested_settlements: List[SettlementSuggestion]
    expenses: List[ExpenseItemResponse]


# --- WalkTogether Meeting Points & Check-Ins Schemas ---

class CreateMeetingPointRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    address: Optional[str] = Field(None, max_length=500)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    meeting_time: Optional[datetime] = None
    instructions: Optional[str] = Field(None, max_length=2000)
    client_mutation_id: Optional[str] = None


class MeetingPointResponse(BaseModel):
    id: str
    space_id: str
    name: str
    description: Optional[str] = None
    address: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    meeting_time: Optional[datetime] = None
    instructions: Optional[str] = None
    created_by: str
    created_at: datetime


class CreateCheckInRequest(BaseModel):
    meeting_point_id: str
    note: Optional[str] = Field(None, max_length=500)
    client_mutation_id: Optional[str] = None


class CheckInResponse(BaseModel):
    id: str
    space_id: str
    meeting_point_id: str
    user_id: str
    user_name: str
    checked_in_at: datetime
    note: Optional[str] = None


# --- WalkTogether Location Sharing Schemas ---

class StartLocationSessionRequest(BaseModel):
    consent_given: bool = Field(..., description="Must explicitly provide consent to share location")
    duration_minutes: int = Field(60, ge=5, le=720, description="Max session duration in minutes (max 12h)")
    initial_latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    initial_longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    client_mutation_id: Optional[str] = None

    @model_validator(mode="after")
    def validate_consent(self) -> "StartLocationSessionRequest":
        if not self.consent_given:
            raise ValueError("Consent must be explicitly given to start location sharing")
        return self


class UpdateLocationRequest(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    client_mutation_id: Optional[str] = None


class LocationSessionResponse(BaseModel):
    id: str
    space_id: str
    user_id: str
    user_name: str
    active: bool
    expires_at: datetime
    revoked_at: Optional[datetime] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    last_updated_at: Optional[datetime] = None


# --- Emergency & Resilience Plan Schemas ---

class EmergencyContact(BaseModel):
    user_id: str
    name: str
    role: str
    contact_info: Optional[str] = None


class EmergencyPlanResponse(BaseModel):
    space_id: str
    space_title: str
    template: str
    primary_meeting_points: List[MeetingPointResponse]
    essential_contacts: List[EmergencyContact]
    upcoming_schedule: List[ScheduleItemResponse]
    emergency_notes: List[str]
    last_synced_at: datetime


# --- Event Overview & Recap Schemas ---

class EventOverviewResponse(BaseModel):
    space_id: str
    title: str
    description: Optional[str] = None
    template: str
    status: str
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    member_count: int = 0
    next_schedule_item: Optional[ScheduleItemResponse] = None
    today_schedule_count: int = 0
    pending_tasks_count: int = 0
    completed_tasks_count: int = 0
    pending_decisions_count: int = 0
    meeting_points_count: int = 0
    active_location_shares_count: int = 0


class EventRecapResponse(BaseModel):
    space_id: str
    title: str
    template: str
    status: str
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    total_schedule_items: int = 0
    completed_tasks: List[str] = []
    recorded_decisions: List[Dict[str, Any]] = []
    poll_results: List[Dict[str, Any]] = []
    media_previews: List[Dict[str, Any]] = []
    total_media_count: int = 0
    total_expenses_minor: int = 0
    currency: str = "USD"
    recap_generated_at: datetime
