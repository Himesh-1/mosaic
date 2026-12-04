"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Timer,
  Flame,
  AlertTriangle,
  Download,
  Clock,
  X,
  Check,
  Sparkles,
} from "lucide-react";
import { Button } from "./Button";
import { api } from "../lib/api";
import { downloadMemoryCapsuleHtml } from "../lib/memoryCapsuleExporter";
import { useToast } from "../context/ToastContext";

interface AutoDestructModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  spaceTitle: string;
  endsAt?: string | null;
  onUpdatedEndsAt?: (newEndsAt: string | null) => void;
}

export function AutoDestructModal({
  isOpen,
  onClose,
  spaceId,
  spaceTitle,
  endsAt,
  onUpdatedEndsAt,
}: AutoDestructModalProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDestroying, setIsDestroying] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [countdownText, setCountdownText] = useState<string>("");
  const [isConfirmingSelfDestruct, setIsConfirmingSelfDestruct] = useState(false);

  // Live countdown calculation
  useEffect(() => {
    if (!endsAt) {
      setCountdownText("");
      return;
    }

    const updateTimer = () => {
      const target = new Date(endsAt).getTime();
      const now = Date.now();
      const diff = target - now;

      if (diff <= 0) {
        setCountdownText("Lifespan expired — scheduled for automatic purge");
        return;
      }

      const hours = Math.floor(diff / (1000 * 60 * 60));
      const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((diff % (1000 * 60)) / 1000);

      if (hours > 0) {
        setCountdownText(`${hours}h ${mins}m ${secs}s remaining`);
      } else {
        setCountdownText(`${mins}m ${secs}s remaining`);
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [endsAt]);

  if (!isOpen) return null;

  const handleApplyPreset = async (hours: number | null) => {
    try {
      setIsUpdating(true);
      let newDateIso: string | null = null;
      if (hours !== null) {
        const target = new Date(Date.now() + hours * 60 * 60 * 1000);
        newDateIso = target.toISOString();
      }

      await api.updateSpace(spaceId, {
        ends_at: newDateIso as any,
      });

      if (onUpdatedEndsAt) {
        onUpdatedEndsAt(newDateIso);
      }
      toast.success("Space lifespan updated successfully.");
      onClose();
    } catch (err: any) {
      toast.error(err.message || "Failed to update Space lifespan.");
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDownloadCapsule = async () => {
    try {
      setIsExporting(true);
      await downloadMemoryCapsuleHtml(spaceId);
      toast.success("Memory capsule downloaded.");
    } catch (err: any) {
      toast.error(err.message || "Failed to generate memory capsule.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelfDestructNow = async () => {
    try {
      setIsDestroying(true);
      // Auto-save memory capsule before destruction
      await downloadMemoryCapsuleHtml(spaceId).catch(() => {});
      await api.deleteSpace(spaceId);
      toast.success("Space dissolved and data safely purged.");
      router.push("/");
    } catch (err: any) {
      toast.error(err.message || "Failed to self-destruct Space.");
      setIsDestroying(false);
    }
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auto-destruct-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isDestroying) onClose();
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "480px",
          padding: "28px",
        }}
      >
        {/* MODAL HEADER */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "16px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                background: "var(--mosaic-color-status-danger-subtle)",
                border: "1px solid var(--mosaic-color-border-strong)",
                color: "var(--mosaic-color-status-danger)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Timer size={22} aria-hidden="true" />
            </div>
            <div>
              <h3 id="auto-destruct-modal-title" style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", margin: 0 }}>
                Auto-Destruct &amp; Lifespan
              </h3>
              <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                Zero-retention ephemeral privacy
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Auto-Destruct dialog"
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* CURRENT STATUS BANNER */}
        <div
          style={{
            backgroundColor: endsAt ? "var(--mosaic-color-status-danger-subtle)" : "var(--mosaic-color-surface-subtle)",
            border: endsAt ? "1px solid var(--mosaic-color-status-danger)" : "1px solid var(--mosaic-color-border-card)",
            borderRadius: "14px",
            padding: "14px 16px",
            marginBottom: "20px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
          }}
        >
          <Clock size={20} style={{ color: endsAt ? "var(--mosaic-color-status-danger)" : "var(--mosaic-color-text-muted)" }} aria-hidden="true" />
          <div>
            <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: endsAt ? "var(--mosaic-color-status-danger)" : "var(--mosaic-color-text-muted)" }}>
              {endsAt ? "Self-Destruct Active" : "No Lifespan Limit"}
            </div>
            <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)", fontFamily: endsAt ? "var(--mosaic-font-mono)" : "inherit" }}>
              {endsAt ? countdownText : "Space remains active until manual host wrap-up."}
            </div>
          </div>
        </div>

        {/* SET LIFESPAN PRESETS */}
        <div style={{ marginBottom: "20px" }}>
          <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--mosaic-color-text-secondary)", marginBottom: "8px" }}>
            Set Auto-Destruct Timer
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
            {[
              { hours: 2, label: "⏱️ In 2 Hours" },
              { hours: 6, label: "☀️ In 6 Hours" },
              { hours: 24, label: "🌙 In 24 Hours" },
              { hours: null, label: "♾️ Remove Timer" },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                disabled={isUpdating}
                onClick={() => handleApplyPreset(preset.hours)}
                style={{
                  padding: "10px 14px",
                  borderRadius: "10px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-card)",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  color: preset.hours === null ? "var(--mosaic-color-text-secondary)" : "var(--mosaic-color-text-primary)",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.15s ease",
                }}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1-CLICK MEMORY CAPSULE EXPORT */}
        <div style={{ marginBottom: "24px" }}>
          <button
            type="button"
            onClick={handleDownloadCapsule}
            disabled={isExporting}
            style={{
              width: "100%",
              padding: "12px 16px",
              borderRadius: "12px",
              backgroundColor: "var(--mosaic-color-brand-subtle)",
              border: "1px solid var(--mosaic-color-border-strong)",
              color: "var(--mosaic-color-brand-strong)",
              fontSize: "0.8125rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: "8px",
            }}
          >
            <Download size={16} aria-hidden="true" />
            <span>{isExporting ? "Compiling Capsule..." : "Download Standalone HTML Memory Capsule"}</span>
          </button>
          <span style={{ display: "block", textAlign: "center", fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)", marginTop: "6px" }}>
            Packages all chat, media references, and decisions into a single offline-viewable .html file
          </span>
        </div>

        {/* IMMEDIATE SELF-DESTRUCT DANGER ZONE */}
        <div
          style={{
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
            paddingTop: "18px",
          }}
        >
          {!isConfirmingSelfDestruct ? (
            <button
              type="button"
              onClick={() => setIsConfirmingSelfDestruct(true)}
              style={{
                width: "100%",
                padding: "10px 16px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                border: "1px solid var(--mosaic-color-status-danger)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.8125rem",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
              }}
            >
              <Flame size={16} aria-hidden="true" />
              <span>Self-Destruct &amp; Purge Space Now</span>
            </button>
          ) : (
            <div style={{ textAlign: "center" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "6px", color: "var(--mosaic-color-status-danger)", fontSize: "0.8125rem", fontWeight: 700, marginBottom: "8px" }}>
                <AlertTriangle size={16} aria-hidden="true" />
                <span>Are you sure? This immediately purges all database records.</span>
              </div>
              <div style={{ display: "flex", gap: "8px", justifyContent: "center" }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsConfirmingSelfDestruct(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={isDestroying}
                  onClick={handleSelfDestructNow}
                >
                  <Flame size={14} aria-hidden="true" />
                  <span>{isDestroying ? "Purging Space..." : "Yes, Destroy Space"}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
