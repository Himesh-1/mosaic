"use client";

import React, { useState } from "react";
import { Camera, Plus, Sparkles, Image as ImageIcon } from "lucide-react";
import { Avatar } from "../Avatar";
import { StoryViewerModal, StoryItem } from "./StoryViewerModal";
import { CameraCaptureModal } from "./CameraCaptureModal";

interface MemberStoriesGroup {
  authorId: string;
  authorName: string;
  avatarUrl?: string;
  stories: StoryItem[];
  hasUnviewed?: boolean;
}

interface SpaceStoriesBarProps {
  stories: StoryItem[];
  currentUser?: { id: string; display_name: string };
  onAddStory?: (mediaUrl: string, caption: string) => void;
}

export const SpaceStoriesBar: React.FC<SpaceStoriesBarProps> = ({
  stories = [],
  currentUser,
  onAddStory,
}) => {
  const [selectedStoryIndex, setSelectedStoryIndex] = useState<number | null>(
    null,
  );
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [viewedStoryIds, setViewedStoryIds] = useState<Set<string>>(new Set());

  // Group stories by author
  const authorGroups: MemberStoriesGroup[] = React.useMemo(() => {
    const map = new Map<string, MemberStoriesGroup>();

    stories.forEach((s) => {
      if (!map.has(s.authorId)) {
        map.set(s.authorId, {
          authorId: s.authorId,
          authorName: s.authorName,
          stories: [],
          hasUnviewed: false,
        });
      }
      const group = map.get(s.authorId)!;
      group.stories.push(s);
      if (!viewedStoryIds.has(s.id)) {
        group.hasUnviewed = true;
      }
    });

    return Array.from(map.values());
  }, [stories, viewedStoryIds]);

  const handleOpenAuthorStories = (authorId: string) => {
    // Find the first story by this author in the overall stories array
    const idx = stories.findIndex((s) => s.authorId === authorId);
    if (idx !== -1) {
      setSelectedStoryIndex(idx);
      // Mark as viewed
      const authorStories = stories.filter((s) => s.authorId === authorId);
      setViewedStoryIds((prev) => {
        const next = new Set(prev);
        authorStories.forEach((s) => next.add(s.id));
        return next;
      });
    }
  };

  return (
    <div
      className="space-stories-bar-container"
      style={{
        width: "100%",
        padding: "12px 16px",
        borderRadius: "var(--mosaic-radius-card, 16px)",
        backgroundColor: "var(--mosaic-color-surface-base)",
        border: "1px solid var(--mosaic-color-border-card)",
        boxShadow: "var(--mosaic-shadow-sm)",
        marginBottom: "16px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "10px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <Sparkles
            size={14}
            style={{ color: "var(--mosaic-color-brand-primary)" }}
          />
          <span
            style={{
              fontSize: "0.8125rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
              color: "var(--mosaic-color-text-primary)",
            }}
          >
            Event Moments &amp; Stories
          </span>
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 600,
              padding: "1px 6px",
              borderRadius: "9999px",
              backgroundColor: "var(--mosaic-color-surface-container)",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            24h Roll
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsCameraOpen(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            backgroundColor: "transparent",
            border: "none",
            color: "var(--mosaic-color-brand-primary)",
            fontSize: "0.75rem",
            fontWeight: 700,
            cursor: "pointer",
            padding: "4px 8px",
            borderRadius: "6px",
            transition: "background-color 0.15s ease",
          }}
          onMouseEnter={(e) =>
            (e.currentTarget.style.backgroundColor =
              "var(--mosaic-color-surface-hover)")
          }
          onMouseLeave={(e) =>
            (e.currentTarget.style.backgroundColor = "transparent")
          }
        >
          <Camera size={13} />
          <span>Snap Moment</span>
        </button>
      </div>

      {/* Horizontal Scrolling Bubble Reel */}
      <div
        className="stories-scroll-reel"
        style={{
          display: "flex",
          alignItems: "center",
          gap: "14px",
          overflowX: "auto",
          paddingBottom: "4px",
          scrollbarWidth: "none",
        }}
      >
        {/* 1. Add Story Bubble */}
        <button
          type="button"
          onClick={() => setIsCameraOpen(true)}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: "5px",
            background: "none",
            border: "none",
            cursor: "pointer",
            flexShrink: 0,
            textAlign: "center",
          }}
          aria-label="Add a moment to story"
        >
          <div
            style={{
              position: "relative",
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              padding: "2px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: "var(--mosaic-color-surface-container)",
              border: "1.5px dashed var(--mosaic-color-border-strong)",
              transition: "transform 0.15s ease",
            }}
            onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.05)")}
            onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
          >
            <Avatar name={currentUser?.display_name || "You"} size="sm" />
            <div
              style={{
                position: "absolute",
                bottom: "-2px",
                right: "-2px",
                width: "20px",
                height: "20px",
                borderRadius: "50%",
                backgroundColor: "var(--mosaic-color-brand-primary, #6366f1)",
                color: "#ffffff",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                boxShadow: "0 2px 4px rgba(0,0,0,0.3)",
                border: "2px solid var(--mosaic-color-surface-base)",
              }}
            >
              <Plus size={12} strokeWidth={3} />
            </div>
          </div>
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 600,
              color: "var(--mosaic-color-text-secondary)",
              maxWidth: "60px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            Your Story
          </span>
        </button>

        {/* 2. Member Story Bubbles */}
        {authorGroups.map((group) => {
          const isUnviewed = group.hasUnviewed;
          return (
            <button
              key={group.authorId}
              type="button"
              onClick={() => handleOpenAuthorStories(group.authorId)}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: "5px",
                background: "none",
                border: "none",
                cursor: "pointer",
                flexShrink: 0,
                textAlign: "center",
              }}
              aria-label={`View story from ${group.authorName}`}
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  padding: "2.5px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: isUnviewed
                    ? "linear-gradient(45deg, #f09433 0%, #e6683c 25%, #dc2743 50%, #cc2366 75%, #bc1888 100%)"
                    : "var(--mosaic-color-border-strong)",
                  boxShadow: isUnviewed
                    ? "0 2px 10px rgba(220, 39, 67, 0.3)"
                    : "none",
                  transition: "transform 0.15s ease",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.transform = "scale(1.06)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.transform = "scale(1)")
                }
              >
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    borderRadius: "50%",
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    padding: "2px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Avatar name={group.authorName} size="sm" />
                </div>
              </div>

              <span
                style={{
                  fontSize: "0.6875rem",
                  fontWeight: isUnviewed ? 700 : 500,
                  color: isUnviewed
                    ? "var(--mosaic-color-text-primary)"
                    : "var(--mosaic-color-text-secondary)",
                  maxWidth: "62px",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {group.authorName.split(" ")[0]}
              </span>
            </button>
          );
        })}

        {stories.length === 0 && (
          <div
            style={{
              padding: "0 10px",
              fontSize: "0.75rem",
              color: "var(--mosaic-color-text-muted)",
              fontStyle: "italic",
            }}
          >
            No stories yet today. Be the first to share an event moment!
          </div>
        )}
      </div>

      {/* 3. Fullscreen Story Viewer Modal */}
      {selectedStoryIndex !== null && (
        <StoryViewerModal
          stories={stories}
          initialIndex={selectedStoryIndex}
          onClose={() => setSelectedStoryIndex(null)}
          onSendReply={(storyId, text) => {
            console.log("Reply to story", storyId, text);
          }}
          onLikeStory={(storyId) => {
            console.log("Liked story", storyId);
          }}
        />
      )}

      {/* 4. In-Browser Camera Capture Modal */}
      {isCameraOpen && (
        <CameraCaptureModal
          onClose={() => setIsCameraOpen(false)}
          onCapture={(mediaUrl, caption) => {
            if (onAddStory) onAddStory(mediaUrl, caption);
            setIsCameraOpen(false);
          }}
        />
      )}
    </div>
  );
};
