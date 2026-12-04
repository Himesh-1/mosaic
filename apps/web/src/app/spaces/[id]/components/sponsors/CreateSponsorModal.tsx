"use client";

import React, { useState } from "react";
import { X, Sparkles, Plus, Trash2, Building2, Gift, MapPin, Globe } from "lucide-react";
import { CreateSponsorBoothRequest } from "@mosaic/contracts";
import { Button } from "../../../../../components/Button";

interface CreateSponsorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateSponsorBoothRequest) => Promise<void>;
  isLoading: boolean;
}

interface PerkDraft {
  title: string;
  code: string;
  link: string;
  description: string;
}

const PRESET_TEMPLATES = [
  {
    name: "CloudNova",
    tier: "title" as const,
    logo_emoji: "🚀",
    tagline: "Autonomous multi-agent cloud & GPU compute",
    description: "Scale stateful distributed AI agents with zero server management.",
    booth_location: "Grand Hall — Booth #01",
    website_url: "https://cloudnova.dev",
    perks: [
      {
        title: "$500 GPU Cluster Credits",
        code: "NOVA-HACK-500",
        link: "https://cloudnova.dev/signup?promo=NOVA-HACK-500",
        description: "Instant $500 credit on H100 GPU clusters for all event attendees.",
      },
      {
        title: "Developer Swag Kit & Hoodie",
        code: "SWAG-NOVA-26",
        link: "https://cloudnova.dev/swag-claim",
        description: "Pick up your embroidered hoodie and sticker pack at Booth #01.",
      },
    ],
  },
  {
    name: "Supabase",
    tier: "gold" as const,
    logo_emoji: "⚡",
    tagline: "Open source Postgres, Realtime & Edge Functions",
    description: "Build production apps with relational databases and instant WebSocket subscriptions.",
    booth_location: "Pavilion B — Booth #14",
    website_url: "https://supabase.com",
    perks: [
      {
        title: "3 Months Free Pro Tier",
        code: "SUPA-MOSAIC-3M",
        link: "https://supabase.com/pricing",
        description: "Includes custom domains, automated daily backups, and compute scaling.",
      },
      {
        title: "Architect 1-on-1 Office Hours",
        code: "ARCH-SESSION-26",
        link: "https://cal.com/supabase-events",
        description: "Get architecture guidance from Supabase core team engineers.",
      },
    ],
  },
  {
    name: "AgentForge AI",
    tier: "gold" as const,
    logo_emoji: "🤖",
    tagline: "Synthetic benchmark & production agent evaluations",
    description: "Test agent reliability, trace multi-step reasoning, and prevent hallucinations.",
    booth_location: "Grand Hall — Booth #08",
    website_url: "https://agentforge.ai",
    perks: [
      {
        title: "100,000 Free Inference Tokens",
        code: "FORGE-100K-AI",
        link: "https://agentforge.ai/events",
        description: "High-throughput token evaluation quota for your hackathon submission.",
      },
    ],
  },
  {
    name: "Nitro Craft Roastery",
    tier: "community" as const,
    logo_emoji: "☕",
    tagline: "Single-origin pour overs & nitro cold brew",
    description: "Fueling creators, builders, and nocturnal engineers around the clock.",
    booth_location: "Atrium Lounge — Booth #Cafe",
    website_url: "https://nitrocraft.co",
    perks: [
      {
        title: "1 Free Specialty Cold Brew or Latte",
        code: "FREE-NITRO-POUR",
        link: "",
        description: "Present this voucher barcode or promo code at the Atrium Lounge counter.",
      },
    ],
  },
];

export function CreateSponsorModal({
  isOpen,
  onClose,
  onSubmit,
  isLoading,
}: CreateSponsorModalProps) {
  const [name, setName] = useState("");
  const [tier, setTier] = useState<"title" | "gold" | "silver" | "community">("gold");
  const [logoEmoji, setLogoEmoji] = useState("🏢");
  const [tagline, setTagline] = useState("");
  const [description, setDescription] = useState("");
  const [boothLocation, setBoothLocation] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [perks, setPerks] = useState<PerkDraft[]>([
    { title: "20% Discount / Credit Voucher", code: "PERK-2026", link: "", description: "Exclusive for Space attendees" },
  ]);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleApplyPreset = (template: typeof PRESET_TEMPLATES[0]) => {
    setName(template.name);
    setTier(template.tier);
    setLogoEmoji(template.logo_emoji);
    setTagline(template.tagline);
    setDescription(template.description);
    setBoothLocation(template.booth_location);
    setWebsiteUrl(template.website_url);
    setPerks(
      template.perks.map((p) => ({
        title: p.title,
        code: p.code || "",
        link: p.link || "",
        description: p.description || "",
      }))
    );
  };

  const handleAddPerk = () => {
    setPerks([
      ...perks,
      { title: "", code: "", link: "", description: "" },
    ]);
  };

  const handleUpdatePerk = (index: number, field: keyof PerkDraft, value: string) => {
    const updated = [...perks];
    updated[index] = { ...updated[index], [field]: value };
    setPerks(updated);
  };

  const handleRemovePerk = (index: number) => {
    setPerks(perks.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Please provide a sponsor or partner name.");
      return;
    }
    if (!tagline.trim()) {
      setError("Please provide a short tagline for this booth.");
      return;
    }

    try {
      setError(null);
      await onSubmit({
        name: name.trim(),
        tier,
        logo_emoji: logoEmoji.trim() || "🏢",
        tagline: tagline.trim(),
        description: description.trim() || undefined,
        booth_location: boothLocation.trim() || undefined,
        website_url: websiteUrl.trim() || undefined,
        perks: perks
          .filter((p) => p.title.trim())
          .map((p) => ({
            title: p.title.trim(),
            code: p.code.trim() || undefined,
            link: p.link.trim() || undefined,
            description: p.description.trim() || undefined,
          })),
        client_mutation_id: `sponsor_booth_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to create sponsor booth.");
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
        aria-labelledby="create-sponsor-title"
        className="mosaic-modal-panel"
        style={{
          maxWidth: "640px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* MODAL HEADER */}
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
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                background: "var(--mosaic-gradient-brand)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                boxShadow: "var(--mosaic-shadow-glow)",
              }}
            >
              <Building2 size={20} aria-hidden="true" />
            </div>
            <div>
              <h2
                id="create-sponsor-title"
                style={{
                  margin: 0,
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  color: "var(--mosaic-color-text-primary)",
                  letterSpacing: "-0.01em",
                }}
              >
                Add Sponsor Partner Booth
              </h2>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Setup partner perks, swag vouchers, and direct attendee lead capture.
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

        {/* MODAL BODY */}
        <form
          onSubmit={handleSubmit}
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            overflowY: "auto",
            padding: "20px 24px",
            gap: "20px",
          }}
        >
          {error && (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                border: "1px solid var(--mosaic-color-status-danger)",
                padding: "10px 14px",
                borderRadius: "8px",
                fontSize: "0.875rem",
              }}
            >
              {error}
            </div>
          )}

          {/* 1-CLICK PRESET TEMPLATES */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: "0.75rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                color: "var(--mosaic-color-text-muted)",
                marginBottom: "8px",
              }}
            >
              ⚡ Quick Load Preset Template
            </label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: "8px",
              }}
            >
              {PRESET_TEMPLATES.map((tmpl) => (
                <button
                  key={tmpl.name}
                  type="button"
                  onClick={() => handleApplyPreset(tmpl)}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "10px",
                    border: "1px solid var(--mosaic-color-border-card)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                    textAlign: "left",
                    transition: "all 0.15s ease",
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = "var(--mosaic-color-brand-primary)";
                    e.currentTarget.style.backgroundColor = "var(--mosaic-color-brand-subtle)";
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = "var(--mosaic-color-border-card)";
                    e.currentTarget.style.backgroundColor = "var(--mosaic-color-surface-subtle)";
                  }}
                >
                  <span style={{ fontSize: "1.25rem" }}>{tmpl.logo_emoji}</span>
                  <div style={{ overflow: "hidden" }}>
                    <div
                      style={{
                        fontSize: "0.8125rem",
                        fontWeight: 700,
                        color: "var(--mosaic-color-text-primary)",
                        whiteSpace: "nowrap",
                        textOverflow: "ellipsis",
                        overflow: "hidden",
                      }}
                    >
                      {tmpl.name}
                    </div>
                    <div
                      style={{
                        fontSize: "0.6875rem",
                        color: "var(--mosaic-color-text-muted)",
                        textTransform: "capitalize",
                      }}
                    >
                      {tmpl.tier}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* SPONSOR NAME & TIER */}
          <div style={{ display: "grid", gridTemplateColumns: "70px 1fr 140px", gap: "12px" }}>
            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Icon
              </label>
              <input
                type="text"
                value={logoEmoji}
                onChange={(e) => setLogoEmoji(e.target.value)}
                maxLength={4}
                style={{
                  width: "100%",
                  textAlign: "center",
                  fontSize: "1.25rem",
                  padding: "8px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                }}
              />
            </div>

            <div>
              <label
                style={{
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Partner / Sponsor Name *
              </label>
              <input
                type="text"
                placeholder="e.g. CloudNova"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                style={{
                  width: "100%",
                  padding: "10px 12px",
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
                  display: "block",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Sponsorship Tier
              </label>
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as any)}
                style={{
                  width: "100%",
                  padding: "10px 8px",
                  borderRadius: "8px",
                  border: "1px solid var(--mosaic-color-border-strong)",
                  fontSize: "0.875rem",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-text-primary)",
                  fontWeight: 600,
                }}
              >
                <option value="title">👑 Title</option>
                <option value="gold">🥇 Gold</option>
                <option value="silver">🥈 Silver</option>
                <option value="community">🤝 Community</option>
              </select>
            </div>
          </div>

          {/* TAGLINE */}
          <div>
            <label
              style={{
                display: "block",
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-secondary)",
                marginBottom: "6px",
              }}
            >
              One-Line Tagline *
            </label>
            <input
              type="text"
              placeholder="e.g. Autonomous multi-agent cloud infrastructure"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              required
              style={{
                width: "100%",
                padding: "10px 12px",
                borderRadius: "8px",
                border: "1px solid var(--mosaic-color-border-strong)",
                fontSize: "0.875rem",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                color: "var(--mosaic-color-text-primary)",
              }}
            />
          </div>

          {/* BOOTH LOCATION & WEBSITE */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <label
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                <MapPin size={12} aria-hidden="true" /> Booth Floor Location
              </label>
              <input
                type="text"
                placeholder="e.g. Hall A — Booth #01"
                value={boothLocation}
                onChange={(e) => setBoothLocation(e.target.value)}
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
                  gap: "4px",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                <Globe size={12} aria-hidden="true" /> Official Website
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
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
          </div>

          {/* DIGITAL PERKS / SWAG BAG BUILDER */}
          <div
            style={{
              border: "1px solid var(--mosaic-color-border-card)",
              borderRadius: "12px",
              padding: "16px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "12px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Gift size={16} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
                <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                  Digital Swag &amp; Exclusive Perks ({perks.length})
                </span>
              </div>
              <button
                type="button"
                onClick={handleAddPerk}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--mosaic-color-brand-primary)",
                  fontSize: "0.8125rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <Plus size={14} aria-hidden="true" /> Add Another Perk
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {perks.map((p, idx) => (
                <div
                  key={idx}
                  style={{
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    border: "1px solid var(--mosaic-color-border-card)",
                    borderRadius: "10px",
                    padding: "12px",
                    position: "relative",
                  }}
                >
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 140px",
                      gap: "8px",
                      marginBottom: "8px",
                    }}
                  >
                    <input
                      type="text"
                      placeholder="Perk Title (e.g. $500 Cloud Credit)"
                      value={p.title}
                      onChange={(e) => handleUpdatePerk(idx, "title", e.target.value)}
                      required
                      style={{
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid var(--mosaic-color-border-strong)",
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.8125rem",
                        fontWeight: 600,
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Promo Code"
                      value={p.code}
                      onChange={(e) => handleUpdatePerk(idx, "code", e.target.value)}
                      style={{
                        padding: "8px 10px",
                        borderRadius: "6px",
                        border: "1px solid var(--mosaic-color-border-strong)",
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.8125rem",
                        fontFamily: "var(--mosaic-font-mono)",
                      }}
                    />
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr auto",
                      gap: "8px",
                    }}
                  >
                    <input
                      type="url"
                      placeholder="Redemption link (e.g. https://sponsor.com/signup?promo=...)"
                      value={p.link}
                      onChange={(e) => handleUpdatePerk(idx, "link", e.target.value)}
                      style={{
                        padding: "7px 10px",
                        borderRadius: "6px",
                        border: "1px solid var(--mosaic-color-border-strong)",
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        color: "var(--mosaic-color-text-primary)",
                        fontSize: "0.75rem",
                      }}
                    />
                    {perks.length > 1 && (
                      <button
                        type="button"
                        aria-label="Remove perk"
                        onClick={() => handleRemovePerk(idx)}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "var(--mosaic-color-status-danger)",
                          cursor: "pointer",
                          padding: "6px",
                        }}
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FOOTER ACTIONS */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              gap: "12px",
              paddingTop: "12px",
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
                background: "var(--mosaic-gradient-brand)",
                borderColor: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                boxShadow: "var(--mosaic-shadow-glow)",
                fontWeight: 700,
              }}
            >
              <Sparkles size={16} style={{ marginRight: "6px" }} aria-hidden="true" /> Create Sponsor Booth
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
