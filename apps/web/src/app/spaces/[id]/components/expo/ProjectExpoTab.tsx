"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sparkles,
  Plus,
  ExternalLink,
  Github,
  Heart,
  Star,
  Users,
  Award,
  Trash2,
  Trophy,
} from "lucide-react";
import {
  ArtifactResponse,
  ProjectSubmissionContent,
  SubmitProjectRequest,
  JudgeProjectRequest,
} from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";

const TRACKS = [
  "All Tracks",
  "AI / Agents",
  "Web3 / Crypto",
  "Mobile / DevTools",
  "Design / Social",
  "Open Track",
];

interface ProjectExpoTabProps {
  spaceId: string;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

export function ProjectExpoTab({
  spaceId,
  currentUserId,
  isHost,
  isCompleted,
}: ProjectExpoTabProps) {
  const queryClient = useQueryClient();
  const { toast, confirm } = useToast();
  const [selectedTrack, setSelectedTrack] = useState("All Tracks");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [judgingProject, setJudgingProject] = useState<ArtifactResponse | null>(null);

  // Form states
  const [title, setTitle] = useState("");
  const [tagline, setTagline] = useState("");
  const [track, setTrack] = useState("AI / Agents");
  const [demoUrl, setDemoUrl] = useState("");
  const [repoUrl, setRepoUrl] = useState("");
  const [teamMembers, setTeamMembers] = useState("");

  // Judge modal states
  const [innovationScore, setInnovationScore] = useState(5);
  const [uiUxScore, setUiUxScore] = useState(5);
  const [depthScore, setDepthScore] = useState(5);
  const [judgeFeedback, setJudgeFeedback] = useState("");

  // Query projects
  const { data, isLoading } = useQuery({
    queryKey: ["space-artifacts", spaceId, "project_submission"],
    queryFn: () => api.listArtifacts(spaceId, "project_submission", 50),
    refetchInterval: 5000,
  });

  const projects: ArtifactResponse[] = data?.artifacts || [];

  // Filtered projects
  const filteredProjects = projects.filter((p) => {
    if (selectedTrack === "All Tracks") return true;
    const content = p.content as ProjectSubmissionContent;
    return content?.track === selectedTrack;
  });

  // Sort by overall judge score or upvotes
  const sortedProjects = [...filteredProjects].sort((a, b) => {
    const cA = a.content as ProjectSubmissionContent;
    const cB = b.content as ProjectSubmissionContent;
    if ((cB?.overall_score || 0) !== (cA?.overall_score || 0)) {
      return (cB?.overall_score || 0) - (cA?.overall_score || 0);
    }
    return (cB?.upvote_count || 0) - (cA?.upvote_count || 0);
  });

  // Mutations
  const submitProjectMutation = useMutation({
    mutationFn: (payload: SubmitProjectRequest) => api.submitProject(spaceId, payload),
    onSuccess: () => {
      setIsSubmitting(false);
      setTitle("");
      setTagline("");
      setDemoUrl("");
      setRepoUrl("");
      setTeamMembers("");
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(60);
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to submit project.");
    },
  });

  const upvoteMutation = useMutation({
    mutationFn: (projectId: string) => api.upvoteProject(spaceId, projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const judgeMutation = useMutation({
    mutationFn: ({ projectId, payload }: { projectId: string; payload: JudgeProjectRequest }) =>
      api.judgeProject(spaceId, projectId, payload),
    onSuccess: () => {
      setJudgingProject(null);
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(40);
      toast.success("Evaluation submitted!");
    },
    onError: (err: any) => {
      toast.error(err?.message || "Failed to record evaluation.");
    },
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (projectId: string) => api.deleteProject(spaceId, projectId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !tagline.trim()) return;

    submitProjectMutation.mutate({
      title: title.trim(),
      tagline: tagline.trim(),
      track,
      demo_url: demoUrl.trim() || undefined,
      repo_url: repoUrl.trim() || undefined,
      team_members: teamMembers
        .split(",")
        .map((m) => m.trim())
        .filter(Boolean),
    });
  };

  const handleJudgeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!judgingProject) return;

    judgeMutation.mutate({
      projectId: judgingProject.id,
      payload: {
        innovation_score: innovationScore,
        ui_ux_score: uiUxScore,
        depth_score: depthScore,
        feedback: judgeFeedback.trim() || undefined,
      },
    });
  };

  if (isLoading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "48px", color: "var(--mosaic-color-text-muted)" }}>
        <Sparkles size={32} style={{ color: "var(--mosaic-color-brand-primary)", animation: "spin 2s linear infinite", marginBottom: "8px" }} />
        <p style={{ fontSize: "0.875rem" }}>Loading Project Expo Deck...</p>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: "960px", margin: "0 auto", padding: "8px 0 40px" }}>
      {/* EXPO HEADER DECK */}
      <div
        style={{
          background: "linear-gradient(135deg, var(--mosaic-color-brand-subtle) 0%, var(--mosaic-color-brand-lavender-subtle) 100%)",
          border: "1px solid var(--mosaic-color-border-strong)",
          borderRadius: "var(--mosaic-radius-xl)",
          padding: "24px 28px",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: "16px",
          marginBottom: "20px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "6px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "var(--mosaic-color-surface-base)",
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
              <Trophy size={12} aria-hidden="true" />
              Demo Day &amp; Hackathon Deck
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", letterSpacing: "-0.02em" }}>
            Project Showcase &amp; Expo
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", maxWidth: "560px" }}>
            Explore live builds, vote for your favorite demo, and view judge evaluations in real time.
          </p>
        </div>

        {!isCompleted && (
          <Button
            variant="primary"
            onClick={() => setIsSubmitting(true)}
          >
            <Plus size={16} aria-hidden="true" />
            <span>Submit Project</span>
          </Button>
        )}
      </div>

      {/* TRACK FILTER CHIPS */}
      <div className="mosaic-pill-row" style={{ marginBottom: "20px" }}>
        {TRACKS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setSelectedTrack(t)}
            className={`mosaic-pill ${selectedTrack === t ? "is-active" : ""}`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* PROJECT CARDS GRID */}
      {sortedProjects.length === 0 ? (
        <div className="mosaic-empty-state">
          <div className="mosaic-empty-state-icon">
            <Award size={28} aria-hidden="true" />
          </div>
          <h3 style={{ fontSize: "1.125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)", marginBottom: "4px" }}>No Projects in this Track Yet</h3>
          <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", maxWidth: "360px", margin: "0 auto 20px" }}>
            Be the first team to submit a project demo and pitch to the audience!
          </p>
          {!isCompleted && (
            <Button variant="secondary" onClick={() => setIsSubmitting(true)}>
              <Plus size={14} aria-hidden="true" />
              <span>Submit Project</span>
            </Button>
          )}
        </div>
      ) : (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 340px), 1fr))",
            gap: "16px",
          }}
        >
          {sortedProjects.map((project) => {
            const content = project.content as ProjectSubmissionContent;
            const hasUpvoted = currentUserId && content?.upvotes?.includes(currentUserId);
            const myJudgeRecord = currentUserId && content?.judging?.[currentUserId];

            return (
              <div
                key={project.id}
                className="mosaic-card mosaic-card--interactive"
                style={{
                  padding: "20px",
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  gap: "16px",
                }}
              >
                <div>
                  {/* Top Bar */}
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px", gap: "8px" }}>
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.06em",
                        padding: "3px 9px",
                        borderRadius: "999px",
                        backgroundColor: "var(--mosaic-color-brand-lavender-subtle)",
                        color: "var(--mosaic-color-brand-strong)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                      }}
                    >
                      {content.track || "Open Track"}
                    </span>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {content.overall_score > 0 && (
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            color: "var(--mosaic-color-status-warning)",
                            backgroundColor: "var(--mosaic-color-status-warning-subtle)",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                            padding: "2px 8px",
                            borderRadius: "999px",
                            fontFamily: "var(--mosaic-font-mono)",
                          }}
                        >
                          <Star size={12} fill="currentColor" aria-hidden="true" />
                          {content.overall_score.toFixed(1)} / 5.0
                        </span>
                      )}
                      {(isHost || project.created_by === currentUserId) && (
                        <button
                          type="button"
                          aria-label={`Delete ${content.title}`}
                          onClick={async () => {
                            const ok = await confirm({
                              title: "Delete Project Submission",
                              message: `Remove "${content.title}" from the expo?`,
                              confirmLabel: "Delete",
                              danger: true,
                            });
                            if (ok) {
                              deleteProjectMutation.mutate(project.id);
                            }
                          }}
                          className="mosaic-clear-icon-btn"
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Title & Tagline */}
                  <h3 style={{ fontSize: "1.125rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", margin: "0 0 6px 0" }}>
                    {content.title}
                  </h3>
                  <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", margin: 0, lineHeight: 1.5 }}>
                    {content.tagline}
                  </p>

                  {/* Team Members */}
                  {content.team_members && content.team_members.length > 0 && (
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", marginTop: "12px" }}>
                      <Users size={14} aria-hidden="true" />
                      <span>{content.team_members.join(", ")}</span>
                    </div>
                  )}
                </div>

                {/* Bottom Action Footer */}
                <div
                  style={{
                    borderTop: "1px solid var(--mosaic-color-border-card, #f1f5f9)",
                    paddingTop: "14px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {content.demo_url && (
                      <a
                        href={content.demo_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "6px 12px",
                          borderRadius: "8px",
                          backgroundColor: "var(--mosaic-color-brand-lavender-subtle)",
                          border: "1px solid var(--mosaic-color-brand-secondary)",
                          color: "var(--mosaic-color-brand-strong)",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        <ExternalLink size={12} /> Demo
                      </a>
                    )}
                    {content.repo_url && (
                      <a
                        href={content.repo_url}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          padding: "6px 12px",
                          borderRadius: "8px",
                          backgroundColor: "var(--mosaic-color-surface-subtle)",
                          border: "1px solid var(--mosaic-color-border-subtle)",
                          color: "var(--mosaic-color-text-primary)",
                          fontSize: "0.75rem",
                          fontWeight: 600,
                          textDecoration: "none",
                        }}
                      >
                        <Github size={12} /> Code
                      </a>
                    )}
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {/* Audience Upvote Button */}
                    <button
                      type="button"
                      onClick={() => upvoteMutation.mutate(project.id)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        border: hasUpvoted
                          ? "1px solid var(--mosaic-color-accent-coral)"
                          : "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: hasUpvoted
                          ? "var(--mosaic-color-accent-peach)"
                          : "var(--mosaic-color-surface-subtle)",
                        color: hasUpvoted
                          ? "var(--mosaic-color-status-danger)"
                          : "var(--mosaic-color-text-secondary)",
                        cursor: "pointer",
                      }}
                    >
                      <Heart size={14} fill={hasUpvoted ? "currentColor" : "none"} />
                      <span>{content.upvote_count || 0}</span>
                    </button>

                    {/* Judge Score Button */}
                    <button
                      type="button"
                      onClick={() => setJudgingProject(project)}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        border: myJudgeRecord
                          ? "1px solid var(--mosaic-color-status-warning)"
                          : "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: myJudgeRecord
                          ? "var(--mosaic-color-status-warning-subtle)"
                          : "var(--mosaic-color-surface-subtle)",
                        color: myJudgeRecord
                          ? "var(--mosaic-color-status-warning)"
                          : "var(--mosaic-color-text-primary)",
                        cursor: "pointer",
                      }}
                    >
                      <Star size={12} color="var(--mosaic-color-status-warning)" />
                      <span>{myJudgeRecord ? "Scored" : "Judge"}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SUBMISSION MODAL */}
      {isSubmitting && (
        <div
          className="mosaic-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expo-submit-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitProjectMutation.isPending) setIsSubmitting(false);
          }}
        >
          <div className="mosaic-modal-panel" style={{ maxWidth: "520px", padding: "28px" }}>
            <h3 id="expo-submit-modal-title" style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", marginBottom: "4px" }}>Submit Your Project</h3>
            <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", marginBottom: "20px" }}>
              Add your demo link, GitHub repo, and pitch for the demo day expo.
            </p>

            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  Project Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Mosaic Sync Engine"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  One-Line Pitch / Tagline *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ephemeral zero-install collaboration for live groups"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>Track</label>
                <select
                  value={track}
                  onChange={(e) => setTrack(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                >
                  {TRACKS.filter((t) => t !== "All Tracks").map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                    Live Demo Link
                  </label>
                  <input
                    type="url"
                    placeholder="https://..."
                    value={demoUrl}
                    onChange={(e) => setDemoUrl(e.target.value)}
                    style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                    GitHub Repo
                  </label>
                  <input
                    type="url"
                    placeholder="https://github.com/..."
                    value={repoUrl}
                    onChange={(e) => setRepoUrl(e.target.value)}
                    style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  Team Members (comma separated)
                </label>
                <input
                  type="text"
                  placeholder="Maya, Alex, Sarah"
                  value={teamMembers}
                  onChange={(e) => setTeamMembers(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.875rem", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "12px", marginTop: "12px" }}>
                <Button type="button" variant="secondary" onClick={() => setIsSubmitting(false)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={submitProjectMutation.isPending}
                >
                  {submitProjectMutation.isPending ? "Submitting..." : "Submit to Expo"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* JUDGE RUBRIC MODAL */}
      {judgingProject && (
        <div
          className="mosaic-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="expo-judge-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !judgeMutation.isPending) setJudgingProject(null);
          }}
        >
          <div className="mosaic-modal-panel" style={{ maxWidth: "460px", padding: "28px" }}>
            <h3 id="expo-judge-modal-title" style={{ fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)", marginBottom: "4px" }}>Judge Project</h3>
            <p style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", marginBottom: "20px" }}>
              Scoring: &ldquo;{(judgingProject.content as any)?.title}&rdquo;
            </p>

            <form onSubmit={handleJudgeSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Innovation */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  <span>Innovation &amp; Creativity</span>
                  <span style={{ fontFamily: "var(--mosaic-font-mono)", color: "var(--mosaic-color-brand-strong)", fontWeight: 800 }}>{innovationScore} / 5</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="1"
                  value={innovationScore}
                  onChange={(e) => setInnovationScore(parseInt(e.target.value))}
                  style={{ width: "100%", accentColor: "var(--mosaic-color-brand-primary)", cursor: "pointer" }}
                />
              </div>

              {/* UI/UX */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  <span>UI / UX &amp; Design Craft</span>
                  <span style={{ fontFamily: "var(--mosaic-font-mono)", color: "var(--mosaic-color-brand-strong)", fontWeight: 800 }}>{uiUxScore} / 5</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="1"
                  value={uiUxScore}
                  onChange={(e) => setUiUxScore(parseInt(e.target.value))}
                  style={{ width: "100%", accentColor: "var(--mosaic-color-brand-primary)", cursor: "pointer" }}
                />
              </div>

              {/* Technical Depth */}
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  <span>Technical Execution &amp; Depth</span>
                  <span style={{ fontFamily: "var(--mosaic-font-mono)", color: "var(--mosaic-color-brand-strong)", fontWeight: 800 }}>{depthScore} / 5</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="5"
                  step="1"
                  value={depthScore}
                  onChange={(e) => setDepthScore(parseInt(e.target.value))}
                  style={{ width: "100%", accentColor: "var(--mosaic-color-brand-primary)", cursor: "pointer" }}
                />
              </div>

              {/* Feedback */}
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "6px" }}>
                  Judge Notes &amp; Constructive Feedback (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Impressive architecture, great peer sync logic..."
                  value={judgeFeedback}
                  onChange={(e) => setJudgeFeedback(e.target.value)}
                  style={{ width: "100%", padding: "10px 14px", backgroundColor: "var(--mosaic-color-surface-subtle)", border: "1px solid var(--mosaic-color-border-subtle)", borderRadius: "10px", color: "var(--mosaic-color-text-primary)", fontSize: "0.8125rem", boxSizing: "border-box" }}
                />
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "12px", marginTop: "12px" }}>
                <Button type="button" variant="secondary" onClick={() => setJudgingProject(null)}>
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  type="submit"
                  disabled={judgeMutation.isPending}
                >
                  {judgeMutation.isPending ? "Saving..." : "Submit Scorecard"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
