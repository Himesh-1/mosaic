"use client";

import React, { useState } from "react";
import { Flag, X, Check, AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { api } from "../lib/api";
import { CreateReportRequest } from "@mosaic/contracts";

interface ReportModalProps {
  targetType: "post" | "comment" | "user" | "space";
  targetId: string;
  targetName?: string;
  onClose: () => void;
  onReportSubmitted?: () => void;
}

const REPORT_REASONS: { id: CreateReportRequest["reason"]; label: string; description: string }[] = [
  {
    id: "spam",
    label: "Spam or Bot Activity",
    description: "Repeated content, promotional links, or automated behavior",
  },
  {
    id: "harassment",
    label: "Harassment or Bullying",
    description: "Targeted attacks, threats, or abusive language",
  },
  {
    id: "inappropriate",
    label: "Inappropriate or Offensive",
    description: "Graphic content, adult material, or severe violations",
  },
  {
    id: "misleading",
    label: "Misleading or Scam",
    description: "Impersonation, phishing, false claims, or deception",
  },
  {
    id: "other",
    label: "Other Issue",
    description: "Something else that violates community guidelines",
  },
];

export const ReportModal: React.FC<ReportModalProps> = ({
  targetType,
  targetId,
  targetName,
  onClose,
  onReportSubmitted,
}) => {
  const [selectedReason, setSelectedReason] = useState<CreateReportRequest["reason"]>("spam");
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      await api.createReport({
        target_type: targetType,
        target_id: targetId,
        reason: selectedReason,
        notes: notes.trim() || undefined,
      });

      setIsSuccess(true);
      if (onReportSubmitted) {
        onReportSubmitted();
      }
      setTimeout(() => {
        onClose();
      }, 1500);
    } catch (err: any) {
      setError(err.message || "Failed to submit report. Please try again.");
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
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.6)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1100,
        padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "var(--mosaic-color-surface)",
          borderRadius: "var(--mosaic-radius-lg)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          width: "100%",
          maxWidth: "480px",
          boxShadow: "var(--mosaic-shadow-lg)",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "1.0625rem" }}>
            <Flag size={18} color="var(--mosaic-color-danger)" />
            Report {targetType.charAt(0).toUpperCase() + targetType.slice(1)}
          </div>
          <button
            onClick={onClose}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "var(--mosaic-color-text-secondary)",
              padding: "4px",
            }}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {isSuccess ? (
          <div style={{ padding: "36px 24px", textAlign: "center" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                background: "rgba(34, 197, 94, 0.15)",
                color: "#22c55e",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                marginBottom: "16px",
              }}
            >
              <Check size={28} />
            </div>
            <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 8px" }}>Report Submitted</h3>
            <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
              Thank you for keeping our community safe. Our moderation team will review this shortly.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} style={{ padding: "20px" }}>
            {targetName && (
              <p style={{ margin: "0 0 16px", fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
                Reporting: <strong style={{ color: "var(--mosaic-color-text-primary)" }}>{targetName}</strong>
              </p>
            )}

            {error && (
              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  background: "rgba(239, 68, 68, 0.1)",
                  color: "var(--mosaic-color-danger)",
                  fontSize: "0.875rem",
                  marginBottom: "16px",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                }}
              >
                <AlertTriangle size={16} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ marginBottom: "16px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  marginBottom: "8px",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Why are you reporting this?
              </label>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {REPORT_REASONS.map((r) => (
                  <label
                    key={r.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      padding: "10px 12px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: "1px solid",
                      borderColor:
                        selectedReason === r.id
                          ? "var(--mosaic-color-brand-primary)"
                          : "var(--mosaic-color-border-subtle)",
                      background:
                        selectedReason === r.id
                          ? "var(--mosaic-color-brand-subtle)"
                          : "transparent",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="radio"
                      name="report_reason"
                      value={r.id}
                      checked={selectedReason === r.id}
                      onChange={() => setSelectedReason(r.id)}
                      style={{ marginTop: "3px" }}
                    />
                    <div>
                      <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
                        {r.label}
                      </div>
                      <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                        {r.description}
                      </div>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            <div style={{ marginBottom: "20px" }}>
              <label
                htmlFor="report_notes"
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  marginBottom: "6px",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Additional Details (Optional)
              </label>
              <textarea
                id="report_notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Provide any additional context for the moderators..."
                rows={3}
                style={{
                  width: "100%",
                  boxSizing: "border-box",
                  padding: "10px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  background: "var(--mosaic-color-surface-sunken)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  resize: "vertical",
                }}
              />
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}>
              <Button type="button" variant="secondary" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" isLoading={isSubmitting}>
                Submit Report
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
