"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Plus, Sparkles, X, Check, Trash2, Bookmark, Image as ImageIcon } from "lucide-react";
import { HighlightResponse, StoryItemResponse } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useToast } from "../../context/ToastContext";
import { Button } from "../Button";
import { StoryViewerModal, StoryItem } from "./StoryViewerModal";

interface MomentsHighlightsRowProps {
  userId?: string;
  spaceId?: string;
  canManage: boolean;
  title?: string;
  authorFallbackName?: string;
}

export function MomentsHighlightsRow({
  userId,
  spaceId,
  canManage,
  title = "Highlights",
  authorFallbackName = "Highlight",
}: MomentsHighlightsRowProps) {
  const { toast } = useToast();
  const [highlights, setHighlights] = useState<HighlightResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeHighlight, setActiveHighlight] = useState<HighlightResponse | null>(null);

  // Create modal state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [archiveItems, setArchiveItems] = useState<StoryItemResponse[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [uploadedCover, setUploadedCover] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchHighlights = useCallback(async () => {
    try {
      const list = await api.listHighlights({ userId, spaceId });
      setHighlights(list);
    } catch {
      // Non-blocking if restricted/empty
    } finally {
      setLoading(false);
    }
  }, [userId, spaceId]);

  useEffect(() => {
    void fetchHighlights();
  }, [fetchHighlights]);

  const handleOpenCreate = async () => {
    setNewTitle("");
    setSelectedIds([]);
    setUploadedCover("");
    setIsCreateOpen(true);
    try {
      const archived = await api.getMomentsArchive({ spaceId, limit: 36 });
      setArchiveItems(archived);
    } catch {
      setArchiveItems([]);
    }
  };

  const toggleArchiveItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handlePickPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setUploadedCover(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCreateHighlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    if (selectedIds.length === 0 && !uploadedCover) {
      toast.info("Select at least one captured Moment or pick a photo.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await api.createHighlight({
        title: newTitle.trim(),
        space_id: spaceId || null,
        story_ids: selectedIds,
        media_items: uploadedCover
          ? [{ media_url: uploadedCover, caption: newTitle.trim() }]
          : [],
      });
      setHighlights((prev) => [created, ...prev]);
      setIsCreateOpen(false);
      toast.success(`Highlight "${created.title}" created`);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create Highlight.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteHighlight = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await api.deleteHighlight(id);
      setHighlights((prev) => prev.filter((h) => h.id !== id));
      toast.info("Highlight removed");
    } catch (err: any) {
      toast.error(err?.message || "Could not delete highlight.");
    }
  };

  if (loading && highlights.length === 0) return null;
  if (!canManage && highlights.length === 0) return null;

  const viewerStories: StoryItem[] = activeHighlight
    ? activeHighlight.items.map((it) => ({
        id: it.id,
        authorId: activeHighlight.owner_user_id || spaceId || "highlight",
        authorName: activeHighlight.title || authorFallbackName,
        mediaUrl: it.media_url,
        mimeType: it.mime_type,
        caption: it.caption || undefined,
        createdAt: it.created_at,
      }))
    : [];

  return (
    <>
      <section className="hl-row-section" aria-label={title}>
        <div className="hl-row-header">
          <span className="hl-row-title">
            <Bookmark size={14} aria-hidden="true" />
            <span>{title}</span>
          </span>
        </div>

        <div className="hl-ring-strip">
          {canManage && (
            <button
              type="button"
              onClick={() => void handleOpenCreate()}
              className="hl-ring-item hl-ring-item--add"
            >
              <span className="hl-ring-circle hl-ring-circle--add">
                <Plus size={20} />
              </span>
              <span className="hl-ring-label">New</span>
            </button>
          )}

          {highlights.map((hl) => {
            const cover = hl.cover_url || hl.items[0]?.media_url;
            return (
              <div key={hl.id} className="hl-ring-wrap">
                <button
                  type="button"
                  onClick={() => setActiveHighlight(hl)}
                  className="hl-ring-item"
                >
                  <span className="hl-ring-circle">
                    {cover ? (
                      <img src={cover} alt={hl.title} />
                    ) : (
                      <Sparkles size={18} />
                    )}
                  </span>
                  <span className="hl-ring-label">{hl.title}</span>
                </button>
                {canManage && (
                  <button
                    type="button"
                    onClick={(e) => void handleDeleteHighlight(hl.id, e)}
                    className="hl-ring-delete"
                    title="Delete Highlight"
                    aria-label={`Delete ${hl.title}`}
                  >
                    <Trash2 size={11} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {activeHighlight && viewerStories.length > 0 && (
        <StoryViewerModal
          stories={viewerStories}
          initialIndex={0}
          onClose={() => setActiveHighlight(null)}
        />
      )}

      {isCreateOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setIsCreateOpen(false)}
        >
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "500px" }}
            role="dialog"
            aria-modal="true"
            aria-label="Create Highlight"
          >
            <div className="modal-header">
              <h3 className="modal-title" style={{ margin: 0, fontSize: "1.05rem" }}>
                Create Permanent Highlight
              </h3>
              <button
                type="button"
                className="modal-close-button"
                onClick={() => setIsCreateOpen(false)}
                aria-label="Close dialog"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateHighlight} style={{ padding: "18px 20px" }}>
              <label className="hl-modal-label">
                <span>Highlight Name</span>
                <input
                  type="text"
                  maxLength={60}
                  required
                  autoFocus
                  placeholder="e.g. Day 1 Trek, Demo Night, Coffee"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className="hl-modal-input"
                />
              </label>

              <div className="hl-archive-section">
                <div className="hl-archive-head">
                  <span>Pick from captured Moments / Stories</span>
                  <label className="hl-upload-chip">
                    <ImageIcon size={13} />
                    <span>{uploadedCover ? "Photo Added" : "Add Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePickPhoto}
                      style={{ display: "none" }}
                    />
                  </label>
                </div>

                {archiveItems.length > 0 ? (
                  <div className="hl-archive-grid">
                    {archiveItems.map((item) => {
                      const picked = selectedIds.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => toggleArchiveItem(item.id)}
                          className={`hl-archive-tile ${picked ? "is-picked" : ""}`}
                        >
                          <img src={item.media_url} alt={item.caption || "Moment"} />
                          {picked && (
                            <span className="hl-archive-check">
                              <Check size={13} />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="hl-archive-empty">
                    No captured Stories or Moments yet—add a photo above or capture a Story first.
                  </p>
                )}
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "16px" }}>
                <Button type="button" variant="secondary" onClick={() => setIsCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isSubmitting}>
                  {isSubmitting ? "Saving…" : "Save Highlight"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}

interface MomentsRecapModalProps {
  isOpen: boolean;
  onClose: () => void;
  onPublished: () => void;
}

export function MomentsRecapModal({
  isOpen,
  onClose,
  onPublished,
}: MomentsRecapModalProps) {
  const { toast } = useToast();
  const [items, setItems] = useState<StoryItemResponse[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [title, setTitle] = useState("Moments Recap");
  const [caption, setCaption] = useState("");
  const [visibility, setVisibility] = useState<"followers" | "public">("followers");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setSelectedIds([]);
    setTitle("Moments Recap");
    setCaption("");
    setLoading(true);
    api
      .getMomentsArchive({ limit: 40 })
      .then((res) => setItems(res))
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, [isOpen]);

  if (!isOpen) return null;

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : prev.length >= 8
          ? prev
          : [...prev, id]
    );
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedIds.length === 0) {
      toast.info("Pick 1–8 moments from your archive.");
      return;
    }
    setSubmitting(true);
    try {
      await api.createMomentsRecap({
        story_ids: selectedIds,
        title: title.trim() || "Moments Recap",
        body: caption.trim() || "Captured live moments.",
        visibility,
      });
      toast.success("Moments Recap posted to your Feed!");
      onPublished();
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Failed to post Moments Recap.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-container"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "520px" }}
        role="dialog"
        aria-modal="true"
        aria-label="Share Moments Recap"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={18} color="var(--mosaic-color-brand-strong)" />
            <h3 className="modal-title" style={{ margin: 0, fontSize: "1.05rem" }}>
              Moments Archive &amp; Recap
            </h3>
          </div>
          <button type="button" className="modal-close-button" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handlePublish} style={{ padding: "18px 20px" }}>
          <p style={{ margin: "0 0 12px", fontSize: "0.82rem", color: "var(--mosaic-color-text-secondary)" }}>
            Every live Instant Moment &amp; 24h Story you capture is archived here so you can turn candid highlights into a recap post.
          </p>

          {loading ? (
            <div style={{ padding: "24px", textAlign: "center", color: "var(--mosaic-color-text-muted)" }}>
              Loading archive…
            </div>
          ) : items.length === 0 ? (
            <div style={{ padding: "24px", textAlign: "center", color: "var(--mosaic-color-text-muted)", fontSize: "0.85rem" }}>
              No archived Moments yet—tap &ldquo;+ Your Story&rdquo; to capture your first Instant Moment or Story!
            </div>
          ) : (
            <div className="hl-archive-grid" style={{ maxHeight: "230px", marginBottom: "14px" }}>
              {items.map((item) => {
                const picked = selectedIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleId(item.id)}
                    className={`hl-archive-tile ${picked ? "is-picked" : ""}`}
                  >
                    <img src={item.media_url} alt={item.caption || "Moment"} />
                    {item.story_kind === "instant" && (
                      <span className="hl-instant-badge">Instant</span>
                    )}
                    {picked && (
                      <span className="hl-archive-check">
                        <Check size={13} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          <label className="hl-modal-label">
            <span>Recap Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="hl-modal-input"
              placeholder="Weekend Moments Recap"
            />
          </label>

          <label className="hl-modal-label" style={{ marginTop: "10px" }}>
            <span>Caption</span>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="hl-modal-input"
              placeholder="Write a note about these moments…"
            />
          </label>

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: "14px", gap: "10px" }}>
            <select
              aria-label="Recap visibility"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as "followers" | "public")}
              className="snap-space-select"
            >
              <option value="followers">Followers</option>
              <option value="public">Public Feed</option>
            </select>

            <div style={{ display: "flex", gap: "8px" }}>
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={submitting || selectedIds.length === 0}>
                {submitting ? "Posting…" : `Post Recap (${selectedIds.length})`}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
