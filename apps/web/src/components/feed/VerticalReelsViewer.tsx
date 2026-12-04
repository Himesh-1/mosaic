"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import {
  Heart,
  MessageCircle,
  Share2,
  Bookmark,
  Volume2,
  VolumeX,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  X,
  Sparkles,
  Check,
  Send,
  CornerDownRight,
} from "lucide-react";
import { PostResponse, CommentResponse } from "@mosaic/contracts";
import { Avatar } from "../Avatar";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Button } from "../Button";

interface VerticalReelsViewerProps {
  reels: PostResponse[];
  initialPostId?: string;
  onClose?: () => void;
  onPostUpdated?: (updated: PostResponse) => void;
}

export const VerticalReelsViewer: React.FC<VerticalReelsViewerProps> = ({
  reels,
  initialPostId,
  onClose,
  onPostUpdated,
}) => {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [currentIndex, setCurrentIndex] = useState(() => {
    if (!initialPostId) return 0;
    const idx = reels.findIndex((r) => r.id === initialPostId);
    return idx >= 0 ? idx : 0;
  });

  const currentReel = reels[currentIndex];

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [heartBurst, setHeartBurst] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);

  // Per-reel interaction state overrides
  const [likesCount, setLikesCount] = useState(currentReel?.likes_count || 0);
  const [isLiked, setIsLiked] = useState(currentReel?.is_liked || false);
  const [isSaved, setIsSaved] = useState(currentReel?.is_saved || false);
  const [isFollowing, setIsFollowing] = useState(currentReel?.is_following_author || false);
  const [isFollowLoading, setIsFollowLoading] = useState(false);

  // Comments slideover panel
  const [showComments, setShowComments] = useState(false);
  const [comments, setComments] = useState<CommentResponse[]>([]);
  const [commentsCount, setCommentsCount] = useState(currentReel?.comments_count || 0);
  const [isLoadingComments, setIsLoadingComments] = useState(false);
  const [commentText, setCommentText] = useState("");
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);

  // Sync state when currentIndex changes
  useEffect(() => {
    if (!currentReel) return;
    setLikesCount(currentReel.likes_count);
    setIsLiked(currentReel.is_liked);
    setIsSaved(currentReel.is_saved);
    setIsFollowing(currentReel.is_following_author);
    setCommentsCount(currentReel.comments_count);
    setShowComments(false);
    setComments([]);
    setIsPlaying(true);

    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {
        setIsPlaying(false);
      });
    }
  }, [currentIndex, currentReel]);

  // Video URL
  const getVideoUrl = (reel: PostResponse) => {
    if (
      reel.video_asset_id &&
      (reel.video_asset_id.startsWith("http") ||
        reel.video_asset_id.startsWith("/") ||
        reel.video_asset_id.startsWith("data:") ||
        reel.video_asset_id.startsWith("blob:"))
    ) {
      return reel.video_asset_id;
    }
    const mediaUrls: string[] = Array.isArray(reel.media_asset_ids)
      ? reel.media_asset_ids.filter(
          (item) =>
            typeof item === "string" &&
            (item.startsWith("http") ||
              item.startsWith("/") ||
              item.startsWith("data:") ||
              item.startsWith("blob:"))
        )
      : [];
    return (
      mediaUrls.find((u) => u.match(/\.(mp4|webm|mov)$/i)) ||
      mediaUrls[0] ||
      "https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-42827-large.mp4"
    );
  };

  const handleTogglePlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play();
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const handleToggleLike = async () => {
    if (!currentReel) return;
    const prevLiked = isLiked;
    const prevCount = likesCount;
    setIsLiked(!prevLiked);
    setLikesCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);

    if (!prevLiked) {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 800);
    }

    try {
      const res = await api.interactPost(currentReel.id, { type: "like" });
      setLikesCount(res.likes_count);
      setIsLiked(res.is_liked);
      if (onPostUpdated) {
        onPostUpdated({ ...currentReel, likes_count: res.likes_count, is_liked: res.is_liked });
      }
    } catch {
      setIsLiked(prevLiked);
      setLikesCount(prevCount);
    }
  };

  const handleDoubleTap = () => {
    if (!isLiked) {
      handleToggleLike();
    } else {
      setHeartBurst(true);
      setTimeout(() => setHeartBurst(false), 800);
    }
  };

  const handleToggleSave = async () => {
    if (!currentReel) return;
    const prev = isSaved;
    setIsSaved(!prev);
    try {
      const res = await api.interactPost(currentReel.id, { type: "save" });
      setIsSaved(res.is_saved);
      if (onPostUpdated) {
        onPostUpdated({ ...currentReel, is_saved: res.is_saved });
      }
    } catch {
      setIsSaved(prev);
    }
  };

  const handleFollow = async () => {
    if (!currentReel || !currentUser) return;
    setIsFollowLoading(true);
    const prev = isFollowing;
    setIsFollowing(!prev);
    try {
      const mutationId = `follow-${currentUser.id}-${currentReel.author_id}-${Date.now()}`;
      const res = await api.toggleFollow(currentReel.author_id, mutationId);
      setIsFollowing(res.following);
    } catch {
      setIsFollowing(prev);
    } finally {
      setIsFollowLoading(false);
    }
  };

  const handleShare = () => {
    if (!currentReel) return;
    const url = `${window.location.origin}/feed?post=${currentReel.id}`;
    navigator.clipboard.writeText(url);
    setCopiedShare(true);
    setTimeout(() => setCopiedShare(false), 2000);
  };

  const handleOpenComments = async () => {
    if (!currentReel) return;
    setShowComments(true);
    if (comments.length === 0) {
      setIsLoadingComments(true);
      try {
        const data = await api.getPostComments(currentReel.id);
        setComments(data);
      } catch (err) {
        console.error("Failed to load comments:", err);
      } finally {
        setIsLoadingComments(false);
      }
    }
  };

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !currentReel) return;
    setIsSubmittingComment(true);
    try {
      const mutationId = `reel-comment-${currentReel.id}-${Date.now()}`;
      const newComment = await api.createPostComment(
        currentReel.id,
        { body: commentText.trim() },
        mutationId
      );
      setComments((prev) => [...prev, newComment]);
      const nextCommentsCount = commentsCount + 1;
      setCommentsCount(nextCommentsCount);
      setCommentText("");
      if (onPostUpdated && currentReel) {
        onPostUpdated({ ...currentReel, comments_count: nextCommentsCount });
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to submit comment.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Touch swipe support (phone-first vertical gestures)
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
    touchStartX.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null || touchStartX.current === null) return;
    const deltaY = touchStartY.current - e.changedTouches[0].clientY;
    const deltaX = touchStartX.current - e.changedTouches[0].clientX;
    touchStartY.current = null;
    touchStartX.current = null;

    if (Math.abs(deltaY) > 40 && Math.abs(deltaY) > Math.abs(deltaX)) {
      if (deltaY > 0) {
        // Swiped up -> next reel
        if (currentIndex < reels.length - 1) setCurrentIndex((i) => i + 1);
      } else {
        // Swiped down -> prev reel
        if (currentIndex > 0) setCurrentIndex((i) => i - 1);
      }
    }
  };

  // Trackpad / mouse wheel scroll support
  const lastWheelTime = useRef<number>(0);
  const handleWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - lastWheelTime.current < 350) return;
    if (Math.abs(e.deltaY) > 30) {
      lastWheelTime.current = now;
      if (e.deltaY > 0) {
        if (currentIndex < reels.length - 1) setCurrentIndex((i) => i + 1);
      } else {
        if (currentIndex > 0) setCurrentIndex((i) => i - 1);
      }
    }
  };

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "j") {
        if (currentIndex < reels.length - 1) setCurrentIndex((i) => i + 1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        if (currentIndex > 0) setCurrentIndex((i) => i - 1);
      } else if (e.key === "m") {
        setIsMuted((m) => !m);
      } else if (e.key === "Escape") {
        if (onClose) onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentIndex, reels.length, onClose]);

  if (!currentReel) {
    return (
      <div style={{ padding: "48px 16px", textAlign: "center", color: "var(--mosaic-color-text-secondary)" }}>
        No vertical reels available yet. Be the first to publish one!
      </div>
    );
  }

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onWheel={handleWheel}
      style={{
        position: "relative",
        width: "100%",
        maxWidth: "420px",
        margin: "0 auto",
        height: "calc(100vh - 120px)",
        maxHeight: "750px",
        borderRadius: "var(--mosaic-radius-xl)",
        overflow: "hidden",
        backgroundColor: "#000",
        boxShadow: "0 20px 40px rgba(0,0,0,0.4)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
      }}
    >
      {/* Video element */}
      <video
        ref={videoRef}
        src={getVideoUrl(currentReel)}
        loop
        playsInline
        muted={isMuted}
        autoPlay
        onClick={handleTogglePlay}
        onDoubleClick={handleDoubleTap}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          cursor: "pointer",
        }}
      />

      {/* Top Floating Controls */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          padding: "16px",
          background: "linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, transparent 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          zIndex: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "#FFF", fontSize: "0.875rem", fontWeight: 700 }}>
          <Sparkles size={16} color="#FBBF24" />
          <span>Reels ({currentIndex + 1}/{reels.length})</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            aria-label={isMuted ? "Unmute" : "Mute"}
            onClick={() => setIsMuted(!isMuted)}
            style={{
              background: "rgba(0,0,0,0.5)",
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
            {isMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>

          {onClose && (
            <button
              type="button"
              aria-label="Close reels viewer"
              onClick={onClose}
              style={{
                background: "rgba(0,0,0,0.5)",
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
              <X size={18} />
            </button>
          )}
        </div>
      </div>

      {/* Double-tap Heart Burst */}
      {heartBurst && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%) scale(1.6)",
            color: "#FF3040",
            pointerEvents: "none",
            zIndex: 15,
          }}
        >
          <Heart size={88} fill="#FF3040" />
        </div>
      )}

      {/* Play/Pause icon indicator when paused */}
      {!isPlaying && (
        <div
          onClick={handleTogglePlay}
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            background: "rgba(0,0,0,0.5)",
            borderRadius: "50%",
            width: "60px",
            height: "60px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "#FFF",
            cursor: "pointer",
            zIndex: 12,
          }}
        >
          <Play size={28} />
        </div>
      )}

      {/* Right Action Rail */}
      <div
        style={{
          position: "absolute",
          right: "12px",
          bottom: "100px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "18px",
          zIndex: 10,
        }}
      >
        {/* Like */}
        <button
          type="button"
          aria-label={isLiked ? "Unlike reel" : "Like reel"}
          onClick={handleToggleLike}
          style={{
            background: "none",
            border: "none",
            color: "#FFF",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(0, 0, 0, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: isLiked ? "#FF3040" : "#FFF",
            }}
          >
            <Heart size={24} fill={isLiked ? "#FF3040" : "none"} />
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, textShadow: "0 1px 2px rgba(0,0,0,0.8)" }}>
            {likesCount}
          </span>
        </button>

        {/* Comment */}
        <button
          type="button"
          aria-label="Open comments"
          onClick={handleOpenComments}
          style={{
            background: "none",
            border: "none",
            color: "#FFF",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(0, 0, 0, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <MessageCircle size={24} />
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, textShadow: "0 1px 2px rgba(0,0,0,0.8)" }}>
            {commentsCount}
          </span>
        </button>

        {/* Share */}
        <button
          type="button"
          aria-label="Share reel"
          onClick={handleShare}
          style={{
            background: "none",
            border: "none",
            color: "#FFF",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(0, 0, 0, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: copiedShare ? "#34D399" : "#FFF",
            }}
          >
            {copiedShare ? <Check size={22} /> : <Share2 size={24} />}
          </div>
          <span style={{ fontSize: "0.75rem", fontWeight: 700, textShadow: "0 1px 2px rgba(0,0,0,0.8)" }}>
            {copiedShare ? "Done" : "Share"}
          </span>
        </button>

        {/* Save */}
        <button
          type="button"
          aria-label={isSaved ? "Unsave reel" : "Save reel"}
          onClick={handleToggleSave}
          style={{
            background: "none",
            border: "none",
            color: "#FFF",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "50%",
              background: "rgba(0, 0, 0, 0.45)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: isSaved ? "#FBBF24" : "#FFF",
            }}
          >
            <Bookmark size={24} fill={isSaved ? "#FBBF24" : "none"} />
          </div>
        </button>
      </div>

      {/* Navigation arrows (desktop) */}
      <div
        style={{
          position: "absolute",
          right: "12px",
          top: "16px",
          display: "flex",
          gap: "4px",
          zIndex: 10,
        }}
      >
        <button
          type="button"
          aria-label="Previous reel"
          onClick={() => currentIndex > 0 && setCurrentIndex((i) => i - 1)}
          disabled={currentIndex === 0}
          style={{
            background: "rgba(0,0,0,0.45)",
            border: "none",
            borderRadius: "50%",
            width: "32px",
            height: "32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: currentIndex === 0 ? "rgba(255,255,255,0.3)" : "#FFF",
            cursor: currentIndex === 0 ? "default" : "pointer",
          }}
          title="Previous Reel (Up Arrow)"
        >
          <ChevronUp size={20} />
        </button>
        <button
          type="button"
          aria-label="Next reel"
          onClick={() => currentIndex < reels.length - 1 && setCurrentIndex((i) => i + 1)}
          disabled={currentIndex === reels.length - 1}
          style={{
            background: "rgba(0,0,0,0.45)",
            border: "none",
            borderRadius: "50%",
            width: "32px",
            height: "32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: currentIndex === reels.length - 1 ? "rgba(255,255,255,0.3)" : "#FFF",
            cursor: currentIndex === reels.length - 1 ? "default" : "pointer",
          }}
          title="Next Reel (Down Arrow)"
        >
          <ChevronDown size={20} />
        </button>
      </div>

      {/* Bottom Creator Info & Caption Overlay */}
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: "72px",
          padding: "20px 16px",
          background: "linear-gradient(to top, rgba(0,0,0,0.8) 0%, transparent 100%)",
          color: "#FFF",
          zIndex: 10,
        }}
      >
        {/* Creator Pill */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
          <Link
            href={currentReel.author.username ? `/${currentReel.author.username}` : "#"}
            style={{ textDecoration: "none" }}
          >
            <Avatar name={currentReel.author.display_name} size="sm" />
          </Link>
          <Link
            href={currentReel.author.username ? `/${currentReel.author.username}` : "#"}
            style={{
              color: "#FFF",
              textDecoration: "none",
              fontWeight: 700,
              fontSize: "0.9375rem",
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
            }}
          >
            @{currentReel.author.username || currentReel.author.display_name}
          </Link>

          {currentUser && currentUser.id !== currentReel.author_id && (
            <button
              type="button"
              onClick={handleFollow}
              disabled={isFollowLoading}
              style={{
                padding: "3px 10px",
                borderRadius: "999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                border: "1px solid #FFF",
                background: isFollowing ? "rgba(255,255,255,0.2)" : "#FFF",
                color: isFollowing ? "#FFF" : "#000",
                cursor: "pointer",
              }}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          )}
        </div>

        {/* Caption */}
        {currentReel.body && (
          <p
            style={{
              margin: 0,
              fontSize: "0.875rem",
              lineHeight: 1.4,
              textShadow: "0 1px 2px rgba(0,0,0,0.8)",
              overflow: "hidden",
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
            }}
          >
            {currentReel.body}
          </p>
        )}
      </div>

      {/* Slide-over Comments Panel */}
      {showComments && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            height: "70%",
            background: "var(--mosaic-color-surface)",
            borderRadius: "var(--mosaic-radius-xl) var(--mosaic-radius-xl) 0 0",
            zIndex: 20,
            display: "flex",
            flexDirection: "column",
            boxShadow: "0 -10px 30px rgba(0,0,0,0.5)",
          }}
        >
          {/* Comments Panel Header */}
          <div
            style={{
              padding: "12px 16px",
              borderBottom: "1px solid var(--mosaic-color-border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <h4 style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 700 }}>
              Comments ({commentsCount})
            </h4>
            <button
              type="button"
              aria-label="Close comments"
              onClick={() => setShowComments(false)}
              className="mosaic-clear-icon-btn"
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {/* Comments List */}
          <div style={{ flex: 1, overflowY: "auto", padding: "14px 16px", display: "flex", flexDirection: "column", gap: "10px" }}>
            {isLoadingComments ? (
              <div style={{ textAlign: "center", color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem", padding: "20px 0" }}>
                Loading comments...
              </div>
            ) : comments.length === 0 ? (
              <div style={{ textAlign: "center", color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem", padding: "20px 0" }}>
                No comments yet. Say something friendly!
              </div>
            ) : (
              comments.map((c) => (
                <div key={c.id} style={{ display: "flex", gap: "8px" }}>
                  <Avatar name={c.author.display_name} size="sm" />
                  <div
                    style={{
                      flex: 1,
                      background: "var(--mosaic-color-surface-sunken)",
                      padding: "8px 10px",
                      borderRadius: "var(--mosaic-radius-md)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <span style={{ fontSize: "0.8125rem", fontWeight: 700 }}>{c.author.display_name}</span>
                      <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>Just now</span>
                    </div>
                    <p style={{ margin: "2px 0 0", fontSize: "0.8125rem" }}>{c.body}</p>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Input Box */}
          <form
            onSubmit={handleSubmitComment}
            style={{
              padding: "10px 14px",
              borderTop: "1px solid var(--mosaic-color-border-subtle)",
              display: "flex",
              gap: "8px",
            }}
          >
            <input
              type="text"
              placeholder="Add a comment..."
              value={commentText}
              onChange={(e) => setCommentText(e.target.value)}
              style={{
                flex: 1,
                padding: "8px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface)",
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
  );
};
