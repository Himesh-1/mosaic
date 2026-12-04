"use client";

import React, { useState } from "react";
import {
  Heart,
  MessageCircle,
  Send,
  Bookmark,
  MoreHorizontal,
  LayoutGrid,
  SquareCheck,
  Sparkles,
  Share2,
} from "lucide-react";
import { AssetResponse } from "@mosaic/contracts";
import { Avatar } from "../Avatar";

interface InstagramMediaFeedProps {
  assets: AssetResponse[];
  onSelectAsset?: (asset: AssetResponse) => void;
  onOpenUpload?: () => void;
}

export const InstagramMediaFeed: React.FC<InstagramMediaFeedProps> = ({
  assets,
  onSelectAsset,
  onOpenUpload,
}) => {
  const [viewMode, setViewMode] = useState<"feed" | "grid">("feed");
  const [likedAssetIds, setLikedAssetIds] = useState<Set<string>>(new Set());
  const [heartBurstAssetId, setHeartBurstAssetId] = useState<string | null>(
    null,
  );
  const [openCommentsAssetId, setOpenCommentsAssetId] = useState<string | null>(
    null,
  );
  const [commentsMap, setCommentsMap] = useState<
    Record<string, { author: string; text: string; time: string }[]>
  >({
    "demo-asset-2": [
      {
        author: "Maya",
        text: "Incredible shot! Lighting on the ridge is surreal 🌄",
        time: "2h ago",
      },
      {
        author: "Jordan",
        text: "Saving this for the final memory scrapbook!",
        time: "1h ago",
      },
    ],
  });
  const [commentInput, setCommentInput] = useState("");

  const imageAssets = assets.filter(
    (a) =>
      a.mime_type?.startsWith("image") ||
      a.thumbnail_url ||
      a.download_url?.includes("unsplash") ||
      a.original_name?.match(/\.(jpg|jpeg|png|webp|gif)$/i),
  );

  const handleToggleLike = (assetId: string) => {
    setLikedAssetIds((prev) => {
      const next = new Set(prev);
      if (next.has(assetId)) {
        next.delete(assetId);
      } else {
        next.add(assetId);
      }
      return next;
    });
  };

  const handleDoubleTap = (assetId: string) => {
    setLikedAssetIds((prev) => {
      const next = new Set(prev);
      next.add(assetId);
      return next;
    });
    setHeartBurstAssetId(assetId);
    setTimeout(() => setHeartBurstAssetId(null), 850);
  };

  const handleAddComment = (assetId: string, e: React.FormEvent) => {
    e.preventDefault();
    if (!commentInput.trim()) return;

    setCommentsMap((prev) => ({
      ...prev,
      [assetId]: [
        ...(prev[assetId] || []),
        { author: "You", text: commentInput.trim(), time: "Just now" },
      ],
    }));
    setCommentInput("");
  };

  return (
    <div className="instagram-media-feed-wrapper" style={{ width: "100%" }}>
      {/* View Switcher Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "10px 14px",
          borderRadius: "var(--mosaic-radius-md, 12px)",
          backgroundColor: "var(--mosaic-color-surface-base)",
          border: "1px solid var(--mosaic-color-border-card)",
          marginBottom: "16px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
            {imageAssets.length} Visual Post{imageAssets.length === 1 ? "" : "s"}
          </span>
        </div>

        <div
          style={{
            display: "inline-flex",
            backgroundColor: "var(--mosaic-color-surface-container)",
            borderRadius: "8px",
            padding: "2px",
            border: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode("feed")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 10px",
              borderRadius: "6px",
              fontSize: "0.75rem",
              fontWeight: 600,
              backgroundColor:
                viewMode === "feed"
                  ? "var(--mosaic-color-surface-base)"
                  : "transparent",
              color:
                viewMode === "feed"
                  ? "var(--mosaic-color-text-primary)"
                  : "var(--mosaic-color-text-secondary)",
              border: "none",
              cursor: "pointer",
              boxShadow:
                viewMode === "feed" ? "var(--mosaic-shadow-sm)" : "none",
            }}
          >
            <SquareCheck size={14} />
            <span>Feed</span>
          </button>

          <button
            type="button"
            onClick={() => setViewMode("grid")}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "5px",
              padding: "4px 10px",
              borderRadius: "6px",
              fontSize: "0.75rem",
              fontWeight: 600,
              backgroundColor:
                viewMode === "grid"
                  ? "var(--mosaic-color-surface-base)"
                  : "transparent",
              color:
                viewMode === "grid"
                  ? "var(--mosaic-color-text-primary)"
                  : "var(--mosaic-color-text-secondary)",
              border: "none",
              cursor: "pointer",
              boxShadow:
                viewMode === "grid" ? "var(--mosaic-shadow-sm)" : "none",
            }}
          >
            <LayoutGrid size={14} />
            <span>Grid</span>
          </button>
        </div>
      </div>

      {/* Grid View Mode */}
      {viewMode === "grid" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
            gap: "10px",
          }}
        >
          {imageAssets.map((asset) => {
            const imgUrl = asset.thumbnail_url || asset.download_url || "#";
            return (
              <div
                key={asset.id}
                onClick={() => onSelectAsset?.(asset)}
                style={{
                  position: "relative",
                  aspectRatio: "1 / 1",
                  borderRadius: "var(--mosaic-radius-md, 12px)",
                  overflow: "hidden",
                  cursor: "pointer",
                  backgroundColor: "var(--mosaic-color-surface-container)",
                  boxShadow: "var(--mosaic-shadow-sm)",
                  transition: "transform 0.15s ease",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.transform = "scale(1.02)")
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.transform = "scale(1)")
                }
              >
                <img
                  src={imgUrl}
                  alt={asset.original_name}
                  style={{ width: "100%", height: "100%", objectFit: "cover" }}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Instagram Feed View Mode */}
      {viewMode === "feed" && (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "24px",
            maxWidth: "600px",
            margin: "0 auto",
          }}
        >
          {imageAssets.map((asset) => {
            const imgUrl = asset.thumbnail_url || asset.download_url || "#";
            const isLiked = likedAssetIds.has(asset.id);
            const comments = commentsMap[asset.id] || [];
            const isCommentsOpen = openCommentsAssetId === asset.id;
            const authorName =
              asset.uploader?.display_name || "Space Member";

            return (
              <article
                key={asset.id}
                className="instagram-post-card"
                style={{
                  backgroundColor: "var(--mosaic-color-surface-base)",
                  borderRadius: "var(--mosaic-radius-card, 18px)",
                  border: "1px solid var(--mosaic-color-border-card)",
                  boxShadow: "var(--mosaic-shadow-md)",
                  overflow: "hidden",
                }}
              >
                {/* 1. Post Header */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "12px 16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                    }}
                  >
                    <Avatar name={authorName} size="sm" />
                    <div>
                      <div
                        style={{
                          fontSize: "0.875rem",
                          fontWeight: 700,
                          color: "var(--mosaic-color-text-primary)",
                        }}
                      >
                        {authorName}
                      </div>
                      <div
                        suppressHydrationWarning
                        style={{
                          fontSize: "0.6875rem",
                          color: "var(--mosaic-color-text-muted)",
                        }}
                      >
                        {new Date(asset.created_at).toLocaleDateString("en-US", {
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--mosaic-color-text-muted)",
                      cursor: "pointer",
                    }}
                    aria-label="Post options"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </div>

                {/* 2. Media Image Canvas with Double-Tap to Heart */}
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    aspectRatio: "4 / 3",
                    backgroundColor: "#000000",
                    overflow: "hidden",
                    cursor: "pointer",
                  }}
                  onDoubleClick={() => handleDoubleTap(asset.id)}
                >
                  <img
                    src={imgUrl}
                    alt={asset.original_name}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                    }}
                  />

                  {/* Pulsing White Heart on Double Tap */}
                  {heartBurstAssetId === asset.id && (
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        pointerEvents: "none",
                        animation: "heartPulse 0.85s ease-out forwards",
                      }}
                    >
                      <Heart size={84} fill="#ffffff" color="#ffffff" />
                    </div>
                  )}
                </div>

                {/* 3. Action Icon Bar */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    padding: "10px 16px 6px",
                  }}
                >
                  <div
                    style={{ display: "flex", alignItems: "center", gap: "14px" }}
                  >
                    {/* Heart Button */}
                    <button
                      type="button"
                      onClick={() => handleToggleLike(asset.id)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: isLiked
                          ? "#f43f5e"
                          : "var(--mosaic-color-text-primary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                        transition: "transform 0.12s ease",
                      }}
                      onMouseDown={(e) =>
                        (e.currentTarget.style.transform = "scale(0.85)")
                      }
                      onMouseUp={(e) =>
                        (e.currentTarget.style.transform = "scale(1)")
                      }
                      aria-label="Like post"
                    >
                      <Heart
                        size={22}
                        fill={isLiked ? "#f43f5e" : "transparent"}
                      />
                    </button>

                    {/* Comment Button */}
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsAssetId((curr) =>
                          curr === asset.id ? null : asset.id,
                        )
                      }
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "var(--mosaic-color-text-primary)",
                        display: "flex",
                        alignItems: "center",
                        gap: "5px",
                      }}
                      aria-label="View comments"
                    >
                      <MessageCircle size={22} />
                    </button>

                    {/* Share / Drop Button */}
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== "undefined") {
                          navigator.clipboard?.writeText(imgUrl);
                        }
                      }}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        color: "var(--mosaic-color-text-primary)",
                      }}
                      title="Copy media link"
                      aria-label="Share media"
                    >
                      <Share2 size={20} />
                    </button>
                  </div>

                  {/* Bookmark Button */}
                  <button
                    type="button"
                    style={{
                      background: "none",
                      border: "none",
                      cursor: "pointer",
                      color: "var(--mosaic-color-text-primary)",
                    }}
                    title="Save to Memory Highlights"
                    aria-label="Save to Memory Highlights"
                  >
                    <Bookmark size={20} />
                  </button>
                </div>

                {/* 4. Like Counter & Caption */}
                <div style={{ padding: "0 16px 14px" }}>
                  <div
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      marginBottom: "4px",
                    }}
                  >
                    {(isLiked ? 1 : 0) + (comments.length > 0 ? 3 : 1)} likes
                  </div>

                  <div style={{ fontSize: "0.875rem", lineHeight: 1.45 }}>
                    <span style={{ fontWeight: 700, marginRight: "6px" }}>
                      {authorName}
                    </span>
                    <span style={{ color: "var(--mosaic-color-text-secondary)" }}>
                      {asset.original_name.replace(/\.[^/.]+$/, "")} • Event
                      memory preserved in Vault
                    </span>
                  </div>

                  {/* Comments count link */}
                  {comments.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsAssetId((curr) =>
                          curr === asset.id ? null : asset.id,
                        )
                      }
                      style={{
                        background: "none",
                        border: "none",
                        padding: "6px 0 2px",
                        fontSize: "0.8125rem",
                        color: "var(--mosaic-color-text-muted)",
                        cursor: "pointer",
                      }}
                    >
                      {isCommentsOpen
                        ? "Hide comments"
                        : `View all ${comments.length} comments`}
                    </button>
                  )}

                  {/* Expanded Comments List */}
                  {isCommentsOpen && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: "6px",
                        margin: "8px 0",
                        padding: "8px 10px",
                        borderRadius: "8px",
                        backgroundColor:
                          "var(--mosaic-color-surface-container)",
                      }}
                    >
                      {comments.map((c, i) => (
                        <div
                          key={i}
                          style={{
                            fontSize: "0.8125rem",
                            display: "flex",
                            justifyContent: "space-between",
                          }}
                        >
                          <div>
                            <strong style={{ marginRight: "6px" }}>
                              {c.author}
                            </strong>
                            <span>{c.text}</span>
                          </div>
                          <span
                            style={{
                              fontSize: "0.6875rem",
                              color: "var(--mosaic-color-text-muted)",
                            }}
                          >
                            {c.time}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Inline Add Comment Input */}
                  <form
                    onSubmit={(e) => handleAddComment(asset.id, e)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      marginTop: "8px",
                      borderTop: "1px solid var(--mosaic-color-border-subtle)",
                      paddingTop: "8px",
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Add a comment..."
                      value={commentInput}
                      onChange={(e) => setCommentInput(e.target.value)}
                      style={{
                        flex: 1,
                        background: "transparent",
                        border: "none",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.8125rem",
                        outline: "none",
                      }}
                    />
                    {commentInput.trim() && (
                      <button
                        type="submit"
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--mosaic-color-brand-primary)",
                          fontWeight: 700,
                          fontSize: "0.8125rem",
                          cursor: "pointer",
                        }}
                      >
                        Post
                      </button>
                    )}
                  </form>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
