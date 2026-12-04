"use client";

import React, { useState, useEffect, useCallback } from "react";
import { AlertTriangle, Check, RefreshCw, X } from "lucide-react";
import { conflictsRepo } from "../lib/offline/repositories/conflicts-repo";
import { outboxRepo } from "../lib/offline/repositories/outbox-repo";
import { syncEngine } from "../lib/offline/sync-engine";
import { ConflictRecord } from "../lib/offline/types";

export interface ConflictBannerProps {
  spaceId: string;
}

export function ConflictBanner({ spaceId }: ConflictBannerProps) {
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);

  const loadConflicts = useCallback(async () => {
    try {
      const items = await conflictsRepo.getConflictsBySpace(spaceId);
      setConflicts(items);
    } catch {
      // Ignore in non-browser env
    }
  }, [spaceId]);

  useEffect(() => {
    loadConflicts();
    const interval = setInterval(loadConflicts, 3000);
    return () => clearInterval(interval);
  }, [loadConflicts]);

  if (conflicts.length === 0) return null;

  const handleDismiss = async (conflictId: string, operationId: string) => {
    await conflictsRepo.resolveConflict(conflictId);
    await outboxRepo.remove(operationId);
    await loadConflicts();
  };

  const handleRetry = async () => {
    await syncEngine.triggerSync(spaceId);
    await loadConflicts();
  };

  return (
    <div
      style={{
        margin: "12px 0",
        padding: "14px 16px",
        borderRadius: "var(--mosaic-radius-lg, 12px)",
        backgroundColor: "rgba(239, 68, 68, 0.08)",
        border: "1px solid rgba(239, 68, 68, 0.25)",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <AlertTriangle
            size={18}
            color="var(--mosaic-color-status-danger, #ef4444)"
          />
          <span
            style={{
              fontWeight: 600,
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-primary)",
            }}
          >
            Version Conflict Detected ({conflicts.length})
          </span>
        </div>
        <button
          type="button"
          onClick={handleRetry}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "5px",
            background: "transparent",
            border: "none",
            color: "var(--mosaic-color-brand-primary, #6366f1)",
            fontSize: "0.75rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <RefreshCw size={13} />
          Retry Sync
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {conflicts.map((c) => (
          <div
            key={c.conflict_id}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "8px 12px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-surface-base, #ffffff)",
              border: "1px solid var(--mosaic-color-border-subtle, #e5e7eb)",
              fontSize: "0.8125rem",
            }}
          >
            <div style={{ flex: 1, minWidth: 0, marginRight: "12px" }}>
              <div
                style={{
                  fontWeight: 500,
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                {c.server_error}
              </div>
              <div
                style={{
                  fontSize: "0.6875rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Occurred at {new Date(c.created_at).toLocaleTimeString()}. Your
                local edit has been preserved.
              </div>
            </div>
            <button
              type="button"
              onClick={() => handleDismiss(c.conflict_id, c.operation_id)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                padding: "4px 8px",
                borderRadius: "6px",
                backgroundColor: "var(--mosaic-color-surface-subtle, #f3f4f6)",
                border: "1px solid var(--mosaic-color-border-subtle, #e5e7eb)",
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-secondary)",
                cursor: "pointer",
              }}
              title="Dismiss conflict and accept server state"
            >
              <Check size={12} />
              Dismiss
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
