"""Phase 1 Foundation: User profiles, handles, space types, capabilities, follows.

Revision ID: 0014_phase1_foundation
Revises: 0013_ticketing
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0014_phase1_foundation"
down_revision: Union[str, None] = "0013_ticketing"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Users extension
    with op.batch_alter_table("users") as batch_op:
        batch_op.add_column(sa.Column("username", sa.String(40), nullable=True))
        batch_op.add_column(sa.Column("bio", sa.Text(), nullable=True))
        batch_op.add_column(sa.Column("skills", sa.JSON(), server_default='[]', nullable=False))
        batch_op.add_column(sa.Column("interests", sa.JSON(), server_default='[]', nullable=False))
        batch_op.add_column(sa.Column("links", sa.JSON(), server_default='[]', nullable=False))
        batch_op.add_column(sa.Column("is_private", sa.Boolean(), server_default=sa.false(), nullable=False))
        batch_op.create_index("ix_users_username", ["username"], unique=True)

    op.execute("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_username_lower ON users (lower(username))")

    # 2. Spaces extension
    with op.batch_alter_table("spaces") as batch_op:
        batch_op.add_column(sa.Column("space_type", sa.String(30), server_default="personal", nullable=False))
        batch_op.add_column(sa.Column("parent_space_id", sa.String(36), nullable=True))
        batch_op.add_column(sa.Column("is_public", sa.Boolean(), server_default=sa.false(), nullable=False))
        batch_op.add_column(
            sa.Column(
                "enabled_capabilities",
                sa.JSON(),
                server_default='["timeline", "chat", "gallery", "organize", "bills"]',
                nullable=False,
            )
        )
        batch_op.create_foreign_key(
            "fk_spaces_parent_space_id", "spaces", ["parent_space_id"], ["id"], ondelete="SET NULL"
        )
        batch_op.create_index("ix_spaces_parent_space_id", ["parent_space_id"])

    # 3. Follows table
    op.create_table(
        "follows",
        sa.Column("follower_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("following_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("status", sa.String(20), server_default="accepted", nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_follows_following_status", "follows", ["following_id", "status"])


def downgrade() -> None:
    op.drop_table("follows")
    op.execute("DROP INDEX IF EXISTS ix_users_username_lower")

    with op.batch_alter_table("spaces") as batch_op:
        batch_op.drop_index("ix_spaces_parent_space_id")
        batch_op.drop_constraint("fk_spaces_parent_space_id", type_="foreignkey")
        batch_op.drop_column("enabled_capabilities")
        batch_op.drop_column("is_public")
        batch_op.drop_column("parent_space_id")
        batch_op.drop_column("space_type")

    with op.batch_alter_table("users") as batch_op:
        batch_op.drop_index("ix_users_username")
        batch_op.drop_column("is_private")
        batch_op.drop_column("links")
        batch_op.drop_column("interests")
        batch_op.drop_column("skills")
        batch_op.drop_column("bio")
        batch_op.drop_column("username")
