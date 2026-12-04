"use client";

import React from "react";
import { CheckSquare, Square } from "lucide-react";
import { ArtifactResponse, ChecklistItem } from "@mosaic/contracts";
import { Card } from "../../../../../components/Card";
import { Avatar } from "../../../../../components/Avatar";

interface ChecklistCardProps {
  checklist: ArtifactResponse;
  isCompleted: boolean;
  onToggleItem: (checklistId: string, itemId: string, completed: boolean) => void;
}

export function ChecklistCard({
  checklist,
  isCompleted,
  onToggleItem,
}: ChecklistCardProps) {
  const items: ChecklistItem[] = checklist.content?.items || [];
  const totalCount = items.length;
  const completedCount = items.filter((i) => i.completed).length;
  const pct = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  return (
    <Card padding="lg" className="checklist-card">
      <div className="checklist-card-header">
        <div className="flex items-start gap-3">
          <Avatar name={checklist.creator.display_name} size="md" />
          <div>
            <h4 className="checklist-title">
              {checklist.content?.title}
              {checklist.content?.is_optimistic && (
                <span
                  style={{
                    fontSize: "0.6875rem",
                    marginLeft: "8px",
                    color: "var(--mosaic-color-brand-primary)",
                    fontWeight: 500,
                  }}
                >
                  (Queued)
                </span>
              )}
            </h4>
            <div className="checklist-meta-text">
              By {checklist.creator.display_name} · {completedCount} of {totalCount} completed ({pct}%)
            </div>
          </div>
        </div>
      </div>

      {/* Progress Bar */}
      <div
        className="checklist-progress-bar-track"
        role="progressbar"
        aria-label={`${checklist.content?.title || "Checklist"} progress`}
        aria-valuemin={0}
        aria-valuemax={Math.max(totalCount, 1)}
        aria-valuenow={completedCount}
      >
        <div
          className="checklist-progress-bar-fill"
          style={{ width: `${pct}%` }}
        />
      </div>

      {/* Items List */}
      <div className="checklist-items-list">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={isCompleted}
            onClick={() => !isCompleted && onToggleItem(checklist.id, item.id, !item.completed)}
            className={`checklist-item-row ${item.completed ? "is-completed" : ""}`}
            aria-label={`${item.text}, ${item.completed ? "completed" : "not completed"}`}
            aria-pressed={Boolean(item.completed)}
          >
            <div className="checklist-checkbox-icon">
              {item.completed ? (
                <CheckSquare size={18} className="text-primary" />
              ) : (
                <Square size={18} className="text-muted" />
              )}
            </div>
            <span className="checklist-item-text">{item.text}</span>
          </button>
        ))}
      </div>
    </Card>
  );
}
