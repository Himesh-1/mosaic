"use client";

import React, { useState, useEffect } from "react";
import { X, Check, AlertCircle, Sparkles, Loader2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { Button } from "./Button";

interface ClaimUsernameModalProps {
  isOpen: boolean;
  onClose: () => void;
  onClaimed?: (username: string) => void;
}

export const ClaimUsernameModal: React.FC<ClaimUsernameModalProps> = ({
  isOpen,
  onClose,
  onClaimed,
}) => {
  const { user, updateProfile } = useAuth();
  const [handle, setHandle] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [status, setStatus] = useState<{
    valid: boolean;
    available: boolean;
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user?.username) {
      setHandle(user.username);
    }
  }, [user]);

  useEffect(() => {
    if (!isOpen) {
      setStatus(null);
      setError(null);
      return;
    }
  }, [isOpen]);

  // Debounced live check
  useEffect(() => {
    const clean = handle.trim().toLowerCase().replace(/^@/, "");
    if (!clean || clean.length < 3) {
      setStatus(null);
      return;
    }

    const timer = setTimeout(async () => {
      setIsChecking(true);
      setError(null);
      try {
        const res = await api.checkUsername(clean);
        setStatus(res);
      } catch (err: any) {
        setStatus({
          valid: false,
          available: false,
          message: err.message || "Failed to check username.",
        });
      } finally {
        setIsChecking(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [handle]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = handle.trim().toLowerCase().replace(/^@/, "");
    if (!status?.available || !status?.valid) return;

    setIsSubmitting(true);
    setError(null);
    try {
      await updateProfile({ username: clean });
      onClaimed?.(clean);
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to claim handle.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal, 1000)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(0, 0, 0, 0.65)",
        backdropFilter: "blur(6px)",
        padding: "16px",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "460px",
          background: "var(--mosaic-color-surface)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-xl)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          padding: "24px",
          position: "relative",
        }}
      >
        <button
          onClick={onClose}
          aria-label="Close modal"
          style={{
            position: "absolute",
            top: "16px",
            right: "16px",
            background: "transparent",
            border: "none",
            color: "var(--mosaic-color-text-secondary)",
            cursor: "pointer",
            padding: "4px",
            borderRadius: "var(--mosaic-radius-sm)",
          }}
        >
          <X size={20} />
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "12px" }}>
          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "50%",
              background: "var(--mosaic-color-brand-subtle)",
              color: "var(--mosaic-color-brand-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Sparkles size={20} />
          </div>
          <div>
            <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: 0 }}>
              Claim your @handle
            </h2>
            <p style={{ margin: "2px 0 0", color: "var(--mosaic-color-text-secondary)", fontSize: "0.8125rem" }}>
              Your unique identity across Mosaic spaces and events.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: "20px" }}>
          <label
            htmlFor="username-input"
            style={{
              display: "block",
              fontSize: "0.875rem",
              fontWeight: 600,
              color: "var(--mosaic-color-text-primary)",
              marginBottom: "8px",
            }}
          >
            Choose your username
          </label>

          <div style={{ position: "relative" }}>
            <span
              style={{
                position: "absolute",
                left: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--mosaic-color-text-muted)",
                fontWeight: 600,
                fontSize: "1rem",
              }}
            >
              @
            </span>
            <input
              id="username-input"
              type="text"
              autoFocus
              value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
              placeholder="yourname"
              maxLength={30}
              style={{
                width: "100%",
                padding: "10px 40px 10px 32px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface-sunken)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "1rem",
                outline: "none",
                transition: "border-color 0.15s ease",
              }}
            />
            <div
              style={{
                position: "absolute",
                right: "12px",
                top: "50%",
                transform: "translateY(-50%)",
                display: "flex",
                alignItems: "center",
              }}
            >
              {isChecking && <Loader2 size={18} className="animate-spin text-muted" />}
              {!isChecking && status && (
                status.available && status.valid ? (
                  <Check size={18} color="var(--mosaic-color-status-success)" />
                ) : (
                  <AlertCircle size={18} color="var(--mosaic-color-status-error)" />
                )
              )}
            </div>
          </div>

          {status && (
            <p
              style={{
                fontSize: "0.8125rem",
                marginTop: "6px",
                marginBottom: 0,
                color: status.available && status.valid
                  ? "var(--mosaic-color-status-success)"
                  : "var(--mosaic-color-status-error)",
              }}
            >
              {status.message}
            </p>
          )}

          <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", marginTop: "8px", marginBottom: "20px" }}>
            Must be 3–30 lowercase letters, numbers, or underscores.
          </p>

          {error && (
            <div
              style={{
                padding: "10px",
                borderRadius: "var(--mosaic-radius-sm)",
                background: "rgba(239, 68, 68, 0.1)",
                color: "var(--mosaic-color-status-error)",
                fontSize: "0.8125rem",
                marginBottom: "16px",
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
            <Button variant="ghost" type="button" onClick={onClose} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              disabled={!status?.available || !status?.valid || isSubmitting}
              isLoading={isSubmitting}
            >
              Claim @{handle.trim().toLowerCase().replace(/^@/, "") || "handle"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
