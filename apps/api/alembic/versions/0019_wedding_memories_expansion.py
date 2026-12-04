"""Phase: Wedding Memories, Functions, and Guestbook Expansion.

Revision ID: 0019_wedding_memories_expansion
Revises: 0018_phase6_moderation_and_discovery
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0019_wedding_memories_expansion"
down_revision: Union[str, None] = "0018_phase6_moderation_and_discovery"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    tables = inspector.get_table_names()

    # 1. Create wedding_functions table if not exists
    if "wedding_functions" not in tables:
        op.create_table(
            "wedding_functions",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("space_id", sa.String(36), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("name", sa.String(100), nullable=False),
            sa.Column("slug", sa.String(100), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("date", sa.String(20), nullable=True),
            sa.Column("start_time", sa.String(20), nullable=True),
            sa.Column("end_time", sa.String(20), nullable=True),
            sa.Column("venue_name", sa.String(150), nullable=True),
            sa.Column("venue_address", sa.Text(), nullable=True),
            sa.Column("venue_map_url", sa.String(500), nullable=True),
            sa.Column("dress_code", sa.String(100), nullable=True),
            sa.Column("cover_asset_id", sa.String(36), nullable=True),
            sa.Column("order_index", sa.Integer(), server_default="0", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wedding_functions_space_id", "wedding_functions", ["space_id"])
        op.create_index("ix_wedding_functions_space_order", "wedding_functions", ["space_id", "order_index"])

    # 2. Add wedding & guest attribution columns to assets table
    asset_cols = [c["name"] for c in inspector.get_columns("assets")]
    with op.batch_alter_table("assets") as batch_op:
        if "function_id" not in asset_cols:
            batch_op.add_column(sa.Column("function_id", sa.String(36), nullable=True))
            batch_op.create_foreign_key(
                "fk_assets_wedding_function", "wedding_functions", ["function_id"], ["id"], ondelete="SET NULL"
            )
            batch_op.create_index("ix_assets_space_function", ["space_id", "function_id"])
        if "caption" not in asset_cols:
            batch_op.add_column(sa.Column("caption", sa.String(500), nullable=True))
        if "is_photographer" not in asset_cols:
            batch_op.add_column(sa.Column("is_photographer", sa.Boolean(), server_default=sa.text("0"), nullable=False))
        if "is_approved_for_wall" not in asset_cols:
            batch_op.add_column(sa.Column("is_approved_for_wall", sa.Boolean(), server_default=sa.text("1"), nullable=False))
            batch_op.create_index("ix_assets_space_wall", ["space_id", "is_approved_for_wall", "created_at"])
        if "author_name" not in asset_cols:
            batch_op.add_column(sa.Column("author_name", sa.String(100), nullable=True))
        if "reactions" not in asset_cols:
            batch_op.add_column(sa.Column("reactions", sa.JSON(), nullable=True))

    # 3. Create wedding_wishes table if not exists
    if "wedding_wishes" not in tables:
        op.create_table(
            "wedding_wishes",
            sa.Column("id", sa.String(36), primary_key=True),
            sa.Column("space_id", sa.String(36), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False),
            sa.Column("function_id", sa.String(36), sa.ForeignKey("wedding_functions.id", ondelete="SET NULL"), nullable=True),
            sa.Column("author_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
            sa.Column("author_name", sa.String(100), nullable=False),
            sa.Column("message", sa.Text(), nullable=False),
            sa.Column("media_asset_id", sa.String(36), sa.ForeignKey("assets.id", ondelete="SET NULL"), nullable=True),
            sa.Column("is_pinned", sa.Boolean(), server_default=sa.text("0"), nullable=False),
            sa.Column("is_approved", sa.Boolean(), server_default=sa.text("1"), nullable=False),
            sa.Column("reactions", sa.JSON(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_wedding_wishes_space_id", "wedding_wishes", ["space_id"])
        op.create_index("ix_wedding_wishes_function_id", "wedding_wishes", ["function_id"])
        op.create_index("ix_wedding_wishes_author_id", "wedding_wishes", ["author_id"])
        op.create_index("ix_wedding_wishes_space_pinned_created", "wedding_wishes", ["space_id", "is_pinned", "created_at"])


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    tables = inspector.get_table_names()

    if "wedding_wishes" in tables:
        op.drop_table("wedding_wishes")

    asset_cols = [c["name"] for c in inspector.get_columns("assets")]
    with op.batch_alter_table("assets") as batch_op:
        if "function_id" in asset_cols:
            batch_op.drop_index("ix_assets_space_function")
            batch_op.drop_constraint("fk_assets_wedding_function", type_="foreignkey")
            batch_op.drop_column("function_id")
        if "is_approved_for_wall" in asset_cols:
            batch_op.drop_index("ix_assets_space_wall")
            batch_op.drop_column("is_approved_for_wall")
        if "reactions" in asset_cols:
            batch_op.drop_column("reactions")
        if "author_name" in asset_cols:
            batch_op.drop_column("author_name")
        if "is_photographer" in asset_cols:
            batch_op.drop_column("is_photographer")
        if "caption" in asset_cols:
            batch_op.drop_column("caption")

    if "wedding_functions" in tables:
        op.drop_table("wedding_functions")
