"use client";

import React, { useEffect, useState } from "react";
import {
  CheckSquare,
  Clock,
  FileUp,
  Megaphone,
  MessageSquare,
  Sparkles,
  UserPlus,
  Vote,
} from "lucide-react";
import { ActivityEventResponse } from "@mosaic/contracts";
import { Avatar } from "../../../../../components/Avatar";

interface ActivityEventCardProps {
  event: ActivityEventResponse;
  isLast?: boolean;
}

function getEventBadgeMeta(type: string, data: Record<string, any>) {
  if (type === "announcement.created" || (type === "artifact.created" && data.type === "announcement")) {
    return {
      icon: Megaphone,
      tone: "amber",
      label: "Announcement",
    };
  }
  if (type === "decision.recorded" || (type === "artifact.created" && data.type === "decision")) {
    return {
      icon: Sparkles,
      tone: "emerald",
      label: "Decision",
    };
  }
  if (type === "poll.voted" || (type === "artifact.created" && data.type === "poll")) {
    return {
      icon: Vote,
      tone: "indigo",
      label: "Poll",
    };
  }
  if (type === "checklist.updated" || (type === "artifact.created" && data.type === "checklist")) {
    return {
      icon: CheckSquare,
      tone: "sky",
      label: "Checklist",
    };
  }
  if (type === "artifact.created" && data.type === "file") {
    return {
      icon: FileUp,
      tone: "coral",
      label: "Media",
    };
  }
  if (type === "membership.joined" || type === "membership.removed") {
    return {
      icon: UserPlus,
      tone: "teal",
      label: "Members",
    };
  }
  if (type === "artifact.created" && data.type === "message") {
    return {
      icon: MessageSquare,
      tone: "slate",
      label: "Message",
    };
  }
  return {
    icon: Sparkles,
    tone: "indigo",
    label: "Update",
  };
}

export function ActivityEventCard({ event, isLast = false }: ActivityEventCardProps) {
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    setHasHydrated(true);
  }, []);

  const renderEventDescription = (type: string, data: Record<string, any>) => {
    switch (type) {
      case "space.created":
        return `created the Space "${data.title || ""}"`;
      case "space.updated":
        return `updated Space settings`;
      case "space.completed":
        return `completed this Space and preserved it as a shared memory`;
      case "space.reopened":
        return `reopened this Space`;
      case "membership.joined":
        return `joined the Space as ${data.role || "member"}`;
      case "membership.removed":
        return `removed ${data.removed_display_name || "a member"} from the Space`;
      case "announcement.created":
        return `posted an announcement`;
      case "decision.recorded":
        return `recorded a decision → ${data.outcome}`;
      case "message.updated":
        return `edited a message`;
      case "message.deleted":
        return `deleted a message`;
      case "reaction.created":
        return `reacted ${data.emoji} to a message`;
      case "reaction.deleted":
        return `removed a reaction`;
      case "artifact.created":
        if (data.type === "message")
          return `sent a message: "${data.text?.slice(0, 60)}${data.text?.length > 60 ? "…" : ""}"`;
        if (data.type === "poll") return `created a poll: "${data.question}"`;
        if (data.type === "checklist")
          return `created a checklist: "${data.title}"`;
        if (data.type === "file")
          return `uploaded a file: "${data.original_name}"`;
        if (data.type === "announcement")
          return `posted an announcement: "${data.title}"`;
        if (data.type === "decision")
          return `recorded a decision: "${data.title}"`;
        return `shared an update`;
      case "poll.voted":
        return `voted on poll "${data.poll_question || "Poll"}"`;
      case "checklist.updated":
        return `${data.completed ? "completed" : "unchecked"} "${data.item_text}" in ${data.checklist_title}`;
      default:
        return `shared an update`;
    }
  };

  const badge = getEventBadgeMeta(event.type, event.data);
  const BadgeIcon = badge.icon;

  return (
    <div className={`tl-event-row ${isLast ? "tl-event-row--last" : ""}`}>
      {/* Timeline Track & Avatar Node */}
      <div className="tl-event-track" aria-hidden="true">
        <div className="tl-event-node">
          <Avatar name={event.actor.display_name} size="md" />
          <span className={`tl-event-node-badge tl-tone--${badge.tone}`}>
            <BadgeIcon size={10} />
          </span>
        </div>
        {!isLast && <div className="tl-event-line" />}
      </div>

      {/* Event Content Card */}
      <div className="tl-event-card">
        <div className="tl-event-header">
          <div className="tl-event-headline">
            <p className="activity-event-card__description">
              <strong className="activity-event-card__actor">
                {event.actor.display_name}
              </strong>{" "}
              <span className="activity-event-card__action">
                {renderEventDescription(event.type, event.data)}
              </span>
            </p>
          </div>
          <div className="tl-event-meta">
            <span className={`tl-event-pill tl-tone--${badge.tone}`}>
              {badge.label}
            </span>
            <time
              className="activity-event-card__time"
              dateTime={hasHydrated ? event.occurred_at : undefined}
            >
              <Clock size={11} />
              <span>
                {hasHydrated
                  ? new Date(event.occurred_at).toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })
                  : "Local time"}
              </span>
            </time>
          </div>
        </div>

        {/* Event Content Highlights */}
        {event.type === "announcement.created" && (
          <div className="activity-announcement-highlight">
            <div className="activity-event-card__highlight-title">
              {event.data.title}
            </div>
            {event.data.body && (
              <p className="activity-event-card__highlight-description">
                {event.data.body}
              </p>
            )}
          </div>
        )}

        {event.type === "decision.recorded" && (
          <div className="activity-decision-highlight">
            <div className="activity-event-card__decision-eyebrow">
              Recorded Decision
            </div>
            <div className="activity-event-card__highlight-title">
              {event.data.title}
            </div>
            <div className="activity-event-card__decision-outcome">
              Result: {event.data.outcome}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
