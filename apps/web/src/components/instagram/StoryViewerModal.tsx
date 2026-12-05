"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  ChevronLeft,
  ChevronRight,
  Heart,
  Send,
  Pause,
  Play,
  Flame,
  Sparkles,
  Bookmark,
} from "lucide-react";
import { Avatar } from "../Avatar";

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  mediaUrl: string;
  mimeType: string;
  caption?: string;
  createdAt: string;
  likesCount?: number;
  viewsCount?: number;
  storyKind?: string;
}

interface StoryViewerModalProps {
  stories: StoryItem[];
  initialIndex?: number;
  onClose: () => void;
  onSendReply?: (storyId: string, replyText: string) => void;
  onLikeStory?: (storyId: string) => void;
  onStoryViewed?: (storyId: string) => void;
  onPinToHighlight?: (story: StoryItem) => void;
}

const STORY_DURATION_MS = 5000;

export const StoryViewerModal: React.FC<StoryViewerModalProps> = ({
  stories,
  initialIndex = 0,
  onClose,
  onSendReply,
  onLikeStory,
  onStoryViewed,
  onPinToHighlight,
}) => {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0); // 0 to 100
  const [isPaused, setIsPaused] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [likedStories, setLikedStories] = useState<Set<string>>(new Set());
  const [showHeartBurst, setShowHeartBurst] = useState(false);
  const [floatingEmojis, setFloatingEmojis] = useState<
    { id: number; emoji: string; x: number }[]
  >([]);

  const currentStory = stories[currentIndex];
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const startTimeRef = useRef<number>(Date.now());
  const elapsedBeforePauseRef = useRef<number>(0);
  const lastTapRef = useRef<number>(0);
  const viewedReportedRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (currentStory && onStoryViewed && !viewedReportedRef.current.has(currentStory.id)) {
      viewedReportedRef.current.add(currentStory.id);
      onStoryViewed(currentStory.id);
    }
  }, [currentStory, onStoryViewed]);

  const goToNext = useCallback(() => {
    if (currentIndex < stories.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
      startTimeRef.current = Date.now();
    } else {
      onClose();
    }
  }, [currentIndex, stories.length, onClose]);

  const goToPrev = useCallback(() => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
      startTimeRef.current = Date.now();
    } else {
      setProgress(0);
      elapsedBeforePauseRef.current = 0;
      startTimeRef.current = Date.now();
    }
  }, [currentIndex]);

  // Main progress tick
  useEffect(() => {
    if (isPaused) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    startTimeRef.current = Date.now() - elapsedBeforePauseRef.current;

    timerRef.current = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      const pct = Math.min((elapsed / STORY_DURATION_MS) * 100, 100);
      setProgress(pct);

      if (pct >= 100) {
        goToNext();
      }
    }, 50);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [currentIndex, isPaused, goToNext]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") goToNext();
      if (e.key === "ArrowLeft") goToPrev();
      if (e.key === " " && (e.target as HTMLElement).tagName !== "INPUT") {
        e.preventDefault();
        setIsPaused((p) => !p);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goToNext, goToPrev, onClose]);

  const handlePointerDown = () => {
    elapsedBeforePauseRef.current = Date.now() - startTimeRef.current;
    setIsPaused(true);
  };

  const handlePointerUp = () => {
    setIsPaused(false);
  };

  const handleMediaDoubleTap = (e: React.MouseEvent) => {
    const now = Date.now();
    if (now - lastTapRef.current < 320) {
      // Double-tap detected
      triggerHeart();
    }
    lastTapRef.current = now;
  };

  const triggerHeart = () => {
    if (!currentStory) return;
    setLikedStories((prev) => {
      const next = new Set(prev);
      next.add(currentStory.id);
      return next;
    });
    setShowHeartBurst(true);
    setTimeout(() => setShowHeartBurst(false), 900);
    spawnReaction("❤️");
    if (onLikeStory) onLikeStory(currentStory.id);
  };

  const spawnReaction = (emoji: string) => {
    const newItems = Array.from({ length: 4 }).map((_, i) => ({
      id: Date.now() + i,
      emoji,
      x: 35 + Math.random() * 30, // Random percentage
    }));
    setFloatingEmojis((prev) => [...prev, ...newItems]);
    setTimeout(() => {
      setFloatingEmojis((prev) =>
        prev.filter((item) => !newItems.some((n) => n.id === item.id)),
      );
    }, 1500);
  };

  const handleSendReply = (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyText.trim() || !currentStory) return;
    if (onSendReply) onSendReply(currentStory.id, replyText.trim());
    setReplyText("");
    spawnReaction("💬");
  };

  if (!currentStory) return null;

  const isLiked = likedStories.has(currentStory.id);

  return (
    <div
      className="story-viewer-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        backgroundColor: "rgba(0, 0, 0, 0.94)",
        backdropFilter: "blur(24px)",
        WebkitBackdropFilter: "blur(24px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        userSelect: "none",
      }}
    >
      {/* Floating Emojis Animation Layer */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          pointerEvents: "none",
          overflow: "hidden",
          zIndex: 10001,
        }}
      >
        {floatingEmojis.map((item) => (
          <span
            key={item.id}
            style={{
              position: "absolute",
              bottom: "100px",
              left: `${item.x}%`,
              fontSize: "2rem",
              animation: "floatUp 1.4s cubic-bezier(0.2, 0.8, 0.2, 1) forwards",
            }}
          >
            {item.emoji}
          </span>
        ))}
      </div>

      {/* Main Story Container (Instagram 9:16 aspect ratio box) */}
      <div
        className="story-player-card"
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "420px",
          height: "92vh",
          maxHeight: "820px",
          backgroundColor: "#000000",
          borderRadius: "20px",
          overflow: "hidden",
          boxShadow: "0 24px 64px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.12)",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* 1. TOP SEGMENTED PROGRESS BARS */}
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            zIndex: 30,
            display: "flex",
            gap: "4px",
            padding: "12px 14px 6px",
            background: "linear-gradient(to bottom, rgba(0,0,0,0.6) 0%, transparent 100%)",
          }}
        >
          {stories.map((s, idx) => {
            let width = "0%";
            if (idx < currentIndex) width = "100%";
            else if (idx === currentIndex) width = `${progress}%`;

            return (
              <div
                key={s.id}
                style={{
                  flex: 1,
                  height: "3px",
                  borderRadius: "2px",
                  backgroundColor: "rgba(255, 255, 255, 0.25)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width,
                    backgroundColor: "#ffffff",
                    borderRadius: "2px",
                    transition: idx === currentIndex ? "width 0.05s linear" : "none",
                  }}
                />
              </div>
            );
          })}
        </div>

        {/* 2. STORY HEADER (Author info & Controls) */}
        <div
          style={{
            position: "absolute",
            top: "22px",
            left: 0,
            right: 0,
            zIndex: 30,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
            <Avatar name={currentStory.authorName} size="sm" />
            <div>
              <div
                style={{
                  color: "#ffffff",
                  fontSize: "0.875rem",
                  fontWeight: 700,
                  textShadow: "0 1px 3px rgba(0,0,0,0.6)",
                }}
              >
                {currentStory.authorName}
              </div>
              <div
                style={{
                  color: "rgba(255, 255, 255, 0.7)",
                  fontSize: "0.6875rem",
                  textShadow: "0 1px 2px rgba(0,0,0,0.6)",
                }}
              >
                {new Date(currentStory.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {currentStory.storyKind === "instant" ? " · Instant Moment" : ""}
                {typeof currentStory.viewsCount === "number" && currentStory.viewsCount > 0
                  ? ` · ${currentStory.viewsCount} views`
                  : ""}
              </div>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            {onPinToHighlight && (
              <button
                type="button"
                onClick={() => {
                  setIsPaused(true);
                  onPinToHighlight(currentStory);
                }}
                style={{
                  height: "32px",
                  padding: "0 10px",
                  borderRadius: "9999px",
                  backgroundColor: "rgba(0, 0, 0, 0.45)",
                  border: "1px solid rgba(255,255,255,0.22)",
                  color: "#ffffff",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "0.72rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  backdropFilter: "blur(8px)",
                }}
                title="Pin to Highlight"
              >
                <Bookmark size={12} />
                <span>Highlight</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setIsPaused((p) => !p)}
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                backgroundColor: "rgba(0, 0, 0, 0.4)",
                border: "none",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                backdropFilter: "blur(8px)",
              }}
              title={isPaused ? "Resume" : "Pause"}
              aria-label={isPaused ? "Resume story" : "Pause story"}
            >
              {isPaused ? <Play size={14} /> : <Pause size={14} />}
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                width: "32px",
                height: "32px",
                borderRadius: "50%",
                backgroundColor: "rgba(0, 0, 0, 0.4)",
                border: "none",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                backdropFilter: "blur(8px)",
              }}
              title="Close"
              aria-label="Close story viewer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* 3. MEDIA CANVAS (Photo/Video Display with tap zones) */}
        <div
          style={{
            position: "relative",
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: "#000000",
            overflow: "hidden",
            cursor: "pointer",
          }}
          onMouseDown={handlePointerDown}
          onMouseUp={handlePointerUp}
          onTouchStart={handlePointerDown}
          onTouchEnd={handlePointerUp}
          onClick={handleMediaDoubleTap}
        >
          {currentStory.mimeType?.startsWith("video") ? (
            <video
              src={currentStory.mediaUrl}
              autoPlay
              muted
              playsInline
              loop
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          ) : (
            <img
              src={currentStory.mediaUrl}
              alt={currentStory.caption || "Event moment"}
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
            />
          )}

          {/* Left / Right Invisible Click Zones */}
          <div
            style={{
              position: "absolute",
              top: "60px",
              bottom: "90px",
              left: 0,
              width: "35%",
              zIndex: 10,
            }}
            onClick={(e) => {
              e.stopPropagation();
              goToPrev();
            }}
            title="Previous story"
          />
          <div
            style={{
              position: "absolute",
              top: "60px",
              bottom: "90px",
              right: 0,
              width: "35%",
              zIndex: 10,
            }}
            onClick={(e) => {
              e.stopPropagation();
              goToNext();
            }}
            title="Next story"
          />

          {/* Double-Tap Giant Heart Burst Animation */}
          {showHeartBurst && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                pointerEvents: "none",
                zIndex: 25,
                animation: "heartPulse 0.9s ease-out forwards",
              }}
            >
              <Heart size={100} fill="#ffffff" color="#ffffff" />
            </div>
          )}

          {/* Caption Overlay */}
          {currentStory.caption && (
            <div
              style={{
                position: "absolute",
                bottom: "78px",
                left: 0,
                right: 0,
                zIndex: 20,
                padding: "24px 16px 10px",
                background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 100%)",
                color: "#ffffff",
                fontSize: "0.9375rem",
                lineHeight: 1.45,
                textShadow: "0 1px 4px rgba(0,0,0,0.8)",
              }}
            >
              {currentStory.caption}
            </div>
          )}
        </div>

        {/* 4. BOTTOM INTERACTIVE BAR (Instagram-style reaction & reply) */}
        <div
          style={{
            position: "relative",
            zIndex: 30,
            padding: "10px 12px 14px",
            background: "linear-gradient(to top, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.7) 100%)",
            borderTop: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          {/* Quick Reaction Pills */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "6px",
            }}
          >
            {["❤️", "🔥", "👏", "😂", "😮", "🎉"].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => spawnReaction(emoji)}
                style={{
                  background: "rgba(255, 255, 255, 0.12)",
                  border: "none",
                  borderRadius: "9999px",
                  fontSize: "1.125rem",
                  padding: "4px 10px",
                  cursor: "pointer",
                  transition: "transform 0.12s ease",
                }}
                onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.2)")}
                onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
              >
                {emoji}
              </button>
            ))}
          </div>

          {/* Reply Form */}
          <form
            onSubmit={handleSendReply}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <input
              type="text"
              placeholder={`Send message to ${currentStory.authorName}...`}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              onFocus={() => setIsPaused(true)}
              onBlur={() => setIsPaused(false)}
              style={{
                flex: 1,
                height: "40px",
                borderRadius: "9999px",
                backgroundColor: "rgba(255, 255, 255, 0.15)",
                border: "1px solid rgba(255, 255, 255, 0.2)",
                padding: "0 14px",
                color: "#ffffff",
                fontSize: "0.8125rem",
                outline: "none",
              }}
            />

            <button
              type="button"
              onClick={triggerHeart}
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "50%",
                backgroundColor: isLiked ? "rgba(244, 63, 94, 0.25)" : "rgba(255, 255, 255, 0.15)",
                border: "1px solid",
                borderColor: isLiked ? "#f43f5e" : "rgba(255, 255, 255, 0.2)",
                color: isLiked ? "#f43f5e" : "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
              aria-label="Like story"
            >
              <Heart size={18} fill={isLiked ? "#f43f5e" : "transparent"} />
            </button>

            {replyText.trim() && (
              <button
                type="submit"
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  backgroundColor: "var(--mosaic-color-brand-primary, #6366f1)",
                  border: "none",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
                aria-label="Send reply"
              >
                <Send size={16} />
              </button>
            )}
          </form>
        </div>
      </div>

      {/* Desktop Prev / Next Nav Buttons */}
      <button
        type="button"
        onClick={goToPrev}
        disabled={currentIndex === 0}
        style={{
          position: "absolute",
          left: "24px",
          width: "48px",
          height: "48px",
          borderRadius: "50%",
          backgroundColor: "rgba(255, 255, 255, 0.15)",
          border: "none",
          color: "#ffffff",
          display: "none", // Visible on desktop via media query or inline flex
          alignItems: "center",
          justifyContent: "center",
          cursor: currentIndex === 0 ? "not-allowed" : "pointer",
          opacity: currentIndex === 0 ? 0.3 : 1,
        }}
        className="story-nav-btn show-on-desktop"
        aria-label="Previous story"
      >
        <ChevronLeft size={24} />
      </button>

      <button
        type="button"
        onClick={goToNext}
        style={{
          position: "absolute",
          right: "24px",
          width: "48px",
          height: "48px",
          borderRadius: "50%",
          backgroundColor: "rgba(255, 255, 255, 0.15)",
          border: "none",
          color: "#ffffff",
          display: "none",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
        }}
        className="story-nav-btn show-on-desktop"
        aria-label="Next story"
      >
        <ChevronRight size={24} />
      </button>

      {/* Animation Styles */}
      <style jsx global>{`
        @keyframes heartPulse {
          0% {
            transform: scale(0);
            opacity: 0;
          }
          40% {
            transform: scale(1.25);
            opacity: 1;
          }
          70% {
            transform: scale(1);
            opacity: 0.9;
          }
          100% {
            transform: scale(1.4);
            opacity: 0;
          }
        }
        @keyframes floatUp {
          0% {
            transform: translateY(0) scale(0.6);
            opacity: 0;
          }
          20% {
            opacity: 1;
            transform: translateY(-20px) scale(1.1);
          }
          100% {
            transform: translateY(-160px) scale(1.3);
            opacity: 0;
          }
        }
        @media (min-width: 768px) {
          .story-nav-btn {
            display: flex !important;
          }
        }
      `}</style>
    </div>
  );
};
