import uuid
from datetime import datetime, timezone
from typing import Optional, Dict
from sqlalchemy import String, Integer, DateTime, ForeignKey, Index, Boolean, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship
from apps.api.src.database import Base


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Asset(Base):
    __tablename__ = "assets"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    space_id: Mapped[str] = mapped_column(String(36), ForeignKey("spaces.id", ondelete="CASCADE"), nullable=False, index=True)
    uploader_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    function_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("wedding_functions.id", ondelete="SET NULL"), nullable=True, index=True)
    original_name: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(100), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    sha256_hash: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    storage_key: Mapped[str] = mapped_column(String(500), nullable=False)
    thumbnail_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    caption: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_photographer: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_approved_for_wall: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    author_name: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    reactions: Mapped[Optional[Dict]] = mapped_column(JSON, default=dict, nullable=True)
    status: Mapped[str] = mapped_column(String(50), default="pending_upload", nullable=False)  # pending_upload, ready, failed
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Relationships
    space = relationship("Space")
    uploader = relationship("User")
    wedding_function = relationship("WeddingFunction", back_populates="assets", foreign_keys=[function_id], lazy="selectin")

    __table_args__ = (
        Index("ix_assets_space_status_created", "space_id", "status", "created_at"),
        Index("ix_assets_space_function", "space_id", "function_id"),
        Index("ix_assets_space_wall", "space_id", "is_approved_for_wall", "created_at"),
    )
