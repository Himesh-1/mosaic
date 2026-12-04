"use client";

import React, { useState } from "react";
import { X, Settings, Check } from "lucide-react";
import { SpaceResponse } from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { api } from "../../../../lib/api";

interface SpaceSettingsModalProps {
  space: SpaceResponse;
  isOpen: boolean;
  onClose: () => void;
  onUpdated: (updatedSpace: SpaceResponse) => void;
}

const PRESET_COLORS = [
  "#246A5A", // Mosaic Forest
  "#1E40AF", // Deep Blue
  "#7C3AED", // Violet
  "#BE185D", // Berry
  "#B45309", // Amber
  "#0F766E", // Teal
  "#374151", // Slate
];

export function SpaceSettingsModal({
  space,
  isOpen,
  onClose,
  onUpdated,
}: SpaceSettingsModalProps) {
  const [title, setTitle] = useState(space.title);
  const [description, setDescription] = useState(space.description || "");
  const [coverColor, setCoverColor] = useState(space.cover_color || "#246A5A");
  const [customSlug, setCustomSlug] = useState(space.custom_slug || "");
  const [entryPin, setEntryPin] = useState(space.entry_pin || "");
  const [sponsors, setSponsors] = useState(space.sponsors || []);
  const [newSponsorName, setNewSponsorName] = useState("");
  const [newSponsorTier, setNewSponsorTier] = useState("partner");
  const [newSponsorUrl, setNewSponsorUrl] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleAddSponsor = () => {
    if (!newSponsorName.trim()) return;
    const newSp = {
      id: `sp-${Date.now()}`,
      name: newSponsorName.trim(),
      tier: newSponsorTier,
      website_url: newSponsorUrl.trim() || null,
      logo_url: null,
    };
    setSponsors([...sponsors, newSp]);
    setNewSponsorName("");
    setNewSponsorUrl("");
  };

  const handleRemoveSponsor = (id: string) => {
    setSponsors(sponsors.filter((s) => s.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMessage("Space title cannot be empty.");
      return;
    }

    try {
      setIsSaving(true);
      setErrorMessage(null);
      const res = await api.updateSpace(space.id, {
        title: title.trim(),
        description: description.trim() || null,
        cover_color: coverColor,
        custom_slug: customSlug.trim().toLowerCase() || null,
        entry_pin: entryPin.trim().toUpperCase() || null,
        sponsors: sponsors,
      });
      onUpdated(res);
      onClose();
    } catch (err: any) {
      setErrorMessage(err.message || "Failed to update Space settings.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-container" role="dialog" aria-modal="true">
        <div className="modal-header">
          <div className="flex items-center gap-2">
            <Settings size={20} className="text-primary" />
            <h2 className="modal-title">Space Settings</h2>
          </div>
          <button type="button" className="icon-close-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-settings-form">
          {errorMessage && (
            <div className="error-banner" role="alert">
              {errorMessage}
            </div>
          )}

          <div className="form-group">
            <label htmlFor="space-title-input" className="form-label">
              Space Title
            </label>
            <input
              id="space-title-input"
              type="text"
              className="form-input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="space-desc-input" className="form-label">
              Description (optional)
            </label>
            <textarea
              id="space-desc-input"
              className="form-textarea"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this Space for?"
              maxLength={500}
            />
          </div>

          <div className="form-group">
            <label className="form-label">Cover Theme Color</label>
            <div className="color-presets-row">
              {PRESET_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`color-preset-dot ${coverColor === c ? "selected" : ""}`}
                  style={{ backgroundColor: c }}
                  onClick={() => setCoverColor(c)}
                  aria-label={`Select color ${c}`}
                >
                  {coverColor === c && <Check size={14} color="#fff" />}
                </button>
              ))}
            </div>
          </div>

          {/* Event Vanity Slug & Entry PIN */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "12px",
              padding: "12px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <div>
              <label className="form-label" style={{ fontSize: "0.75rem", marginBottom: "4px" }}>
                Vanity Link (/e/...)
              </label>
              <input
                type="text"
                className="form-input"
                placeholder="hackfest26"
                value={customSlug}
                onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ""))}
                style={{ fontSize: "0.8125rem", padding: "6px 10px" }}
              />
            </div>
            <div>
              <label className="form-label" style={{ fontSize: "0.75rem", marginBottom: "4px" }}>
                6-Letter PIN Code
              </label>
              <input
                type="text"
                maxLength={8}
                className="form-input"
                placeholder="FEST26"
                value={entryPin}
                onChange={(e) => setEntryPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                style={{ fontSize: "0.8125rem", padding: "6px 10px", fontFamily: "var(--mosaic-font-mono)" }}
              />
            </div>
          </div>

          {/* Event Sponsors & Partners Management */}
          <div
            style={{
              padding: "14px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "10px" }}>
              <label className="form-label" style={{ margin: 0, fontSize: "0.8125rem" }}>
                Official Event Partners & Sponsors ({sponsors.length})
              </label>
            </div>

            {/* Existing Sponsors List */}
            {sponsors.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "8px", marginBottom: "12px" }}>
                {sponsors.map((sp) => (
                  <div
                    key={sp.id}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "4px 8px",
                      borderRadius: "6px",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      fontSize: "0.75rem",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>{sp.name}</span>
                    <span style={{ color: "var(--mosaic-color-text-muted)" }}>({sp.tier})</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveSponsor(sp.id)}
                      style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mosaic-color-status-danger)", padding: 0 }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add Sponsor Input Row */}
            <div style={{ display: "grid", gridTemplateColumns: "1.5fr 1fr 1fr auto", gap: "6px", alignItems: "center" }}>
              <input
                type="text"
                placeholder="Sponsor Name"
                className="form-input"
                value={newSponsorName}
                onChange={(e) => setNewSponsorName(e.target.value)}
                style={{ fontSize: "0.75rem", padding: "6px 8px" }}
              />
              <select
                value={newSponsorTier}
                onChange={(e) => setNewSponsorTier(e.target.value)}
                className="form-input"
                style={{ fontSize: "0.75rem", padding: "6px" }}
              >
                <option value="title">Title</option>
                <option value="gold">Gold</option>
                <option value="silver">Silver</option>
                <option value="partner">Partner</option>
              </select>
              <input
                type="text"
                placeholder="Website URL"
                className="form-input"
                value={newSponsorUrl}
                onChange={(e) => setNewSponsorUrl(e.target.value)}
                style={{ fontSize: "0.75rem", padding: "6px 8px" }}
              />
              <Button type="button" variant="secondary" size="sm" onClick={handleAddSponsor}>
                + Add
              </Button>
            </div>
          </div>

          <div className="modal-footer">
            <Button variant="secondary" type="button" onClick={onClose} disabled={isSaving}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSaving || !title.trim()}>
              {isSaving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
