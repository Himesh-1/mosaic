"use client";

import React, { createContext, useContext, useState, useCallback, useRef, useEffect } from "react";
import { CheckCircle, AlertCircle, Info, AlertTriangle, X } from "lucide-react";

export type ToastType = "success" | "error" | "info" | "warning";

export interface ToastItem {
  id: string;
  type: ToastType;
  message: string;
  duration?: number;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, duration?: number) => void;
  toast: {
    success: (message: string, duration?: number) => void;
    error: (message: string, duration?: number) => void;
    info: (message: string, duration?: number) => void;
    warning: (message: string, duration?: number) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
  } | null>(null);

  const confirmCancelButtonRef = useRef<HTMLButtonElement | null>(null);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "info", duration = 4000) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, type, message, duration }]);

      if (duration > 0) {
        setTimeout(() => {
          removeToast(id);
        }, duration);
      }
    },
    [removeToast]
  );

  const toast = {
    success: useCallback((msg: string, dur?: number) => showToast(msg, "success", dur), [showToast]),
    error: useCallback((msg: string, dur?: number) => showToast(msg, "error", dur || 5000), [showToast]),
    info: useCallback((msg: string, dur?: number) => showToast(msg, "info", dur), [showToast]),
    warning: useCallback((msg: string, dur?: number) => showToast(msg, "warning", dur), [showToast]),
  };

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  // Keyboard navigation for confirm dialog
  useEffect(() => {
    if (!confirmState) return;

    // Auto-focus cancel button for safe keyboard navigation
    confirmCancelButtonRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        confirmState.resolve(false);
        setConfirmState(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [confirmState]);

  const handleConfirmDecision = (decision: boolean) => {
    if (confirmState) {
      confirmState.resolve(decision);
      setConfirmState(null);
    }
  };

  const getToastIcon = (type: ToastType) => {
    switch (type) {
      case "success":
        return <CheckCircle size={18} style={{ color: "var(--mosaic-color-status-success)", flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />;
      case "error":
        return <AlertCircle size={18} style={{ color: "var(--mosaic-color-status-danger)", flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />;
      case "warning":
        return <AlertTriangle size={18} style={{ color: "var(--mosaic-color-status-warning)", flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />;
      default:
        return <Info size={18} style={{ color: "var(--mosaic-color-status-info)", flexShrink: 0, marginTop: "1px" }} aria-hidden="true" />;
    }
  };

  const getToastAccentBorder = (type: ToastType) => {
    switch (type) {
      case "success":
        return "var(--mosaic-color-status-success)";
      case "error":
        return "var(--mosaic-color-status-danger)";
      case "warning":
        return "var(--mosaic-color-status-warning)";
      default:
        return "var(--mosaic-color-status-info)";
    }
  };

  return (
    <ToastContext.Provider value={{ showToast, toast, confirm }}>
      {children}

      {/* Floating Toast Notification Region */}
      <div
        role="region"
        aria-label="Notifications"
        style={{
          position: "fixed",
          top: "16px",
          right: "16px",
          zIndex: 9999,
          display: "flex",
          flexDirection: "column",
          gap: "8px",
          maxWidth: "420px",
          width: "calc(100vw - 32px)",
          pointerEvents: "none",
        }}
      >
        {toasts.map((item) => (
          <div
            key={item.id}
            role={item.type === "error" ? "alert" : "status"}
            aria-live={item.type === "error" ? "assertive" : "polite"}
            style={{
              pointerEvents: "auto",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
              padding: "12px 14px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-surface-base)",
              color: "var(--mosaic-color-text-primary)",
              border: "1px solid var(--mosaic-color-border-strong)",
              borderLeft: `3px solid ${getToastAccentBorder(item.type)}`,
              boxShadow: "var(--mosaic-shadow-lg)",
              fontSize: "0.875rem",
              lineHeight: 1.4,
              animation: "toastSlideIn 0.2s cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {getToastIcon(item.type)}
            <div style={{ flex: 1, wordBreak: "break-word" }}>{item.message}</div>
            <button
              type="button"
              onClick={() => removeToast(item.id)}
              aria-label="Close notification"
              style={{
                background: "transparent",
                border: "none",
                color: "var(--mosaic-color-text-secondary, #94a3b8)",
                cursor: "pointer",
                padding: "2px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                borderRadius: "4px",
              }}
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>

      {/* Accessible Confirmation Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            backgroundColor: "rgba(0, 0, 0, 0.65)",
            backdropFilter: "blur(4px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div
            style={{
              width: "100%",
              maxWidth: "440px",
              backgroundColor: "var(--mosaic-color-surface-base)",
              borderRadius: "var(--mosaic-radius-card)",
              border: "1px solid var(--mosaic-color-border-strong)",
              boxShadow: "var(--mosaic-shadow-xl)",
              padding: "24px",
              color: "var(--mosaic-color-text-primary)",
              animation: "fadeIn 0.15s ease-out",
            }}
          >
            <div style={{ display: "flex", alignItems: "flex-start", gap: "12px", marginBottom: "16px" }}>
              {confirmState.options.danger ? (
                <div
                  style={{
                    padding: "8px",
                    borderRadius: "50%",
                    backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                    color: "var(--mosaic-color-status-danger)",
                    flexShrink: 0,
                  }}
                >
                  <AlertTriangle size={22} />
                </div>
              ) : (
                <div
                  style={{
                    padding: "8px",
                    borderRadius: "50%",
                    backgroundColor: "var(--mosaic-color-brand-subtle)",
                    color: "var(--mosaic-color-brand-primary)",
                    flexShrink: 0,
                  }}
                >
                  <Info size={22} />
                </div>
              )}
              <div>
                <h3
                  id="confirm-dialog-title"
                  style={{
                    margin: 0,
                    fontSize: "1.125rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  {confirmState.options.title}
                </h3>
                <p
                  id="confirm-dialog-desc"
                  style={{
                    margin: "6px 0 0",
                    fontSize: "0.875rem",
                    color: "var(--mosaic-color-text-secondary)",
                    lineHeight: 1.5,
                  }}
                >
                  {confirmState.options.message}
                </p>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "10px",
                marginTop: "20px",
              }}
            >
              <button
                ref={confirmCancelButtonRef}
                type="button"
                onClick={() => handleConfirmDecision(false)}
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  cursor: "pointer",
                }}
              >
                {confirmState.options.cancelLabel || "Cancel"}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmDecision(true)}
                style={{
                  padding: "9px 18px",
                  borderRadius: "8px",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  backgroundColor: confirmState.options.danger
                    ? "var(--mosaic-color-action-danger)"
                    : "var(--mosaic-color-brand-primary)",
                  color: "#ffffff",
                  border: "none",
                  cursor: "pointer",
                  boxShadow: confirmState.options.danger
                    ? "0 4px 12px rgba(220, 38, 38, 0.25)"
                    : "0 4px 12px var(--mosaic-color-brand-focus)",
                }}
              >
                {confirmState.options.confirmLabel || (confirmState.options.danger ? "Confirm" : "OK")}
              </button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
}
