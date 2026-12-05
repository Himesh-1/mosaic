import uuid
from datetime import datetime, timezone
from typing import Optional
from sqlalchemy import String, Integer, Text, Boolean, DateTime, ForeignKey, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from apps.api.src.database import Base


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Story(Base):
    """24-hour visual Story or raw candid Moment Snap that archives for the author/Space."""

    __tablename__ = "stories"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    space_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True
    )
    visibility: Mapped[str] = mapped_column(
        String(20), default="followers", nullable=False
    )  # public, followers, space
    story_kind: Mapped[str] = mapped_column(
        String(20), default="story", nullable=False
    )  # story, instant
    media_url: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), default="image/jpeg", nullable=False)
    caption: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    likes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    views_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    author = relationship("User", foreign_keys=[author_id])
    space = relationship("Space", foreign_keys=[space_id])
    interactions = relationship(
        "StoryInteraction",
        back_populates="story",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("ix_stories_expires_created", "expires_at", "created_at"),
        Index("ix_stories_space_expires", "space_id", "expires_at"),
    )


class StoryInteraction(Base):
    """Tracks per-user view and like receipts on a Story."""

    __tablename__ = "story_interactions"

    story_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("stories.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    kind: Mapped[str] = mapped_column(String(20), primary_key=True)  # view, like
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    story = relationship("Story", back_populates="interactions")
    user = relationship("User", foreign_keys=[user_id])


class Highlight(Base):
    """Permanent curated Story/Moment album pinned to a User profile or a Space."""

    __tablename__ = "highlights"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    owner_user_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    space_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True
    )
    title: Mapped[str] = mapped_column(String(80), nullable=False)
    cover_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    owner = relationship("User", foreign_keys=[owner_user_id])
    space = relationship("Space", foreign_keys=[space_id])
    items = relationship(
        "HighlightItem",
        back_populates="highlight",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="HighlightItem.position.asc(), HighlightItem.created_at.asc()",
    )


class HighlightItem(Base):
    """Individual Story or Moment slide inside a permanent Highlight album."""

    __tablename__ = "highlight_items"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    highlight_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("highlights.id", ondelete="CASCADE"), nullable=False, index=True
    )
    story_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("stories.id", ondelete="SET NULL"), nullable=True
    )
    media_url: Mapped[str] = mapped_column(Text, nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), default="image/jpeg", nullable=False)
    caption: Mapped[Optional[str]] = mapped_column(String(280), nullable=True)
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    highlight = relationship("Highlight", back_populates="items")


class UserStatusNote(Base):
    """Lightweight 24h mood/status bubble shown at the top of Messages and member rows."""

    __tablename__ = "user_status_notes"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    note_text: Mapped[str] = mapped_column(String(80), nullable=False)
    emoji: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id])
