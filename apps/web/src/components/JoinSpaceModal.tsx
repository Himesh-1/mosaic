"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { X, QrCode, ArrowRight, Sparkles, AlertCircle } from "lucide-react";
import { Button } from "./Button";

interface JoinSpaceModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function JoinSpaceModal({ isOpen, onClose }: JoinSpaceModalProps) {
  const router = useRouter();
  const [inputVal, setInputVal] = useState("");
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = inputVal.trim();
    if (!trimmed) {
      setError("Please enter an event PIN, vanity slug, or invite link.");
      return;
    }

    onClose();

    // 1. Direct event vanity link
    if (trimmed.includes("/e/")) {
      const slug = trimmed.split("/e/")[1].split(/[?#]/)[0];
      router.push(`/e/${slug}`);
      return;
    }

    // 2. Classic invite link
    if (trimmed.includes("/join/")) {
      const token = trimmed.split("/join/")[1].split(/[?#]/)[0];
      router.push(`/join/${token}`);
      return;
    }

    // 3. Event PIN (e.g. #FEST26 or FEST26) or vanity slug (e.g. hackfest26)
    const code = trimmed.replace(/^#/, "").trim();
    if (code.length >= 2) {
      router.push(`/e/${code}`);
      return;
    }

    setError("This doesn't look like a valid event PIN, vanity link, or invite code.");
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-container join-space-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "460px" }}
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-surface-container)",
                color: "var(--mosaic-color-brand-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <QrCode size={20} />
            </div>
            <div>
              <h2 className="modal-title" style={{ margin: 0, fontSize: "1.125rem" }}>
                Join a Space or Event
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Enter 6-letter PIN, vanity link, or invite URL
              </p>
            </div>
          </div>
          <button
            className="modal-close-button"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleJoin} style={{ padding: "20px" }}>
          {error && (
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.8125rem",
                marginBottom: "16px",
              }}
            >
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <div style={{ marginBottom: "16px" }}>
            <label
              htmlFor="invite-input"
              style={{
                display: "block",
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "var(--mosaic-color-text-secondary)",
                marginBottom: "6px",
              }}
            >
              Event PIN, Slug, or Link
            </label>
            <input
              id="invite-input"
              type="text"
              autoFocus
              placeholder="e.g. #FEST26, hackfest26, or invite URL"
              value={inputVal}
              onChange={(e) => {
                setInputVal(e.target.value);
                if (error) setError(null);
              }}
              style={{
                width: "100%",
                padding: "12px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-strong)",
                backgroundColor: "var(--mosaic-color-surface-base)",
                fontSize: "0.875rem",
                fontFamily: "var(--mosaic-font-sans)",
                color: "var(--mosaic-color-text-primary)",
                outline: "none",
                transition: "border-color 0.15s ease",
              }}
            />
            <span
              style={{
                display: "block",
                marginTop: "6px",
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              Enter the 6-character event PIN shown on screen/posters, or paste the link.
            </span>
          </div>

          <div
            style={{
              padding: "12px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              display: "flex",
              alignItems: "center",
              gap: "10px",
              marginBottom: "20px",
            }}
          >
            <Sparkles size={18} color="var(--mosaic-color-brand-primary)" />
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-secondary)",
                lineHeight: 1.4,
              }}
            >
              Joining is private & ephemeral. No public profile or algorithmic feeds.
            </span>
          </div>

          <div
            style={{
              display: "flex",
              justifyContent: "flex-end",
              gap: "10px",
            }}
          >
            <Button variant="secondary" size="md" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="md" type="submit">
              <span>Continue to Space</span>
              <ArrowRight size={16} />
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
