"use client";

import React from "react";
import { CheckCircle2, Clock } from "lucide-react";
import { ArtifactResponse } from "@mosaic/contracts";
import { Card } from "../../../../../components/Card";
import { Avatar } from "../../../../../components/Avatar";

interface DecisionCardProps {
  decision: ArtifactResponse;
}

export function DecisionCard({ decision }: DecisionCardProps) {
  return (
    <Card padding="md" className="decision-card">
      <div className="flex items-start gap-3">
        <div className="decision-icon-badge">
          <CheckCircle2 size={20} className="text-success" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-1">
            <h4 className="decision-card-title">{decision.content?.title}</h4>
            <span className="text-xs text-muted flex items-center gap-1 shrink-0">
              <Clock size={12} />
              <span>{new Date(decision.created_at).toLocaleDateString()}</span>
            </span>
          </div>

          <div className="decision-outcome-box">
            <strong>Resolved:</strong> {decision.content?.outcome}
          </div>

          <div className="decision-card-author">
            <Avatar name={decision.creator?.display_name || "Host"} size="sm" />
            <span className="text-xs text-secondary">Decided by {decision.creator.display_name}</span>
          </div>
        </div>
      </div>
    </Card>
  );
}
