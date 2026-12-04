"use client";

import React, { useEffect, useState } from "react";
import { Clock } from "lucide-react";
import { ActivityEventResponse } from "@mosaic/contracts";
import { Card } from "../../../../../components/Card";
import { Avatar } from "../../../../../components/Avatar";

interface ActivityEventCardProps {
  event: ActivityEventResponse;
}

export function ActivityEventCard({ event }: ActivityEventCardProps) {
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
        return `posted an announcement: "${data.title}"`;
      case "decision.recorded":
        return `recorded a decision: "${data.title}" → ${data.outcome}`;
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
          return `sent a message: "${data.text?.slice(0, 50)}${data.text?.length > 50 ? "..." : ""}"`;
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
        return `${data.completed ? "completed" : "uncompleted"} "${data.item_text}" in ${data.checklist_title}`;
      default:
        return `shared an update`;
    }
  };

  return (
    <Card padding="md" className="activity-event-card">
      <div className="activity-event-card__layout">
        <Avatar name={event.actor.display_name} size="md" />
        <div className="activity-event-card__body">
          <div className="activity-event-card__header">
            <p className="activity-event-card__description">
              <strong className="activity-event-card__actor">
                {event.actor.display_name}
              </strong>{" "}
              <span className="activity-event-card__action">
                {renderEventDescription(event.type, event.data)}
              </span>
            </p>
            <time
              className="activity-event-card__time"
              dateTime={hasHydrated ? event.occurred_at : undefined}
            >
              <Clock size={12} />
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

          {/* Event Content Highlights */}
          {event.type === "announcement.created" && (
            <div className="activity-announcement-highlight">
              <div className="activity-event-card__highlight-title">
                {event.data.title}
              </div>
              <p className="activity-event-card__highlight-description">
                {event.data.body}
              </p>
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
    </Card>
  );
}
