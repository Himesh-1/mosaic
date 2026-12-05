import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, Index, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from apps.api.src.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class PublicEvent(Base):
    """An independently publishable Event; never a public view of a Space."""

    __tablename__ = "public_events"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    slug: Mapped[str] = mapped_column(String(180), unique=True, nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    short_description: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[Optional[str]] = mapped_column(String(80), nullable=True, index=True)
    tags: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    banner_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    time_zone: Mapped[str] = mapped_column(String(64), nullable=False)
    venue_name: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    address: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    city: Mapped[Optional[str]] = mapped_column(String(120), nullable=True, index=True)
    region: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    country: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    organizer_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    # This optional link is for organizer workflow only. Public serializers never include it.
    associated_space_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    visibility: Mapped[str] = mapped_column(String(20), default="public", nullable=False)
    publication_status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False, index=True)
    lifecycle_status: Mapped[str] = mapped_column(String(20), default="scheduled", nullable=False)
    registration_policy: Mapped[str] = mapped_column(String(20), default="disabled", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    organizer = relationship("User")

    __table_args__ = (
        CheckConstraint(
            "registration_policy IN ('disabled', 'open', 'approval')",
            name="ck_public_events_registration_policy",
        ),
        Index("ix_public_events_discovery", "visibility", "publication_status", "lifecycle_status", "starts_at"),
        Index("ix_public_events_city_category_date", "city", "category", "starts_at"),
    )
