"use client";

import React, { useState } from "react";
import { Gift, X, Sparkles, DollarSign, Calendar, FileText, AlertCircle } from "lucide-react";
import { Button } from "./Button";
import { api } from "../lib/api";

interface CreateSecretSantaModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  onCreated: () => void;
}

const TEMPLATE_PRESETS = [
  {
    title: "🎄 Holiday Squad Gift Exchange",
    budget: "$25 limit",
    date: "Dec 24, 2026",
    rules: "Keep gifts thoughtful, fun, or handmade!",
  },
  {
    title: "☕ Mystery Coffee & Snack Pairing",
    budget: "$10 limit",
    date: "Friday 3:00 PM",
    rules: "Bring your match their favorite drink or bakery treat!",
  },
  {
    title: "🎁 Secret Santa Desk Mystery",
    budget: "$15 limit",
    date: "Next Wednesday",
    rules: "Desk gadgets, funny mugs, or cozy stationery.",
  },
  {
    title: "🍕 Lunch Roulette & Mystery Treat",
    budget: "$20 limit",
    date: "This Friday 1:00 PM",
    rules: "Order lunch or bring a sweet dessert for your assigned partner.",
  },
];

export function CreateSecretSantaModal({
  isOpen,
  onClose,
  spaceId,
  onCreated,
}: CreateSecretSantaModalProps) {
  const [title, setTitle] = useState("🎄 Holiday Squad Gift Exchange");
  const [budgetLimit, setBudgetLimit] = useState("$25 limit");
  const [exchangeDate, setExchangeDate] = useState("Dec 24, 2026");
  const [rulesNote, setRulesNote] = useState("Handmade or thoughtful gifts only!");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleApplyPreset = (preset: typeof TEMPLATE_PRESETS[0]) => {
    setTitle(preset.title);
    setBudgetLimit(preset.budget);
    setExchangeDate(preset.date);
    setRulesNote(preset.rules);
    setError(null);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!title.trim()) return;
    setError(null);

    try {
      setIsSubmitting(true);
      await api.createSecretSanta(spaceId, {
        title: title.trim(),
        budget_limit: budgetLimit.trim() || undefined,
        exchange_date: exchangeDate.trim() || undefined,
        rules_note: rulesNote.trim() || undefined,
      });
      onCreated();
      onClose();
    } catch (err: any) {
      console.error("CreateSecretSanta error:", err);
      setError(err?.message || "Failed to create Secret Santa exchange.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="secret-santa-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "480px",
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
                background: "var(--mosaic-color-status-danger-subtle)",
                border: "1px solid var(--mosaic-color-border-strong)",
                color: "var(--mosaic-color-status-danger)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Gift size={22} aria-hidden="true" />
            </div>
            <div>
              <h3
                id="secret-santa-modal-title"
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                  margin: 0,
                }}
              >
                Secret Santa &amp; Mystery Pairing
              </h3>
              <span
                style={{
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Zero-install gift exchange with scratch-to-reveal matches
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Secret Santa dialog"
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* QUICK TEMPLATES */}
        <div style={{ marginBottom: "16px" }}>
          <label
            style={{
              display: "block",
              fontSize: "0.6875rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--mosaic-color-text-secondary)",
              marginBottom: "6px",
            }}
          >
            Quick Templates
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
            {TEMPLATE_PRESETS.map((p) => (
              <button
                key={p.title}
                type="button"
                onClick={() => handleApplyPreset(p)}
                style={{
                  padding: "7px 9px",
                  borderRadius: "8px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-card)",
                  fontSize: "0.6875rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-primary)",
                  cursor: "pointer",
                  textAlign: "left",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {p.title}
              </button>
            ))}
          </div>
        </div>

        {/* ERROR BANNER */}
        {error && (
          <div
            role="alert"
            style={{
              padding: "10px 14px",
              backgroundColor: "var(--mosaic-color-status-danger-subtle)",
              border: "1px solid var(--mosaic-color-status-danger)",
              borderRadius: "10px",
              color: "var(--mosaic-color-status-danger)",
              fontSize: "0.8125rem",
              marginBottom: "14px",
              display: "flex",
              alignItems: "center",
              gap: "8px",
            }}
          >
            <AlertCircle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* FORM */}
        <form onSubmit={handleSubmit}>
          {/* TITLE */}
          <div style={{ marginBottom: "12px" }}>
            <label
              htmlFor="santa-title-input"
              style={{
                display: "block",
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
                marginBottom: "4px",
              }}
            >
              Exchange Title *
            </label>
            <input
              id="santa-title-input"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. 🎄 Holiday Squad Gift Exchange"
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid var(--mosaic-color-border-card)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.875rem",
                fontWeight: 600,
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* BUDGET & DATE ROW */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "12px" }}>
            <div>
              <label
                htmlFor="santa-budget-input"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-primary)",
                  marginBottom: "4px",
                }}
              >
                <DollarSign size={13} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
                <span>Suggested Budget</span>
              </label>
              <input
                id="santa-budget-input"
                type="text"
                value={budgetLimit}
                onChange={(e) => setBudgetLimit(e.target.value)}
                placeholder="e.g. $20 - $25"
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-card)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  boxSizing: "border-box",
                }}
              />
            </div>

            <div>
              <label
                htmlFor="santa-date-input"
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-primary)",
                  marginBottom: "4px",
                }}
              >
                <Calendar size={13} style={{ color: "var(--mosaic-color-status-info)" }} aria-hidden="true" />
                <span>Exchange Date</span>
              </label>
              <input
                id="santa-date-input"
                type="text"
                value={exchangeDate}
                onChange={(e) => setExchangeDate(e.target.value)}
                placeholder="e.g. Dec 24, 2026"
                style={{
                  width: "100%",
                  padding: "8px 12px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-card)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  boxSizing: "border-box",
                }}
              />
            </div>
          </div>

          {/* RULES / INSTRUCTIONS */}
          <div style={{ marginBottom: "20px" }}>
            <label
              htmlFor="santa-rules-input"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
                marginBottom: "4px",
              }}
            >
              <FileText size={13} style={{ color: "var(--mosaic-color-brand-secondary)" }} aria-hidden="true" />
              <span>Guidelines / Notes</span>
            </label>
            <textarea
              id="santa-rules-input"
              rows={2}
              value={rulesNote}
              onChange={(e) => setRulesNote(e.target.value)}
              placeholder="e.g. Secret Santa rules, wrapping guidelines, or meetup details"
              style={{
                width: "100%",
                padding: "8px 12px",
                borderRadius: "8px",
                border: "1px solid var(--mosaic-color-border-card)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.8125rem",
                resize: "none",
                boxSizing: "border-box",
              }}
            />
          </div>

          {/* ACTIONS */}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px" }}>
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSubmitting || !title.trim()}
            >
              <Gift size={14} aria-hidden="true" />
              <span>{isSubmitting ? "Launching..." : "Launch Secret Santa"}</span>
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
