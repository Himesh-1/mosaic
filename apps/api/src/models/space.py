import uuid
from datetime import datetime, timezone
from typing import Optional, List
from sqlalchemy import String, DateTime, ForeignKey, Text, Index, Integer, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship, backref
from apps.api.src.database import Base


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Space(Base):
    __tablename__ = "spaces"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    slug: Mapped[str] = mapped_column(String(100), unique=True, index=True, nullable=False)
    custom_slug: Mapped[Optional[str]] = mapped_column(String(100), unique=True, index=True, nullable=True)
    entry_pin: Mapped[Optional[str]] = mapped_column(String(16), unique=True, index=True, nullable=True)
    space_type: Mapped[str] = mapped_column(String(30), default="personal", nullable=False)  # personal, event, team, community
    parent_space_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True, index=True)
    is_public: Mapped[bool] = mapped_column(default=False, nullable=False)
    enabled_capabilities: Mapped[list] = mapped_column(
        JSON,
        default=lambda: ["timeline", "chat", "gallery", "organize", "bills"],
        nullable=False,
    )
    event_type: Mapped[str] = mapped_column(String(50), default="gathering", nullable=False)  # hackathon, wedding, fest, conference, gathering
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    template: Mapped[str] = mapped_column(String(50), default="gathering", nullable=False)  # trip, event, team, gathering, custom
    cover_asset_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    cover_color: Mapped[Optional[str]] = mapped_column(String(50), default="#246A5A", nullable=True)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="active", nullable=False)  # active, completing, completed, archived
    created_by: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    starts_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    ends_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True, index=True)
    sponsors: Mapped[Optional[list]] = mapped_column(JSON, default=list, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Relationships
    creator = relationship("User", foreign_keys=[created_by])
    parent_space = relationship("Space", remote_side=[id], foreign_keys=[parent_space_id], backref=backref("child_spaces", passive_deletes=True))
    memberships = relationship("Membership", back_populates="space", cascade="all, delete-orphan", passive_deletes=True)
    invites = relationship("Invite", back_populates="space", cascade="all, delete-orphan", passive_deletes=True)
    channels = relationship("Channel", back_populates="space", cascade="all, delete-orphan", passive_deletes=True)
