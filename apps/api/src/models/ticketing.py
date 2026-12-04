import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from apps.api.src.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class TicketType(Base):
    __tablename__ = "ticket_types"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    event_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("public_events.id", ondelete="CASCADE"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    price_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    quantity_total: Mapped[int] = mapped_column(Integer, nullable=False)
    available_quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    max_per_order: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    max_per_attendee: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    sales_starts_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    sales_ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    event = relationship("PublicEvent")

    __table_args__ = (
        CheckConstraint("price_minor >= 0", name="ck_ticket_types_price_nonnegative"),
        CheckConstraint("currency = 'INR'", name="ck_ticket_types_currency_inr"),
        CheckConstraint("quantity_total >= 0", name="ck_ticket_types_quantity_nonnegative"),
        CheckConstraint(
            "available_quantity >= 0 AND available_quantity <= quantity_total",
            name="ck_ticket_types_available_quantity",
        ),
        CheckConstraint("max_per_order BETWEEN 1 AND 10", name="ck_ticket_types_max_per_order"),
        CheckConstraint("max_per_attendee BETWEEN 1 AND 20", name="ck_ticket_types_max_per_attendee"),
        UniqueConstraint("event_id", "name", name="uq_ticket_types_event_name"),
        Index("ix_ticket_types_event_enabled", "event_id", "enabled"),
    )


class TicketOrder(Base):
    __tablename__ = "ticket_orders"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    public_reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    event_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("public_events.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    buyer_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    subtotal_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    total_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    items = relationship("TicketOrderItem", back_populates="order", cascade="all, delete-orphan")
    payment = relationship("Payment", back_populates="order", uselist=False)
    tickets = relationship("Ticket", back_populates="order")
    event = relationship("PublicEvent")

    __table_args__ = (
        CheckConstraint("status IN ('completed', 'pending_payment', 'failed', 'cancelled', 'refunded')", name="ck_ticket_orders_status"),
        CheckConstraint("subtotal_minor >= 0 AND total_minor >= 0", name="ck_ticket_orders_amounts_nonnegative"),
        CheckConstraint("currency = 'INR'", name="ck_ticket_orders_currency_inr"),
        Index("ix_ticket_orders_event_status_created", "event_id", "status", "created_at"),
    )


class TicketOrderItem(Base):
    __tablename__ = "ticket_order_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_orders.id", ondelete="CASCADE"), nullable=False, index=True)
    ticket_type_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_types.id", ondelete="RESTRICT"), nullable=False)
    ticket_name_snapshot: Mapped[str] = mapped_column(String(80), nullable=False)
    unit_price_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    line_total_minor: Mapped[int] = mapped_column(Integer, nullable=False)

    order = relationship("TicketOrder", back_populates="items")
    ticket_type = relationship("TicketType")

    __table_args__ = (
        CheckConstraint("unit_price_minor >= 0 AND line_total_minor >= 0", name="ck_ticket_order_items_amounts_nonnegative"),
        CheckConstraint("quantity > 0", name="ck_ticket_order_items_quantity_positive"),
    )


class Payment(Base):
    """Provider transaction record; no provider is selected in this stage."""

    __tablename__ = "payments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    order_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_orders.id", ondelete="RESTRICT"), nullable=False, unique=True)
    provider_name: Mapped[Optional[str]] = mapped_column(String(40), nullable=True)
    provider_payment_id: Mapped[Optional[str]] = mapped_column(String(180), nullable=True, unique=True)
    amount_minor: Mapped[int] = mapped_column(Integer, nullable=False)
    currency: Mapped[str] = mapped_column(String(3), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    order = relationship("TicketOrder", back_populates="payment")

    __table_args__ = (
        CheckConstraint("amount_minor > 0", name="ck_payments_amount_positive"),
        CheckConstraint("currency = 'INR'", name="ck_payments_currency_inr"),
        CheckConstraint("status IN ('created', 'pending', 'successful', 'failed', 'cancelled', 'refunded')", name="ck_payments_status"),
    )


class Ticket(Base):
    __tablename__ = "tickets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    public_reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    event_id: Mapped[str] = mapped_column(String(36), ForeignKey("public_events.id", ondelete="RESTRICT"), nullable=False, index=True)
    ticket_type_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_types.id", ondelete="RESTRICT"), nullable=False)
    ticket_type_name_snapshot: Mapped[str] = mapped_column(String(80), nullable=False)
    order_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_orders.id", ondelete="RESTRICT"), nullable=False, index=True)
    order_item_id: Mapped[str] = mapped_column(String(36), ForeignKey("ticket_order_items.id", ondelete="RESTRICT"), nullable=False)
    attendee_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(16), default="issued", nullable=False)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    validated_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    validated_by_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    revoked_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    revoked_by_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    order = relationship("TicketOrder", back_populates="tickets")
    ticket_type = relationship("TicketType")
    event = relationship("PublicEvent")
    attendee = relationship("User", foreign_keys=[attendee_id])
    validated_by = relationship("User", foreign_keys=[validated_by_id])
    revoked_by = relationship("User", foreign_keys=[revoked_by_id])

    __table_args__ = (
        CheckConstraint("status IN ('issued', 'used', 'revoked')", name="ck_tickets_status"),
        Index("ix_tickets_event_status", "event_id", "status"),
        Index("ix_tickets_attendee_issued", "attendee_id", "issued_at"),
    )


class TicketValidation(Base):
    __tablename__ = "ticket_validations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    event_id: Mapped[str] = mapped_column(String(36), ForeignKey("public_events.id", ondelete="CASCADE"), nullable=False, index=True)
    ticket_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("tickets.id", ondelete="SET NULL"), nullable=True, index=True)
    validator_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    outcome: Mapped[str] = mapped_column(String(24), nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    __table_args__ = (
        CheckConstraint("outcome IN ('accepted', 'already_used', 'revoked', 'wrong_event', 'event_cancelled', 'invalid_token')", name="ck_ticket_validations_outcome"),
        Index("ix_ticket_validations_event_occurred", "event_id", "occurred_at"),
    )
