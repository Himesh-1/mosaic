"""Add missing spaces columns (custom_slug, entry_pin, event_type, sponsors) for PostgreSQL.

Revision ID: 0020_spaces_missing_columns
Revises: 0019_wedding_memories_expansion
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0020_spaces_missing_columns"
down_revision: Union[str, None] = "0019_wedding_memories_expansion"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    space_cols = {c["name"] for c in inspector.get_columns("spaces")}
    space_indexes = {idx["name"] for idx in inspector.get_indexes("spaces")}

    with op.batch_alter_table("spaces") as batch_op:
        if "custom_slug" not in space_cols:
            batch_op.add_column(sa.Column("custom_slug", sa.String(100), nullable=True))
        if "entry_pin" not in space_cols:
            batch_op.add_column(sa.Column("entry_pin", sa.String(16), nullable=True))
        if "event_type" not in space_cols:
            batch_op.add_column(
                sa.Column("event_type", sa.String(50), server_default="gathering", nullable=False)
            )
        if "sponsors" not in space_cols:
            batch_op.add_column(sa.Column("sponsors", sa.JSON(), nullable=True))

    if "ix_spaces_custom_slug" not in space_indexes:
        op.create_index("ix_spaces_custom_slug", "spaces", ["custom_slug"], unique=True)
    if "ix_spaces_entry_pin" not in space_indexes:
        op.create_index("ix_spaces_entry_pin", "spaces", ["entry_pin"], unique=True)


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    space_cols = {c["name"] for c in inspector.get_columns("spaces")}
    space_indexes = {idx["name"] for idx in inspector.get_indexes("spaces")}

    if "ix_spaces_entry_pin" in space_indexes:
        op.drop_index("ix_spaces_entry_pin", table_name="spaces")
    if "ix_spaces_custom_slug" in space_indexes:
        op.drop_index("ix_spaces_custom_slug", table_name="spaces")

    with op.batch_alter_table("spaces") as batch_op:
        if "sponsors" in space_cols:
            batch_op.drop_column("sponsors")
        if "event_type" in space_cols:
            batch_op.drop_column("event_type")
        if "entry_pin" in space_cols:
            batch_op.drop_column("entry_pin")
        if "custom_slug" in space_cols:
            batch_op.drop_column("custom_slug")
