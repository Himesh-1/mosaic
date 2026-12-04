"use client";

import React, { useState, useEffect } from "react";
import { X, Send, Sparkles, User, Mail, Linkedin, Github, FileText, CheckCircle2 } from "lucide-react";
import { DropContactRequest, SponsorBoothContent } from "@mosaic/contracts";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";

interface DropContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  boothId: string;
  boothName: string;
  boothContent: SponsorBoothContent;
  currentUserName?: string;
  currentUserEmail?: string | null;
  onSubmit: (boothId: string, payload: DropContactRequest) => Promise<void>;
  isLoading: boolean;
  hasAlreadyDropped?: boolean;
}

export function DropContactModal({
  isOpen,
  onClose,
  boothId,
  boothName,
  boothContent,
  currentUserName = "",
  currentUserEmail = "",
  onSubmit,
  isLoading,
  hasAlreadyDropped = false,
}: DropContactModalProps) {
  const [displayName, setDisplayName] = useState<string>(currentUserName || "");
  const [email, setEmail] = useState<string>(currentUserEmail || "");
  const [linkedinUrl, setLinkedinUrl] = useState("");
  const [githubUrl, setGithubUrl] = useState("");
  const [note, setNote] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDisplayName(currentUserName || "Attendee");
      setEmail(currentUserEmail || "");
      setIsSuccess(false);
      setError(null);
    }
  }, [isOpen, currentUserName, currentUserEmail]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      setError("Please provide a valid email address.");
      return;
    }

    try {
      setError(null);
      await onSubmit(boothId, {
        display_name: displayName.trim(),
        email: email.trim(),
        linkedin_url: linkedinUrl.trim() || undefined,
        github_url: githubUrl.trim() || undefined,
        note: note.trim() || undefined,
        client_mutation_id: `drop_contact_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      });
      triggerConfetti(60);
      setIsSuccess(true);
      setTimeout(() => {
        onClose();
      }, 1800);
    } catch (err: any) {
      setError(err?.message || "Failed to share contact profile.");
    }
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      style={{ zIndex: 1000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="drop-contact-title"
        className="mosaic-modal-panel"
        style={{
          maxWidth: "480px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* HEADER */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "1.75rem" }}>{boothContent.logo_emoji || "🏢"}</span>
            <div>
              <h2
                id="drop-contact-title"
                style={{
                  margin: 0,
                  fontSize: "1.125rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                {hasAlreadyDropped ? "Update Contact Profile" : "Drop Contact & Resume"}
              </h2>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Connect directly with the <strong>{boothName}</strong> hiring &amp; developer relations team.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            aria-label="Close modal"
            className="mosaic-clear-icon-btn"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* CONTENT */}
        {isSuccess ? (
          <div
            style={{
              padding: "40px 24px",
              textAlign: "center",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div
              style={{
                width: "56px",
                height: "56px",
                borderRadius: "50%",
                backgroundColor: "var(--mosaic-color-status-success-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--mosaic-color-status-success)",
              }}
            >
              <CheckCircle2 size={32} aria-hidden="true" />
            </div>
            <h3 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
              Profile Shared!
            </h3>
            <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", maxWidth: "340px" }}>
              The <strong>{boothName}</strong> team has received your contact info and career notes.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            style={{
              padding: "20px 24px",
              display: "flex",
              flexDirection: "column",
              gap: "16px",
            }}
          >
            {error && (
              <div
                role="alert"
                style={{
                  backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                  color: "var(--mosaic-color-status-danger)",
                  border: "1px solid var(--mosaic-color-status-danger)",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  fontSize: "0.8125rem",
                }}
              >
                {error}
              </div>
            )}

            <div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                <User size={13} aria-hidden="true" /> Full Name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  fontSize: "0.875rem",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                <Mail size={13} aria-hidden="true" /> Email Address *
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="you@domain.com"
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  fontSize: "0.875rem",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                }}
              />
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
              <div>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-secondary)",
                    marginBottom: "6px",
                  }}
                >
                  <Linkedin size={13} style={{ color: "var(--mosaic-color-status-info)" }} aria-hidden="true" /> LinkedIn (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://linkedin.com/in/..."
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-strong)",
                    fontSize: "0.8125rem",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-secondary)",
                    marginBottom: "6px",
                  }}
                >
                  <Github size={13} aria-hidden="true" /> GitHub (optional)
                </label>
                <input
                  type="url"
                  placeholder="https://github.com/..."
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-strong)",
                    fontSize: "0.8125rem",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                />
              </div>
            </div>

            <div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                <FileText size={13} aria-hidden="true" /> Note or Roles of Interest
              </label>
              <textarea
                placeholder="e.g. Backend / AI engineer looking for internship or full-time opportunities. Built demo on CloudNova."
                value={note}
                onChange={(e) => setNote(e.target.value)}
                rows={3}
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  fontSize: "0.8125rem",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  resize: "none",
                }}
              />
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: "10px",
                paddingTop: "8px",
                borderTop: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              <Button variant="secondary" onClick={onClose} disabled={isLoading}>
                Cancel
              </Button>
              <Button
                variant="primary"
                type="submit"
                isLoading={isLoading}
                style={{
                  background: "var(--mosaic-color-action-success)",
                  borderColor: "var(--mosaic-color-action-success)",
                  color: "#ffffff",
                  fontWeight: 700,
                }}
              >
                <Send size={15} style={{ marginRight: "6px" }} aria-hidden="true" />
                {hasAlreadyDropped ? "Update Profile" : "Drop Contact 1-Tap"}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
