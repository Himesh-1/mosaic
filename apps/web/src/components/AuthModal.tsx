"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  User as UserIcon,
  Lock,
  Mail,
  Smartphone,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { Button } from "./Button";
import { MosaicLogo } from "./MosaicLogo";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabMode = "login" | "register" | "guest";

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  const { login, register, guestLogin } = useAuth();
  const [tab, setTab] = useState<TabMode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [deviceLabel, setDeviceLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setTab("login");
      setError(null);
      setPassword("");
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      if (tab === "login") {
        await login({
          email,
          password,
          device_label: deviceLabel || undefined,
        });
      } else if (tab === "register") {
        if (password.length < 8) {
          setError("Password must be at least 8 characters long.");
          setIsSubmitting(false);
          return;
        }
        await register({
          email,
          password,
          display_name: displayName,
          device_label: deviceLabel || undefined,
        });
      } else if (tab === "guest") {
        await guestLogin({
          display_name: displayName,
          device_label: deviceLabel || undefined,
        });
      }
      onClose();
    } catch (err: any) {
      setError(err.message || "An error occurred during authentication.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="modal-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-container"
        style={{
          width: "100%",
          maxWidth: "440px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-xl)",
          boxShadow: "var(--mosaic-shadow-xl)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          overflow: "hidden",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "var(--mosaic-space-5) var(--mosaic-space-6)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <MosaicLogo size={28} />
            <h2
              id="auth-modal-title"
              style={{
                fontSize: "1.125rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
                margin: 0,
              }}
            >
              {tab === "login"
                ? "Welcome back"
                : tab === "register"
                  ? "Create an account"
                  : "Join as Guest"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="modal-close-button"
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Selector */}
        <div
          style={{
            display: "flex",
            padding: "6px",
            gap: "4px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
          }}
        >
          {(["login", "register", "guest"] as TabMode[]).map((t) => {
            const active = tab === t;
            return (
              <button
                type="button"
                key={t}
                onClick={() => {
                  setTab(t);
                  setError(null);
                }}
                style={{
                  flex: 1,
                  padding: "9px 8px",
                  borderRadius: "var(--mosaic-radius-sm)",
                  fontSize: "0.875rem",
                  fontWeight: active ? 700 : 500,
                  color: active
                    ? "var(--mosaic-color-text-primary)"
                    : "var(--mosaic-color-text-secondary)",
                  backgroundColor: active
                    ? "var(--mosaic-color-surface-base)"
                    : "transparent",
                  boxShadow: active ? "var(--mosaic-shadow-sm)" : "none",
                  transition: "all 0.15s ease",
                }}
              >
                {t === "login"
                  ? "Sign in"
                  : t === "register"
                    ? "Register"
                    : "Guest"}
              </button>
            );
          })}
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          style={{ padding: "var(--mosaic-space-6)" }}
        >
          {error && (
            <div
              role="alert"
              style={{
                marginBottom: "var(--mosaic-space-4)",
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-sm)",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.875rem",
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          {/* Display Name (for Register & Guest) */}
          {tab !== "login" && (
            <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
              <label
                htmlFor="auth-display-name"
                style={{
                  display: "block",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  marginBottom: "6px",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Display Name
              </label>
              <div style={{ position: "relative" }}>
                <UserIcon
                  size={18}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--mosaic-color-text-muted)",
                    pointerEvents: "none",
                  }}
                />
                <input
                  id="auth-display-name"
                  name="display_name"
                  type="text"
                  required
                  placeholder="e.g. Asha Kumar"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mosaic-field"
                  style={{ paddingLeft: "38px" }}
                />
              </div>
            </div>
          )}

          {/* Email & Password (for Login & Register) */}
          {tab !== "guest" && (
            <>
              <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
                <label
                  htmlFor="auth-email"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  Email Address
                </label>
                <div style={{ position: "relative" }}>
                  <Mail
                    size={18}
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--mosaic-color-text-muted)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="auth-email"
                    name="email"
                    type="email"
                    required
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mosaic-field"
                    style={{ paddingLeft: "38px" }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
                <label
                  htmlFor="auth-password"
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "6px",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  Password
                </label>
                <div style={{ position: "relative" }}>
                  <Lock
                    size={18}
                    style={{
                      position: "absolute",
                      left: "12px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "var(--mosaic-color-text-muted)",
                      pointerEvents: "none",
                    }}
                  />
                  <input
                    id="auth-password"
                    name="password"
                    type="password"
                    required
                    minLength={tab === "register" ? 8 : undefined}
                    placeholder={
                      tab === "register"
                        ? "At least 8 characters"
                        : "Your password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mosaic-field"
                    style={{ paddingLeft: "38px" }}
                  />
                </div>
              </div>
            </>
          )}

          {/* Optional Device Label */}
          <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
            <label
              htmlFor="auth-device-label"
              style={{
                display: "block",
                fontSize: "0.875rem",
                fontWeight: 600,
                marginBottom: "6px",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Device Label (Optional)
            </label>
            <div style={{ position: "relative" }}>
              <Smartphone
                size={18}
                style={{
                  position: "absolute",
                  left: "12px",
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "var(--mosaic-color-text-muted)",
                  pointerEvents: "none",
                }}
              />
              <input
                id="auth-device-label"
                name="device_label"
                type="text"
                placeholder="e.g. My Phone, Work Laptop"
                value={deviceLabel}
                onChange={(e) => setDeviceLabel(e.target.value)}
                className="mosaic-field"
                style={{ paddingLeft: "38px" }}
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            isLoading={isSubmitting}
            style={{ width: "100%" }}
          >
            {tab === "login"
              ? "Sign In"
              : tab === "register"
                ? "Create Account"
                : "Continue to Mosaic"}
          </Button>
        </form>
      </div>
    </div>
  );
};
