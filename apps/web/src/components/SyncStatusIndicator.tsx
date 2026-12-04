"use client";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Wifi,
  WifiOff,
  RefreshCw,
  Clock,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  X,
} from "lucide-react";
import { connectivityMonitor } from "../lib/offline/connectivity";
import { syncEngine, SyncState } from "../lib/offline/sync-engine";
import { outboxRepo } from "../lib/offline/repositories/outbox-repo";
import { conflictsRepo } from "../lib/offline/repositories/conflicts-repo";
import { getOrCreateReplicaId } from "../lib/offline/outbox";
import { OutboxRecord, ConflictRecord } from "../lib/offline/types";

export interface SyncStatusIndicatorProps {
  onOpenDiagnostics?: () => void;
}

export function SyncStatusIndicator({ onOpenDiagnostics }: SyncStatusIndicatorProps = {}) {
  const [isOnline, setIsOnline] = useState(true);
  const [syncState, setSyncState] = useState<SyncState>("idle");
  const [pendingCount, setPendingCount] = useState(0);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [pendingList, setPendingList] = useState<OutboxRecord[]>([]);
  const [conflicts, setConflicts] = useState<ConflictRecord[]>([]);
  const [replicaId, setReplicaId] = useState<string>("");

  useEffect(() => {
    setReplicaId(getOrCreateReplicaId());

    const unsubConn = connectivityMonitor.subscribe((online) => {
      setIsOnline(online);
    });

    const unsubSync = syncEngine.subscribe((state, count) => {
      setSyncState(state);
      setPendingCount(count);
      conflictsRepo.getAllUnresolved().then(setConflicts).catch(() => {});
    });

    conflictsRepo.getAllUnresolved().then(setConflicts).catch(() => {});

    return () => {
      unsubConn();
      unsubSync();
    };
  }, []);

  useEffect(() => {
    if (!isDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsDrawerOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isDrawerOpen]);

  const handleOpenDrawer = async () => {
    const items = await outboxRepo.getAllPending();
    const confs = await conflictsRepo.getAllUnresolved();
    setPendingList(items);
    setConflicts(confs);
    setIsDrawerOpen(true);
  };

  const handleManualSync = async () => {
    await syncEngine.triggerSync();
    const items = await outboxRepo.getAllPending();
    const confs = await conflictsRepo.getAllUnresolved();
    setPendingList(items);
    setConflicts(confs);
  };

  const handleResolveConflict = async (conflictId: string, operationId: string) => {
    await conflictsRepo.resolveConflict(conflictId);
    await outboxRepo.remove(operationId);
    const confs = await conflictsRepo.getAllUnresolved();
    setConflicts(confs);
    const items = await outboxRepo.getAllPending();
    setPendingList(items);
  };

  // Determine pill appearance
  let pillText = "Synced";
  let pillClass = "pill-synced";
  let Icon = CheckCircle2;

  if (conflicts.length > 0) {
    pillText = `${conflicts.length} conflict${conflicts.length > 1 ? "s" : ""}`;
    pillClass = "pill-conflict";
    Icon = AlertCircle;
  } else if (!isOnline) {
    pillText = pendingCount > 0 ? `Offline (${pendingCount} queued)` : "Offline (Local Mode)";
    pillClass = "pill-offline";
    Icon = WifiOff;
  } else if (syncState === "syncing") {
    pillText = `Syncing (${pendingCount})...`;
    pillClass = "pill-syncing";
    Icon = RefreshCw;
  } else if (pendingCount > 0) {
    pillText = `${pendingCount} pending`;
    pillClass = "pill-pending";
    Icon = Clock;
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpenDrawer}
        className={`sync-status-indicator-pill ${pillClass}`}
        aria-label={pillText}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "6px",
          padding: "5px 12px",
          borderRadius: "var(--mosaic-radius-full)",
          fontSize: "0.75rem",
          fontWeight: 600,
          cursor: "pointer",
          border: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-base)",
          color: "var(--mosaic-color-text-primary)",
          boxShadow: "var(--mosaic-shadow-sm)",
          transition: "all 0.15s ease",
        }}
        title="View local-first sync & outbox status"
      >
        <Icon
          size={14}
          className={syncState === "syncing" ? "animate-spin" : ""}
          color={
            !isOnline
              ? "var(--mosaic-color-accent-coral)"
              : syncState === "syncing"
              ? "var(--mosaic-color-brand-primary)"
              : pendingCount > 0
              ? "var(--mosaic-color-accent-sun)"
              : "var(--mosaic-color-status-success)"
          }
        />
        <span>{pillText}</span>
        {pendingCount > 0 && <ChevronDown size={12} />}
      </button>

      {/* Drawer Dialog (portaled out of sticky header's backdrop-filter containing block) */}
      {isDrawerOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="mosaic-modal-backdrop"
            onClick={() => setIsDrawerOpen(false)}
          >
            <div
              className="mosaic-modal-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Local Storage & Sync Outbox"
              onClick={(e) => e.stopPropagation()}
              style={{
                maxWidth: "480px",
                padding: "20px",
              }}
            >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <RefreshCw size={18} color="var(--mosaic-color-brand-primary)" />
                <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
                  Local Storage & Sync Outbox
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsDrawerOpen(false)}
                style={{
                  background: "transparent",
                  border: "none",
                  cursor: "pointer",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              style={{
                padding: "12px",
                borderRadius: "12px",
                backgroundColor: isOnline
                  ? "var(--mosaic-color-surface-subtle)"
                  : "var(--mosaic-color-status-danger-subtle)",
                color: isOnline
                  ? "var(--mosaic-color-text-secondary)"
                  : "var(--mosaic-color-status-danger)",
                fontSize: "0.8125rem",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginBottom: "16px",
              }}
            >
              {isOnline ? (
                <>
                  <Wifi size={16} color="var(--mosaic-color-status-success)" />
                  <span>Internet connection verified. Realtime synchronization active.</span>
                </>
              ) : (
                <>
                  <WifiOff size={16} />
                  <span>Offline mode. All changes are saved durably in IndexedDB.</span>
                </>
              )}
            </div>

            {conflicts.length > 0 && (
              <div style={{ marginBottom: "16px" }}>
                <h4
                  style={{
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-status-danger)",
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    marginBottom: "8px",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <AlertCircle size={14} />
                  Conflicts Detected ({conflicts.length})
                </h4>
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {conflicts.map((c) => (
                    <div
                      key={c.conflict_id}
                      style={{
                        padding: "10px 12px",
                        borderRadius: "10px",
                        backgroundColor: "rgba(239, 68, 68, 0.08)",
                        border: "1px solid rgba(239, 68, 68, 0.25)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        fontSize: "0.8125rem",
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0, marginRight: "10px" }}>
                        <div style={{ fontWeight: 600, color: "var(--mosaic-color-status-danger)" }}>
                          {c.server_error}
                        </div>
                        <div style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                          {new Date(c.created_at).toLocaleTimeString()} • Op: {c.operation_id.slice(0, 8)}...
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleResolveConflict(c.conflict_id, c.operation_id)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: "6px",
                          backgroundColor: "var(--mosaic-color-surface-base)",
                          border: "1px solid var(--mosaic-color-border-subtle)",
                          fontSize: "0.75rem",
                          fontWeight: 500,
                          cursor: "pointer",
                        }}
                      >
                        Dismiss
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Content & Storage Availability Overview */}
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                marginBottom: "12px",
                fontSize: "0.75rem",
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: "4px" }}>Content Availability</div>
              <div style={{ color: "var(--mosaic-color-text-secondary)", display: "flex", flexDirection: "column", gap: "2px" }}>
                <div>• <strong>Space Data:</strong> Messages, polls, & checklists cached in local IndexedDB.</div>
                <div>• <strong>Media Files:</strong> Cached on view; remote assets require network.</div>
                <div>• <strong>Direct P2P:</strong> Browser-to-browser transfers stream memory-to-memory.</div>
              </div>
            </div>

            <div
              style={{
                fontSize: "0.6875rem",
                color: "var(--mosaic-color-text-muted)",
                marginBottom: "12px",
                fontFamily: "monospace",
              }}
            >
              Client Replica ID: {replicaId || "initializing..."}
            </div>

            <h4
              style={{
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "var(--mosaic-color-text-muted)",
                textTransform: "uppercase",
                letterSpacing: "0.05em",
                marginBottom: "8px",
              }}
            >
              Queued Operations ({pendingList.length})
            </h4>

            {pendingList.length === 0 ? (
              <div
                style={{
                  padding: "24px",
                  textAlign: "center",
                  borderRadius: "12px",
                  border: "1px dashed var(--mosaic-color-border-subtle)",
                  color: "var(--mosaic-color-text-muted)",
                  fontSize: "0.8125rem",
                  marginBottom: "16px",
                }}
              >
                All local changes have been confirmed by the server.
              </div>
            ) : (
              <div
                style={{
                  maxHeight: "220px",
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  marginBottom: "16px",
                }}
              >
                {pendingList.map((op) => (
                  <div
                    key={op.operation_id}
                    style={{
                      padding: "10px 12px",
                      borderRadius: "10px",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600 }}>
                        {op.operation_type.replace(/_/g, " ")}
                      </div>
                      <div
                        style={{
                          fontSize: "0.6875rem",
                          color: "var(--mosaic-color-text-muted)",
                        }}
                      >
                        {new Date(op.created_at).toLocaleTimeString()} • Status:{" "}
                        {op.status}
                      </div>
                    </div>
                    {op.last_error && (
                      <span
                        title={op.last_error}
                        style={{
                          color: "var(--mosaic-color-status-danger)",
                          display: "flex",
                          alignItems: "center",
                        }}
                      >
                        <AlertCircle size={14} />
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              {onOpenDiagnostics ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsDrawerOpen(false);
                    onOpenDiagnostics();
                  }}
                  style={{
                    padding: "8px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "transparent",
                    color: "var(--mosaic-color-text-secondary)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    fontSize: "0.8125rem",
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                  }}
                >
                  <Wifi size={14} />
                  Diagnostics
                </button>
              ) : <div />}

              <button
                type="button"
                onClick={handleManualSync}
                disabled={!isOnline || syncState === "syncing"}
                style={{
                  padding: "8px 16px",
                  borderRadius: "var(--mosaic-radius-md)",
                  backgroundColor: "var(--mosaic-color-brand-primary)",
                  color: "#ffffff",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  border: "none",
                  cursor: isOnline ? "pointer" : "not-allowed",
                  opacity: isOnline ? 1 : 0.6,
                }}
              >
                Sync Now
              </button>
            </div>
          </div>
        </div>,
          document.body
        )}
    </>
  );
}
