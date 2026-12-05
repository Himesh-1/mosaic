"use client";

import React, { useState, useEffect, useCallback } from "react";
import { X, QrCode, Copy, Check, RefreshCw, Share2, Hash } from "lucide-react";
import { QRCodeDisplay } from "./QRCodeDisplay";
import { Button } from "./Button";
import { api } from "../lib/api";

interface InviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  spaceTitle: string;
  isHost: boolean;
  entryPin?: string | null;
  customSlug?: string | null;
}

export const InviteModal: React.FC<InviteModalProps> = ({
  isOpen,
  onClose,
  spaceId,
  spaceTitle,
  isHost,
  entryPin,
  customSlug,
}) => {
  const [inviteToken, setInviteToken] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Clear cached token whenever switching to another Space so stale QR codes are never shown.
  useEffect(() => {
    setInviteToken(null);
    setError(null);
    setCopiedLink(false);
    setCopiedCode(false);
  }, [spaceId]);

  const fetchOrCreateInvite = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const invite = await api.createInvite(spaceId, {
        mode: "link",
        role_on_join: "member",
      });
      if (invite.token) {
        setInviteToken(invite.token);
      }
    } catch (err: any) {
      setError(err.message || "Failed to generate invite.");
    } finally {
      setIsLoading(false);
    }
  }, [spaceId]);

  useEffect(() => {
    if (isOpen && !inviteToken && isHost) {
      void fetchOrCreateInvite();
    }
  }, [isOpen, isHost, inviteToken, fetchOrCreateInvite]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const quickCode = `#${(entryPin || spaceId.slice(0, 8)).toUpperCase()}`;

  const getJoinUrl = () => {
    if (typeof window === "undefined") return "";
    if (inviteToken) return `${window.location.origin}/join/${inviteToken}`;
    if (customSlug) return `${window.location.origin}/e/${customSlug}`;
    return `${window.location.origin}/e/${quickCode.replace(/^#/, "")}`;
  };

  const handleCopyLink = async () => {
    const url = getJoinUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(quickCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      // Fallback ignored
    }
  };

  const handleNativeShare = async () => {
    const url = getJoinUrl();
    if (!url || typeof navigator === "undefined" || !navigator.share) return;
    try {
      await navigator.share({
        title: `Join ${spaceTitle} on Mosaic`,
        text: `Join "${spaceTitle}" on Mosaic with link or code ${quickCode}:`,
        url,
      });
    } catch {
      // User dismissed share sheet
    }
  };

  const canShare =
    typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(10, 12, 18, 0.62)",
        backdropFilter: "blur(6px)",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "448px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-lg)",
          border: "1px solid var(--mosaic-color-border-card)",
          overflow: "hidden",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "var(--mosaic-space-5) var(--mosaic-space-6)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
            <QrCode size={20} color="var(--mosaic-color-brand-strong)" style={{ flexShrink: 0 }} />
            <h2
              id="invite-modal-title"
              style={{
                fontSize: "1.08rem",
                fontWeight: 700,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              Invite to {spaceTitle}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            style={{
              padding: "4px",
              borderRadius: "var(--mosaic-radius-sm)",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div style={{ padding: "var(--mosaic-space-6)", textAlign: "center" }}>
          {error ? (
            <div
              role="alert"
              style={{
                padding: "12px",
                borderRadius: "var(--mosaic-radius-sm)",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.875rem",
                marginBottom: "var(--mosaic-space-4)",
              }}
            >
              {error}
            </div>
          ) : (
            <>
              {/* QR Code Canvas */}
              <div style={{ marginBottom: "var(--mosaic-space-5)" }}>
                {inviteToken || !isHost ? (
                  <QRCodeDisplay value={getJoinUrl()} size={196} />
                ) : (
                  <div
                    style={{
                      width: "196px",
                      height: "196px",
                      margin: "0 auto",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      borderRadius: "var(--mosaic-radius-md)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <RefreshCw
                      size={24}
                      style={{ animation: "spin 1s linear infinite" }}
                    />
                  </div>
                )}
                <p
                  style={{
                    fontSize: "0.85rem",
                    color: "var(--mosaic-color-text-secondary)",
                    marginTop: "var(--mosaic-space-3)",
                    fontWeight: 500,
                  }}
                >
                  Friends can scan this QR code to open and join right in their browser
                </p>
              </div>

              {/* Copy Link Input / Buttons */}
              <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
                <div
                  style={{
                    display: "flex",
                    gap: "8px",
                    alignItems: "center",
                  }}
                >
                  <input
                    type="text"
                    readOnly
                    aria-label="Invite link"
                    value={getJoinUrl()}
                    style={{
                      flex: 1,
                      minWidth: 0,
                      padding: "10px 12px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      fontSize: "0.84rem",
                      color: "var(--mosaic-color-text-secondary)",
                      outline: "none",
                    }}
                  />
                  <Button
                    variant="primary"
                    size="md"
                    onClick={handleCopyLink}
                    disabled={!getJoinUrl()}
                  >
                    {copiedLink ? <Check size={16} /> : <Copy size={16} />}
                    <span>{copiedLink ? "Copied" : "Copy"}</span>
                  </Button>
                  {canShare && (
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleNativeShare}
                      disabled={!getJoinUrl()}
                      title="Share invite"
                    >
                      <Share2 size={16} />
                    </Button>
                  )}
                </div>
              </div>

              {/* Quick Join PIN / Short Code */}
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "10px",
                  marginBottom: "var(--mosaic-space-4)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                  <Hash size={15} color="var(--mosaic-color-brand-strong)" />
                  <div style={{ textAlign: "left" }}>
                    <div style={{ fontSize: "0.72rem", color: "var(--mosaic-color-text-muted)" }}>
                      Quick Join Code
                    </div>
                    <div
                      style={{
                        fontSize: "0.88rem",
                        fontWeight: 700,
                        fontFamily: "var(--mosaic-font-mono)",
                        color: "var(--mosaic-color-text-primary)",
                      }}
                    >
                      {quickCode}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="spaces-quick-copy-btn"
                >
                  {copiedCode ? <Check size={13} /> : <Copy size={13} />}
                  <span>{copiedCode ? "Copied" : "Copy Code"}</span>
                </button>
              </div>

              {/* Security note & Rotate */}
              <div
                style={{
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-sm)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  fontSize: "0.8rem",
                  color: "var(--mosaic-color-text-secondary)",
                  textAlign: "left",
                  display: "flex",
                  alignItems: "flex-start",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <span>Anyone with this link or QR can join this private Space.</span>
                {isHost && (
                  <button
                    onClick={() => void fetchOrCreateInvite()}
                    disabled={isLoading}
                    title="Rotate invite token"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      color: "var(--mosaic-color-brand-strong)",
                      fontWeight: 600,
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <RefreshCw size={12} />
                    <span>Rotate</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
