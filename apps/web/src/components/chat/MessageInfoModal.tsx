"use client";

import React, { useEffect } from "react";
import { CheckCheck, Clock, Pin, Star, X } from "lucide-react";
import { Avatar } from "../Avatar";
import { ChatMessageItem } from "./types";

interface MessageInfoModalProps {
  message: ChatMessageItem | null;
  memberNamesById?: Record<string, string>;
  onClose: () => void;
}

export function MessageInfoModal({
  message,
  memberNamesById = {},
  onClose,
}: MessageInfoModalProps) {
  useEffect(() => {
    if (!message) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [message, onClose]);

  if (!message) return null;

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, ids]) => ids && ids.length > 0
  );
  const sentDate = new Date(message.createdAt);

  return (
    <div className="mosaic-modal-backdrop" onClick={onClose}>
      <div
        className="mosaic-modal-panel"
        style={{ maxWidth: "420px", padding: "1.25rem" }}
        role="dialog"
        aria-modal="true"
        aria-label="Message info"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "14px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
            Message info
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-icon-sm"
            aria-label="Close message info"
          >
            <X size={16} />
          </button>
        </div>

        {/* Sender & Body Preview */}
        <div
          style={{
            padding: "12px",
            borderRadius: "12px",
            background: "var(--mosaic-color-surface-sunken)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            marginBottom: "14px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
            <Avatar name={message.senderName} size="sm" />
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "0.875rem", fontWeight: 600 }}>
                {message.senderName}
              </div>
              <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                {sentDate.toLocaleString()}
              </div>
            </div>
          </div>
          {message.body && (
            <p
              style={{
                margin: 0,
                fontSize: "0.875rem",
                lineHeight: 1.5,
                whiteSpace: "pre-wrap",
                wordBreak: "break-word",
                maxHeight: "140px",
                overflowY: "auto",
              }}
            >
              {message.body}
            </p>
          )}
        </div>

        {/* Status & Flags */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "8px",
            fontSize: "0.8125rem",
            marginBottom: reactionEntries.length > 0 ? "14px" : "0",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ color: "var(--mosaic-color-text-muted)" }}>Delivery</span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontWeight: 500 }}>
              {message.status === "sending" ? (
                <>
                  <Clock size={14} /> Sending
                </>
              ) : (
                <>
                  <CheckCheck size={14} /> {message.status === "read" ? "Read" : "Delivered"}
                </>
              )}
            </span>
          </div>
          {(message.isStarred || message.isPinned) && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {message.isStarred && (
                <span className="wa-info-chip">
                  <Star size={12} fill="currentColor" /> Starred
                </span>
              )}
              {message.isPinned && (
                <span className="wa-info-chip">
                  <Pin size={12} /> Pinned
                </span>
              )}
            </div>
          )}
        </div>

        {/* Reactions Breakdown */}
        {reactionEntries.length > 0 && (
          <div
            style={{
              borderTop: "1px solid var(--mosaic-color-border-subtle)",
              paddingTop: "12px",
            }}
          >
            <div
              style={{
                fontSize: "0.75rem",
                fontWeight: 600,
                color: "var(--mosaic-color-text-muted)",
                marginBottom: "8px",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
              }}
            >
              Reactions
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "150px", overflowY: "auto" }}>
              {reactionEntries.map(([emoji, userIds]) => {
                const names = userIds
                  .map((id) => memberNamesById[id])
                  .filter(Boolean);
                return (
                  <div
                    key={emoji}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <span style={{ fontSize: "1.1rem" }}>{emoji}</span>
                      <span
                        style={{
                          color: "var(--mosaic-color-text-secondary)",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {names.length > 0 ? names.join(", ") : `${userIds.length} member${userIds.length === 1 ? "" : "s"}`}
                      </span>
                    </span>
                    <span style={{ fontWeight: 600, color: "var(--mosaic-color-text-muted)" }}>
                      {userIds.length}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
