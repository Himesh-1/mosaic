"use client";

import React, { useState } from "react";
import { X, Megaphone } from "lucide-react";
import { Button } from "../../../../components/Button";
import { api } from "../../../../lib/api";
import { useAuth } from "../../../../context/AuthContext";
import { outboxManager } from "../../../../lib/offline/outbox";
import { connectivityMonitor } from "../../../../lib/offline/connectivity";
import { syncEngine } from "../../../../lib/offline/sync-engine";

interface CreateAnnouncementModalProps {
  spaceId: string;
  isOpen: boolean;
  onClose: () => void;
  onCreated: () => void;
}

export function CreateAnnouncementModal({
  spaceId,
  isOpen,
  onClose,
  onCreated,
}: CreateAnnouncementModalProps) {
  const { user } = useAuth();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      setErrorMessage("Please provide both an announcement title and message.");
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      const isOnline = connectivityMonitor.getStatus();
      const clientMutationId = `ann-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const finalTitle = isUrgent ? `⚡ [FLASH] ${title.trim()}` : title.trim();

      if (!isOnline) {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: user?.display_name || "You",
          type: "create_announcement",
          payload: {
            title: finalTitle,
            body: body.trim(),
            client_mutation_id: clientMutationId,
          },
        });
      } else {
        try {
          await api.createAnnouncement(spaceId, {
            title: finalTitle,
            body: body.trim(),
            client_mutation_id: clientMutationId,
          });
        } catch {
          await outboxManager.queueOperation({
            spaceId,
            userId: user?.id || "anonymous",
            userDisplayName: user?.display_name || "You",
            type: "create_announcement",
            payload: {
              title: finalTitle,
              body: body.trim(),
              client_mutation_id: clientMutationId,
            },
          });
        }
        syncEngine.triggerSync(spaceId).catch(() => {});
      }

      setTitle("");
      setBody("");
      setIsUrgent(false);
      onCreated();
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to broadcast announcement.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-container" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div className="flex items-center gap-2">
            <Megaphone size={20} className="text-warning" />
            <h2 className="modal-title">Broadcast Announcement</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-settings-form">
          {errorMessage && (
            <div className="error-banner" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="announcement-title" className="form-label">
              Headline
            </label>
            <input
              id="announcement-title"
              type="text"
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Schedule update for dinner"
              maxLength={150}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="announcement-body" className="form-label">
              Announcement Details
            </label>
            <textarea
              id="announcement-body"
              className="form-textarea"
              rows={4}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Write message for all space members..."
              maxLength={2000}
              required
            />
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "10px",
              padding: "12px 14px",
              borderRadius: "10px",
              backgroundColor: isUrgent ? "var(--mosaic-color-status-danger-subtle)" : "var(--mosaic-color-surface-subtle)",
              border: isUrgent ? "1px solid var(--mosaic-color-status-danger)" : "1px solid var(--mosaic-color-border-subtle)",
              cursor: "pointer",
              transition: "all 0.15s ease",
              marginBottom: "8px",
            }}
            onClick={() => setIsUrgent(!isUrgent)}
          >
            <input
              id="urgent-flash-toggle"
              type="checkbox"
              checked={isUrgent}
              onChange={(e) => setIsUrgent(e.target.checked)}
              style={{ accentColor: "var(--mosaic-color-status-danger)", width: "16px", height: "16px", cursor: "pointer" }}
            />
            <label
              htmlFor="urgent-flash-toggle"
              style={{
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: isUrgent ? "var(--mosaic-color-status-danger)" : "var(--mosaic-color-text-primary)",
                cursor: "pointer",
                margin: 0,
              }}
            >
              ⚡ Urgent Flash Broadcast (audible chime + top screen takeover on phones & stage projector)
            </label>
          </div>

          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={isSubmitting || !title.trim() || !body.trim()}
            >
              {isSubmitting ? "Broadcasting..." : "Broadcast to Space"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
