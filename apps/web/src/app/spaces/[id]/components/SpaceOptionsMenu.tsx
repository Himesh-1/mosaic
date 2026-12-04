"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  MoreVertical,
  Megaphone,
  Sparkles,
  HelpCircle,
  Settings,
  Shield,
  RefreshCw,
  Activity,
  X,
  MonitorPlay,
  ShieldCheck,
  Archive,
  Timer,
  Ghost,
  Compass,
  Cpu,
  SlidersHorizontal,
} from "lucide-react";
import { downloadMemoryCapsuleHtml } from "../../../../lib/memoryCapsuleExporter";
import { useToast } from "../../../../context/ToastContext";

interface SpaceOptionsMenuProps {
  spaceId?: string;
  isHost: boolean;
  isCompleted: boolean;
  spaceType?: string;
  template?: string;
  enabledCapabilities?: string[];
  onOpenAnnouncement: () => void;
  onOpenSummary: () => void;
  onOpenTour?: () => void;
  onOpenSettings: () => void;
  onOpenCompleteModal: () => void;
  onReopenSpace: () => void;
  isReopening?: boolean;
  onOpenDiagnostics?: () => void;
  onOpenDoorCheckIn?: () => void;
  onOpenAutoDestruct?: () => void;
  onOpenGhostMode?: () => void;
  onOpenRadar?: () => void;
  onOpenNfc?: () => void;
  onOpenManageModules?: () => void;
}

export function SpaceOptionsMenu({
  spaceId,
  isHost,
  isCompleted,
  spaceType,
  template,
  enabledCapabilities,
  onOpenAnnouncement,
  onOpenSummary,
  onOpenTour,
  onOpenSettings,
  onOpenCompleteModal,
  onReopenSpace,
  isReopening = false,
  onOpenDiagnostics,
  onOpenDoorCheckIn,
  onOpenAutoDestruct,
  onOpenGhostMode,
  onOpenRadar,
  onOpenNfc,
  onOpenManageModules,
}: SpaceOptionsMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isExportingCapsule, setIsExportingCapsule] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  const handleDownloadCapsule = async () => {
    if (!spaceId) return;
    setIsExportingCapsule(true);
    try {
      await downloadMemoryCapsuleHtml(spaceId);
      setIsOpen(false);
    } catch (err: any) {
      toast.error(err.message || "Failed to download memory capsule.");
    } finally {
      setIsExportingCapsule(false);
    }
  };

  // Close on click outside or Escape
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const handleAction = (callback: () => void) => {
    setIsOpen(false);
    callback();
  };

  return (
    <div className="space-options-menu-wrapper" ref={menuRef}>
      <button
        type="button"
        className="icon-action-btn space-options-trigger"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Space Options and Settings"
        aria-haspopup="true"
        aria-expanded={isOpen}
        title="More Space Options"
      >
        <MoreVertical size={18} />
      </button>

      {isOpen && (
        <div
          className="space-options-dropdown"
          role="menu"
          aria-label="Space Management Options"
        >
          <div className="space-options-header">
            <span>Space Management</span>
            <button
              type="button"
              className="space-options-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close menu"
            >
              <X size={14} />
            </button>
          </div>

          <div className="space-options-list">
            {/* Host: Manage Modules / Component Selection Box (Prominently at TOP for hosts) */}
            {isHost && onOpenManageModules && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenManageModules)}
                style={{ backgroundColor: "var(--mosaic-color-brand-subtle)" }}
              >
                <div
                  className="option-icon-wrap brand"
                  style={{ backgroundColor: "var(--mosaic-color-brand-subtle)", color: "var(--mosaic-color-brand-strong)" }}
                >
                  <SlidersHorizontal size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title" style={{ fontWeight: 700, color: "var(--mosaic-color-brand-primary)" }}>
                    Customize Components &amp; Modules
                  </span>
                  <span className="option-desc">Add or remove modular add-ons from the catalog</span>
                </div>
              </button>
            )}

            {/* Stage Projector Wall (Events only) */}
            {spaceId && (spaceType === "event" || ["event", "conference", "hackathon", "wedding"].includes(template || "") || enabledCapabilities?.includes("event") || enabledCapabilities?.includes("expo")) && (
              <a
                href={`/spaces/${spaceId}/projector`}
                target="_blank"
                rel="noreferrer"
                className="space-option-item"
                role="menuitem"
                onClick={() => setIsOpen(false)}
                style={{ textDecoration: "none" }}
              >
                <div className="option-icon-wrap brand">
                  <MonitorPlay size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Stage Projector Wall</span>
                  <span className="option-desc">Fullscreen auditorium display for photos, polls & QR</span>
                </div>
              </a>
            )}

            {/* Door Gate Check-In Scanner (Events only & Host Only) */}
            {isHost && onOpenDoorCheckIn && (spaceType === "event" || ["event", "conference", "hackathon", "wedding"].includes(template || "") || enabledCapabilities?.includes("event")) && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenDoorCheckIn)}
              >
                <div className="option-icon-wrap brand" style={{ backgroundColor: "var(--mosaic-color-brand-subtle)", color: "var(--mosaic-color-brand-strong)" }}>
                  <ShieldCheck size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Door Gate Check-In</span>
                  <span className="option-desc">Verify attendee tickets & track arrival stats</span>
                </div>
              </button>
            )}

            {/* Host Announcement */}
            {isHost && !isCompleted && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenAnnouncement)}
              >
                <div className="option-icon-wrap brand">
                  <Megaphone size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Make Announcement</span>
                  <span className="option-desc">Pin a priority note to all squad members</span>
                </div>
              </button>
            )}

            {/* Recap & Memory */}
            <button
              type="button"
              className="space-option-item"
              role="menuitem"
              onClick={() => handleAction(onOpenSummary)}
            >
              <div className="option-icon-wrap sun">
                <Sparkles size={16} />
              </div>
              <div className="option-text">
                <span className="option-title">Memory Recap & Summary</span>
                <span className="option-desc">View timeline archive, photos, and decisions</span>
              </div>
            </button>

            {/* Standalone HTML Memory Capsule */}
            {spaceId && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={handleDownloadCapsule}
                disabled={isExportingCapsule}
              >
                <div
                  className="option-icon-wrap brand"
                  style={{ backgroundColor: "var(--mosaic-color-brand-lavender-subtle)", color: "var(--mosaic-color-brand-secondary)" }}
                >
                  <Archive size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">
                    {isExportingCapsule ? "Exporting..." : "Export Memory Capsule (.html)"}
                  </span>
                  <span className="option-desc">Standalone offline-viewable interactive archive</span>
                </div>
              </button>
            )}

            {/* Ghost / Burner Mode */}
            {onOpenGhostMode && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenGhostMode)}
              >
                <div
                  className="option-icon-wrap brand"
                  style={{ backgroundColor: "var(--mosaic-color-brand-lavender-subtle)", color: "var(--mosaic-color-brand-secondary)" }}
                >
                  <Ghost size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Ghost / Burner Mode</span>
                  <span className="option-desc">Toggle anonymous identity &amp; mask profile</span>
                </div>
              </button>
            )}

            {/* Rendezvous Radar Compass */}
            {onOpenRadar && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenRadar)}
              >
                <div
                  className="option-icon-wrap brand"
                  style={{ backgroundColor: "var(--mosaic-color-status-success-subtle)", color: "var(--mosaic-color-status-success)" }}
                >
                  <Compass size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Rendezvous Radar</span>
                  <span className="option-desc">Off-grid compass heading &amp; distance to pin</span>
                </div>
              </button>
            )}

            {/* WebNFC Tap-to-Join */}
            {onOpenNfc && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenNfc)}
              >
                <div
                  className="option-icon-wrap brand"
                  style={{ backgroundColor: "var(--mosaic-color-status-info-subtle)", color: "var(--mosaic-color-status-info)" }}
                >
                  <Cpu size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">NFC Tap-to-Join</span>
                  <span className="option-desc">Scan or write wristbands/tokens for physical tap</span>
                </div>
              </button>
            )}

            {/* Onboarding Tour */}
            {onOpenTour && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenTour)}
              >
                <div className="option-icon-wrap subtle">
                  <HelpCircle size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Space Tour & Guide</span>
                  <span className="option-desc">Interactive walkthrough of this Space</span>
                </div>
              </button>
            )}

            {/* Network & Peer Diagnostics */}
            {onOpenDiagnostics && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenDiagnostics)}
              >
                <div className="option-icon-wrap subtle">
                  <Activity size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Network & Peer Mesh Diagnostics</span>
                  <span className="option-desc">WebRTC connectivity, latency, and mesh status</span>
                </div>
              </button>
            )}

            {/* Host: Auto-Destruct & Lifespan */}
            {isHost && onOpenAutoDestruct && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenAutoDestruct)}
              >
                <div
                  className="option-icon-wrap danger"
                  style={{ backgroundColor: "var(--mosaic-color-status-danger-subtle)", color: "var(--mosaic-color-status-danger)" }}
                >
                  <Timer size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Auto-Destruct &amp; Lifespan</span>
                  <span className="option-desc">Set self-destruct timer or purge records</span>
                </div>
              </button>
            )}


            {/* Host Settings */}
            {isHost && (
              <button
                type="button"
                className="space-option-item"
                role="menuitem"
                onClick={() => handleAction(onOpenSettings)}
              >
                <div className="option-icon-wrap subtle">
                  <Settings size={16} />
                </div>
                <div className="option-text">
                  <span className="option-title">Space Settings</span>
                  <span className="option-desc">Title, description, expiration, and theme</span>
                </div>
              </button>
            )}

            {/* Destructive / Status Action: Wrap Up or Reopen */}
            {isHost && (
              <div className="space-option-divider">
                {isCompleted ? (
                  <button
                    type="button"
                    className="space-option-item action-reopen"
                    role="menuitem"
                    onClick={() => handleAction(onReopenSpace)}
                    disabled={isReopening}
                  >
                    <div className="option-icon-wrap success">
                      <RefreshCw size={16} className={isReopening ? "spin" : ""} />
                    </div>
                    <div className="option-text">
                      <span className="option-title">Reopen Space</span>
                      <span className="option-desc">Resume collaboration and active sharing</span>
                    </div>
                  </button>
                ) : (
                  <button
                    type="button"
                    className="space-option-item action-danger"
                    role="menuitem"
                    onClick={() => handleAction(onOpenCompleteModal)}
                  >
                    <div className="option-icon-wrap danger">
                      <Shield size={16} />
                    </div>
                    <div className="option-text">
                      <span className="option-title">Complete Space</span>
                      <span className="option-desc">Archive as permanent read-only memory</span>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
