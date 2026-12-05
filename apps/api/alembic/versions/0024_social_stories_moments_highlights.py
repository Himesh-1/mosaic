"""Add stories, story_interactions, highlights, highlight_items, user_status_notes, and conversation snap fields.

Revision ID: 0024_social_stories_moments_highlights
Revises: 0023_public_event_banner_url
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0024_social_stories_moments_highlights"
down_revision: Union[str, None] = "0023_public_event_banner_url"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing_tables = set(inspector.get_table_names())

    if "stories" not in existing_tables:
        op.create_table(
            "stories",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("author_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
            sa.Column("space_id", sa.String(length=36), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True),
            sa.Column("visibility", sa.String(length=20), server_default="followers", nullable=False),
            sa.Column("story_kind", sa.String(length=20), server_default="story", nullable=False),
            sa.Column("media_url", sa.Text(), nullable=False),
            sa.Column("mime_type", sa.String(length=80), server_default="image/jpeg", nullable=False),
            sa.Column("caption", sa.String(length=280), nullable=True),
            sa.Column("is_archived", sa.Boolean(), server_default=sa.text("1"), nullable=False),
            sa.Column("likes_count", sa.Integer(), server_default="0", nullable=False),
            sa.Column("views_count", sa.Integer(), server_default="0", nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_stories_author_id", "stories", ["author_id"])
        op.create_index("ix_stories_space_id", "stories", ["space_id"])
        op.create_index("ix_stories_expires_created", "stories", ["expires_at", "created_at"])
        op.create_index("ix_stories_space_expires", "stories", ["space_id", "expires_at"])

    if "story_interactions" not in existing_tables:
        op.create_table(
            "story_interactions",
            sa.Column("story_id", sa.String(length=36), sa.ForeignKey("stories.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("kind", sa.String(length=20), primary_key=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )

    if "highlights" not in existing_tables:
        op.create_table(
            "highlights",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("owner_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=True),
            sa.Column("space_id", sa.String(length=36), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True),
            sa.Column("title", sa.String(length=80), nullable=False),
            sa.Column("cover_url", sa.Text(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_highlights_owner_user_id", "highlights", ["owner_user_id"])
        op.create_index("ix_highlights_space_id", "highlights", ["space_id"])

    if "highlight_items" not in existing_tables:
        op.create_table(
            "highlight_items",
            sa.Column("id", sa.String(length=36), primary_key=True),
            sa.Column("highlight_id", sa.String(length=36), sa.ForeignKey("highlights.id", ondelete="CASCADE"), nullable=False),
            sa.Column("story_id", sa.String(length=36), sa.ForeignKey("stories.id", ondelete="SET NULL"), nullable=True),
            sa.Column("media_url", sa.Text(), nullable=False),
            sa.Column("mime_type", sa.String(length=80), server_default="image/jpeg", nullable=False),
            sa.Column("caption", sa.String(length=280), nullable=True),
            sa.Column("position", sa.Integer(), server_default="0", nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        )
        op.create_index("ix_highlight_items_highlight_id", "highlight_items", ["highlight_id"])

    if "user_status_notes" not in existing_tables:
        op.create_table(
            "user_status_notes",
            sa.Column("user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
            sa.Column("note_text", sa.String(length=80), nullable=False),
            sa.Column("emoji", sa.String(length=16), nullable=True),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        )

    if "conversation_messages" in existing_tables:
        cm_cols = {col["name"] for col in inspector.get_columns("conversation_messages")}
        if "snap_mode" not in cm_cols:
            op.add_column(
                "conversation_messages",
                sa.Column("snap_mode", sa.String(length=20), server_default="none", nullable=False),
            )
        if "snap_view_count" not in cm_cols:
            op.add_column(
                "conversation_messages",
                sa.Column("snap_view_count", sa.Integer(), server_default="0", nullable=False),
            )
        if "snap_viewed_at" not in cm_cols:
            op.add_column(
                "conversation_messages",
                sa.Column("snap_viewed_at", sa.DateTime(timezone=True), nullable=True),
            )


def downgrade() -> None:
    conn = op.get_bind()
    inspector = sa.inspect(conn)
    existing_tables = set(inspector.get_table_names())

    if "conversation_messages" in existing_tables:
        cm_cols = {col["name"] for col in inspector.get_columns("conversation_messages")}
        if "snap_viewed_at" in cm_cols:
            op.drop_column("conversation_messages", "snap_viewed_at")
        if "snap_view_count" in cm_cols:
            op.drop_column("conversation_messages", "snap_view_count")
        if "snap_mode" in cm_cols:
            op.drop_column("conversation_messages", "snap_mode")

    for tbl in ("user_status_notes", "highlight_items", "highlights", "story_interactions", "stories"):
        if tbl in existing_tables:
            op.drop_table(tbl)
