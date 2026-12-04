"""Phase 5: Unified Direct Messaging & Privacy Controls.

Revision ID: 0017_phase5_messaging_and_privacy
Revises: 0016_phase4_social_feed_posts_reels
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0017_phase5_messaging_and_privacy"
down_revision: Union[str, None] = "0016_phase4_social_feed_posts_reels"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. conversations
    op.create_table(
        "conversations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("type", sa.String(20), server_default="direct", nullable=False),
        sa.Column("title", sa.String(100), nullable=True),
        sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("last_message_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_conversations_last_message_at", "conversations", ["last_message_at"])
    op.create_index("ix_conversations_created_at", "conversations", ["created_at"])

    # 2. conversation_participants
    op.create_table(
        "conversation_participants",
        sa.Column("conversation_id", sa.String(36), sa.ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("role", sa.String(20), server_default="member", nullable=False),
        sa.Column("last_read_message_id", sa.String(36), nullable=True),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_conversation_participants_user_id", "conversation_participants", ["user_id"])

    # 3. conversation_messages
    op.create_table(
        "conversation_messages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("conversation_id", sa.String(36), sa.ForeignKey("conversations.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sender_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("media_asset_ids", sa.JSON(), server_default='[]', nullable=False),
        sa.Column("shared_post_id", sa.String(36), sa.ForeignKey("posts.id", ondelete="SET NULL"), nullable=True),
        sa.Column("shared_event_id", sa.String(36), sa.ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_conversation_messages_conversation_id", "conversation_messages", ["conversation_id"])
    op.create_index("ix_conversation_messages_sender_id", "conversation_messages", ["sender_id"])
    op.create_index("ix_conversation_messages_shared_post_id", "conversation_messages", ["shared_post_id"])
    op.create_index("ix_conversation_messages_shared_event_id", "conversation_messages", ["shared_event_id"])
    op.create_index("ix_conversation_messages_conv_created", "conversation_messages", ["conversation_id", "created_at"])

    # 4. user_blocks
    op.create_table(
        "user_blocks",
        sa.Column("blocker_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("blocked_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_blocks_blocked_id", "user_blocks", ["blocked_id"])

    # 5. user_mutes
    op.create_table(
        "user_mutes",
        sa.Column("muter_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("muted_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_user_mutes_muted_id", "user_mutes", ["muted_id"])


def downgrade() -> None:
    op.drop_table("user_mutes")
    op.drop_table("user_blocks")
    op.drop_table("conversation_messages")
    op.drop_table("conversation_participants")
    op.drop_table("conversations")
