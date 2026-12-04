"use client";

import React, { useState, useEffect } from "react";
import {
  Ghost,
  Shuffle,
  Shield,
  EyeOff,
  Check,
  X,
  Sparkles,
  AlertCircle,
} from "lucide-react";
import { Button } from "./Button";

interface GhostModeModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  currentGhostAlias?: string | null;
  onSaveGhostAlias: (alias: string | null) => void;
}

const BURNER_PRESETS = [
  "⚡ Electric Falcon",
  "🌌 Neon Lynx",
  "🦊 Cyber Fox",
  "🚀 Quantum Otter",
  "🔥 Solar Phoenix",
  "🍀 Mystic Panda",
  "🌊 Tidal Panther",
  "🪐 Cosmic Wolf",
  "💎 Crystal Hawk",
  "⚡ Turbo Badger",
  "🛸 Orbit Raven",
  "✨ Astral Viper",
  "🎯 Hyper Cheetah",
  "🌟 Nova Dolphin",
];

export function GhostModeModal({
  isOpen,
  onClose,
  spaceId,
  currentGhostAlias,
  onSaveGhostAlias,
}: GhostModeModalProps) {
  const [alias, setAlias] = useState<string>("");
  const [isEnabled, setIsEnabled] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      if (currentGhostAlias) {
        setAlias(currentGhostAlias);
        setIsEnabled(true);
      } else {
        const randomPreset =
          BURNER_PRESETS[Math.floor(Math.random() * BURNER_PRESETS.length)];
        setAlias(randomPreset);
        setIsEnabled(false);
      }
    }
  }, [isOpen, currentGhostAlias]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleShuffle = () => {
    const nextList = BURNER_PRESETS.filter((p) => p !== alias);
    const chosen = nextList[Math.floor(Math.random() * nextList.length)];
    setAlias(chosen);
  };

  const handleSave = () => {
    if (isEnabled && alias.trim()) {
      onSaveGhostAlias(alias.trim());
    } else {
      onSaveGhostAlias(null);
    }
    onClose();
  };

  const handleDisableGhost = () => {
    onSaveGhostAlias(null);
    onClose();
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ghost-mode-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "460px",
          padding: "26px",
        }}
      >
        {/* HEADER */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            marginBottom: "16px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "42px",
                height: "42px",
                borderRadius: "12px",
                background: "var(--mosaic-color-brand-lavender-subtle)",
                border: "1px solid var(--mosaic-color-border-strong)",
                color: "var(--mosaic-color-brand-secondary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Ghost size={22} aria-hidden="true" />
            </div>
            <div>
              <h3
                id="ghost-mode-modal-title"
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                  margin: 0,
                }}
              >
                Ghost / Burner Mode
              </h3>
              <span
                style={{
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Ephemeral pseudonym &amp; zero-trace privacy
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Ghost Mode dialog"
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* STATUS BANNER */}
        <div
          style={{
            backgroundColor: isEnabled
              ? "var(--mosaic-color-brand-lavender-subtle)"
              : "var(--mosaic-color-surface-subtle)",
            border: isEnabled
              ? "1px solid var(--mosaic-color-brand-secondary)"
              : "1px solid var(--mosaic-color-border-card)",
            borderRadius: "14px",
            padding: "12px 14px",
            marginBottom: "18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <EyeOff
              size={18}
              style={{ color: isEnabled ? "var(--mosaic-color-brand-secondary)" : "var(--mosaic-color-text-muted)" }}
              aria-hidden="true"
            />
            <div>
              <div
                style={{
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  color: isEnabled
                    ? "var(--mosaic-color-brand-strong)"
                    : "var(--mosaic-color-text-primary)",
                }}
              >
                {isEnabled ? "Ghost Mode Active" : "Ghost Mode Off"}
              </div>
              <div
                style={{
                  fontSize: "0.6875rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                {isEnabled
                  ? "Masking your name in this Space"
                  : "Currently posting under your profile name"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsEnabled(!isEnabled)}
            style={{
              padding: "6px 12px",
              borderRadius: "8px",
              backgroundColor: isEnabled
                ? "var(--mosaic-color-brand-secondary)"
                : "var(--mosaic-color-surface-base)",
              border: isEnabled
                ? "1px solid var(--mosaic-color-brand-secondary)"
                : "1px solid var(--mosaic-color-border-strong)",
              color: isEnabled ? "#ffffff" : "var(--mosaic-color-text-secondary)",
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            {isEnabled ? "Enabled" : "Enable"}
          </button>
        </div>

        {/* BURNER PSEUDONYM FIELD */}
        <div style={{ marginBottom: "16px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px",
            }}
          >
            <label
              htmlFor="ghost-alias-input"
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Burner Pseudonym
            </label>
            <button
              type="button"
              onClick={handleShuffle}
              style={{
                background: "none",
                border: "none",
                color: "var(--mosaic-color-brand-secondary)",
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Shuffle size={12} aria-hidden="true" />
              <span>Shuffle</span>
            </button>
          </div>

          <div style={{ position: "relative" }}>
            <input
              id="ghost-alias-input"
              type="text"
              value={alias}
              onChange={(e) => setAlias(e.target.value)}
              placeholder="e.g. ⚡ Electric Falcon"
              maxLength={32}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "10px",
                border: "1px solid var(--mosaic-color-border-card)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.9375rem",
                fontWeight: 700,
                boxSizing: "border-box",
              }}
            />
          </div>
        </div>

        {/* QUICK PRESET CHIPS */}
        <div style={{ marginBottom: "20px" }}>
          <span
            style={{
              display: "block",
              fontSize: "0.6875rem",
              color: "var(--mosaic-color-text-muted)",
              marginBottom: "6px",
            }}
          >
            Or pick a quick alias:
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {BURNER_PRESETS.slice(0, 6).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setAlias(preset);
                  setIsEnabled(true);
                }}
                style={{
                  padding: "4px 8px",
                  borderRadius: "6px",
                  backgroundColor:
                    alias === preset
                      ? "var(--mosaic-color-brand-lavender-subtle)"
                      : "var(--mosaic-color-surface-subtle)",
                  border:
                    alias === preset
                      ? "1px solid var(--mosaic-color-brand-secondary)"
                      : "1px solid var(--mosaic-color-border-card)",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color:
                    alias === preset
                      ? "var(--mosaic-color-brand-strong)"
                      : "var(--mosaic-color-text-secondary)",
                  cursor: "pointer",
                }}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        {/* PRIVACY EXPLANATION */}
        <div
          style={{
            backgroundColor: "var(--mosaic-color-status-info-subtle)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            borderRadius: "10px",
            padding: "10px 12px",
            marginBottom: "20px",
            display: "flex",
            alignItems: "flex-start",
            gap: "8px",
          }}
        >
          <Shield size={16} style={{ color: "var(--mosaic-color-status-info)", flexShrink: 0, marginTop: "2px" }} aria-hidden="true" />
          <p
            style={{
              margin: 0,
              fontSize: "0.75rem",
              color: "var(--mosaic-color-text-secondary)",
              lineHeight: 1.4,
            }}
          >
            Ghost mode stores your pseudonym locally in your browser session.
            When you send messages or react, your real name and identity remain
            hidden from other squad members.
          </p>
        </div>

        {/* ACTION BUTTONS */}
        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", flexWrap: "wrap" }}>
          {currentGhostAlias && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleDisableGhost}
              style={{ color: "var(--mosaic-color-status-danger)" }}
            >
              Exit Ghost Mode
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="primary"
            size="sm"
            onClick={handleSave}
            disabled={isEnabled && !alias.trim()}
          >
            <Sparkles size={14} aria-hidden="true" />
            <span>{isEnabled ? "Activate Ghost Mode" : "Save Changes"}</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
