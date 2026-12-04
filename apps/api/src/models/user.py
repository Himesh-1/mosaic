import uuid
import re
from datetime import datetime, timezone
from typing import Optional, List
from sqlalchemy import String, DateTime, Index, Text, JSON, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from apps.api.src.database import Base

RESERVED_USERNAMES = {
    "admin",
    "mosaic",
    "system",
    "api",
    "explore",
    "discover",
    "feed",
    "settings",
}
USERNAME_REGEX = re.compile(r"^[a-z0-9_]{3,30}$")


def validate_username(username: str) -> tuple[bool, str]:
    """Validate username against regex and reserved list."""
    if not username:
        return False, "Username cannot be empty."
    clean = username.strip().lower().lstrip("@")
    if not USERNAME_REGEX.match(clean):
        return False, "Username must be 3-30 characters and contain only lowercase letters, numbers, and underscores."
    if clean in RESERVED_USERNAMES:
        return False, f"Username '{clean}' is reserved and cannot be claimed."
    return True, ""


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    username: Mapped[Optional[str]] = mapped_column(String(40), unique=True, index=True, nullable=True)
    email: Mapped[Optional[str]] = mapped_column(String(255), unique=True, index=True, nullable=True)
    display_name: Mapped[str] = mapped_column(String(100), nullable=False)
    hashed_password: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    avatar_asset_id: Mapped[Optional[str]] = mapped_column(String(36), nullable=True)
    bio: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    skills: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    interests: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    links: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    is_private: Mapped[bool] = mapped_column(default=False, nullable=False)
    is_guest: Mapped[bool] = mapped_column(default=False, nullable=False)
    email_verified: Mapped[bool] = mapped_column(default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="active", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False)

    __table_args__ = (
        Index("ix_users_username_lower", func.lower(username), unique=True),
    )

    # Relationships
    device_sessions = relationship("DeviceSession", back_populates="user", cascade="all, delete-orphan")
    devices = relationship("Device", back_populates="user", cascade="all, delete-orphan")
