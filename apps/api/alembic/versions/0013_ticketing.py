"""Create Event ticketing, orders, payments, tickets, and validation audit.

Revision ID: 0013_ticketing
Revises: 0012_event_registrations
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0013_ticketing"
down_revision: Union[str, None] = "0012_event_registrations"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "ticket_types",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("event_id", sa.String(36), sa.ForeignKey("public_events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("description", sa.String(500), nullable=True),
        sa.Column("price_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("quantity_total", sa.Integer(), nullable=False),
        sa.Column("available_quantity", sa.Integer(), nullable=False),
        sa.Column("max_per_order", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("max_per_attendee", sa.Integer(), nullable=False, server_default="10"),
        sa.Column("sales_starts_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("sales_ends_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("price_minor >= 0", name="ck_ticket_types_price_nonnegative"),
        sa.CheckConstraint("currency = 'INR'", name="ck_ticket_types_currency_inr"),
        sa.CheckConstraint("quantity_total >= 0", name="ck_ticket_types_quantity_nonnegative"),
        sa.CheckConstraint("available_quantity >= 0 AND available_quantity <= quantity_total", name="ck_ticket_types_available_quantity"),
        sa.CheckConstraint("max_per_order BETWEEN 1 AND 10", name="ck_ticket_types_max_per_order"),
        sa.CheckConstraint("max_per_attendee BETWEEN 1 AND 20", name="ck_ticket_types_max_per_attendee"),
        sa.UniqueConstraint("event_id", "name", name="uq_ticket_types_event_name"),
    )
    op.create_index("ix_ticket_types_event_enabled", "ticket_types", ["event_id", "enabled"])

    op.create_table(
        "ticket_orders",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("public_reference", sa.String(32), nullable=False, unique=True),
        sa.Column("event_id", sa.String(36), sa.ForeignKey("public_events.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("buyer_id", sa.String(36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("subtotal_minor", sa.Integer(), nullable=False),
        sa.Column("total_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("status IN ('completed', 'pending_payment', 'failed', 'cancelled', 'refunded')", name="ck_ticket_orders_status"),
        sa.CheckConstraint("subtotal_minor >= 0 AND total_minor >= 0", name="ck_ticket_orders_amounts_nonnegative"),
        sa.CheckConstraint("currency = 'INR'", name="ck_ticket_orders_currency_inr"),
    )
    op.create_index("ix_ticket_orders_event_id", "ticket_orders", ["event_id"])
    op.create_index("ix_ticket_orders_buyer_id", "ticket_orders", ["buyer_id"])
    op.create_index("ix_ticket_orders_event_status_created", "ticket_orders", ["event_id", "status", "created_at"])

    op.create_table(
        "ticket_order_items",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("ticket_orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ticket_type_id", sa.String(36), sa.ForeignKey("ticket_types.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("ticket_name_snapshot", sa.String(80), nullable=False),
        sa.Column("unit_price_minor", sa.Integer(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("line_total_minor", sa.Integer(), nullable=False),
        sa.CheckConstraint("unit_price_minor >= 0 AND line_total_minor >= 0", name="ck_ticket_order_items_amounts_nonnegative"),
        sa.CheckConstraint("quantity > 0", name="ck_ticket_order_items_quantity_positive"),
    )
    op.create_index("ix_ticket_order_items_order_id", "ticket_order_items", ["order_id"])

    op.create_table(
        "payments",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("ticket_orders.id", ondelete="RESTRICT"), nullable=False, unique=True),
        sa.Column("provider_name", sa.String(40), nullable=True),
        sa.Column("provider_payment_id", sa.String(180), nullable=True, unique=True),
        sa.Column("amount_minor", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(3), nullable=False),
        sa.Column("status", sa.String(24), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("amount_minor > 0", name="ck_payments_amount_positive"),
        sa.CheckConstraint("currency = 'INR'", name="ck_payments_currency_inr"),
        sa.CheckConstraint("status IN ('created', 'pending', 'successful', 'failed', 'cancelled', 'refunded')", name="ck_payments_status"),
    )

    op.create_table(
        "tickets",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("public_reference", sa.String(32), nullable=False, unique=True),
        sa.Column("event_id", sa.String(36), sa.ForeignKey("public_events.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("ticket_type_id", sa.String(36), sa.ForeignKey("ticket_types.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("ticket_type_name_snapshot", sa.String(80), nullable=False),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("ticket_orders.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("order_item_id", sa.String(36), sa.ForeignKey("ticket_order_items.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("attendee_id", sa.String(36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("status", sa.String(16), nullable=False, server_default="issued"),
        sa.Column("issued_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("validated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("validated_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("revoked_by_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.CheckConstraint("status IN ('issued', 'used', 'revoked')", name="ck_tickets_status"),
    )
    op.create_index("ix_tickets_event_id", "tickets", ["event_id"])
    op.create_index("ix_tickets_order_id", "tickets", ["order_id"])
    op.create_index("ix_tickets_attendee_id", "tickets", ["attendee_id"])
    op.create_index("ix_tickets_event_status", "tickets", ["event_id", "status"])
    op.create_index("ix_tickets_attendee_issued", "tickets", ["attendee_id", "issued_at"])

    op.create_table(
        "ticket_validations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("event_id", sa.String(36), sa.ForeignKey("public_events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("ticket_id", sa.String(36), sa.ForeignKey("tickets.id", ondelete="SET NULL"), nullable=True),
        sa.Column("validator_id", sa.String(36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("outcome", sa.String(24), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("outcome IN ('accepted', 'already_used', 'revoked', 'wrong_event', 'event_cancelled', 'invalid_token')", name="ck_ticket_validations_outcome"),
    )
    op.create_index("ix_ticket_validations_event_id", "ticket_validations", ["event_id"])
    op.create_index("ix_ticket_validations_ticket_id", "ticket_validations", ["ticket_id"])
    op.create_index("ix_ticket_validations_event_occurred", "ticket_validations", ["event_id", "occurred_at"])


def downgrade() -> None:
    op.drop_index("ix_ticket_validations_event_occurred", table_name="ticket_validations")
    op.drop_index("ix_ticket_validations_ticket_id", table_name="ticket_validations")
    op.drop_index("ix_ticket_validations_event_id", table_name="ticket_validations")
    op.drop_table("ticket_validations")
    op.drop_index("ix_tickets_attendee_issued", table_name="tickets")
    op.drop_index("ix_tickets_event_status", table_name="tickets")
    op.drop_index("ix_tickets_attendee_id", table_name="tickets")
    op.drop_index("ix_tickets_order_id", table_name="tickets")
    op.drop_index("ix_tickets_event_id", table_name="tickets")
    op.drop_table("tickets")
    op.drop_table("payments")
    op.drop_index("ix_ticket_order_items_order_id", table_name="ticket_order_items")
    op.drop_table("ticket_order_items")
    op.drop_index("ix_ticket_orders_event_status_created", table_name="ticket_orders")
    op.drop_index("ix_ticket_orders_buyer_id", table_name="ticket_orders")
    op.drop_index("ix_ticket_orders_event_id", table_name="ticket_orders")
    op.drop_table("ticket_orders")
    op.drop_index("ix_ticket_types_event_enabled", table_name="ticket_types")
    op.drop_table("ticket_types")
