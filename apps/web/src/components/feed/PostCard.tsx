"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  ArrowBigUp,
  ArrowBigDown,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Trash2,
  Globe,
  Users,
  Lock,
  CornerDownRight,
  Send,
  Sparkles,
  Check,
  MessageSquare,
  Copy,
  X,
  MoreVertical,
  Flag,
} from "lucide-react";
import { PostResponse, CommentResponse, ConversationResponse } from "@mosaic/contracts";
import { Avatar } from "../Avatar";
import { Button } from "../Button";
import { ReportModal } from "../ReportModal";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";

interface PostCardProps {
  post: PostResponse;
  onPostUpdated?: (updated: PostResponse) => void;
  onPostDeleted?: (id: string) => void;
  onOpenReel?: (post: PostResponse) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  onPostUpdated,
  onPostDeleted,
  onOpenReel,
}) => {
  const { user: currentUser } = useAuth();
  const { toast, confirm } = useToast();
  const isOwner = Boolean(currentUser && currentUser.id === post.author_id);

  // Interaction states
  const [likesCount, setLikesCount] = useState(post.likes_count);
  const [isLiked, setIsLiked] = useState(post.is_liked);
  const [upvotesCount, setUpvotesCount] = useState(post.upvotes_count);
  const [downvotesCount, setDownvotesCount] = useState(post.downvotes_count);
  const [userVote, setUserVote] = useState<number | null | undefined>(post.user_vote);
  const [isSaved, setIsSaved] = useState(post.is_saved);
  const [isFollowing, setIsFollowing] = useState(post.is_following_author);
  const [isFollowLoading, setIsFollowLoading] = useState(false);

  // Animations & UI
  const [heartBurst, setHeartBurst] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [reportingItem, setReportingItem] = useState<{
    type: "post" | "comment";
    id: string;
    name?: string;
  } | null>(null);

  // Video / Reel playback
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  // Comments state
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentResponse[]>([]);
  const [commentsCount, setCommentsCount] = useState(post.comments_count);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [replyingTo, setReplyingTo] = useState<{ id: string; name: string } | null>(null);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  // Calculate vote score for discussions
  const voteScore = upvotesCount - downvotesCount;

  // Toggle Like
  const handleToggleLike = async () => {
    const prevLiked = isLiked;
    const prevCount = likesCount;
    setIsLiked(!prevLiked);
    setLikesCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);

    if (!prevLiked) {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 800);
    }

    try {
      const res = await api.interactPost(post.id, { type: "like" });
      setLikesCount(res.likes_count);
      setIsLiked(res.is_liked);
      if (onPostUpdated) {
        onPostUpdated({ ...post, likes_count: res.likes_count, is_liked: res.is_liked });
      }
    } catch {
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
    }
  };

  // Double tap to like
  const handleDoubleTap = () => {
    if (!isLiked) {
      handleToggleLike();
    } else {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 800);
    }
  };

  // Upvote / Downvote
  const handleVote = async (type: "upvote" | "downvote") => {
    try {
      const res = await api.interactPost(post.id, { type });
      setUpvotesCount(res.upvotes_count);
      setDownvotesCount(res.downvotes_count);
      setUserVote(res.user_vote);
      if (onPostUpdated) {
        onPostUpdated({
          ...post,
          upvotes_count: res.upvotes_count,
          downvotes_count: res.downvotes_count,
          user_vote: res.user_vote,
        });
      }
    } catch (err) {
      console.error("Vote failed:", err);
    }
  };

  // Toggle Save
  const handleToggleSave = async () => {
    const prev = isSaved;
    setIsSaved(!prev);
    try {
      const res = await api.interactPost(post.id, { type: "save" });
      setIsSaved(res.is_saved);
      if (onPostUpdated) {
        onPostUpdated({ ...post, is_saved: res.is_saved });
      }
    } catch {
      setIsSaved(prev);
    }
  };

  // Follow author
  const handleFollow = async () => {
    if (!currentUser) return;
    setIsFollowLoading(true);
    const prev = isFollowing;
    setIsFollowing(!prev);
    try {
      const mutationId = `follow-${currentUser.id}-${post.author_id}-${Date.now()}`;
      const res = await api.toggleFollow(post.author_id, mutationId);
      setIsFollowing(res.following);
    } catch {
      setIsFollowing(prev);
    } finally {
      setIsFollowLoading(false);
    }
  };

  // Delete post
  const handleDelete = async () => {
    const ok = await confirm({
      title: "Delete Post",
      message: "Are you sure you want to delete this post?",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    setIsDeleting(true);
    try {
      await api.deletePost(post.id);
      toast.info("Post deleted");
      if (onPostDeleted) onPostDeleted(post.id);
    } catch (err: any) {
      toast.error(err.message || "Failed to delete post.");
    } finally {
      setIsDeleting(false);
    }
  };

  // Share post via message or link
  const handleShare = () => {
    setIsShareModalOpen(true);
  };

  // Toggle comments
  const handleToggleComments = async () => {
    if (!showComments && comments.length === 0) {
      setIsLoadingComments(true);
      try {
        const data = await api.getPostComments(post.id);
        setComments(data);
      } catch (err) {
        console.error("Failed to fetch comments:", err);
      } finally {
        setIsLoadingComments(false);
      }
    }
    setShowComments(!showComments);
  };

  // Attach nested reply recursively
  const attachReply = (list: CommentResponse[], parentId: string, reply: CommentResponse): CommentResponse[] => {
    return list.map((c) => {
      if (c.id === parentId) {
        return { ...c, replies: [...(c.replies || []), reply] };
      }
      if (c.replies && c.replies.length > 0) {
        return { ...c, replies: attachReply(c.replies, parentId, reply) };
      }
      return c;
    });
  };

  // Submit comment
  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;

    setIsSubmittingComment(true);
    try {
      const mutationId = `comment-${post.id}-${Date.now()}`;
      const newComment = await api.createPostComment(
        post.id,
        {
          body: commentText.trim(),
          parent_comment_id: replyingTo?.id || undefined,
        },
        mutationId
      );

      if (replyingTo) {
        // Nested reply: attach recursively to parent
        setComments((prev) => attachReply(prev, replyingTo.id, newComment));
      } else {
        // Top-level comment
        setComments((prev) => [...prev, newComment]);
      }
      const nextCount = commentsCount + 1;
      setCommentsCount(nextCount);
      setCommentText("");
      setReplyingTo(null);
      if (onPostUpdated) {
        onPostUpdated({ ...post, comments_count: nextCount });
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to submit comment.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Format date helper
  const formatDate = (dateStr: string) => {
    try {
      const diffMs = Date.now() - new Date(dateStr).getTime();
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      if (diffHours < 1) return "Just now";
      if (diffHours < 24) return `${diffHours}h ago`;
      const diffDays = Math.floor(diffHours / 24);
      return `${diffDays}d ago`;
    } catch {
      return "Recently";
    }
  };

  // Media URLs
  const mediaUrls: string[] = Array.isArray(post.media_asset_ids)
    ? post.media_asset_ids.filter(
        (item) =>
          typeof item === "string" &&
          (item.startsWith("http") ||
            item.startsWith("/") ||
            item.startsWith("data:") ||
            item.startsWith("blob:"))
      )
    : [];
  const videoUrl =
    post.video_asset_id &&
    (post.video_asset_id.startsWith("http") ||
      post.video_asset_id.startsWith("/") ||
      post.video_asset_id.startsWith("data:") ||
      post.video_asset_id.startsWith("blob:"))
      ? post.video_asset_id
      : mediaUrls.find((url) => url.match(/\.(mp4|webm|mov)$/i));

  return (
    <article
      className="mosaic-card"
      style={{
        overflow: "hidden",
        marginBottom: "20px",
        position: "relative",
      }}
    >
      {/* Discussion layout has a left vote rail on desktop */}
      <div style={{ display: "flex", flexDirection: "row" }}>
        {post.type === "discussion" && (
          <div
            style={{
              padding: "16px 10px",
              background: "var(--mosaic-color-surface-sunken)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "4px",
              borderRight: "1px solid var(--mosaic-color-border-subtle)",
              minWidth: "48px",
            }}
          >
            <button
              type="button"
              onClick={() => handleVote("upvote")}
              aria-label="Upvote"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px",
                color: userVote === 1 ? "var(--mosaic-color-accent-coral)" : "var(--mosaic-color-text-secondary)",
                borderRadius: "var(--mosaic-radius-sm)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Upvote"
            >
              <ArrowBigUp size={22} fill={userVote === 1 ? "currentColor" : "none"} />
            </button>
            <span
              style={{
                fontSize: "0.875rem",
                fontWeight: 700,
                color:
                  userVote === 1
                    ? "var(--mosaic-color-accent-coral)"
                    : userVote === -1
                    ? "var(--mosaic-color-brand-primary)"
                    : "var(--mosaic-color-text-primary)",
              }}
            >
              {voteScore}
            </span>
            <button
              type="button"
              onClick={() => handleVote("downvote")}
              aria-label="Downvote"
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                padding: "4px",
                color: userVote === -1 ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                borderRadius: "var(--mosaic-radius-sm)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
              title="Downvote"
            >
              <ArrowBigDown size={22} fill={userVote === -1 ? "currentColor" : "none"} />
            </button>
          </div>
        )}

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* Author Header */}
          <div
            style={{
              padding: "14px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
              <Link
                href={post.author.username ? `/${post.author.username}` : "#"}
                style={{ textDecoration: "none" }}
              >
                <Avatar name={post.author.display_name} size="sm" />
              </Link>
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Link
                    href={post.author.username ? `/${post.author.username}` : "#"}
                    style={{
                      fontSize: "0.9375rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-primary)",
                      textDecoration: "none",
                    }}
                  >
                    {post.author.display_name}
                  </Link>
                  {post.author.username && (
                    <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)" }}>
                      @{post.author.username}
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                  <span>{formatDate(post.created_at)}</span>
                  <span>•</span>
                  {post.visibility === "followers" ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                      <Users size={11} /> Followers
                    </span>
                  ) : post.visibility === "space" ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                      <Lock size={11} /> Space
                    </span>
                  ) : (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "3px" }}>
                      <Globe size={11} /> Public
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Header Actions */}
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {!isOwner && currentUser && (
                <button
                  type="button"
                  onClick={handleFollow}
                  disabled={isFollowLoading}
                  className={`mosaic-pill ${!isFollowing ? "is-active" : ""}`}
                  style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                >
                  {isFollowing ? "Following" : "+ Follow"}
                </button>
              )}

              <div style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setIsMenuOpen(!isMenuOpen)}
                  className="mosaic-clear-icon-btn"
                  style={{ padding: "6px" }}
                  title="More options"
                  aria-label="More options"
                >
                  <MoreVertical size={16} aria-hidden="true" />
                </button>

                {isMenuOpen && (
                  <div
                    style={{
                      position: "absolute",
                      top: "100%",
                      right: 0,
                      zIndex: 20,
                      background: "var(--mosaic-color-surface-base)",
                      border: "1px solid var(--mosaic-color-border-strong)",
                      borderRadius: "var(--mosaic-radius-md)",
                      boxShadow: "var(--mosaic-shadow-md)",
                      padding: "4px",
                      minWidth: "140px",
                      display: "flex",
                      flexDirection: "column",
                      gap: "2px",
                    }}
                  >
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsMenuOpen(false);
                          handleDelete();
                        }}
                        disabled={isDeleting}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          width: "100%",
                          padding: "8px 10px",
                          background: "none",
                          border: "none",
                          color: "var(--mosaic-color-status-danger)",
                          fontSize: "0.8125rem",
                          fontWeight: 600,
                          cursor: "pointer",
                          borderRadius: "var(--mosaic-radius-sm)",
                          textAlign: "left",
                        }}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Delete
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setIsMenuOpen(false);
                        setReportingItem({
                          type: "post",
                          id: post.id,
                          name: post.title || post.body?.slice(0, 30) || "Post",
                        });
                      }}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        width: "100%",
                        padding: "8px 10px",
                        background: "none",
                        border: "none",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.8125rem",
                        fontWeight: 600,
                        cursor: "pointer",
                        borderRadius: "var(--mosaic-radius-sm)",
                        textAlign: "left",
                      }}
                    >
                      <Flag size={14} style={{ color: "var(--mosaic-color-status-danger)" }} aria-hidden="true" /> Report
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Discussion Title */}
          {post.type === "discussion" && post.title && (
            <div style={{ padding: "0 16px 10px" }}>
              <h3
                style={{
                  fontSize: "1.125rem",
                  fontWeight: 800,
                  margin: 0,
                  lineHeight: 1.4,
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                {post.title}
              </h3>
            </div>
          )}

          {/* Post Body / Caption (if above media) */}
          {post.body && (
            <div
              style={{
                padding: "0 16px 12px",
                fontSize: "0.9375rem",
                lineHeight: 1.6,
                color: "var(--mosaic-color-text-primary)",
                whiteSpace: "pre-line",
              }}
            >
              {post.body}
            </div>
          )}

          {/* Media Presentation */}
          {/* 1. Vertical Reel Presentation */}
          {post.type === "reel" && videoUrl && (
            <div
              style={{
                position: "relative",
                background: "#000",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                maxHeight: "540px",
                overflow: "hidden",
              }}
              onDoubleClick={handleDoubleTap}
            >
              <video
                src={videoUrl}
                loop
                muted={isMuted}
                autoPlay={false}
                playsInline
                style={{
                  width: "100%",
                  maxHeight: "540px",
                  objectFit: "contain",
                  cursor: "pointer",
                }}
                onClick={(e) => {
                  const v = e.currentTarget;
                  if (v.paused) {
                    v.play();
                    setIsPlaying(true);
                  } else {
                    v.pause();
                    setIsPlaying(false);
                  }
                }}
              />

              {/* Play / Pause indicator button */}
              <button
                type="button"
                aria-label={isPlaying ? "Pause video" : "Play video"}
                onClick={(e) => {
                  e.stopPropagation();
                  const container = e.currentTarget.parentElement;
                  const v = container?.querySelector("video");
                  if (v) {
                    if (v.paused) {
                      v.play();
                      setIsPlaying(true);
                    } else {
                      v.pause();
                      setIsPlaying(false);
                    }
                  }
                }}
                style={{
                  position: "absolute",
                  bottom: "16px",
                  left: "16px",
                  background: "rgba(0, 0, 0, 0.6)",
                  border: "none",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFF",
                  cursor: "pointer",
                }}
              >
                {isPlaying ? <Pause size={16} /> : <Play size={16} />}
              </button>

              {/* Sound mute/unmute button */}
              <button
                type="button"
                aria-label={isMuted ? "Unmute video" : "Mute video"}
                onClick={(e) => {
                  e.stopPropagation();
                  setIsMuted(!isMuted);
                }}
                style={{
                  position: "absolute",
                  bottom: "16px",
                  right: "16px",
                  background: "rgba(0, 0, 0, 0.6)",
                  border: "none",
                  borderRadius: "50%",
                  width: "36px",
                  height: "36px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#FFF",
                  cursor: "pointer",
                }}
              >
                {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
              </button>

              {/* Open in full screen Reels viewer button */}
              {onOpenReel && (
                <button
                  type="button"
                  onClick={() => onOpenReel(post)}
                  style={{
                    position: "absolute",
                    top: "14px",
                    right: "14px",
                    background: "rgba(0, 0, 0, 0.65)",
                    backdropFilter: "blur(4px)",
                    border: "none",
                    borderRadius: "999px",
                    padding: "6px 12px",
                    color: "#FFF",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Sparkles size={13} color="#FBBF24" /> Watch in Reels
                </button>
              )}

              {/* Double-tap heart burst animation */}
              {heartBurst && (
                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%) scale(1.4)",
                    color: "#FF3040",
                    animation: "pulse 0.6s ease-out forwards",
                    pointerEvents: "none",
                  }}
                >
                  <Heart size={80} fill="#FF3040" />
                </div>
              )}
            </div>
          )}

          {/* 2. Standard Photo Post Presentation */}
          {post.type !== "reel" && mediaUrls.length > 0 && (
            <div
              style={{
                position: "relative",
                backgroundColor: "var(--mosaic-color-surface-sunken)",
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                maxHeight: "560px",
                overflow: "hidden",
                cursor: "pointer",
              }}
              onDoubleClick={handleDoubleTap}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mediaUrls[0]}
                alt="Post attachment"
                style={{
                  width: "100%",
                  maxHeight: "560px",
                  objectFit: "contain",
                }}
              />

              {/* Double-tap heart burst */}
              {heartBurst && (
                <div
                  style={{
                    position: "absolute",
                    top: "50%",
                    left: "50%",
                    transform: "translate(-50%, -50%) scale(1.4)",
                    color: "#FF3040",
                    pointerEvents: "none",
                  }}
                >
                  <Heart size={80} fill="#FF3040" />
                </div>
              )}
            </div>
          )}

          {/* Action & Interaction Bar */}
          <div
            style={{
              padding: "12px 16px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderTop: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              {/* Heart like (for post and reel) */}
              <button
                type="button"
                onClick={handleToggleLike}
                aria-pressed={isLiked}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: isLiked ? "var(--mosaic-color-accent-coral)" : "var(--mosaic-color-text-secondary)",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  padding: 0,
                }}
              >
                <Heart size={20} fill={isLiked ? "currentColor" : "none"} aria-hidden="true" />
                <span>{likesCount}</span>
              </button>

              {/* Comment button */}
              <button
                type="button"
                onClick={handleToggleComments}
                aria-expanded={showComments}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--mosaic-color-text-secondary)",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  padding: 0,
                }}
              >
                <MessageCircle size={20} aria-hidden="true" />
                <span>{commentsCount}</span>
              </button>

              {/* Share button */}
              <button
                type="button"
                onClick={handleShare}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  background: "none",
                  border: "none",
                  cursor: "pointer",
                  color: copiedShare ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  padding: 0,
                }}
              >
                {copiedShare ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
                <span>{copiedShare ? "Copied" : "Share"}</span>
              </button>
            </div>

            {/* Bookmark / Save */}
            <button
              type="button"
              onClick={handleToggleSave}
              aria-pressed={isSaved}
              aria-label={isSaved ? "Unsave post" : "Save post"}
              style={{
                background: "none",
                border: "none",
                cursor: "pointer",
                color: isSaved ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                padding: "2px",
              }}
              title={isSaved ? "Saved" : "Save post"}
            >
              <Bookmark size={20} fill={isSaved ? "var(--mosaic-color-brand-primary)" : "none"} aria-hidden="true" />
            </button>
          </div>

          {/* Threaded Comments Section */}
          {showComments && (
            <div
              style={{
                padding: "16px",
                background: "var(--mosaic-color-surface-sunken)",
                borderTop: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              <h4 style={{ fontSize: "0.875rem", fontWeight: 700, margin: "0 0 12px" }}>
                Comments ({commentsCount})
              </h4>

              {isLoadingComments ? (
                <div style={{ color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem", padding: "12px 0" }}>
                  Loading comments...
                </div>
              ) : comments.length === 0 ? (
                <div style={{ color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem", padding: "8px 0" }}>
                  No comments yet. Start the conversation!
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px", marginBottom: "16px" }}>
                  {comments.map((comment) => (
                    <div key={comment.id} style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                      {/* Top-level comment */}
                      <div style={{ display: "flex", gap: "10px" }}>
                        <Avatar name={comment.author.display_name} size="sm" />
                        <div
                          style={{
                            flex: 1,
                            background: "var(--mosaic-color-surface)",
                            borderRadius: "var(--mosaic-radius-md)",
                            padding: "8px 12px",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                              {comment.author.display_name}
                            </span>
                            <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                              {formatDate(comment.created_at)}
                            </span>
                          </div>
                          <p style={{ margin: "4px 0", fontSize: "0.875rem", lineHeight: 1.4 }}>
                            {comment.body}
                          </p>
                          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginTop: "4px" }}>
                            <button
                              type="button"
                              onClick={() => setReplyingTo({ id: comment.id, name: comment.author.display_name })}
                              style={{
                                background: "none",
                                border: "none",
                                padding: 0,
                                color: "var(--mosaic-color-brand-primary)",
                                fontSize: "0.75rem",
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Reply
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setReportingItem({
                                  type: "comment",
                                  id: comment.id,
                                  name: comment.body?.slice(0, 30),
                                })
                              }
                              style={{
                                background: "none",
                                border: "none",
                                padding: 0,
                                color: "var(--mosaic-color-text-muted)",
                                fontSize: "0.75rem",
                                cursor: "pointer",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "3px",
                              }}
                              title="Report comment"
                            >
                              <Flag size={11} /> Report
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Nested replies */}
                      {comment.replies && comment.replies.length > 0 && (
                        <div
                          style={{
                            marginLeft: "28px",
                            paddingLeft: "10px",
                            borderLeft: "2px solid var(--mosaic-color-border-subtle)",
                            display: "flex",
                            flexDirection: "column",
                            gap: "8px",
                            marginTop: "4px",
                          }}
                        >
                          {comment.replies.map((reply) => (
                            <div key={reply.id} style={{ display: "flex", gap: "8px" }}>
                              <Avatar name={reply.author.display_name} size="sm" />
                              <div
                                style={{
                                  flex: 1,
                                  background: "var(--mosaic-color-surface)",
                                  borderRadius: "var(--mosaic-radius-md)",
                                  padding: "6px 10px",
                                  border: "1px solid var(--mosaic-color-border-subtle)",
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                                  <span style={{ fontSize: "0.75rem", fontWeight: 700 }}>
                                    {reply.author.display_name}
                                  </span>
                                  <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                                    {formatDate(reply.created_at)}
                                  </span>
                                </div>
                                <p style={{ margin: "2px 0 0", fontSize: "0.8125rem", lineHeight: 1.4 }}>
                                  {reply.body}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Replying banner */}
              {replyingTo && (
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "6px 10px",
                    background: "var(--mosaic-color-brand-subtle)",
                    borderRadius: "var(--mosaic-radius-sm)",
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-brand-primary)",
                    marginBottom: "8px",
                  }}
                >
                  <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                    <CornerDownRight size={13} /> Replying to {replyingTo.name}
                  </span>
                  <button
                    type="button"
                    aria-label="Cancel reply"
                    onClick={() => setReplyingTo(null)}
                    style={{ background: "none", border: "none", cursor: "pointer", color: "inherit", fontWeight: 700 }}
                  >
                    ✕
                  </button>
                </div>
              )}

              {/* Comment Input */}
              <form onSubmit={handleSubmitComment} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  placeholder={replyingTo ? `Reply to ${replyingTo.name}...` : "Write a comment..."}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "var(--mosaic-color-surface)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    outline: "none",
                  }}
                />
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  isLoading={isSubmittingComment}
                  disabled={!commentText.trim()}
                >
                  <Send size={14} />
                </Button>
              </form>
            </div>
          )}
        </div>
      </div>

      {isShareModalOpen && (
        <ShareViaMessageModal
          post={post}
          onClose={() => setIsShareModalOpen(false)}
        />
      )}

      {reportingItem && (
        <ReportModal
          targetType={reportingItem.type}
          targetId={reportingItem.id}
          targetName={reportingItem.name}
          onClose={() => setReportingItem(null)}
        />
      )}
    </article>
  );
};

interface ShareViaMessageModalProps {
  post: PostResponse;
  onClose: () => void;
}

const ShareViaMessageModal: React.FC<ShareViaMessageModalProps> = ({ post, onClose }) => {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string>("");
  const [newRecipient, setNewRecipient] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  React.useEffect(() => {
    if (!user) return;
    let isMounted = true;
    api
      .getConversations()
      .then((convs) => {
        if (isMounted) {
          setConversations(convs);
          if (convs.length > 0) {
            setSelectedConvId(convs[0].id);
          }
        }
      })
      .catch((err) => {
        console.error("Failed to load conversations:", err);
      });
    return () => {
      isMounted = false;
    };
  }, [user]);

  const handleCopy = () => {
    const url = `${window.location.origin}/feed?post=${post.id}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSending(true);
    setError(null);
    try {
      let convId = selectedConvId;
      if (!convId || newRecipient.trim()) {
        if (newRecipient.trim()) {
          const newConv = await api.createConversation({
            type: "direct",
            participant_ids: [newRecipient.trim()],
          });
          convId = newConv.id;
        }
      }
      if (!convId) {
        throw new Error("Please select a conversation or enter a recipient username.");
      }

      await api.sendConversationMessage(convId, {
        body: note.trim() || `Shared post: ${post.title || post.body?.slice(0, 50) || "Post"}`,
        shared_post_id: post.id,
      });

      setSentSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1200);
    } catch (err: any) {
      setError(err.message || "Failed to share post via message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-post-modal-title"
      onClick={onClose}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "480px",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 id="share-post-modal-title" style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "1.0625rem", margin: 0 }}>
            <MessageSquare size={18} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
            Share via Message
          </h2>
          <button
            type="button"
            aria-label="Close share dialog"
            onClick={onClose}
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSend} style={{ padding: "20px" }}>
          {error && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                background: "rgba(239, 68, 68, 0.1)",
                color: "var(--mosaic-color-danger)",
                fontSize: "0.875rem",
                marginBottom: "16px",
              }}
            >
              {error}
            </div>
          )}

          {sentSuccess ? (
            <div
              style={{
                textAlign: "center",
                padding: "32px 16px",
                color: "var(--mosaic-color-brand-primary)",
              }}
            >
              <div
                style={{
                  width: "48px",
                  height: "48px",
                  borderRadius: "50%",
                  background: "var(--mosaic-color-brand-subtle)",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "12px",
                }}
              >
                <Check size={24} />
              </div>
              <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px" }}>Shared Successfully!</h3>
              <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
                Message sent with post card attached.
              </p>
            </div>
          ) : (
            <>
              {/* Post Preview Summary */}
              <div
                style={{
                  display: "flex",
                  gap: "12px",
                  padding: "10px",
                  borderRadius: "var(--mosaic-radius-md)",
                  background: "var(--mosaic-color-surface-sunken)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  marginBottom: "16px",
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--mosaic-color-brand-primary)" }}>
                    @{post.author.username || post.author.display_name}
                  </div>
                  <div
                    style={{
                      fontSize: "0.875rem",
                      color: "var(--mosaic-color-text-secondary)",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {post.title || post.body || "Shared post card"}
                  </div>
                </div>
              </div>

              {/* Destination selector */}
              {conversations.length > 0 && (
                <div style={{ marginBottom: "14px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "0.8125rem",
                      fontWeight: 600,
                      color: "var(--mosaic-color-text-secondary)",
                      marginBottom: "6px",
                    }}
                  >
                    Send to Conversation:
                  </label>
                  <select
                    value={selectedConvId}
                    onChange={(e) => {
                      setSelectedConvId(e.target.value);
                      if (e.target.value) setNewRecipient("");
                    }}
                    style={{
                      width: "100%",
                      padding: "8px 12px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      background: "var(--mosaic-color-surface)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.875rem",
                    }}
                  >
                    {conversations.map((c) => {
                      const other = c.participants.find((p) => p.id !== user?.id) || c.participants[0];
                      const title =
                        c.type === "group"
                          ? c.title || "Group Chat"
                          : other
                          ? `${other.display_name} (@${other.username || "user"})`
                          : "Direct Message";
                      return (
                        <option key={c.id} value={c.id}>
                          {title}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {/* Or enter recipient username */}
              <div style={{ marginBottom: "14px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-text-secondary)",
                    marginBottom: "6px",
                  }}
                >
                  {conversations.length > 0
                    ? "Or Send to New Recipient (@username):"
                    : "Send to Recipient (@username):"}
                </label>
                <input
                  type="text"
                  placeholder="@username"
                  value={newRecipient}
                  onChange={(e) => {
                    setNewRecipient(e.target.value);
                    if (e.target.value) setSelectedConvId("");
                  }}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "var(--mosaic-color-surface)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Optional message note */}
              <div style={{ marginBottom: "20px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-text-secondary)",
                    marginBottom: "6px",
                  }}
                >
                  Add a note (optional):
                </label>
                <input
                  type="text"
                  placeholder="Check this out!"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "var(--mosaic-color-surface)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              {/* Action Buttons */}
              <div style={{ display: "flex", gap: "8px", justifyContent: "space-between", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={handleCopy}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    background: "none",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    borderRadius: "var(--mosaic-radius-md)",
                    padding: "8px 14px",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: copiedLink
                      ? "var(--mosaic-color-brand-primary)"
                      : "var(--mosaic-color-text-secondary)",
                    cursor: "pointer",
                  }}
                >
                  {copiedLink ? <Check size={16} /> : <Copy size={16} />}
                  <span>{copiedLink ? "Copied" : "Copy Link"}</span>
                </button>

                <div style={{ display: "flex", gap: "8px" }}>
                  <Button variant="secondary" size="sm" type="button" onClick={onClose}>
                    Cancel
                  </Button>
                  <Button variant="primary" size="sm" type="submit" isLoading={sending}>
                    <Send size={15} /> Send
                  </Button>
                </div>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
