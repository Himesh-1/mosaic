"use client";

import React, { useState } from "react";
import {
  X,
  Image as ImageIcon,
  Film,
  MessageSquare,
  Globe,
  Users,
  Sparkles,
  Check,
  Upload,
} from "lucide-react";
import { CreatePostRequest, PostResponse, PostType, PostVisibility } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { Button } from "../Button";
import { useAuth } from "../../context/AuthContext";

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPostCreated: (post: PostResponse) => void;
  initialType?: PostType;
}

export const CreatePostModal: React.FC<CreatePostModalProps> = ({
  isOpen,
  onClose,
  onPostCreated,
  initialType = "post",
}) => {
  const { user } = useAuth();
  const [postType, setPostType] = useState<PostType>(initialType);
  const [visibility, setVisibility] = useState<PostVisibility>("public");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [videoUrl, setVideoUrl] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>, isVideo: boolean) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      if (isVideo) {
        setVideoUrl(result);
      } else {
        setMediaUrl(result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (postType === "discussion" && !title.trim()) {
      setError("Please provide a title for the discussion.");
      return;
    }

    if (postType === "reel" && !videoUrl.trim() && !mediaUrl.trim() && !body.trim()) {
      setError("Please provide a video URL or description for your reel.");
      return;
    }

    if (postType === "post" && !body.trim() && !mediaUrl.trim()) {
      setError("Please enter a caption or add an image URL.");
      return;
    }

    setIsSubmitting(true);
    try {
      const mediaList: string[] = [];
      if (mediaUrl.trim()) {
        mediaList.push(mediaUrl.trim());
      }
      if (postType === "reel" && videoUrl.trim()) {
        mediaList.push(videoUrl.trim());
      }

      const payload: CreatePostRequest = {
        type: postType,
        visibility: visibility,
        title: postType === "discussion" ? title.trim() : undefined,
        body: body.trim() || undefined,
        media_asset_ids: mediaList,
        video_asset_id: postType === "reel" && videoUrl.trim() ? videoUrl.trim() : undefined,
      };

      const mutationId = `post-${user?.id || "guest"}-${Date.now()}`;
      const newPost = await api.createPost(payload, mutationId);
      onPostCreated(newPost);
      // Reset form
      setTitle("");
      setBody("");
      setMediaUrl("");
      setVideoUrl("");
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to publish post. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        backgroundColor: "rgba(0, 0, 0, 0.65)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "580px",
          background: "var(--mosaic-color-surface)",
          borderRadius: "var(--mosaic-radius-lg)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          boxShadow: "var(--mosaic-shadow-xl)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={20} color="var(--mosaic-color-brand-primary)" />
            <h2 style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0 }}>
              Create New {postType === "reel" ? "Reel" : postType === "discussion" ? "Discussion" : "Post"}
            </h2>
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--mosaic-color-text-secondary)",
              padding: "4px",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Post Type Selector Tabs */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr 1fr",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            background: "var(--mosaic-color-surface-sunken)",
          }}
        >
          <button
            type="button"
            onClick={() => setPostType("post")}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "12px",
              background: postType === "post" ? "var(--mosaic-color-surface)" : "none",
              border: "none",
              borderBottom: postType === "post" ? "2px solid var(--mosaic-color-brand-primary)" : "none",
              fontWeight: postType === "post" ? 700 : 500,
              color: postType === "post" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
              cursor: "pointer",
              fontSize: "0.875rem",
            }}
          >
            <ImageIcon size={16} /> Photo / Post
          </button>
          <button
            type="button"
            onClick={() => setPostType("reel")}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "12px",
              background: postType === "reel" ? "var(--mosaic-color-surface)" : "none",
              border: "none",
              borderBottom: postType === "reel" ? "2px solid var(--mosaic-color-brand-primary)" : "none",
              fontWeight: postType === "reel" ? 700 : 500,
              color: postType === "reel" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
              cursor: "pointer",
              fontSize: "0.875rem",
            }}
          >
            <Film size={16} /> Vertical Reel
          </button>
          <button
            type="button"
            onClick={() => setPostType("discussion")}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
              padding: "12px",
              background: postType === "discussion" ? "var(--mosaic-color-surface)" : "none",
              border: "none",
              borderBottom: postType === "discussion" ? "2px solid var(--mosaic-color-brand-primary)" : "none",
              fontWeight: postType === "discussion" ? 700 : 500,
              color: postType === "discussion" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
              cursor: "pointer",
              fontSize: "0.875rem",
            }}
          >
            <MessageSquare size={16} /> Discussion
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} style={{ padding: "20px", overflowY: "auto", flex: 1 }}>
          {error && (
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                background: "rgba(239, 68, 68, 0.1)",
                border: "1px solid rgba(239, 68, 68, 0.3)",
                color: "#EF4444",
                fontSize: "0.875rem",
                marginBottom: "16px",
              }}
            >
              {error}
            </div>
          )}

          {/* Visibility selector */}
          <div style={{ display: "flex", gap: "8px", marginBottom: "16px" }}>
            <button
              type="button"
              onClick={() => setVisibility("public")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                borderRadius: "999px",
                fontSize: "0.75rem",
                fontWeight: 600,
                border: "1px solid",
                borderColor:
                  visibility === "public" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-border-subtle)",
                background:
                  visibility === "public" ? "var(--mosaic-color-brand-subtle)" : "var(--mosaic-color-surface)",
                color:
                  visibility === "public" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                cursor: "pointer",
              }}
            >
              <Globe size={13} /> Public
            </button>
            <button
              type="button"
              onClick={() => setVisibility("followers")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                borderRadius: "999px",
                fontSize: "0.75rem",
                fontWeight: 600,
                border: "1px solid",
                borderColor:
                  visibility === "followers"
                    ? "var(--mosaic-color-brand-primary)"
                    : "var(--mosaic-color-border-subtle)",
                background:
                  visibility === "followers" ? "var(--mosaic-color-brand-subtle)" : "var(--mosaic-color-surface)",
                color:
                  visibility === "followers"
                    ? "var(--mosaic-color-brand-primary)"
                    : "var(--mosaic-color-text-secondary)",
                cursor: "pointer",
              }}
            >
              <Users size={13} /> Followers Only
            </button>
          </div>

          {/* Discussion Title Input */}
          {postType === "discussion" && (
            <div style={{ marginBottom: "14px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Discussion Title *
              </label>
              <input
                type="text"
                placeholder="What is your discussion topic or question?"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={200}
                required
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  background: "var(--mosaic-color-surface)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.9375rem",
                  fontWeight: 600,
                  outline: "none",
                }}
              />
            </div>
          )}

          {/* Reel Video upload / URL input */}
          {postType === "reel" && (
            <div style={{ marginBottom: "14px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Vertical Video (MP4, WebM) *
              </label>
              <div style={{ display: "flex", gap: "8px", marginBottom: "8px" }}>
                <input
                  type="url"
                  placeholder="https://example.com/video.mp4 or sample video link"
                  value={videoUrl.startsWith("data:") ? "[Local Video File Selected]" : videoUrl}
                  onChange={(e) => setVideoUrl(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "var(--mosaic-color-surface)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    outline: "none",
                  }}
                />
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-brand-primary)",
                    background: "var(--mosaic-color-brand-subtle)",
                    color: "var(--mosaic-color-brand-primary)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Upload size={15} /> Upload Video
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime,video/*"
                    onChange={(e) => handleFileChange(e, true)}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
              <div style={{ display: "flex", gap: "8px", marginTop: "6px" }}>
                <span
                  onClick={() =>
                    setVideoUrl(
                      "https://assets.mixkit.co/videos/preview/mixkit-software-developer-working-on-code-42827-large.mp4"
                    )
                  }
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-brand-primary)",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  Use sample coding reel
                </span>
                <span style={{ color: "var(--mosaic-color-text-muted)", fontSize: "0.75rem" }}>•</span>
                <span
                  onClick={() =>
                    setVideoUrl(
                      "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
                    )
                  }
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-brand-primary)",
                    cursor: "pointer",
                    textDecoration: "underline",
                  }}
                >
                  Use hackathon event clip
                </span>
              </div>
            </div>
          )}

          {/* Standard Post Media URL or Upload */}
          {postType === "post" && (
            <div style={{ marginBottom: "14px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Photo / Image (optional)
              </label>
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/... or direct image link"
                  value={mediaUrl.startsWith("data:") ? "[Local Photo Selected]" : mediaUrl}
                  onChange={(e) => setMediaUrl(e.target.value)}
                  style={{
                    flex: 1,
                    padding: "10px 14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "var(--mosaic-color-surface)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    outline: "none",
                  }}
                />
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-brand-primary)",
                    background: "var(--mosaic-color-brand-subtle)",
                    color: "var(--mosaic-color-brand-primary)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Upload size={15} /> Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFileChange(e, false)}
                    style={{ display: "none" }}
                  />
                </label>
              </div>
            </div>
          )}

          {/* Body / Caption Textarea */}
          <div style={{ marginBottom: "16px" }}>
            <label
              style={{
                display: "block",
                fontSize: "0.8125rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-secondary)",
                marginBottom: "6px",
              }}
            >
              {postType === "discussion" ? "Discussion Body (optional)" : "Caption / Content"}
            </label>
            <textarea
              placeholder={
                postType === "discussion"
                  ? "Provide background context, code snippets, or talking points..."
                  : "Write a caption, mention @friends or #tags..."
              }
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={4}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.9375rem",
                lineHeight: 1.5,
                outline: "none",
                resize: "vertical",
              }}
            />
          </div>

          {/* Action Footer */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
            <Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" isLoading={isSubmitting}>
              Publish {postType === "reel" ? "Reel" : postType === "discussion" ? "Discussion" : "Post"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
