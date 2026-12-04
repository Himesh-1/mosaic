"""Add missing role_tag column to memberships for PostgreSQL.

Revision ID: 0021_memberships_role_tag
Revises: 0020_spaces_missing_columns
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0021_memberships_role_tag"
down_revision: Union[str, None] = "0020_spaces_missing_columns"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    membership_cols = {c["name"] for c in inspector.get_columns("memberships")}

    with op.batch_alter_table("memberships") as batch_op:
        if "role_tag" not in membership_cols:
            batch_op.add_column(sa.Column("role_tag", sa.String(50), nullable=True))


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    membership_cols = {c["name"] for c in inspector.get_columns("memberships")}

    with op.batch_alter_table("memberships") as batch_op:
        if "role_tag" in membership_cols:
            batch_op.drop_column("role_tag")
