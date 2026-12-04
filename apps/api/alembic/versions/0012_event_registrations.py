"""Add public Event registration policy and attendee registrations.

Revision ID: 0012_event_registrations
Revises: 0011_public_events
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0012_event_registrations"
down_revision: Union[str, None] = "0011_public_events"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("public_events") as batch:
        batch.add_column(
            sa.Column("registration_policy", sa.String(length=20), nullable=False, server_default="disabled"),
        )
        batch.create_check_constraint(
            "ck_public_events_registration_policy",
            "registration_policy IN ('disabled', 'open', 'approval')",
        )
    op.create_table(
        "event_registrations",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("event_id", sa.String(length=36), sa.ForeignKey("public_events.id", ondelete="CASCADE"), nullable=False),
        sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("reviewed_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.Column("cancelled_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("cancelled_by_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
        sa.UniqueConstraint("event_id", "user_id", name="uq_event_registration_event_user"),
        sa.CheckConstraint(
            "status IN ('pending', 'registered', 'rejected', 'cancelled')",
            name="ck_event_registration_status",
        ),
    )
    op.create_index(
        "ix_event_registrations_event_status_created",
        "event_registrations",
        ["event_id", "status", "created_at"],
    )
    op.create_index(
        "ix_event_registrations_user_created",
        "event_registrations",
        ["user_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_event_registrations_user_created", table_name="event_registrations")
    op.drop_index("ix_event_registrations_event_status_created", table_name="event_registrations")
    op.drop_table("event_registrations")
    with op.batch_alter_table("public_events") as batch:
        batch.drop_constraint("ck_public_events_registration_policy", type_="check")
        batch.drop_column("registration_policy")
