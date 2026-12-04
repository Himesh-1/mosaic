import uuid
from datetime import datetime, timezone
from typing import Optional, Dict
from sqlalchemy import String, DateTime, ForeignKey, Text, Integer, Boolean, JSON, Index
from sqlalchemy.orm import Mapped, mapped_column, relationship
from apps.api.src.database import Base


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class WeddingFunction(Base):
    __tablename__ = "wedding_functions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    space_id: Mapped[str] = mapped_column(String(36), ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    date: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # YYYY-MM-DD
    start_time: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)  # e.g. "10:00 AM"
    end_time: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)    # e.g. "02:00 PM"
    venue_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    venue_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    venue_map_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    dress_code: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)  # e.g. "Yellow & Floral"
    cover_asset_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    order_index: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    space = relationship("Space")
    assets = relationship("Asset", back_populates="wedding_function", foreign_keys="Asset.function_id", passive_deletes=True)

    __table_args__ = (
        Index("ix_wedding_functions_space_order", "space_id", "order_index"),
    )


class WeddingWish(Base):
    __tablename__ = "wedding_wishes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    space_id: Mapped[str] = mapped_column(String(36), ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False, index=True)
    function_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("wedding_functions.id", ondelete="SET NULL"), nullable=True, index=True)
    author_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    author_name: Mapped[str] = mapped_column(String(100), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    media_asset_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("assets.id", ondelete="SET NULL"), nullable=True)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_approved: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reactions: Mapped[Optional[Dict]] = mapped_column(JSON, default=dict, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    space = relationship("Space")
    function = relationship("WeddingFunction", lazy="selectin")
    wedding_function = relationship("WeddingFunction", foreign_keys=[function_id], lazy="selectin", overlaps="function")
    author = relationship("User")
    media_asset = relationship("Asset", foreign_keys=[media_asset_id])

    __table_args__ = (
        Index("ix_wedding_wishes_space_pinned_created", "space_id", "is_pinned", "created_at"),
    )
