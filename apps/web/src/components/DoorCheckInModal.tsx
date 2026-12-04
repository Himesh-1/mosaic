"use client";

import React, { useState, useMemo } from "react";
import {
  QrCode,
  CheckCircle2,
  Users,
  Search,
  X,
  ShieldCheck,
  UserCheck,
  Clock,
  Printer,
  Sparkles,
  Volume2,
} from "lucide-react";
import { MemberProfile } from "@mosaic/contracts";
import { Button } from "./Button";

interface DoorCheckInModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceTitle: string;
  spaceId?: string;
  members: MemberProfile[];
}

export function DoorCheckInModal({
  isOpen,
  onClose,
  spaceTitle,
  spaceId,
  members,
}: DoorCheckInModalProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRole, setFilterRole] = useState<string>("all");
  const storageKey = `mosaic_door_checkin_${spaceId || spaceTitle}`;
  const [checkedInIds, setCheckedInIds] = useState<Set<string>>(() => {
    if (typeof window === "undefined") return new Set();
    try {
      const stored = localStorage.getItem(storageKey);
      if (stored) {
        return new Set(JSON.parse(stored));
      }
    } catch {
      // Ignore parse error
    }
    return new Set();
  });
  const [lastCheckedInName, setLastCheckedInName] = useState<string | null>(null);

  // Synchronize check-ins to persistent storage
  React.useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(Array.from(checkedInIds)));
    } catch {
      // Storage quota or disabled
    }
  }, [checkedInIds, storageKey]);

  // Play crisp Web Audio confirmation chime
  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(523.25, ctx.currentTime); // C5
      osc.frequency.exponentialRampToValueAtTime(1046.5, ctx.currentTime + 0.12); // C6

      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.25);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.25);
    } catch {
      // AudioContext not allowed or not supported
    }
  };

  const handleToggleCheckIn = (member: MemberProfile) => {
    setCheckedInIds((prev) => {
      const next = new Set(prev);
      if (next.has(member.user_id)) {
        next.delete(member.user_id);
      } else {
        next.add(member.user_id);
        setLastCheckedInName(member.display_name);
        playChime();
        if (typeof navigator !== "undefined" && navigator.vibrate) {
          navigator.vibrate(50);
        }
      }
      return next;
    });
  };

  const roles = useMemo(() => {
    const set = new Set<string>();
    members.forEach((m) => {
      if (m.role_tag) set.add(m.role_tag);
    });
    return Array.from(set);
  }, [members]);

  const filteredMembers = useMemo(() => {
    return members.filter((m) => {
      const matchesSearch =
        m.display_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.user_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (m.role_tag && m.role_tag.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesRole = filterRole === "all" || m.role_tag === filterRole;

      return matchesSearch && matchesRole;
    });
  }, [members, searchQuery, filterRole]);

  React.useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalMembers = members.length;
  const checkedInCount = checkedInIds.size;
  const checkInPercent = totalMembers > 0 ? Math.round((checkedInCount / totalMembers) * 100) : 0;

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="door-checkin-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "680px",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "linear-gradient(90deg, var(--mosaic-color-brand-subtle) 0%, transparent 100%)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-brand-primary)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
              }}
            >
              <ShieldCheck size={22} aria-hidden="true" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <h3 id="door-checkin-modal-title" style={{ margin: 0, fontSize: "1.125rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
                  Venue Door Check-In Gate
                </h3>
                <span
                  style={{
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                    padding: "2px 8px",
                    borderRadius: "999px",
                    backgroundColor: "var(--mosaic-color-status-success-subtle)",
                    color: "var(--mosaic-color-status-success)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  LIVE GATE
                </span>
              </div>
              <p style={{ margin: "2px 0 0", fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)" }}>
                {spaceTitle} • 1-Tap Entrance Verification
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close check-in gate"
            className="mosaic-clear-icon-btn"
            style={{
              width: "32px",
              height: "32px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        {/* Attendance Pulse Bar */}
        <div
          style={{
            padding: "16px 24px",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
            <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
              Attendance Progress: {checkedInCount} / {totalMembers} Verified
            </span>
            <span style={{ fontSize: "0.875rem", fontWeight: 800, color: "var(--mosaic-color-brand-primary)" }}>
              {checkInPercent}%
            </span>
          </div>

          <div
            style={{
              width: "100%",
              height: "8px",
              backgroundColor: "var(--mosaic-color-surface-sunken)",
              borderRadius: "999px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${checkInPercent}%`,
                height: "100%",
                background: "var(--mosaic-gradient-cool)",
                borderRadius: "999px",
                transition: "width 0.4s ease",
              }}
            />
          </div>

          {lastCheckedInName && (
            <div
              style={{
                marginTop: "10px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                fontSize: "0.75rem",
                color: "var(--mosaic-color-status-success)",
                fontWeight: 600,
              }}
            >
              <UserCheck size={14} aria-hidden="true" />
              <span>Just verified: <strong>{lastCheckedInName}</strong> ✓</span>
            </div>
          )}
        </div>

        {/* Search & Filter Toolbar */}
        <div
          style={{
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div className="mosaic-input-shell" style={{ flex: "1 1 220px", padding: "7px 12px" }}>
            <Search size={16} style={{ color: "var(--mosaic-color-text-muted)" }} aria-hidden="true" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search attendee by name, badge, or ID..."
              aria-label="Search attendees"
              style={{ fontSize: "0.875rem" }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear attendee search"
                className="mosaic-clear-icon-btn"
              >
                <X size={14} aria-hidden="true" />
              </button>
            )}
          </div>

          {roles.length > 0 && (
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value)}
              aria-label="Filter by role"
              style={{
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                borderRadius: "10px",
                padding: "8px 12px",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.8125rem",
                cursor: "pointer",
              }}
            >
              <option value="all">All Roles ({members.length})</option>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Attendees List */}
        <div style={{ flex: 1, overflowY: "auto", padding: "16px 24px", minHeight: "260px" }}>
          {filteredMembers.length === 0 ? (
            <div style={{ textAlign: "center", padding: "40px", color: "var(--mosaic-color-text-muted)" }}>
              No attendees found matching &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {filteredMembers.map((m) => {
                const isCheckedIn = checkedInIds.has(m.user_id);

                return (
                  <div
                    key={m.user_id}
                    onClick={() => handleToggleCheckIn(m)}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "12px",
                      padding: "12px 16px",
                      borderRadius: "12px",
                      backgroundColor: isCheckedIn
                        ? "var(--mosaic-color-status-success-subtle)"
                        : "var(--mosaic-color-surface-subtle)",
                      border: isCheckedIn
                        ? "1.5px solid var(--mosaic-color-status-success)"
                        : "1px solid var(--mosaic-color-border-subtle)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px", minWidth: 0 }}>
                      <div
                        style={{
                          width: "36px",
                          height: "36px",
                          borderRadius: "50%",
                          backgroundColor: isCheckedIn ? "var(--mosaic-color-action-success)" : "var(--mosaic-color-surface-container)",
                          color: isCheckedIn ? "#ffffff" : "var(--mosaic-color-text-primary)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 700,
                          fontSize: "0.875rem",
                          flexShrink: 0,
                        }}
                      >
                        {isCheckedIn ? <CheckCircle2 size={20} /> : m.display_name.slice(0, 1).toUpperCase()}
                      </div>

                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ fontSize: "0.9375rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                            {m.display_name}
                          </span>
                          {m.role_tag && (
                            <span
                              style={{
                                fontSize: "0.6875rem",
                                fontWeight: 700,
                                padding: "1px 6px",
                                borderRadius: "4px",
                                backgroundColor: "var(--mosaic-color-brand-subtle)",
                                color: "var(--mosaic-color-brand-strong)",
                                border: "1px solid var(--mosaic-color-border-subtle)",
                              }}
                            >
                              {m.role_tag}
                            </span>
                          )}
                          {m.role === "host" && (
                            <span
                              style={{
                                fontSize: "0.6875rem",
                                fontWeight: 700,
                                padding: "1px 6px",
                                borderRadius: "4px",
                                backgroundColor: "var(--mosaic-color-status-warning-subtle)",
                                color: "var(--mosaic-color-status-warning)",
                              }}
                            >
                              Host
                            </span>
                          )}
                        </div>
                        <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
                          ID: {m.user_id.slice(0, 12)}...
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      style={{
                        padding: "6px 14px",
                        borderRadius: "8px",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        border: isCheckedIn ? "none" : "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: isCheckedIn ? "var(--mosaic-color-action-success)" : "var(--mosaic-color-surface-base)",
                        color: isCheckedIn ? "#ffffff" : "var(--mosaic-color-text-primary)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        flexShrink: 0,
                      }}
                    >
                      {isCheckedIn ? (
                        <>
                          <CheckCircle2 size={14} aria-hidden="true" />
                          <span>Checked In</span>
                        </>
                      ) : (
                        <span>Tap to Check In</span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: "16px 24px",
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
            <Volume2 size={14} aria-hidden="true" />
            <span>Audio confirmation enabled</span>
          </div>

          <Button variant="secondary" size="sm" onClick={onClose}>
            <span>Done</span>
          </Button>
        </div>
      </div>
    </div>
  );
}
