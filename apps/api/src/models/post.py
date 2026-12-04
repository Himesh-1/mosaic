import uuid
from datetime import datetime, timezone
from typing import Optional, List, Any
from sqlalchemy import String, Integer, Text, DateTime, ForeignKey, Index, JSON
from sqlalchemy.orm import Mapped, mapped_column, relationship, backref
from apps.api.src.database import Base


def generate_id() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Post(Base):
    __tablename__ = "posts"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    type: Mapped[str] = mapped_column(String(20), default="post", nullable=False)  # post, reel, discussion
    visibility: Mapped[str] = mapped_column(String(20), default="public", nullable=False)  # public, followers, space
    target_space_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("spaces.id", ondelete="SET NULL"), nullable=True, index=True
    )
    title: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    media_asset_ids: Mapped[List[Any]] = mapped_column(JSON, default=list, nullable=False)
    video_asset_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("assets.id", ondelete="SET NULL"), nullable=True
    )
    thumbnail_asset_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("assets.id", ondelete="SET NULL"), nullable=True
    )
    likes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    upvotes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    downvotes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    comments_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    author = relationship("User", foreign_keys=[author_id])
    target_space = relationship("Space", foreign_keys=[target_space_id])
    video_asset = relationship("Asset", foreign_keys=[video_asset_id])
    thumbnail_asset = relationship("Asset", foreign_keys=[thumbnail_asset_id])
    comments = relationship("Comment", back_populates="post", cascade="all, delete-orphan", passive_deletes=True, foreign_keys="Comment.post_id")
    interactions = relationship("PostInteraction", back_populates="post", cascade="all, delete-orphan", passive_deletes=True, foreign_keys="PostInteraction.post_id")

    __table_args__ = (
        Index("ix_posts_type", "type"),
        Index("ix_posts_visibility", "visibility"),
        Index("ix_posts_created_at", "created_at"),
        Index("ix_posts_feed_ranking", "visibility", "created_at"),
    )


class Comment(Base):
    __tablename__ = "comments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_id)
    post_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("posts.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    parent_comment_id: Mapped[Optional[str]] = mapped_column(
        String(36), ForeignKey("comments.id", ondelete="CASCADE"), nullable=True, index=True
    )
    body: Mapped[str] = mapped_column(Text, nullable=False)
    upvotes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    # Relationships
    post = relationship("Post", back_populates="comments", foreign_keys=[post_id])
    author = relationship("User", foreign_keys=[author_id])
    parent = relationship("Comment", remote_side=[id], foreign_keys=[parent_comment_id], backref=backref("replies", passive_deletes=True))

    __table_args__ = (
        Index("ix_comments_post_created", "post_id", "created_at"),
    )


class PostInteraction(Base):
    __tablename__ = "post_interactions"

    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    post_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("posts.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    type: Mapped[str] = mapped_column(String(20), primary_key=True)  # like, upvote, downvote, save
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", foreign_keys=[user_id])
    post = relationship("Post", back_populates="interactions", foreign_keys=[post_id])
