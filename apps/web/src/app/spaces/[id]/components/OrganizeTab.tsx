"use client";

import React, { useState } from "react";
import { Vote, CheckSquare, Award, ShoppingBag, Compass } from "lucide-react";
import { ArtifactResponse } from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { PollCard } from "./organize/PollCard";
import { ChecklistCard } from "./organize/ChecklistCard";
import { DecisionCard } from "./organize/DecisionCard";
import { GearTracker } from "../../../../components/gear/GearTracker";
import { VisualItinerary } from "../../../../components/itinerary/VisualItinerary";

interface OrganizeTabProps {
  spaceId?: string;
  spaceTitle?: string;
  polls: ArtifactResponse[];
  checklists: ArtifactResponse[];
  decisions: ArtifactResponse[];
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  onOpenPollModal: () => void;
  onOpenChecklistModal: () => void;
  onVotePoll: (pollId: string, optionIds: string[]) => void;
  onToggleChecklistItem: (checklistId: string, itemId: string, completed: boolean) => void;
  onResolveDecision?: (pollId: string, topOption: string) => void;
}

export function OrganizeTab({
  spaceId = "space",
  spaceTitle = "Gathering",
  polls,
  checklists,
  decisions,
  currentUserId,
  isHost,
  isCompleted,
  onOpenPollModal,
  onOpenChecklistModal,
  onVotePoll,
  onToggleChecklistItem,
  onResolveDecision,
}: OrganizeTabProps) {
  const [subView, setSubView] = useState<"polls" | "gear" | "itinerary">("polls");
  const totalItems = polls.length + checklists.length + decisions.length;

  return (
    <div className="organize-tab-content">
      {/* Sub-view switcher */}
      <div className="mosaic-pill-row" style={{ marginBottom: "16px" }}>
        <button
          type="button"
          onClick={() => setSubView("polls")}
          className={`mosaic-pill ${subView === "polls" ? "is-active" : ""}`}
        >
          <Vote size={15} aria-hidden="true" />
          <span>Polls &amp; Tasks</span>
          {totalItems > 0 && (
            <span
              style={{
                fontSize: "0.6875rem",
                padding: "1px 6px",
                borderRadius: "10px",
                backgroundColor:
                  subView === "polls"
                    ? "rgba(255, 255, 255, 0.22)"
                    : "var(--mosaic-color-surface-base)",
                color:
                  subView === "polls"
                    ? "#ffffff"
                    : "var(--mosaic-color-text-secondary)",
              }}
            >
              {totalItems}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setSubView("gear")}
          className={`mosaic-pill ${subView === "gear" ? "is-active" : ""}`}
        >
          <ShoppingBag size={15} aria-hidden="true" />
          <span>Gear &amp; Potluck Tracker</span>
        </button>

        <button
          type="button"
          onClick={() => setSubView("itinerary")}
          className={`mosaic-pill ${subView === "itinerary" ? "is-active" : ""}`}
        >
          <Compass size={15} aria-hidden="true" />
          <span>Visual Itinerary</span>
        </button>
      </div>

      {subView === "gear" && (
        <GearTracker spaceId={spaceId} isHost={isHost} />
      )}

      {subView === "itinerary" && (
        <VisualItinerary spaceId={spaceId} spaceTitle={spaceTitle} isHost={isHost} />
      )}

      {subView === "polls" && (
        <>
          {/* Header Row */}
          <div className="organize-header-row">
            <div>
              <h2 className="text-base font-semibold">Decisions &amp; Organization</h2>
              <p className="text-xs text-muted">Group polls, checklists, and recorded decisions.</p>
            </div>
            {!isCompleted && (
              <div className="flex items-center gap-2">
                <Button variant="secondary" size="sm" onClick={onOpenPollModal}>
                  <Vote size={16} />
                  <span>New Poll</span>
                </Button>
                <Button variant="secondary" size="sm" onClick={onOpenChecklistModal}>
                  <CheckSquare size={16} />
                  <span>New Checklist</span>
                </Button>
              </div>
            )}
          </div>

      {totalItems === 0 ? (
        <div className="organize-empty-state">
          <Vote size={40} className="opacity-30 mb-2" />
          <p className="font-semibold text-sm">No polls or tasks yet</p>
          <p className="text-xs text-muted">Create a poll to take a group vote or a checklist for shared tasks.</p>
        </div>
      ) : (
        <div className="organize-sections-stack">
          {/* Decisions Section */}
          {decisions.length > 0 && (
            <div className="organize-section">
              <div className="section-title-row">
                <Award size={16} className="text-success" />
                <h3 className="section-title-text">Recorded Decisions ({decisions.length})</h3>
              </div>
              <div className="organize-cards-list">
                {decisions.map((decision) => (
                  <DecisionCard key={decision.id} decision={decision} />
                ))}
              </div>
            </div>
          )}

          {/* Polls Section */}
          {polls.length > 0 && (
            <div className="organize-section">
              <div className="section-title-row">
                <Vote size={16} className="text-accent" />
                <h3 className="section-title-text">Polls ({polls.length})</h3>
              </div>
              <div className="organize-cards-list">
                {polls.map((poll) => (
                  <PollCard
                    key={poll.id}
                    poll={poll}
                    currentUserId={currentUserId}
                    isHost={isHost}
                    isCompleted={isCompleted}
                    onVote={onVotePoll}
                    onResolveDecision={onResolveDecision}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Checklists Section */}
          {checklists.length > 0 && (
            <div className="organize-section">
              <div className="section-title-row">
                <CheckSquare size={16} className="text-primary" />
                <h3 className="section-title-text">Checklists ({checklists.length})</h3>
              </div>
              <div className="organize-cards-list">
                {checklists.map((checklist) => (
                  <ChecklistCard
                    key={checklist.id}
                    checklist={checklist}
                    isCompleted={isCompleted}
                    onToggleItem={onToggleChecklistItem}
                  />
                ))}
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}
