"use client";

import React from "react";
import { Check, CheckCircle, Award } from "lucide-react";
import { ArtifactResponse } from "@mosaic/contracts";
import { Card } from "../../../../../components/Card";
import { Avatar } from "../../../../../components/Avatar";
import { Button } from "../../../../../components/Button";

interface PollCardProps {
  poll: ArtifactResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  onVote: (pollId: string, optionIds: string[]) => void;
  onResolveDecision?: (pollId: string, topOption: string) => void;
}

export function PollCard({
  poll,
  currentUserId,
  isHost,
  isCompleted,
  onVote,
  onResolveDecision,
}: PollCardProps) {
  const options: Array<{ id: string; label: string; votes: string[] }> =
    poll.content?.options || [];
  const totalVotes = options.reduce((sum, o) => sum + (o.votes?.length || 0), 0);
  const myVotes = options
    .filter((o) => o.votes?.includes(currentUserId || ""))
    .map((o) => o.id);
  const resolvedDecision = poll.content?.decision;

  // Find top option
  const sortedOptions = [...options].sort(
    (a, b) => (b.votes?.length || 0) - (a.votes?.length || 0)
  );
  const topOption = sortedOptions[0];

  const handleOptionClick = (optId: string) => {
    if (isCompleted) return;
    const isVoted = myVotes.includes(optId);
    const allowMultiple = poll.content?.allow_multiple;

    let nextVotes: string[];
    if (isVoted) {
      nextVotes = myVotes.filter((id) => id !== optId);
    } else {
      nextVotes = allowMultiple ? [...myVotes, optId] : [optId];
    }
    onVote(poll.id, nextVotes);
  };

  const isLeading = (optId: string) => {
    return (
      topOption &&
      topOption.id === optId &&
      (topOption.votes?.length || 0) > 0 &&
      totalVotes > 0
    );
  };

  return (
    <Card padding="lg" className="poll-card">
      {/* Top Tag Row */}
      <div className="poll-top-tag-row">
        <span className="poll-category-chip">Active Squad Vote</span>
        {poll.content?.is_optimistic && (
          <span
            className="poll-category-chip"
            style={{
              backgroundColor: "rgba(99, 102, 241, 0.15)",
              color: "var(--mosaic-color-brand-primary)",
              fontWeight: 600,
            }}
          >
            Queued Offline
          </span>
        )}
        <span className="poll-voter-summary">
          {totalVotes} {totalVotes === 1 ? "voter" : "voters"}
        </span>
      </div>

      <div className="poll-card-header">
        <div className="flex items-start gap-3">
          <Avatar name={poll.creator.display_name} size="md" />
          <div>
            <h4 className="poll-question-title">{poll.content?.question}</h4>
            <div className="poll-meta-text">
              By {poll.creator.display_name}
              {poll.content?.allow_multiple && " · Multiple choice"}
            </div>
          </div>
        </div>

        {resolvedDecision && (
          <div className="decision-resolved-badge" title="Resolved decision">
            <CheckCircle size={14} />
            <span>Decision Recorded</span>
          </div>
        )}
      </div>

      {resolvedDecision && (
        <div className="poll-resolved-box">
          <Award size={16} className="text-success shrink-0" />
          <div className="text-xs">
            <strong>Outcome:</strong> {resolvedDecision.outcome}
          </div>
        </div>
      )}

      {/* Poll Options */}
      <div className="poll-options-list">
        {options.map((opt) => {
          const voteCount = opt.votes?.length || 0;
          const pct = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
          const isVoted = myVotes.includes(opt.id);
          const leading = isLeading(opt.id);

          return (
            <button
              key={opt.id}
              type="button"
              disabled={isCompleted}
              onClick={() => handleOptionClick(opt.id)}
              className={`poll-option-button ${isVoted ? "is-selected" : ""}`}
              aria-pressed={isVoted}
            >
              {/* Vote Percentage Fill Bar */}
              <div className="poll-option-fill" style={{ width: `${pct}%` }} />

              <div className="poll-option-content">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`poll-radio-indicator ${isVoted ? "checked" : ""}`}>
                    {isVoted && <Check size={12} color="#fff" />}
                  </div>
                  <span className="poll-option-label">{opt.label}</span>
                  {leading && (
                    <span className="poll-leading-badge">Leading</span>
                  )}
                </div>
                <div className="poll-option-pct">
                  <span>{pct}%</span>
                  <span className="poll-option-count">({voteCount})</span>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Host Resolve Action */}
      {isHost && !resolvedDecision && topOption && (topOption.votes?.length || 0) > 0 && onResolveDecision && (
        <div className="poll-card-footer">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => onResolveDecision(poll.id, topOption.label)}
            title="Record winning option as a Space Decision"
          >
            <Award size={14} />
            <span>Record &quot;{topOption.label}&quot; as Decision</span>
          </Button>
        </div>
      )}
    </Card>
  );
}
