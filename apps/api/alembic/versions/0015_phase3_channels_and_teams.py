"""Phase 3 Channels and Teams: Topic channels, channel messages, and team formation.

Revision ID: 0015_phase3_channels_and_teams
Revises: 0014_phase1_foundation
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "0015_phase3_channels_and_teams"
down_revision: Union[str, None] = "0014_phase1_foundation"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "channels",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("space_id", sa.String(36), sa.ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("type", sa.String(30), server_default="chat", nullable=False),
        sa.Column("topic", sa.Text(), nullable=True),
        sa.Column("position", sa.Integer(), server_default="0", nullable=False),
        sa.Column("is_private", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_channels_space_id", "channels", ["space_id"])
    op.create_index("ix_channels_space_position", "channels", ["space_id", "position"])

    op.create_table(
        "channel_messages",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("channel_id", sa.String(36), sa.ForeignKey("channels.id", ondelete="CASCADE"), nullable=False),
        sa.Column("sender_id", sa.String(36), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("media_asset_ids", sa.JSON(), server_default='[]', nullable=False),
        sa.Column("reactions", sa.JSON(), server_default='{}', nullable=False),
        sa.Column("reply_to_id", sa.String(36), sa.ForeignKey("channel_messages.id", ondelete="SET NULL"), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_channel_messages_channel_id", "channel_messages", ["channel_id"])
    op.create_index("ix_channel_messages_sender_id", "channel_messages", ["sender_id"])
    op.create_index("ix_channel_messages_channel_created", "channel_messages", ["channel_id", "created_at"])


def downgrade() -> None:
    op.drop_table("channel_messages")
    op.drop_table("channels")
