from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, model_validator


class TicketTypeInput(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str = Field(min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, max_length=500)
    price_minor: int = Field(ge=0, le=100_000_000)
    currency: Literal["INR"]
    quantity_total: int = Field(ge=0, le=1_000_000)
    max_per_order: int = Field(default=10, ge=1, le=10)
    max_per_attendee: int = Field(default=10, ge=1, le=20)
    sales_starts_at: Optional[datetime] = None
    sales_ends_at: Optional[datetime] = None
    enabled: bool = True

    @model_validator(mode="after")
    def validate_ticket_type(self):
        self.name = self.name.strip()
        if len(self.name) < 2:
            raise ValueError("Ticket type name must contain at least 2 characters.")
        if self.description is not None:
            self.description = self.description.strip() or None
        for field in ("sales_starts_at", "sales_ends_at"):
            value = getattr(self, field)
            if value is not None and value.tzinfo is None:
                raise ValueError("Ticket sales dates must include a time zone offset.")
        if self.sales_starts_at and self.sales_ends_at and self.sales_ends_at <= self.sales_starts_at:
            raise ValueError("Ticket sales must end after they start.")
        return self


class CreateTicketTypeRequest(TicketTypeInput):
    pass


class UpdateTicketTypeRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: Optional[str] = Field(default=None, min_length=2, max_length=80)
    description: Optional[str] = Field(default=None, max_length=500)
    price_minor: Optional[int] = Field(default=None, ge=0, le=100_000_000)
    currency: Optional[Literal["INR"]] = None
    quantity_total: Optional[int] = Field(default=None, ge=0, le=1_000_000)
    max_per_order: Optional[int] = Field(default=None, ge=1, le=10)
    max_per_attendee: Optional[int] = Field(default=None, ge=1, le=20)
    sales_starts_at: Optional[datetime] = None
    sales_ends_at: Optional[datetime] = None
    enabled: Optional[bool] = None

    @model_validator(mode="after")
    def validate_changes(self):
        if not self.model_fields_set:
            raise ValueError("At least one ticket type field must be supplied.")
        for field in ("name", "description"):
            value = getattr(self, field)
            if value is not None:
                value = value.strip()
                if field == "name" and len(value) < 2:
                    raise ValueError("Ticket type name must contain at least 2 characters.")
                setattr(self, field, value or None)
        for field in ("sales_starts_at", "sales_ends_at"):
            value = getattr(self, field)
            if value is not None and value.tzinfo is None:
                raise ValueError("Ticket sales dates must include a time zone offset.")
        if self.sales_starts_at and self.sales_ends_at and self.sales_ends_at <= self.sales_starts_at:
            raise ValueError("Ticket sales must end after they start.")
        return self


class TicketTypeResponse(BaseModel):
    id: str
    event_id: str
    name: str
    description: Optional[str]
    price_minor: int
    currency: Literal["INR"]
    quantity_total: int
    available_quantity: int
    max_per_order: int
    max_per_attendee: int
    sales_starts_at: Optional[datetime]
    sales_ends_at: Optional[datetime]
    enabled: bool
    sales_status: Literal["upcoming", "on_sale", "sold_out", "closed", "disabled"]
    payment_available: bool


class TicketTypeListResponse(BaseModel):
    items: list[TicketTypeResponse]


class TicketOrderLineRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    ticket_type_id: str = Field(min_length=36, max_length=36)
    quantity: int = Field(ge=1, le=10)


class CreateTicketOrderRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[TicketOrderLineRequest] = Field(min_length=1, max_length=10)

    @model_validator(mode="after")
    def validate_cart(self):
        ids = [item.ticket_type_id for item in self.items]
        if len(ids) != len(set(ids)):
            raise ValueError("Each ticket type can appear only once in an order.")
        if sum(item.quantity for item in self.items) > 10:
            raise ValueError("An order can contain at most 10 tickets.")
        return self


class TicketOrderItemResponse(BaseModel):
    ticket_type_id: str
    ticket_name: str
    unit_price_minor: int
    quantity: int
    line_total_minor: int


class IssuedTicketResponse(BaseModel):
    id: str
    public_reference: str
    status: Literal["issued", "used", "revoked"]
    ticket_type_name: str
    issued_at: datetime
    validated_at: Optional[datetime] = None
    credential: str


class TicketOrderResponse(BaseModel):
    id: str
    public_reference: str
    event_id: str
    event_title: str
    status: Literal["completed", "pending_payment", "failed", "cancelled", "refunded"]
    subtotal_minor: int
    total_minor: int
    currency: Literal["INR"]
    payment_status: Optional[Literal["created", "pending", "successful", "failed", "cancelled", "refunded"]] = None
    created_at: datetime
    associated_space_id: Optional[str] = None
    items: list[TicketOrderItemResponse]
    tickets: list[IssuedTicketResponse]
    checkout_url: Optional[str] = None


class TicketOrderListResponse(BaseModel):
    items: list[TicketOrderResponse]
    total: int
    limit: int
    offset: int


class MyTicketResponse(BaseModel):
    id: str
    public_reference: str
    status: Literal["issued", "used", "revoked"]
    event_id: str
    event_slug: str
    event_title: str
    event_status: Literal["upcoming", "ongoing", "completed", "cancelled"]
    starts_at: datetime
    ends_at: datetime
    time_zone: str
    venue_name: Optional[str]
    city: Optional[str]
    associated_space_id: Optional[str] = None
    ticket_type_id: str
    ticket_type_name: str
    order_id: str
    order_reference: str
    issued_at: datetime
    validated_at: Optional[datetime]
    credential: Optional[str]


class MyTicketListResponse(BaseModel):
    items: list[MyTicketResponse]
    total: int
    limit: int
    offset: int


class OrganizerTicketItem(BaseModel):
    id: str
    public_reference: str
    attendee_name: str
    ticket_type_name: str
    status: Literal["issued", "used", "revoked"]
    issued_at: datetime
    validated_at: Optional[datetime]


class OrganizerTicketListResponse(BaseModel):
    items: list[OrganizerTicketItem]
    total: int
    limit: int
    offset: int


class TicketTypeSalesSummary(BaseModel):
    ticket_type: TicketTypeResponse
    issued: int
    used: int
    revoked: int


class TicketingSummaryResponse(BaseModel):
    event_id: str
    orders_completed: int
    orders_pending_payment: int
    gross_minor: int
    currency: Literal["INR"]
    ticket_types: list[TicketTypeSalesSummary]


class TicketCredentialRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    credential: str = Field(min_length=20, max_length=160)


class TicketValidationResponse(BaseModel):
    outcome: Literal["accepted", "already_used", "revoked", "wrong_event", "invalid_token", "event_cancelled"]
    message: str
    ticket_reference: Optional[str] = None
    ticket_type_name: Optional[str] = None
    attendee_name: Optional[str] = None
    validated_at: Optional[datetime] = None


class TicketStatusResponse(BaseModel):
    id: str
    public_reference: str
    status: Literal["issued", "used", "revoked"]
    revoked_at: Optional[datetime] = None
