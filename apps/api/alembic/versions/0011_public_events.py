"""Create independent public Event domain.

Revision ID: 0011_public_events
Revises: 0010_phase5_device_identity_and_retention
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0011_public_events"
down_revision: Union[str, None] = "0010_phase5_device_identity_and_retention"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "public_events",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("slug", sa.String(length=180), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("short_description", sa.String(length=500), nullable=True),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("category", sa.String(length=80), nullable=True),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ends_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("time_zone", sa.String(length=64), nullable=False),
        sa.Column("venue_name", sa.String(length=200), nullable=True),
        sa.Column("address", sa.String(length=300), nullable=True),
        sa.Column("city", sa.String(length=120), nullable=True),
        sa.Column("region", sa.String(length=120), nullable=True),
        sa.Column("country", sa.String(length=120), nullable=True),
        sa.Column("organizer_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="RESTRICT"), nullable=False),
        sa.Column("associated_space_id", sa.String(length=36), sa.ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True),
        sa.Column("visibility", sa.String(length=20), nullable=False, server_default="public"),
        sa.Column("publication_status", sa.String(length=20), nullable=False, server_default="draft"),
        sa.Column("lifecycle_status", sa.String(length=20), nullable=False, server_default="scheduled"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_public_events_slug", "public_events", ["slug"], unique=True)
    op.create_index("ix_public_events_category", "public_events", ["category"])
    op.create_index("ix_public_events_city", "public_events", ["city"])
    op.create_index("ix_public_events_organizer_id", "public_events", ["organizer_id"])
    op.create_index("ix_public_events_associated_space_id", "public_events", ["associated_space_id"])
    op.create_index("ix_public_events_publication_status", "public_events", ["publication_status"])
    op.create_index("ix_public_events_discovery", "public_events", ["visibility", "publication_status", "lifecycle_status", "starts_at"])
    op.create_index("ix_public_events_city_category_date", "public_events", ["city", "category", "starts_at"])


def downgrade() -> None:
    op.drop_index("ix_public_events_city_category_date", table_name="public_events")
    op.drop_index("ix_public_events_discovery", table_name="public_events")
    op.drop_index("ix_public_events_publication_status", table_name="public_events")
    op.drop_index("ix_public_events_associated_space_id", table_name="public_events")
    op.drop_index("ix_public_events_organizer_id", table_name="public_events")
    op.drop_index("ix_public_events_city", table_name="public_events")
    op.drop_index("ix_public_events_category", table_name="public_events")
    op.drop_index("ix_public_events_slug", table_name="public_events")
    op.drop_table("public_events")
