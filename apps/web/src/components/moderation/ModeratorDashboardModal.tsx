"use client";

import React, { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ShieldAlert,
  ShieldCheck,
  CheckCheck,
  XCircle,
  Tag,
  BookOpen,
  Plus,
  Trash2,
  X,
  AlertTriangle,
  User,
  Check,
} from "lucide-react";
import { api, ReportResponse } from "../../lib/api";
import { MemberProfile } from "@mosaic/contracts";
import { Button } from "../Button";
import { Avatar } from "../Avatar";
import { useToast } from "../../context/ToastContext";

interface ModeratorDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  members: MemberProfile[];
  currentUserId?: string;
}

type ModTab = "reports" | "roles" | "rules";

const PRESET_BADGES = [
  "Judge",
  "Mentor",
  "Speaker",
  "Organizer",
  "Volunteer",
  "Photographer",
  "Team Bride",
  "Team Groom",
  "VIP Guest",
];

const DEFAULT_COMMUNITY_RULES = [
  "Be respectful and welcoming to all participants.",
  "No commercial spam, self-promotion, or unsolicited advertising.",
  "Respect privacy: ask before recording or sharing sensitive group media.",
  "Follow organizer instructions and venue rules during scheduled sessions.",
];

export function ModeratorDashboardModal({
  isOpen,
  onClose,
  spaceId,
  members,
  currentUserId,
}: ModeratorDashboardModalProps) {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<ModTab>("reports");
  const [rules, setRules] = useState<string[]>(DEFAULT_COMMUNITY_RULES);
  const [newRule, setNewRule] = useState<string>("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [selectedRole, setSelectedRole] = useState<string>("member");
  const [customTag, setCustomTag] = useState<string>("");

  // 1. Fetch pending reports
  const { data: reports = [], isLoading: isReportsLoading } = useQuery({
    queryKey: ["moderation-reports"],
    queryFn: () => api.listReports("pending"),
    enabled: isOpen,
    staleTime: 10000,
  });

  const resolveReportMutation = useMutation({
    mutationFn: ({ reportId, action }: { reportId: string; action: "reviewed" | "dismissed" }) =>
      api.resolveReport(reportId, { action, notes: `Action taken by space host ${currentUserId || ""}` }),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["moderation-reports"] });
      showToast(vars.action === "reviewed" ? "Report resolved & action recorded" : "Report dismissed", "success");
    },
  });

  const updateRoleMutation = useMutation({
    mutationFn: ({ userId, role, role_tag }: { userId: string; role: string; role_tag: string | null }) =>
      api.updateMemberRole(spaceId, userId, { role, role_tag }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-members", spaceId] });
      setEditingUserId(null);
      showToast("Member role and badge updated successfully", "success");
    },
  });

  if (!isOpen) return null;

  const handleStartEditing = (m: MemberProfile) => {
    setEditingUserId(m.user_id);
    setSelectedRole(m.role || "member");
    setCustomTag(m.role_tag || "");
  };

  const handleSaveRole = (userId: string) => {
    updateRoleMutation.mutate({
      userId,
      role: selectedRole,
      role_tag: customTag.trim() || null,
    });
  };

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRule.trim()) return;
    setRules((prev) => [...prev, newRule.trim()]);
    setNewRule("");
    showToast("New community rule published", "success");
  };

  const handleDeleteRule = (index: number) => {
    setRules((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      style={{
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "760px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: "18px 24px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                border: "1px solid var(--mosaic-color-status-danger)",
                color: "var(--mosaic-color-status-danger)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ShieldAlert size={18} aria-hidden="true" />
            </div>
            <div>
              <h2 style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}>
                Moderator &amp; Community Admin
              </h2>
              <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: "2px 0 0" }}>
                Review reports, assign custom community badges, and enforce guidelines
              </p>
            </div>
          </div>

          <button
            type="button"
            aria-label="Close moderation dashboard"
            onClick={onClose}
            className="mosaic-clear-icon-btn"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div
          style={{
            display: "flex",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            padding: "8px 20px",
            gap: "8px",
            overflowX: "auto",
          }}
        >
          {[
            { id: "reports", label: `Reports (${reports.length})`, icon: AlertTriangle },
            { id: "roles", label: `Roles & Badges (${members.length})`, icon: Tag },
            { id: "rules", label: `Community Rules (${rules.length})`, icon: BookOpen },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as ModTab)}
              className={`mosaic-pill ${activeTab === tab.id ? "is-active" : ""}`}
            >
              <tab.icon size={14} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div style={{ padding: "20px 24px", overflowY: "auto", flex: 1 }}>
          {/* TAB 1: MODERATION REPORTS */}
          {activeTab === "reports" && (
            <div>
              {isReportsLoading ? (
                <p style={{ textAlign: "center", color: "var(--mosaic-color-text-secondary)", padding: "20px" }}>
                  Loading reports...
                </p>
              ) : reports.length === 0 ? (
                <div className="mosaic-empty-state" style={{ padding: "40px 20px" }}>
                  <ShieldCheck size={36} style={{ color: "var(--mosaic-color-status-success)", margin: "0 auto 10px" }} aria-hidden="true" />
                  <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 4px", color: "var(--mosaic-color-text-primary)" }}>
                    Moderation Queue Clean
                  </h3>
                  <p style={{ fontSize: "0.8125rem", margin: 0, color: "var(--mosaic-color-text-secondary)" }}>
                    No pending community reports. All reported items have been reviewed!
                  </p>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {reports.map((r: ReportResponse) => (
                    <div
                      key={r.id}
                      style={{
                        padding: "16px",
                        borderRadius: "12px",
                        border: "1px solid var(--mosaic-color-status-danger)",
                        backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: "16px",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
                          <span
                            style={{
                              background: "var(--mosaic-color-action-danger)",
                              color: "#ffffff",
                              fontSize: "0.7rem",
                              fontWeight: 700,
                              padding: "2px 8px",
                              borderRadius: "6px",
                              textTransform: "uppercase",
                            }}
                          >
                            {r.reason}
                          </span>
                          <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                            Target: <strong>{r.target_type}</strong> • Reported by {r.reporter_display_name || "Member"}
                          </span>
                        </div>
                        {r.notes && (
                          <p style={{ fontSize: "0.8125rem", margin: "4px 0", color: "var(--mosaic-color-text-primary)" }}>
                            &quot;{r.notes}&quot;
                          </p>
                        )}
                        <span style={{ fontSize: "0.7rem", color: "var(--mosaic-color-text-muted)" }}>
                          Target ID: {r.target_id.slice(0, 18)}... • {new Date(r.created_at).toLocaleString()}
                        </span>
                      </div>

                      <div style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => resolveReportMutation.mutate({ reportId: r.id, action: "dismissed" })}
                          title="Dismiss report as invalid"
                        >
                          <XCircle size={14} />
                          <span>Dismiss</span>
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => resolveReportMutation.mutate({ reportId: r.id, action: "reviewed" })}
                          title="Mark reviewed & enforce action"
                        >
                          <CheckCheck size={14} />
                          <span>Action Taken</span>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ROLES & CUSTOM BADGES */}
          {activeTab === "roles" && (
            <div>
              <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", marginBottom: "16px" }}>
                Assign custom role tags and badges to recognize judges, speakers, photographers, mentors, and VIPs.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {members.map((m) => {
                  const isEditing = editingUserId === m.user_id;

                  return (
                    <div
                      key={m.user_id}
                      style={{
                        padding: "12px 16px",
                        borderRadius: "12px",
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: "12px",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                        <Avatar name={m.display_name} size="sm" />
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                            <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>{m.display_name}</span>
                            {m.role_tag && (
                              <span
                                style={{
                                  fontSize: "0.7rem",
                                  fontWeight: 700,
                                  background: "var(--mosaic-color-brand-subtle)",
                                  color: "var(--mosaic-color-brand-strong)",
                                  border: "1px solid var(--mosaic-color-border-strong)",
                                  padding: "1px 7px",
                                  borderRadius: "6px",
                                }}
                              >
                                {m.role_tag}
                              </span>
                            )}
                            <span style={{ fontSize: "0.7rem", color: "var(--mosaic-color-text-secondary)", textTransform: "capitalize" }}>
                              ({m.role || "member"})
                            </span>
                          </div>
                          {m.username && (
                            <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                              @{m.username}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Edit Role Actions */}
                      {isEditing ? (
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          {/* Role Selector */}
                          <select
                            value={selectedRole}
                            onChange={(e) => setSelectedRole(e.target.value)}
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              backgroundColor: "var(--mosaic-color-surface-base)",
                              border: "1px solid var(--mosaic-color-border-subtle)",
                              color: "var(--mosaic-color-text-primary)",
                              fontSize: "0.75rem",
                            }}
                          >
                            <option value="member">Member</option>
                            <option value="curator">Curator</option>
                            <option value="photographer">Photographer</option>
                            <option value="host">Host</option>
                          </select>

                          {/* Custom Tag Input */}
                          <input
                            type="text"
                            value={customTag}
                            onChange={(e) => setCustomTag(e.target.value)}
                            placeholder="e.g. Judge, Speaker"
                            style={{
                              padding: "4px 8px",
                              borderRadius: "6px",
                              backgroundColor: "var(--mosaic-color-surface-base)",
                              border: "1px solid var(--mosaic-color-border-subtle)",
                              color: "var(--mosaic-color-text-primary)",
                              fontSize: "0.75rem",
                              width: "120px",
                            }}
                          />

                          <Button
                            variant="primary"
                            size="sm"
                            onClick={() => handleSaveRole(m.user_id)}
                            style={{ padding: "4px 10px" }}
                          >
                            <Check size={13} />
                            <span>Save</span>
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setEditingUserId(null)}
                            style={{ padding: "4px 8px" }}
                          >
                            Cancel
                          </Button>
                        </div>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleStartEditing(m)}
                            style={{ padding: "4px 10px", fontSize: "0.75rem" }}
                          >
                            <Tag size={13} />
                            <span>Edit Badge</span>
                          </Button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Preset Badges Quick Help */}
              <div style={{ marginTop: "20px", padding: "14px", borderRadius: "12px", background: "var(--mosaic-color-surface-subtle)", border: "1px dashed var(--mosaic-color-border-strong)" }}>
                <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", display: "block", marginBottom: "8px" }}>
                  Popular Community Badge Presets:
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                  {PRESET_BADGES.map((b) => (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        setCustomTag(b);
                      }}
                      className="mosaic-pill"
                      style={{ fontSize: "0.7rem", padding: "3px 10px" }}
                    >
                      + {b}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: COMMUNITY RULES */}
          {activeTab === "rules" && (
            <div>
              <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", marginBottom: "16px" }}>
                Establish community guidelines and conduct rules for all participants in this Space.
              </p>

              {/* Rules List */}
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "20px" }}>
                {rules.map((rule, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: "12px 16px",
                      borderRadius: "10px",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "flex-start", gap: "10px" }}>
                      <span
                        style={{
                          fontWeight: 700,
                          color: "var(--mosaic-color-brand-primary)",
                          fontSize: "0.8125rem",
                        }}
                      >
                        {idx + 1}.
                      </span>
                      <span style={{ fontSize: "0.8125rem", lineHeight: 1.4, color: "var(--mosaic-color-text-primary)" }}>{rule}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleDeleteRule(idx)}
                      aria-label="Remove rule"
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "var(--mosaic-color-status-danger)",
                        cursor: "pointer",
                        padding: "4px",
                        borderRadius: "4px",
                      }}
                      title="Remove rule"
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>

              {/* Add New Rule Form */}
              <form onSubmit={handleAddRule} style={{ display: "flex", gap: "8px" }}>
                <input
                  type="text"
                  value={newRule}
                  onChange={(e) => setNewRule(e.target.value)}
                  placeholder="Add a new guideline (e.g. Respect speaker presentations during stage events)..."
                  style={{
                    flex: 1,
                    padding: "8px 12px",
                    borderRadius: "8px",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                  }}
                />
                <Button variant="primary" size="sm" type="submit">
                  <Plus size={15} />
                  <span>Add Rule</span>
                </Button>
              </form>
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "14px 24px",
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            justifyContent: "flex-end",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <Button variant="secondary" size="sm" onClick={onClose}>
            Close Dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}
