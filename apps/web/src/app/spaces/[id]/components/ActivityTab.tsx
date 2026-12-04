"use client";

import React from "react";
import {
  MessageSquare,
  UploadCloud,
  Wifi,
  Vote,
  CheckSquare,
  Sparkles,
  Activity,
  Megaphone,
} from "lucide-react";
import { ActivityEventResponse, ArtifactResponse } from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { ActivityEventCard } from "./activity/ActivityEventCard";

interface ActivityTabProps {
  events: ActivityEventResponse[];
  artifacts: ArtifactResponse[];
  isCompleted: boolean;
  onNavigateTab: (tab: "chat" | "gallery" | "organize" | "people") => void;
  onOpenUpload: () => void;
  onOpenDirectTransfer: () => void;
  onOpenPollModal: () => void;
  onOpenChecklistModal: () => void;
  onOpenSummary: () => void;
}

export function ActivityTab({
  events,
  artifacts,
  isCompleted,
  onNavigateTab,
  onOpenUpload,
  onOpenDirectTransfer,
  onOpenPollModal,
  onOpenChecklistModal,
  onOpenSummary,
}: ActivityTabProps) {
  // Find latest announcement
  const announcements = artifacts.filter((a) => a.type === "announcement");
  const latestAnnouncement = announcements.length > 0 ? announcements[announcements.length - 1] : null;

  return (
    <div className="activity-tab-content">
      {/* Pinned Announcement */}
      {latestAnnouncement && (
        <div className="pinned-announcement-card" role="region" aria-label="Pinned Announcement">
          <div className="pinned-announcement-badge">
            <Megaphone size={14} />
            <span>Announcement</span>
          </div>
          <h3 className="pinned-announcement-title">{latestAnnouncement.content?.title}</h3>
          <p className="pinned-announcement-body">{latestAnnouncement.content?.body}</p>
        </div>
      )}

      {/* Quick Actions Row */}
      {!isCompleted ? (
        <div className="quick-actions-bar">
          <Button variant="primary" size="md" onClick={() => onNavigateTab("chat")}>
            <MessageSquare size={16} />
            <span>Message</span>
          </Button>
          <Button variant="secondary" size="md" onClick={onOpenUpload}>
            <UploadCloud size={16} />
            <span>Upload Media</span>
          </Button>
          <Button variant="secondary" size="md" onClick={onOpenDirectTransfer}>
            <Wifi size={16} />
            <span>Direct Transfer</span>
          </Button>
          <Button variant="secondary" size="md" onClick={onOpenPollModal}>
            <Vote size={16} />
            <span>Create Poll</span>
          </Button>
          <Button variant="secondary" size="md" onClick={onOpenChecklistModal}>
            <CheckSquare size={16} />
            <span>Create Checklist</span>
          </Button>
        </div>
      ) : (
        <div className="activity-completed-prompt">
          <div className="flex items-center gap-2">
            <Sparkles size={18} className="text-primary" />
            <span className="text-sm">Explore the complete history and milestones of this Space below.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenSummary}>
            <span>View Recap</span>
          </Button>
        </div>
      )}

      {/* Event Timeline */}
      <div className="activity-timeline-feed">
        {events.length === 0 ? (
          <div className="activity-empty-state">
            <Activity size={32} className="opacity-40 mb-2" />
            <p className="font-semibold text-sm">No activity yet</p>
            <p className="text-xs text-muted">Share a message, photo, or poll to get things started.</p>
          </div>
        ) : (
          events.map((event, idx) => (
            <ActivityEventCard
              key={event.event_id}
              event={event}
              isLast={idx === events.length - 1}
            />
          ))
        )}
      </div>
    </div>
  );
}
