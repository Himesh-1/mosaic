"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Gift,
  Plus,
  ExternalLink,
  Copy,
  Check,
  Send,
  Users,
  MapPin,
  Globe,
  Trash2,
  Sparkles,
  ShoppingBag,
  Award,
} from "lucide-react";
import {
  ArtifactResponse,
  SponsorBoothContent,
  CreateSponsorBoothRequest,
  DropContactRequest,
  ClaimPerkRequest,
} from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";
import { CreateSponsorModal } from "./CreateSponsorModal";
import { DropContactModal } from "./DropContactModal";
import { LeadsDeskModal } from "./LeadsDeskModal";

interface SponsorHubTabProps {
  spaceId: string;
  currentUserId?: string;
  currentUserName?: string;
  currentUserEmail?: string | null;
  isHost: boolean;
  isCompleted: boolean;
}

export function SponsorHubTab({
  spaceId,
  currentUserId,
  currentUserName,
  currentUserEmail,
  isHost,
  isCompleted,
}: SponsorHubTabProps) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useToast();
  const [selectedTier, setSelectedTier] = useState<string>("all");
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modals state
  const [selectedDropBooth, setSelectedDropBooth] = useState<{
    id: string;
    name: string;
    content: SponsorBoothContent;
    hasDropped: boolean;
  } | null>(null);

  const [selectedLeadsBooth, setSelectedLeadsBooth] = useState<{
    id: string;
    name: string;
  } | null>(null);

  // Query sponsor booths
  const { data: booths = [], isLoading } = useQuery<ArtifactResponse[]>({
    queryKey: ["space-sponsors", spaceId],
    queryFn: () => api.listSponsorBooths(spaceId),
    refetchInterval: 5000,
  });

  // Mutations
  const createBoothMutation = useMutation({
    mutationFn: (payload: CreateSponsorBoothRequest) => api.createSponsorBooth(spaceId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-sponsors", spaceId] });
      triggerConfetti(60);
    },
  });

  const dropContactMutation = useMutation({
    mutationFn: ({ boothId, payload }: { boothId: string; payload: DropContactRequest }) =>
      api.dropContactSponsor(spaceId, boothId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-sponsors", spaceId] });
      if (selectedLeadsBooth) {
        queryClient.invalidateQueries({ queryKey: ["sponsor-leads", spaceId, selectedLeadsBooth.id] });
      }
    },
  });

  const claimPerkMutation = useMutation({
    mutationFn: ({ boothId, payload }: { boothId: string; payload: ClaimPerkRequest }) =>
      api.claimSponsorPerk(spaceId, boothId, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-sponsors", spaceId] });
      triggerConfetti(50);
    },
  });

  const deleteBoothMutation = useMutation({
    mutationFn: (boothId: string) => api.deleteSponsorBooth(spaceId, boothId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-sponsors", spaceId] });
    },
  });

  // Copy code helper
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => {
      setCopiedCode(null);
    }, 2000);
  };

  // Filter booths
  const filteredBooths = booths.filter((b) => {
    if (selectedTier === "all") return true;
    const content = b.content as SponsorBoothContent;
    return content?.tier === selectedTier;
  });

  // Collect all user-claimed perks across all booths for the Digital Swag Bag quick drawer
  const claimedSwagItems: Array<{
    boothName: string;
    boothEmoji: string;
    title: string;
    code?: string;
    link?: string;
    description?: string;
  }> = [];

  if (currentUserId) {
    booths.forEach((b) => {
      const content = b.content as SponsorBoothContent;
      (content?.perks || []).forEach((p) => {
        if (p.claimed_by?.includes(currentUserId)) {
          claimedSwagItems.push({
            boothName: content.name,
            boothEmoji: content.logo_emoji || "🏢",
            title: p.title,
            code: p.code,
            link: p.link,
            description: p.description,
          });
        }
      });
    });
  }

  const getTierBadge = (tier: string) => {
    switch (tier) {
      case "title":
        return {
          label: "👑 Title Partner",
          bg: "var(--mosaic-color-brand-lavender-subtle)",
          color: "var(--mosaic-color-brand-strong)",
          border: "1px solid var(--mosaic-color-border-strong)",
        };
      case "gold":
        return {
          label: "🥇 Gold Sponsor",
          bg: "var(--mosaic-color-status-warning-subtle)",
          color: "var(--mosaic-color-status-warning)",
          border: "1px solid var(--mosaic-color-status-warning)",
        };
      case "silver":
        return {
          label: "🥈 Silver Sponsor",
          bg: "var(--mosaic-color-surface-subtle)",
          color: "var(--mosaic-color-text-secondary)",
          border: "1px solid var(--mosaic-color-border-strong)",
        };
      case "community":
      default:
        return {
          label: "🤝 Community Partner",
          bg: "var(--mosaic-color-status-success-subtle)",
          color: "var(--mosaic-color-status-success)",
          border: "1px solid var(--mosaic-color-status-success)",
        };
    }
  };

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: "24px",
        paddingBottom: "40px",
      }}
    >
      {/* HEADER SECTION */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          paddingBottom: "16px",
          borderBottom: "1px solid var(--mosaic-color-border-card)",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                background: "var(--mosaic-color-brand-subtle)",
                color: "var(--mosaic-color-brand-strong)",
                border: "1px solid var(--mosaic-color-border-strong)",
                padding: "3px 10px",
                borderRadius: "999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              <Gift size={12} aria-hidden="true" />
              Partner Expo &amp; Digital Swag Bag
            </span>
          </div>
          <h2
            style={{
              margin: 0,
              fontSize: "1.5rem",
              fontWeight: 800,
              color: "var(--mosaic-color-text-primary)",
              letterSpacing: "-0.02em",
            }}
          >
            Sponsor Partner Booths
          </h2>
          <p
            style={{
              margin: "4px 0 0",
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-secondary)",
              maxWidth: "600px",
            }}
          >
            Claim exclusive discount codes, cloud credits, and giveaway perks. Share your contact profile 1-tap with recruiters and booth teams.
          </p>
        </div>

        {isHost && !isCompleted && (
          <Button
            variant="primary"
            onClick={() => setIsCreateModalOpen(true)}
          >
            <Plus size={16} aria-hidden="true" /> Add Sponsor Booth
          </Button>
        )}
      </div>

      {/* DIGITAL SWAG BAG BANNER (ATTENDEE REPOSITORY OF CLAIMED PERKS) */}
      {claimedSwagItems.length > 0 && (
        <div
          style={{
            background: "linear-gradient(135deg, var(--mosaic-color-brand-subtle) 0%, var(--mosaic-color-brand-lavender-subtle) 100%)",
            border: "1px solid var(--mosaic-color-border-strong)",
            borderRadius: "var(--mosaic-radius-xl)",
            padding: "20px 24px",
            boxShadow: "var(--mosaic-shadow-sm)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px", flexWrap: "wrap", gap: "8px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  background: "var(--mosaic-gradient-brand)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "#ffffff",
                  boxShadow: "var(--mosaic-shadow-sm)",
                }}
              >
                <ShoppingBag size={18} aria-hidden="true" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
                  My Digital Swag Bag
                </h3>
                <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)" }}>
                  {claimedSwagItems.length} {claimedSwagItems.length === 1 ? "perk" : "perks"} ready to redeem
                </p>
              </div>
            </div>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--mosaic-color-brand-strong)",
                backgroundColor: "var(--mosaic-color-surface-base)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                padding: "3px 10px",
                borderRadius: "999px",
              }}
            >
              Active Vouchers
            </span>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
              gap: "12px",
            }}
          >
            {claimedSwagItems.map((item, idx) => (
              <div
                key={idx}
                className="mosaic-card"
                style={{
                  padding: "12px 14px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "8px",
                }}
              >
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "1.125rem" }}>{item.boothEmoji}</span>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-muted)" }}>
                      {item.boothName}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.875rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
                    {item.title}
                  </div>
                  {item.description && (
                    <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", marginTop: "2px" }}>
                      {item.description}
                    </div>
                  )}
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
                  {item.code && (
                    <button
                      type="button"
                      onClick={() => handleCopyCode(item.code!)}
                      style={{
                        flex: 1,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: "6px",
                        padding: "6px 10px",
                        borderRadius: "6px",
                        border: "1px dashed var(--mosaic-color-brand-primary)",
                        backgroundColor: copiedCode === item.code ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-brand-subtle)",
                        color: copiedCode === item.code ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-brand-strong)",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        fontFamily: "var(--mosaic-font-mono)",
                        cursor: "pointer",
                      }}
                    >
                      {copiedCode === item.code ? (
                        <>
                          <Check size={12} aria-hidden="true" /> Copied!
                        </>
                      ) : (
                        <>
                          <Copy size={12} aria-hidden="true" /> {item.code}
                        </>
                      )}
                    </button>
                  )}

                  {item.link && (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        padding: "6px 10px",
                        borderRadius: "6px",
                        backgroundColor: "var(--mosaic-color-brand-primary)",
                        color: "#ffffff",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        textDecoration: "none",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      Redeem <ExternalLink size={11} aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TIER FILTER CHIPS */}
      <div className="mosaic-pill-row">
        {[
          { id: "all", label: "All Partner Booths" },
          { id: "title", label: "👑 Title" },
          { id: "gold", label: "🥇 Gold" },
          { id: "silver", label: "🥈 Silver" },
          { id: "community", label: "🤝 Community" },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setSelectedTier(t.id)}
            className={`mosaic-pill ${selectedTier === t.id ? "is-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* BOOTHS GRID */}
      {isLoading ? (
        <div style={{ padding: "48px", textAlign: "center", color: "var(--mosaic-color-text-muted)" }}>
          Loading sponsor partner booths...
        </div>
      ) : filteredBooths.length === 0 ? (
        <div className="mosaic-empty-state">
          <div className="mosaic-empty-state-icon">
            <Building2 size={28} aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: "1.125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)", marginBottom: "4px" }}>
            No Sponsor Booths Yet
          </h3>
          <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)", maxWidth: "380px", margin: "0 auto 20px" }}>
            Add partner sponsors to unlock attendee swag bags, promo codes, and 1-tap contact drops.
          </p>
          {isHost && !isCompleted && (
            <Button variant="primary" onClick={() => setIsCreateModalOpen(true)}>
              <Plus size={14} aria-hidden="true" /> Add First Sponsor Booth
            </Button>
          )}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(340px, 1fr))",
            gap: "20px",
          }}
        >
          {filteredBooths.map((booth) => {
            const content = booth.content as SponsorBoothContent;
            const tierStyle = getTierBadge(content.tier || "community");
            const hasDropped = (content.leads || []).some((l) => l.user_id === currentUserId);
            const isManager = isHost || booth.created_by === currentUserId;

            return (
              <div
                key={booth.id}
                style={{
                  backgroundColor: "var(--mosaic-color-surface-base, #ffffff)",
                  borderRadius: "var(--mosaic-radius-xl, 16px)",
                  border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                  boxShadow: "0 4px 18px rgba(0, 0, 0, 0.04)",
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                  transition: "transform 0.2s ease, box-shadow 0.2s ease",
                }}
              >
                {/* BOOTH HEADER */}
                <div
                  style={{
                    padding: "18px 20px 14px",
                    borderBottom: "1px solid var(--mosaic-color-border-subtle, #f1f5f9)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      marginBottom: "10px",
                    }}
                  >
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 800,
                        textTransform: "uppercase",
                        padding: "3px 8px",
                        borderRadius: "999px",
                        background: tierStyle.bg,
                        color: tierStyle.color,
                        border: tierStyle.border,
                        letterSpacing: "0.04em",
                      }}
                    >
                      {tierStyle.label}
                    </span>

                    {content.booth_location && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "3px",
                          fontSize: "0.75rem",
                          color: "var(--mosaic-color-text-secondary, #64748b)",
                          fontWeight: 600,
                        }}
                      >
                        <MapPin size={12} /> {content.booth_location}
                      </span>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "flex-start", gap: "12px" }}>
                    <div
                      style={{
                        fontSize: "2rem",
                        width: "48px",
                        height: "48px",
                        borderRadius: "12px",
                        backgroundColor: "var(--mosaic-color-surface-subtle, #f8fafc)",
                        border: "1px solid var(--mosaic-color-border-subtle, #e2e8f0)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {content.logo_emoji || "🏢"}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: "1.125rem",
                            fontWeight: 800,
                            color: "var(--mosaic-color-text-primary, #0f172a)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {content.name}
                        </h3>

                        {content.website_url && (
                          <a
                            href={content.website_url}
                            target="_blank"
                            rel="noreferrer"
                            style={{
                              color: "#6366f1",
                              display: "inline-flex",
                              alignItems: "center",
                              padding: "4px",
                            }}
                            title="Visit Official Website"
                          >
                            <Globe size={15} />
                          </a>
                        )}
                      </div>

                      <p
                        style={{
                          margin: "2px 0 0",
                          fontSize: "0.8125rem",
                          fontWeight: 600,
                          color: "var(--mosaic-color-text-secondary, #475569)",
                        }}
                      >
                        {content.tagline}
                      </p>
                    </div>
                  </div>

                  {content.description && (
                    <p
                      style={{
                        margin: "10px 0 0",
                        fontSize: "0.8125rem",
                        color: "var(--mosaic-color-text-muted, #64748b)",
                        lineHeight: 1.45,
                      }}
                    >
                      {content.description}
                    </p>
                  )}
                </div>

                {/* DIGITAL PERKS / SWAG LIST */}
                <div
                  style={{
                    padding: "16px 20px",
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "10px",
                    backgroundColor: "var(--mosaic-color-surface-subtle, #f8fafc)",
                  }}
                >
                  <div
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 800,
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                      color: "var(--mosaic-color-text-muted, #64748b)",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <Gift size={13} color="#6366f1" /> Exclusive Perks ({content.perks?.length || 0})
                  </div>

                  {(content.perks || []).length === 0 ? (
                    <div style={{ fontSize: "0.8125rem", color: "#94a3b8", fontStyle: "italic" }}>
                      No digital swag uploaded yet.
                    </div>
                  ) : (
                    content.perks.map((perk) => {
                      const isClaimed = currentUserId ? perk.claimed_by?.includes(currentUserId) : false;

                      return (
                        <div
                          key={perk.id}
                          style={{
                            backgroundColor: "var(--mosaic-color-surface-base, #ffffff)",
                            border: "1px solid var(--mosaic-color-border-card, #e2e8f0)",
                            borderRadius: "10px",
                            padding: "10px 12px",
                            display: "flex",
                            flexDirection: "column",
                            gap: "6px",
                          }}
                        >
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                            <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary, #0f172a)" }}>
                              {perk.title}
                            </span>

                            {isClaimed ? (
                              <span
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  fontSize: "0.6875rem",
                                  fontWeight: 700,
                                  color: "#059669",
                                  backgroundColor: "rgba(16, 185, 129, 0.12)",
                                  padding: "2px 6px",
                                  borderRadius: "999px",
                                }}
                              >
                                <Check size={11} /> Saved
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  claimPerkMutation.mutate({
                                    boothId: booth.id,
                                    payload: {
                                      perk_id: perk.id,
                                      client_mutation_id: `claim_${perk.id}_${Date.now()}`,
                                    },
                                  })
                                }
                                disabled={claimPerkMutation.isPending}
                                style={{
                                  background: "transparent",
                                  border: "1px solid #6366f1",
                                  color: "#6366f1",
                                  fontSize: "0.6875rem",
                                  fontWeight: 700,
                                  padding: "2px 8px",
                                  borderRadius: "6px",
                                  cursor: "pointer",
                                }}
                              >
                                + Claim Perk
                              </button>
                            )}
                          </div>

                          {perk.description && (
                            <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary, #64748b)" }}>
                              {perk.description}
                            </div>
                          )}

                          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "2px" }}>
                            {perk.code && (
                              <button
                                type="button"
                                onClick={() => handleCopyCode(perk.code!)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  padding: "4px 8px",
                                  borderRadius: "6px",
                                  border: "1px dashed var(--mosaic-color-border-card, #cbd5e1)",
                                  backgroundColor: copiedCode === perk.code ? "rgba(16, 185, 129, 0.1)" : "var(--mosaic-color-surface-subtle, #f8fafc)",
                                  color: copiedCode === perk.code ? "#059669" : "var(--mosaic-color-text-primary, #0f172a)",
                                  fontSize: "0.6875rem",
                                  fontWeight: 700,
                                  fontFamily: "monospace",
                                  cursor: "pointer",
                                }}
                              >
                                {copiedCode === perk.code ? <Check size={11} /> : <Copy size={11} />}
                                {perk.code}
                              </button>
                            )}

                            {perk.link && (
                              <a
                                href={perk.link}
                                target="_blank"
                                rel="noreferrer"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "3px",
                                  padding: "4px 8px",
                                  borderRadius: "6px",
                                  backgroundColor: "rgba(99, 102, 241, 0.08)",
                                  color: "#6366f1",
                                  fontSize: "0.6875rem",
                                  fontWeight: 700,
                                  textDecoration: "none",
                                }}
                              >
                                Open Link <ExternalLink size={10} />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* BOOTH FOOTER ACTIONS */}
                <div
                  style={{
                    padding: "14px 20px",
                    borderTop: "1px solid var(--mosaic-color-border-subtle, #f1f5f9)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <Button
                    variant="primary"
                    onClick={() =>
                      setSelectedDropBooth({
                        id: booth.id,
                        name: content.name,
                        content,
                        hasDropped,
                      })
                    }
                    size="sm"
                    style={{
                      flex: 1,
                      backgroundColor: hasDropped ? "#059669" : "var(--mosaic-color-brand-primary, #0f172a)",
                      borderColor: hasDropped ? "#059669" : "var(--mosaic-color-brand-primary, #0f172a)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "6px",
                      fontWeight: 700,
                    }}
                  >
                    {hasDropped ? (
                      <>
                        <Check size={14} /> Profile Shared
                      </>
                    ) : (
                      <>
                        <Send size={14} /> Drop Contact 1-Tap
                      </>
                    )}
                  </Button>

                  {isManager && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() =>
                          setSelectedLeadsBooth({
                            id: booth.id,
                            name: content.name,
                          })
                        }
                        title="View & Export Leads"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          fontWeight: 700,
                          fontSize: "0.75rem",
                          padding: "6px 10px",
                        }}
                      >
                        <Users size={13} /> Desk ({content.leads?.length || 0})
                      </Button>

                      <button
                        type="button"
                        onClick={async () => {
                          const ok = await confirm({
                            title: "Delete Sponsor Booth",
                            message: `Are you sure you want to delete booth "${content.name}"?`,
                            confirmLabel: "Delete",
                            danger: true,
                          });
                          if (ok) {
                            deleteBoothMutation.mutate(booth.id);
                            toast.info("Sponsor booth removed");
                          }
                        }}
                        aria-label={`Delete booth ${content.name}`}
                        style={{
                          background: "transparent",
                          border: "none",
                          color: "var(--mosaic-color-status-danger)",
                          cursor: "pointer",
                          padding: "6px",
                          borderRadius: "6px",
                        }}
                        title="Delete Sponsor Booth"
                      >
                        <Trash2 size={16} aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* CREATE SPONSOR MODAL */}
      <CreateSponsorModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onSubmit={async (data) => {
          await createBoothMutation.mutateAsync(data);
        }}
        isLoading={createBoothMutation.isPending}
      />

      {/* DROP CONTACT MODAL */}
      {selectedDropBooth && (
        <DropContactModal
          isOpen={true}
          onClose={() => setSelectedDropBooth(null)}
          boothId={selectedDropBooth.id}
          boothName={selectedDropBooth.name}
          boothContent={selectedDropBooth.content}
          currentUserName={currentUserName}
          currentUserEmail={currentUserEmail}
          hasAlreadyDropped={selectedDropBooth.hasDropped}
          onSubmit={async (boothId, payload) => {
            await dropContactMutation.mutateAsync({ boothId, payload });
          }}
          isLoading={dropContactMutation.isPending}
        />
      )}

      {/* LEADS DESK MODAL (HOST / BOOTH MANAGER) */}
      {selectedLeadsBooth && (
        <LeadsDeskModal
          isOpen={true}
          onClose={() => setSelectedLeadsBooth(null)}
          spaceId={spaceId}
          boothId={selectedLeadsBooth.id}
          boothName={selectedLeadsBooth.name}
        />
      )}
    </div>
  );
}
