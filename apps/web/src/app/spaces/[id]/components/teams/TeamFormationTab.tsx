"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Users, Plus, ArrowRight, X, Check } from "lucide-react";
import { MemberProfile, TeamSummaryResponse } from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Avatar } from "../../../../../components/Avatar";
import { Button } from "../../../../../components/Button";
import { useToast } from "../../../../../context/ToastContext";

interface TeamFormationTabProps {
  spaceId: string;
  spaceTitle: string;
  members: MemberProfile[];
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

export function TeamFormationTab({
  spaceId,
  spaceTitle,
  members,
  currentUserId,
  isCompleted,
}: TeamFormationTabProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [teamDescription, setTeamDescription] = useState("");
  const [selectedTeammateIds, setSelectedTeammateIds] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsModalOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isModalOpen]);

  // 1. Fetch teams formed within this event space
  const {
    data: teams = [],
    isLoading,
    refetch,
  } = useQuery<TeamSummaryResponse[]>({
    queryKey: ["space-teams", spaceId],
    queryFn: () => api.listTeams(spaceId),
    staleTime: 1000 * 20,
  });

  const toggleTeammate = (userId: string) => {
    setSelectedTeammateIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    );
  };

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!teamName.trim()) return;

    setIsSubmitting(true);
    try {
      await api.createTeam(spaceId, {
        title: teamName.trim(),
        description: teamDescription.trim() || undefined,
        member_ids: selectedTeammateIds,
      });
      setIsModalOpen(false);
      setTeamName("");
      setTeamDescription("");
      setSelectedTeammateIds([]);
      await queryClient.invalidateQueries({ queryKey: ["space-teams", spaceId] });
      void refetch();
    } catch (err: any) {
      toast.error(err?.message || "Failed to create team space.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      {/* Header Banner */}
      <div
        className="space-template-hero"
        style={{
          "--template-accent": "var(--mosaic-color-brand-primary)",
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
        } as React.CSSProperties}
      >
        <div style={{ flex: "1 1 320px", minWidth: 0 }}>
          <span className="space-template-hero-badge">Squads &amp; Workspaces</span>
          <h2
            style={{
              fontSize: "1.25rem",
              fontWeight: 700,
              margin: 0,
              color: "var(--mosaic-color-text-primary)",
            }}
          >
            Teams &amp; Project Swarms
          </h2>
          <p
            style={{
              margin: "6px 0 0",
              fontSize: "0.9rem",
              color: "var(--mosaic-color-text-secondary)",
              maxWidth: "600px",
              lineHeight: 1.5,
            }}
          >
            Form a dedicated, private Team Space linked to{" "}
            <strong style={{ color: "var(--mosaic-color-text-primary)" }}>{spaceTitle}</strong>.
            Collaborate with your teammates, share scratchpads, coordinate files, and ship together.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={() => setIsModalOpen(true)}
          disabled={isCompleted}
        >
          <Plus size={16} aria-hidden="true" />
          <span>Form a Team</span>
        </Button>
      </div>

      {/* Teams Grid */}
      {isLoading ? (
        <div
          style={{
            textAlign: "center",
            padding: "3rem",
            color: "var(--mosaic-color-text-muted)",
          }}
        >
          Loading teams…
        </div>
      ) : teams.length === 0 ? (
        <div
          style={{
            textAlign: "center",
            padding: "3.5rem 1.5rem",
            background: "var(--mosaic-color-surface-base)",
            borderRadius: "var(--mosaic-radius-lg)",
            border: "1px dashed var(--mosaic-color-border-strong)",
          }}
        >
          <div
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "50%",
              background: "var(--mosaic-color-brand-subtle)",
              color: "var(--mosaic-color-brand-strong)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto 1rem auto",
            }}
          >
            <Users size={26} aria-hidden="true" />
          </div>
          <h3
            style={{
              fontSize: "1.125rem",
              fontWeight: 700,
              color: "var(--mosaic-color-text-primary)",
              marginBottom: "0.5rem",
            }}
          >
            No teams formed yet
          </h3>
          <p
            style={{
              color: "var(--mosaic-color-text-secondary)",
              fontSize: "0.9rem",
              maxWidth: "420px",
              margin: "0 auto 1.25rem auto",
            }}
          >
            Be the first to pitch your project and form a team for this event!
          </p>
          <Button
            variant="primary"
            size="sm"
            onClick={() => setIsModalOpen(true)}
            disabled={isCompleted}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Form the First Team</span>
          </Button>
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))",
            gap: "1rem",
          }}
        >
          {teams.map((team) => {
            const isMyTeam = currentUserId
              ? team.members.some((m) => m.user_id === currentUserId)
              : false;

            return (
              <div
                key={team.id}
                style={{
                  background: "var(--mosaic-color-surface-base)",
                  border: isMyTeam
                    ? "1.5px solid var(--mosaic-color-brand-primary)"
                    : "1px solid var(--mosaic-color-border-card)",
                  borderRadius: "var(--mosaic-radius-lg)",
                  padding: "1.25rem",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "1rem",
                  position: "relative",
                  boxShadow: "var(--mosaic-shadow-sm)",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "flex-start",
                      marginBottom: "0.5rem",
                      gap: "0.5rem",
                    }}
                  >
                    <h3
                      style={{
                        fontSize: "1.0625rem",
                        fontWeight: 700,
                        margin: 0,
                        color: "var(--mosaic-color-text-primary)",
                      }}
                    >
                      {team.title}
                    </h3>
                    {isMyTeam && (
                      <span
                        style={{
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                          padding: "0.15rem 0.5rem",
                          background: "var(--mosaic-color-brand-subtle)",
                          color: "var(--mosaic-color-brand-strong)",
                          borderRadius: "999px",
                          letterSpacing: "0.03em",
                        }}
                      >
                        MY TEAM
                      </span>
                    )}
                  </div>

                  {team.description && (
                    <p
                      style={{
                        fontSize: "0.85rem",
                        color: "var(--mosaic-color-text-secondary)",
                        lineHeight: 1.45,
                        margin: "0 0 1rem 0",
                      }}
                    >
                      {team.description}
                    </p>
                  )}

                  {/* Teammates List */}
                  <div>
                    <span
                      style={{
                        display: "block",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        color: "var(--mosaic-color-text-muted)",
                        marginBottom: "0.4rem",
                      }}
                    >
                      Roster ({team.members.length})
                    </span>

                    <div style={{ display: "flex", flexWrap: "wrap", gap: "0.4rem" }}>
                      {team.members.map((tm) => (
                        <div
                          key={tm.user_id}
                          title={`${tm.display_name}${tm.role === "host" ? " (Team Lead)" : ""}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.35rem",
                            padding: "0.2rem 0.55rem",
                            background: "var(--mosaic-color-surface-subtle)",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                            borderRadius: "999px",
                            fontSize: "0.8rem",
                            color: "var(--mosaic-color-text-primary)",
                          }}
                        >
                          <Avatar name={tm.display_name} size="sm" />
                          <span>{tm.display_name}</span>
                          {tm.role === "host" && (
                            <span style={{ fontSize: "0.65rem", color: "var(--mosaic-color-accent-sun)" }}>
                              ★
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Direct "Open Team Space →" link */}
                <div
                  style={{
                    borderTop: "1px solid var(--mosaic-color-border-subtle)",
                    paddingTop: "0.85rem",
                  }}
                >
                  <Link
                    href={`/spaces/${team.id}`}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: "0.4rem",
                      width: "100%",
                      padding: "0.6rem",
                      background: isMyTeam
                        ? "var(--mosaic-color-brand-subtle)"
                        : "var(--mosaic-color-surface-subtle)",
                      border: isMyTeam
                        ? "1px solid var(--mosaic-color-brand-primary)"
                        : "1px solid var(--mosaic-color-border-subtle)",
                      borderRadius: "var(--mosaic-radius-md)",
                      color: isMyTeam
                        ? "var(--mosaic-color-brand-strong)"
                        : "var(--mosaic-color-text-primary)",
                      fontWeight: 600,
                      fontSize: "0.875rem",
                      textDecoration: "none",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <span>Open Team Space</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* --- "+ Form a Team" Modal --- */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="form-team-modal-title"
          className="modal-backdrop"
          style={{
            position: "fixed",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: "var(--mosaic-z-modal)",
            padding: "1rem",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsModalOpen(false);
          }}
        >
          <div
            style={{
              background: "var(--mosaic-color-surface-base)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              borderRadius: "var(--mosaic-radius-xl)",
              boxShadow: "var(--mosaic-shadow-xl)",
              padding: "1.5rem",
              width: "100%",
              maxWidth: "500px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "1rem",
              }}
            >
              <h3
                id="form-team-modal-title"
                style={{
                  fontSize: "1.125rem",
                  fontWeight: 700,
                  margin: 0,
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                Form a Team
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Close dialog"
                className="modal-close-button"
              >
                <X size={18} />
              </button>
            </div>

            <form
              onSubmit={handleCreateTeam}
              style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
            >
              <div>
                <label
                  htmlFor="team-name-input"
                  style={{
                    display: "block",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    marginBottom: "0.35rem",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  Team / Project Name *
                </label>
                <input
                  id="team-name-input"
                  type="text"
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. ByteForge Swarm"
                  required
                  className="mosaic-field"
                />
              </div>

              <div>
                <label
                  htmlFor="team-desc-input"
                  style={{
                    display: "block",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    marginBottom: "0.35rem",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  Project Summary
                </label>
                <textarea
                  id="team-desc-input"
                  value={teamDescription}
                  onChange={(e) => setTeamDescription(e.target.value)}
                  placeholder="Briefly describe what your team is building and your stack…"
                  rows={3}
                  className="mosaic-field"
                  style={{ resize: "vertical" }}
                />
              </div>

              {/* Teammates Selection */}
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.85rem",
                    fontWeight: 600,
                    marginBottom: "0.35rem",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  Invite Teammates from Event ({selectedTeammateIds.length} selected)
                </label>

                <div
                  style={{
                    maxHeight: "160px",
                    overflowY: "auto",
                    background: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    borderRadius: "var(--mosaic-radius-md)",
                    padding: "0.5rem",
                    display: "flex",
                    flexDirection: "column",
                    gap: "0.35rem",
                  }}
                >
                  {members.filter((m) => m.user_id !== currentUserId).length === 0 ? (
                    <span
                      style={{
                        fontSize: "0.8rem",
                        color: "var(--mosaic-color-text-muted)",
                        padding: "0.5rem",
                        textAlign: "center",
                      }}
                    >
                      No other participants yet. You can invite teammates after creating the team space.
                    </span>
                  ) : (
                    members
                      .filter((m) => m.user_id !== currentUserId)
                      .map((member) => {
                        const isSelected = selectedTeammateIds.includes(member.user_id);
                        return (
                          <button
                            type="button"
                            key={member.user_id}
                            onClick={() => toggleTeammate(member.user_id)}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              padding: "0.4rem 0.6rem",
                              borderRadius: "var(--mosaic-radius-sm)",
                              background: isSelected
                                ? "var(--mosaic-color-brand-subtle)"
                                : "transparent",
                              border: "none",
                              width: "100%",
                              textAlign: "left",
                              cursor: "pointer",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                              <Avatar name={member.display_name} size="sm" />
                              <span
                                style={{
                                  fontSize: "0.85rem",
                                  color: isSelected
                                    ? "var(--mosaic-color-brand-strong)"
                                    : "var(--mosaic-color-text-primary)",
                                  fontWeight: isSelected ? 600 : 400,
                                }}
                              >
                                {member.display_name}
                              </span>
                            </div>

                            <div
                              style={{
                                width: "18px",
                                height: "18px",
                                borderRadius: "4px",
                                border: isSelected
                                  ? "1px solid var(--mosaic-color-brand-primary)"
                                  : "1px solid var(--mosaic-color-border-strong)",
                                background: isSelected
                                  ? "var(--mosaic-color-brand-primary)"
                                  : "transparent",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                              }}
                            >
                              {isSelected && <Check size={12} color="#ffffff" strokeWidth={3} />}
                            </div>
                          </button>
                        );
                      })
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "0.5rem",
                  marginTop: "0.5rem",
                }}
              >
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsModalOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!teamName.trim() || isSubmitting}
                >
                  {isSubmitting ? "Creating…" : "Create Team Space"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
