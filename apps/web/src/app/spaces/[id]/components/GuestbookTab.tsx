"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Heart,
  Pin,
  Sparkles,
  Send,
  Camera,
  Trash2,
  X,
} from "lucide-react";
import { api, WeddingWish, WeddingFunction } from "../../../../lib/api";
import { useToast } from "../../../../context/ToastContext";
import { useSpaceRealtime } from "../../../../hooks/useSpaceRealtime";
import { Button } from "../../../../components/Button";

interface GuestbookTabProps {
  spaceId: string;
  isHost: boolean;
  currentUser?: { id: string; display_name: string };
  template?: string;
  eventType?: string;
}

export function GuestbookTab({ spaceId, isHost, currentUser, template, eventType }: GuestbookTabProps) {
  const { showToast, confirm } = useToast();

  const [wishes, setWishes] = useState<WeddingWish[]>([]);
  const [functions, setFunctions] = useState<WeddingFunction[]>([]);
  const [selectedFunctionFilter, setSelectedFunctionFilter] = useState<string>("all");
  const [authorName, setAuthorName] = useState<string>(currentUser?.display_name || "");
  const [message, setMessage] = useState<string>("");
  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Media Attachment state
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Realtime updates for newly added wishes & emoji reactions
  useSpaceRealtime({
    spaceId,
    onRawMessageReceived: (msg: any) => {
      if (msg.type === "wedding.wish_created" && msg.wish) {
        setWishes((prev) => {
          if (prev.some((w) => w.id === msg.wish.id)) return prev;
          return [msg.wish, ...prev];
        });
      } else if (msg.type === "wedding.wish_reacted") {
        setWishes((prev) =>
          prev.map((w) =>
            w.id === msg.wish_id ? { ...w, reactions: msg.reactions } : w
          )
        );
      }
    },
  });

  // Load functions and wishes
  const loadData = useCallback(async () => {
    try {
      const [funcRes, wishRes] = await Promise.all([
        api.getWeddingFunctions(spaceId).catch(() => ({ functions: [] })),
        api.getWeddingWishes(spaceId).catch(() => ({ wishes: [], total_count: 0 })),
      ]);
      setFunctions(funcRes.functions || []);
      setWishes(wishRes.wishes || []);
    } catch (err) {
      console.error("Failed to load guestbook data:", err);
    } finally {
      setIsLoading(false);
    }
  }, [spaceId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAttachedFile(file);
    const url = URL.createObjectURL(file);
    setAttachmentPreview(url);
  };

  const removeAttachment = () => {
    setAttachedFile(null);
    if (attachmentPreview) URL.revokeObjectURL(attachmentPreview);
    setAttachmentPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const isWedding = template === "wedding" || eventType === "wedding" || functions.length > 0;

  const handleSubmitWish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim() && !attachedFile) return;

    const name = authorName.trim() || currentUser?.display_name || (isWedding ? "Wedding Guest" : "Space Member");
    setIsSubmitting(true);

    try {
      let mediaAssetId: string | undefined = undefined;
      if (attachedFile) {
        setIsUploadingMedia(true);
        try {
          const signRes = await api.signUpload(spaceId, {
            original_name: attachedFile.name,
            mime_type: attachedFile.type || "image/jpeg",
            size_bytes: attachedFile.size,
          });
          await fetch(signRes.upload_url, {
            method: signRes.method,
            body: attachedFile,
            headers: { "Content-Type": attachedFile.type || "image/jpeg" },
          });
          const compRes = await api.completeUpload(spaceId, signRes.asset_id, {});
          mediaAssetId = compRes.id;
        } catch (uploadErr) {
          console.warn("Failed to attach media blessing:", uploadErr);
        } finally {
          setIsUploadingMedia(false);
        }
      }

      const defaultMsg = isWedding
        ? "🌸 Warmest blessings and congratulations to the couple!"
        : "✨ Thrilled to be part of this Space!";

      const newWish = await api.createWeddingWish(spaceId, {
        author_name: name,
        message: message.trim() || defaultMsg,
        function_id: selectedFunctionId || undefined,
        media_asset_id: mediaAssetId,
      });

      setWishes((prev) => [newWish, ...prev.filter((w) => w.id !== newWish.id)]);
      setMessage("");
      removeAttachment();
      showToast(
        isWedding
          ? "🌸 Your blessing has been added to the Wedding Guestbook!"
          : "✨ Your note has been added to the Guestbook!",
        "success"
      );
    } catch (err: any) {
      showToast(err.message || "Failed to submit entry", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReact = async (wishId: string, emoji: string) => {
    // Optimistic reaction counter update
    setWishes((prev) =>
      prev.map((w) => {
        if (w.id === wishId) {
          const rx = { ...(w.reactions || {}) };
          rx[emoji] = (rx[emoji] || 0) + 1;
          return { ...w, reactions: rx };
        }
        return w;
      })
    );

    try {
      await api.reactToWeddingWish(spaceId, wishId, emoji);
    } catch {
      // background error handled gracefully
    }
  };

  const handleTogglePin = async (wishId: string) => {
    try {
      const res = await api.togglePinWeddingWish(spaceId, wishId);
      setWishes((prev) =>
        prev
          .map((w) => (w.id === wishId ? { ...w, is_pinned: res.is_pinned } : w))
          .sort((a, b) => (b.is_pinned ? 1 : 0) - (a.is_pinned ? 1 : 0))
      );
      showToast(
        res.is_pinned
          ? (isWedding ? "Blessing pinned to top" : "Note pinned to top")
          : (isWedding ? "Blessing unpinned" : "Note unpinned"),
        "info",
      );
    } catch {
      showToast("Failed to toggle pin", "error");
    }
  };

  const handleDelete = async (wishId: string) => {
    const ok = await confirm({
      title: isWedding ? "Delete Blessing" : "Delete Guestbook Note",
      message: isWedding
        ? "Remove this blessing from the wedding guestbook?"
        : "Remove this note from the guestbook?",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.deleteWeddingWish(spaceId, wishId);
      setWishes((prev) => prev.filter((w) => w.id !== wishId));
      showToast(isWedding ? "Blessing deleted" : "Note deleted", "info");
    } catch {
      showToast("Failed to delete entry", "error");
    }
  };

  const filteredWishes = wishes.filter((w) => {
    if (selectedFunctionFilter === "all") return true;
    return w.function_id === selectedFunctionFilter;
  });

  const pinnedWishes = filteredWishes.filter((w) => w.is_pinned);
  const regularWishes = filteredWishes.filter((w) => !w.is_pinned);
  const reactionChoices = isWedding ? ["❤️", "🙏", "💐", "🥂", "🎉"] : ["✨", "🎉", "🔥", "🙌", "💙"];

  return (
    <div style={{ maxWidth: "800px", margin: "0 auto", padding: "8px 0 60px" }}>
      {/* 1. Header Banner */}
      <div
        style={{
          padding: "24px",
          borderRadius: "var(--mosaic-radius-card)",
          background: isWedding
            ? "linear-gradient(135deg, var(--mosaic-color-status-warning-subtle) 0%, var(--mosaic-color-accent-peach) 100%)"
            : "linear-gradient(135deg, var(--mosaic-color-brand-subtle) 0%, var(--mosaic-color-brand-lavender-subtle) 100%)",
          border: isWedding
            ? "1px solid var(--mosaic-color-border-strong)"
            : "1px solid var(--mosaic-color-border-subtle)",
          marginBottom: "24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "14px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            {isWedding ? (
              <Heart size={20} style={{ color: "var(--mosaic-color-accent-coral)" }} fill="currentColor" aria-hidden="true" />
            ) : (
              <Sparkles size={20} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
            )}
            <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}>
              {isWedding ? "Wedding Guestbook & Blessings" : "Space Guestbook & Memory Wall"}
            </h2>
          </div>
          <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
            {isWedding
              ? "Heartfelt prayers, marriage advice, photo toasts, and celebratory blessings for the couple"
              : "Leave a shoutout, favorite memory, advice, or celebratory note for everyone in the Space"}
          </p>
        </div>

        <div
          style={{
            padding: "6px 14px",
            borderRadius: "var(--mosaic-radius-full)",
            backgroundColor: isWedding ? "var(--mosaic-color-status-warning-subtle)" : "var(--mosaic-color-surface-base)",
            border: "1px solid var(--mosaic-color-border-strong)",
            color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-strong)",
            fontSize: "0.8125rem",
            fontWeight: 700,
          }}
        >
          {wishes.length} {isWedding ? (wishes.length === 1 ? "Blessing" : "Blessings") : (wishes.length === 1 ? "Note" : "Notes")}
        </div>
      </div>

      {/* 2. Compose Blessing Form */}
      <div
        className="mosaic-card"
        style={{
          padding: "20px",
          marginBottom: "28px",
        }}
      >
        <h3 style={{ fontSize: "0.9375rem", fontWeight: 700, margin: "0 0 14px", display: "flex", alignItems: "center", gap: "6px", color: "var(--mosaic-color-text-primary)" }}>
          <Sparkles size={16} style={{ color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
          <span>{isWedding ? "Leave a Blessing for the Couple" : "Sign the Guestbook"}</span>
        </h3>

        <form onSubmit={handleSubmitWish} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: functions.length > 0 ? "1fr 1fr" : "1fr", gap: "12px" }}>
            <input
              type="text"
              placeholder={isWedding ? "Your Name / Family (e.g. Auntie Sunita & Family)" : "Your Name (e.g. Alex M.)"}
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              style={{
                padding: "10px 14px",
                borderRadius: "8px",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                fontSize: "0.875rem",
                color: "var(--mosaic-color-text-primary)",
              }}
            />

            {functions.length > 0 && (
              <select
                value={selectedFunctionId}
                onChange={(e) => setSelectedFunctionId(e.target.value)}
                style={{
                  padding: "10px 14px",
                  borderRadius: "8px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  fontSize: "0.875rem",
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                <option value="">{isWedding ? "✨ General Blessing" : "✨ General Note"}</option>
                {functions.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <textarea
            required={!attachedFile}
            rows={3}
            placeholder={isWedding ? "Write your wishes, advice, or favourite memory with the couple..." : "Write a memory, shoutout, or note for the squad..."}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            style={{
              padding: "12px 14px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              fontSize: "0.9375rem",
              color: "var(--mosaic-color-text-primary)",
              fontFamily: "inherit",
              resize: "vertical",
            }}
          />

          {/* Attachment Preview */}
          {attachmentPreview && (
            <div
              style={{
                position: "relative",
                display: "inline-block",
                borderRadius: "8px",
                overflow: "hidden",
                border: "1px solid var(--mosaic-color-border-subtle)",
                maxWidth: "240px",
              }}
            >
              {attachedFile?.type.startsWith("video/") ? (
                <video src={attachmentPreview} controls style={{ width: "100%", maxHeight: "140px" }} />
              ) : (
                <img src={attachmentPreview} alt="Preview" style={{ width: "100%", maxHeight: "140px", objectFit: "cover" }} />
              )}
              <button
                type="button"
                onClick={removeAttachment}
                style={{
                  position: "absolute",
                  top: "4px",
                  right: "4px",
                  background: "rgba(0, 0, 0, 0.6)",
                  border: "none",
                  borderRadius: "50%",
                  width: "22px",
                  height: "22px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#fff",
                  cursor: "pointer",
                }}
              >
                <X size={12} />
              </button>
            </div>
          )}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              {(isWedding ? ["❤️", "💐", "🙏", "✨", "🥂"] : ["✨", "🎉", "🔥", "🙌", "💙"]).map((emoji) => (
                <button
                  type="button"
                  key={emoji}
                  onClick={() => setMessage((prev) => `${prev} ${emoji}`.trim())}
                  style={{
                    background: "none",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    borderRadius: "6px",
                    padding: "4px 8px",
                    fontSize: "0.875rem",
                    cursor: "pointer",
                  }}
                  title={`Add ${emoji}`}
                >
                  {emoji}
                </button>
              ))}

              {/* Photo / Video Attachment Button */}
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*"
                style={{ display: "none" }}
                onChange={handleFileChange}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="mosaic-pill"
                style={{
                  padding: "5px 10px",
                  borderRadius: "var(--mosaic-radius-sm)",
                  backgroundColor: isWedding ? "var(--mosaic-color-status-warning-subtle)" : "var(--mosaic-color-brand-subtle)",
                  borderColor: "var(--mosaic-color-border-strong)",
                  color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-strong)",
                }}
                title="Attach photo or short video toast"
              >
                <Camera size={14} aria-hidden="true" />
                <span>Media</span>
              </button>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={isSubmitting || isUploadingMedia || (!message.trim() && !attachedFile)}
            >
              <Send size={15} aria-hidden="true" />
              <span>{isSubmitting ? "Posting..." : isWedding ? "Post Blessing" : "Post Note"}</span>
            </Button>
          </div>
        </form>
      </div>

      {/* 3. Function Filter Bar */}
      {functions.length > 0 && (
        <div className="mosaic-pill-row" style={{ marginBottom: "20px" }}>
          <button
            type="button"
            onClick={() => setSelectedFunctionFilter("all")}
            className={`mosaic-pill ${selectedFunctionFilter === "all" ? "is-active" : ""}`}
          >
            {isWedding ? `All Wishes (${wishes.length})` : `All Notes (${wishes.length})`}
          </button>

          {functions.map((f) => {
            const isSelected = selectedFunctionFilter === f.id;
            const count = wishes.filter((w) => w.function_id === f.id).length;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFunctionFilter(f.id)}
                className={`mosaic-pill ${isSelected ? "is-active" : ""}`}
              >
                {f.name} ({count})
              </button>
            );
          })}
        </div>
      )}

      {/* 4. Pinned Wishes Highlight */}
      {pinnedWishes.length > 0 && (
        <div style={{ marginBottom: "24px" }}>
          <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-strong)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: "10px", display: "flex", alignItems: "center", gap: "6px" }}>
            <Pin size={14} aria-hidden="true" />
            <span>{isWedding ? "Pinned by the Couple" : "Pinned Highlights"}</span>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
            {pinnedWishes.map((w) => (
              <div
                key={w.id}
                style={{
                  padding: "18px 20px",
                  borderRadius: "var(--mosaic-radius-card)",
                  backgroundColor: isWedding ? "var(--mosaic-color-status-warning-subtle)" : "var(--mosaic-color-brand-subtle)",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  position: "relative",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <div
                      style={{
                        width: "34px",
                        height: "34px",
                        borderRadius: "50%",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        border: "1px solid var(--mosaic-color-border-strong)",
                        color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-strong)",
                        fontWeight: 700,
                        fontSize: "0.875rem",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      {w.author_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: "0.9375rem", color: "var(--mosaic-color-text-primary)" }}>{w.author_name}</div>
                      <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                        {new Date(w.created_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => handleTogglePin(w.id)}
                        aria-label={isWedding ? "Unpin blessing" : "Unpin note"}
                        style={{
                          background: "none",
                          border: "none",
                          color: isWedding ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-brand-primary)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                        title={isWedding ? "Unpin wish" : "Unpin note"}
                      >
                        <Pin size={16} fill="currentColor" aria-hidden="true" />
                      </button>
                    )}
                    {isHost && (
                      <button
                        type="button"
                        onClick={() => handleDelete(w.id)}
                        aria-label={isWedding ? "Delete blessing" : "Delete note"}
                        style={{
                          background: "none",
                          border: "none",
                          color: "var(--mosaic-color-text-muted)",
                          cursor: "pointer",
                          padding: "4px",
                        }}
                        title={isWedding ? "Delete wish" : "Delete note"}
                      >
                        <Trash2 size={15} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>

                <p style={{ margin: "6px 0 0", fontSize: "0.9375rem", lineHeight: "1.5", color: "var(--mosaic-color-text-primary)" }}>
                  {w.message}
                </p>

                {/* Media Attachment */}
                {w.media_url && (
                  <div style={{ marginTop: "10px", borderRadius: "10px", overflow: "hidden" }}>
                    {w.media_type?.startsWith("video/") ? (
                      <video
                        src={w.media_url}
                        controls
                        playsInline
                        style={{ width: "100%", maxHeight: "320px", borderRadius: "10px", backgroundColor: "#000" }}
                      />
                    ) : (
                      <img
                        src={w.media_url}
                        alt={isWedding ? "Blessing memory" : "Guestbook memory"}
                        style={{ width: "100%", maxHeight: "320px", objectFit: "cover", borderRadius: "10px" }}
                      />
                    )}
                  </div>
                )}

                {/* Interactive Emoji Reactions */}
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "10px", flexWrap: "wrap" }}>
                  {reactionChoices.map((emoji) => {
                    const count = w.reactions?.[emoji] || 0;
                    return (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => handleReact(w.id, emoji)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "4px 9px",
                          borderRadius: "var(--mosaic-radius-full)",
                          fontSize: "0.75rem",
                          backgroundColor: count > 0 ? "var(--mosaic-color-surface-base)" : "var(--mosaic-color-surface-subtle)",
                          border: count > 0 ? "1px solid var(--mosaic-color-brand-primary)" : "1px solid var(--mosaic-color-border-subtle)",
                          color: count > 0 ? "var(--mosaic-color-brand-strong)" : "var(--mosaic-color-text-secondary)",
                          cursor: "pointer",
                          transition: "all 0.15s ease",
                        }}
                        title={isWedding ? `Bless with ${emoji}` : `React with ${emoji}`}
                      >
                        <span>{emoji}</span>
                        {count > 0 && <span style={{ fontWeight: 700, fontSize: "0.75rem" }}>{count}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Regular Wishes List */}
      <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
        {isLoading ? (
          <div className="mosaic-empty-state" role="status">
            Loading guestbook entries…
          </div>
        ) : regularWishes.length === 0 && pinnedWishes.length === 0 ? (
          <div className="mosaic-empty-state">
            <div className="mosaic-empty-state-icon">
              {isWedding ? <Heart size={28} aria-hidden="true" /> : <Sparkles size={28} aria-hidden="true" />}
            </div>
            <div style={{ fontWeight: 700, fontSize: "1.0625rem", color: "var(--mosaic-color-text-primary)" }}>
              {isWedding ? "No blessings yet" : "No guestbook notes yet"}
            </div>
            <p style={{ fontSize: "0.875rem", margin: "6px 0 0", color: "var(--mosaic-color-text-secondary)" }}>
              {isWedding
                ? "Be the first to leave a warm blessing for the couple!"
                : "Be the first to leave a note or favorite memory for the group!"}
            </p>
          </div>
        ) : (
          regularWishes.map((w) => (
            <div
              key={w.id}
              className="mosaic-card"
              style={{
                padding: "16px 18px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <div
                    style={{
                      width: "32px",
                      height: "32px",
                      borderRadius: "50%",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontWeight: 700,
                      fontSize: "0.8125rem",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                    }}
                  >
                    {w.author_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: "0.875rem", color: "var(--mosaic-color-text-primary)" }}>{w.author_name}</div>
                    <div style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                      {new Date(w.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleTogglePin(w.id)}
                      aria-label={isWedding ? "Pin blessing to top" : "Pin note to top"}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--mosaic-color-text-muted)",
                        cursor: "pointer",
                        padding: "4px",
                      }}
                      title={isWedding ? "Pin wish to top" : "Pin note to top"}
                    >
                      <Pin size={15} aria-hidden="true" />
                    </button>
                  )}
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleDelete(w.id)}
                      aria-label={isWedding ? "Delete blessing" : "Delete note"}
                      style={{
                        background: "none",
                        border: "none",
                        color: "var(--mosaic-color-text-muted)",
                        cursor: "pointer",
                        padding: "4px",
                      }}
                      title={isWedding ? "Delete wish" : "Delete note"}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <p style={{ margin: "4px 0 0", fontSize: "0.875rem", lineHeight: "1.5", color: "var(--mosaic-color-text-primary)" }}>
                {w.message}
              </p>

              {/* Media Attachment */}
              {w.media_url && (
                <div style={{ marginTop: "10px", borderRadius: "10px", overflow: "hidden" }}>
                  {w.media_type?.startsWith("video/") ? (
                    <video
                      src={w.media_url}
                      controls
                      playsInline
                      style={{ width: "100%", maxHeight: "320px", borderRadius: "10px", backgroundColor: "#000" }}
                    />
                  ) : (
                    <img
                      src={w.media_url}
                      alt={isWedding ? "Blessing memory" : "Guestbook memory"}
                      style={{ width: "100%", maxHeight: "320px", objectFit: "cover", borderRadius: "10px" }}
                    />
                  )}
                </div>
              )}

              {/* Interactive Emoji Reactions */}
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "10px", flexWrap: "wrap" }}>
                {reactionChoices.map((emoji) => {
                  const count = w.reactions?.[emoji] || 0;
                  return (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleReact(w.id, emoji)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "4px 9px",
                        borderRadius: "var(--mosaic-radius-full)",
                        fontSize: "0.75rem",
                        backgroundColor: count > 0 ? "var(--mosaic-color-brand-subtle)" : "var(--mosaic-color-surface-subtle)",
                        border: count > 0 ? "1px solid var(--mosaic-color-brand-primary)" : "1px solid var(--mosaic-color-border-subtle)",
                        color: count > 0 ? "var(--mosaic-color-brand-strong)" : "var(--mosaic-color-text-secondary)",
                        cursor: "pointer",
                        transition: "all 0.15s ease",
                      }}
                      title={isWedding ? `Bless with ${emoji}` : `React with ${emoji}`}
                    >
                      <span>{emoji}</span>
                      {count > 0 && <span style={{ fontWeight: 700, fontSize: "0.75rem" }}>{count}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
