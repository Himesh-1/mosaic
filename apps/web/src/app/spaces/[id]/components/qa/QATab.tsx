"use client";

import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  HelpCircle,
  ThumbsUp,
  Pin,
  CheckCircle2,
  Trash2,
  Sparkles,
  Send,
  User,
  EyeOff,
  Filter,
  Flame,
  Clock,
  ArrowUp,
} from "lucide-react";
import { ArtifactResponse, CreateQuestionRequest } from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";

interface QATabProps {
  spaceId: string;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  currentUserRoleTag?: string;
}

export function QATab({
  spaceId,
  currentUserId,
  isHost,
  isCompleted,
  currentUserRoleTag,
}: QATabProps) {
  const queryClient = useQueryClient();
  const [questionText, setQuestionText] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [sortBy, setSortBy] = useState<"upvotes" | "recent">("upvotes");
  const [filterUnanswered, setFilterUnanswered] = useState(false);

  // Fetch Questions
  const { data, isLoading } = useQuery({
    queryKey: ["space-artifacts", spaceId, "question"],
    queryFn: () => api.listArtifacts(spaceId, "question", 100),
    refetchInterval: 3000,
  });

  const questions: ArtifactResponse[] = data?.artifacts || [];

  // Mutations
  const createQuestionMutation = useMutation({
    mutationFn: (payload: CreateQuestionRequest) => api.createQuestion(spaceId, payload),
    onSuccess: () => {
      setQuestionText("");
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      triggerConfetti(50);
    },
  });

  const upvoteMutation = useMutation({
    mutationFn: (questionId: string) => api.upvoteQuestion(spaceId, questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      questionId,
      isPinned,
      isAnswered,
    }: {
      questionId: string;
      isPinned?: boolean;
      isAnswered?: boolean;
    }) =>
      api.updateQuestionStatus(spaceId, questionId, {
        is_pinned: isPinned,
        is_answered: isAnswered,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (questionId: string) => api.deleteQuestion(spaceId, questionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionText.trim() || isCompleted || createQuestionMutation.isPending) return;

    createQuestionMutation.mutate({
      question: questionText.trim(),
      is_anonymous: isAnonymous,
      author_role_tag: isAnonymous ? undefined : currentUserRoleTag,
    });
  };

  // Sort and filter questions
  let displayQuestions = [...questions];
  if (filterUnanswered) {
    displayQuestions = displayQuestions.filter((q) => !q.content?.is_answered);
  }

  displayQuestions.sort((a, b) => {
    // Pinned questions always surface first
    if (a.content?.is_pinned && !b.content?.is_pinned) return -1;
    if (!a.content?.is_pinned && b.content?.is_pinned) return 1;

    if (sortBy === "upvotes") {
      const upA = a.content?.upvote_count || 0;
      const upB = b.content?.upvote_count || 0;
      if (upB !== upA) return upB - upA;
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return (
    <div className="qa-tab-container" style={{ maxWidth: "860px", margin: "0 auto", padding: "8px 0 40px" }}>
      {/* Header Deck */}
      <div
        style={{
          background: "linear-gradient(135deg, var(--mosaic-color-brand-subtle) 0%, var(--mosaic-color-brand-lavender-subtle) 100%)",
          border: "1px solid var(--mosaic-color-border-strong)",
          borderRadius: "var(--mosaic-radius-xl)",
          padding: "20px 24px",
          marginBottom: "20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                padding: "2px 8px",
                borderRadius: "999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              <HelpCircle size={12} aria-hidden="true" />
              Live Stage AMA
            </span>
            <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)" }}>
              {questions.length} Question{questions.length === 1 ? "" : "s"}
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
            Audience Q&amp;A &amp; Speaker AMA
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
            Submit questions for the stage. Upvote the questions you want the speaker to address.
          </p>
        </div>

        {/* Filter Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <div
            style={{
              display: "inline-flex",
              background: "var(--mosaic-color-surface-base)",
              borderRadius: "8px",
              padding: "2px",
              border: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setSortBy("upvotes")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                fontSize: "0.75rem",
                fontWeight: 600,
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
                background: sortBy === "upvotes" ? "var(--mosaic-color-brand-primary)" : "transparent",
                color: sortBy === "upvotes" ? "#ffffff" : "var(--mosaic-color-text-secondary)",
                transition: "all 0.15s ease",
              }}
            >
              <Flame size={13} aria-hidden="true" />
              Top Upvoted
            </button>
            <button
              type="button"
              onClick={() => setSortBy("recent")}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                fontSize: "0.75rem",
                fontWeight: 600,
                borderRadius: "6px",
                border: "none",
                cursor: "pointer",
                background: sortBy === "recent" ? "var(--mosaic-color-brand-primary)" : "transparent",
                color: sortBy === "recent" ? "#ffffff" : "var(--mosaic-color-text-secondary)",
                transition: "all 0.15s ease",
              }}
            >
              <Clock size={13} aria-hidden="true" />
              Recent
            </button>
          </div>

          <button
            type="button"
            onClick={() => setFilterUnanswered((prev) => !prev)}
            style={{
              padding: "6px 12px",
              fontSize: "0.75rem",
              fontWeight: 600,
              borderRadius: "8px",
              border: filterUnanswered
                ? "1px solid var(--mosaic-color-status-success)"
                : "1px solid var(--mosaic-color-border-subtle)",
              background: filterUnanswered
                ? "var(--mosaic-color-status-success-subtle)"
                : "var(--mosaic-color-surface-base)",
              color: filterUnanswered ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
              cursor: "pointer",
            }}
          >
            {filterUnanswered ? "Unanswered Only ✓" : "All Questions"}
          </button>
        </div>
      </div>

      {/* Question Composer Card */}
      {!isCompleted && (
        <form
          onSubmit={handleSubmit}
          className="mosaic-card"
          style={{
            padding: "16px 20px",
            marginBottom: "24px",
          }}
        >
          <div style={{ display: "flex", gap: "12px", alignItems: "flex-start" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "50%",
                background: isAnonymous
                  ? "var(--mosaic-color-surface-sunken)"
                  : "var(--mosaic-gradient-brand)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: isAnonymous ? "var(--mosaic-color-text-muted)" : "#ffffff",
                flexShrink: 0,
              }}
            >
              {isAnonymous ? <EyeOff size={18} aria-hidden="true" /> : <User size={18} aria-hidden="true" />}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <textarea
                value={questionText}
                onChange={(e) => setQuestionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (questionText.trim() && !isCompleted && !createQuestionMutation.isPending) {
                      createQuestionMutation.mutate({
                        question: questionText.trim(),
                        is_anonymous: isAnonymous,
                        author_role_tag: isAnonymous ? undefined : currentUserRoleTag,
                      });
                    }
                  }
                }}
                placeholder="Ask a question for the speaker or stage wall (Press Enter to ask)..."
                rows={2}
                maxLength={1000}
                style={{
                  width: "100%",
                  background: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  borderRadius: "8px",
                  padding: "10px 14px",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.9375rem",
                  fontFamily: "inherit",
                  resize: "vertical",
                }}
              />

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginTop: "8px",
                  flexWrap: "wrap",
                  gap: "8px",
                }}
              >
                {/* Anonymous Toggle */}
                <label
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    fontSize: "0.8125rem",
                    color: "var(--mosaic-color-text-secondary)",
                    cursor: "pointer",
                    userSelect: "none",
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isAnonymous}
                    onChange={(e) => setIsAnonymous(e.target.checked)}
                    style={{ cursor: "pointer", accentColor: "var(--mosaic-color-brand-primary)" }}
                  />
                  <span>Post anonymously</span>
                </label>

                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                    {questionText.length}/1000
                  </span>
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={!questionText.trim() || createQuestionMutation.isPending}
                  >
                    <Send size={14} aria-hidden="true" />
                    <span>{createQuestionMutation.isPending ? "Posting..." : "Ask Question"}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {/* Question List */}
      {isLoading ? (
        <div style={{ textAlign: "center", padding: "40px", color: "var(--mosaic-color-text-muted)" }}>
          Loading live Q&amp;A stream...
        </div>
      ) : displayQuestions.length === 0 ? (
        <div className="mosaic-empty-state">
          <div className="mosaic-empty-state-icon">
            <HelpCircle size={28} aria-hidden="true" />
          </div>
          <h3 style={{ margin: "0 0 4px", fontSize: "1.125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
            {filterUnanswered ? "No unanswered questions" : "No questions asked yet"}
          </h3>
          <p style={{ margin: 0, fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
            Be the first to submit a question for the stage or speaker!
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {displayQuestions.map((q) => {
            const content = q.content || {};
            const upvotes: string[] = content.upvotes || [];
            const upvoteCount: number = content.upvote_count || upvotes.length || 0;
            const hasUpvoted = currentUserId ? upvotes.includes(currentUserId) : false;
            const isPinned = content.is_pinned;
            const isAnswered = content.is_answered;
            const isAuthor = currentUserId === q.created_by;

            return (
              <div
                key={q.id}
                className="mosaic-card"
                style={{
                  display: "flex",
                  gap: "16px",
                  alignItems: "flex-start",
                  background: isPinned
                    ? "var(--mosaic-color-status-warning-subtle)"
                    : isAnswered
                      ? "var(--mosaic-color-status-success-subtle)"
                      : "var(--mosaic-color-surface-base)",
                  border: isPinned
                    ? "1.5px solid var(--mosaic-color-status-warning)"
                    : isAnswered
                      ? "1px solid var(--mosaic-color-status-success)"
                      : "1px solid var(--mosaic-color-border-card)",
                  padding: "16px 18px",
                }}
              >
                {/* Upvote Pill */}
                <button
                  type="button"
                  onClick={() => upvoteMutation.mutate(q.id)}
                  disabled={isCompleted || upvoteMutation.isPending}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    minWidth: "48px",
                    padding: "8px 6px",
                    borderRadius: "10px",
                    border: hasUpvoted
                      ? "1px solid var(--mosaic-color-brand-primary)"
                      : "1px solid var(--mosaic-color-border-subtle)",
                    background: hasUpvoted
                      ? "var(--mosaic-color-brand-subtle)"
                      : "var(--mosaic-color-surface-subtle)",
                    color: hasUpvoted ? "var(--mosaic-color-brand-strong)" : "var(--mosaic-color-text-primary)",
                    cursor: isCompleted ? "not-allowed" : "pointer",
                    transition: "all 0.15s ease",
                    flexShrink: 0,
                  }}
                  title={hasUpvoted ? "Remove upvote" : "Upvote this question"}
                >
                  <ArrowUp size={18} style={{ strokeWidth: hasUpvoted ? 3 : 2 }} aria-hidden="true" />
                  <span style={{ fontSize: "0.875rem", fontWeight: 800, marginTop: "2px" }}>
                    {upvoteCount}
                  </span>
                </button>

                {/* Question Body */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  {/* Badges Bar */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "6px",
                      flexWrap: "wrap",
                    }}
                  >
                    {isPinned && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "var(--mosaic-color-action-warning)",
                          color: "#ffffff",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "0.6875rem",
                          fontWeight: 800,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                        }}
                      >
                        <Pin size={11} aria-hidden="true" />
                        Pinned on Stage
                      </span>
                    )}

                    {isAnswered && (
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "var(--mosaic-color-status-success-subtle)",
                          color: "var(--mosaic-color-status-success)",
                          border: "1px solid var(--mosaic-color-status-success)",
                          padding: "2px 8px",
                          borderRadius: "999px",
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                        }}
                      >
                        <CheckCircle2 size={11} aria-hidden="true" />
                        Answered
                      </span>
                    )}

                    {/* Author Details */}
                    <span
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      {content.is_anonymous ? (
                        <>
                          <EyeOff size={12} aria-hidden="true" />
                          Anonymous
                        </>
                      ) : (
                        <>
                          <span style={{ fontWeight: 600 }}>{q.creator?.display_name || "Attendee"}</span>
                          {content.author_role_tag && (
                            <span
                              style={{
                                background: "var(--mosaic-color-brand-subtle)",
                                color: "var(--mosaic-color-brand-strong)",
                                border: "1px solid var(--mosaic-color-border-subtle)",
                                padding: "1px 6px",
                                borderRadius: "4px",
                                fontSize: "0.6875rem",
                                fontWeight: 700,
                              }}
                            >
                              {content.author_role_tag}
                            </span>
                          )}
                        </>
                      )}
                    </span>

                    <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                      • {new Date(q.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>

                  {/* Question Text */}
                  <p
                    style={{
                      margin: 0,
                      fontSize: "0.9375rem",
                      fontWeight: 500,
                      lineHeight: 1.5,
                      color: isAnswered ? "var(--mosaic-color-text-secondary)" : "var(--mosaic-color-text-primary)",
                    }}
                  >
                    {content.question}
                  </p>

                  {/* Host & Creator Moderation Row */}
                  {(isHost || isAuthor) && (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginTop: "10px",
                        paddingTop: "8px",
                        borderTop: "1px solid var(--mosaic-color-border-subtle)",
                        flexWrap: "wrap",
                      }}
                    >
                      {isHost && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                questionId: q.id,
                                isPinned: !isPinned,
                              })
                            }
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              background: "transparent",
                              border: "none",
                              color: isPinned ? "var(--mosaic-color-status-warning)" : "var(--mosaic-color-text-secondary)",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              cursor: "pointer",
                              padding: "2px 6px",
                            }}
                          >
                            <Pin size={12} aria-hidden="true" />
                            {isPinned ? "Unpin from Stage" : "Pin to Stage Wall"}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                questionId: q.id,
                                isAnswered: !isAnswered,
                              })
                            }
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              background: "transparent",
                              border: "none",
                              color: isAnswered ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
                              fontSize: "0.75rem",
                              fontWeight: 600,
                              cursor: "pointer",
                              padding: "2px 6px",
                            }}
                          >
                            <CheckCircle2 size={12} aria-hidden="true" />
                            {isAnswered ? "Mark Unanswered" : "Mark Answered"}
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => deleteMutation.mutate(q.id)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          background: "transparent",
                          border: "none",
                          color: "var(--mosaic-color-status-danger)",
                          fontSize: "0.75rem",
                          fontWeight: 500,
                          cursor: "pointer",
                          padding: "2px 6px",
                          marginLeft: "auto",
                        }}
                      >
                        <Trash2 size={12} aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
