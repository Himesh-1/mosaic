"""Add banner_url column to public_events.

Revision ID: 0023_public_event_banner_url
Revises: 0022_reconcile_indexes_and_fks
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0023_public_event_banner_url"
down_revision: Union[str, None] = "0022_reconcile_indexes_and_fks"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = {col["name"] for col in inspector.get_columns("public_events")}
    if "banner_url" not in columns:
        op.add_column("public_events", sa.Column("banner_url", sa.Text(), nullable=True))


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    columns = {col["name"] for col in inspector.get_columns("public_events")}
    if "banner_url" in columns:
        op.drop_column("public_events", "banner_url")
