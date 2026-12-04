"use client";

import React, { useState } from "react";
import {
  X,
  Sparkles,
  Users,
  MessageSquare,
  Image as ImageIcon,
  Vote,
  CheckSquare,
  Clock,
  Download,
  Calendar,
  CheckCircle2,
  Award,
  FileSpreadsheet,
  Printer,
  FolderDown,
  FileText,
  Archive,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "./Button";
import { Card } from "./Card";
import { api } from "../lib/api";
import { downloadMemoryCapsuleHtml } from "../lib/memoryCapsuleExporter";
import { SpaceSummaryDetailResponse } from "@mosaic/contracts";
import { useToast } from "../context/ToastContext";

interface SpaceSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
}

export const SpaceSummaryModal: React.FC<SpaceSummaryModalProps> = ({
  isOpen,
  onClose,
  spaceId,
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingRoster, setIsExportingRoster] = useState(false);
  const [isDownloadingMedia, setIsDownloadingMedia] = useState(false);
  const [isExportingCapsule, setIsExportingCapsule] = useState(false);
  const { toast } = useToast();

  const {
    data: summary,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["space-summary", spaceId],
    queryFn: () => api.getSpaceSummary(spaceId),
    enabled: isOpen && !!spaceId,
  });

  if (!isOpen) return null;

  const handleExportCapsule = async () => {
    setIsExportingCapsule(true);
    try {
      await downloadMemoryCapsuleHtml(spaceId);
      toast.success("Memory capsule downloaded.");
    } catch (err: any) {
      toast.error(err.message || "Failed to download memory capsule.");
    } finally {
      setIsExportingCapsule(false);
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const exportData = await api.exportSpace(spaceId);
      const dataStr =
        "data:text/json;charset=utf-8," +
        encodeURIComponent(JSON.stringify(exportData, null, 2));
      const downloadAnchor = document.createElement("a");
      const safeTitle = (exportData.space?.title || "space")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "-");
      downloadAnchor.setAttribute("href", dataStr);
      downloadAnchor.setAttribute(
        "download",
        `mosaic-${safeTitle}-archive.json`,
      );
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      toast.success("Space archive exported successfully.");
    } catch (err: any) {
      toast.error(err.message || "Failed to export Space archive.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportRosterCSV = async () => {
    setIsExportingRoster(true);
    try {
      const res = await api.getMembers(spaceId);
      const memberList: any[] = res.members || [];
      const headers = ["Name", "Role Badge", "Role", "User ID", "Joined At"];
      const rows = memberList.map((m: any) => [
        `"${(m.display_name || "Anonymous").replace(/"/g, '""')}"`,
        `"${(m.role_tag || "General Attendee").replace(/"/g, '""')}"`,
        `"${(m.role || "member").replace(/"/g, '""')}"`,
        `"${m.user_id || ""}"`,
        `"${m.joined_at ? new Date(m.joined_at).toISOString() : ""}"`,
      ]);
      const csvContent =
        "data:text/csv;charset=utf-8," +
        [headers.join(","), ...rows.map((r: string[]) => r.join(","))].join("\n");
      const encodedUri = encodeURI(csvContent);
      const link = document.createElement("a");
      const safeTitle = (summary?.title || "event").toLowerCase().replace(/[^a-z0-9]/g, "-");
      link.setAttribute("href", encodedUri);
      link.setAttribute("download", `${safeTitle}-attendee-roster.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Attendee roster CSV exported.");
    } catch (err: any) {
      toast.error(err.message || "Failed to export attendee roster CSV.");
    } finally {
      setIsExportingRoster(false);
    }
  };

  const handleExportMediaVault = async () => {
    if (!summary?.media_previews || summary.media_previews.length === 0) {
      toast.info("No media uploaded to this Space yet.");
      return;
    }
    setIsDownloadingMedia(true);
    try {
      for (let i = 0; i < summary.media_previews.length; i++) {
        const item = summary.media_previews[i];
        const url = item.download_url || item.thumbnail_url;
        if (url) {
          const a = document.createElement("a");
          a.href = url;
          a.download = item.name || `media-item-${i + 1}`;
          a.target = "_blank";
          document.body.appendChild(a);
          a.click();
          a.remove();
          await new Promise((res) => setTimeout(res, 200));
        }
      }
      toast.success("Media assets downloaded.");
    } catch (err: any) {
      toast.error(err.message || "Failed to download media assets.");
    } finally {
      setIsDownloadingMedia(false);
    }
  };

  const handlePrintRecap = () => {
    window.print();
  };

  const formatDuration = (seconds?: number | null) => {
    if (!seconds || seconds <= 0) return "Ongoing";
    const hours = Math.floor(seconds / 3600);
    const days = Math.floor(hours / 24);
    if (days > 0) {
      const remHours = hours % 24;
      return `${days} day${days > 1 ? "s" : ""}${remHours > 0 ? ` ${remHours} hr` : ""}`;
    }
    const mins = Math.floor((seconds % 3600) / 60);
    return `${hours} hr${hours > 1 ? "s" : ""} ${mins} min`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="summary-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(28, 30, 27, 0.45)",
        backdropFilter: "blur(4px)",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "540px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-lg)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: "90vh",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "var(--mosaic-space-5) var(--mosaic-space-6)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={20} color="var(--mosaic-color-brand-primary)" />
            <h2
              id="summary-modal-title"
              style={{ fontSize: "1.125rem", fontWeight: 700 }}
            >
              Space Memory Recap
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            style={{
              padding: "4px",
              borderRadius: "var(--mosaic-radius-sm)",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: "var(--mosaic-space-6)", overflowY: "auto" }}>
          {isLoading && (
            <div
              style={{
                textAlign: "center",
                padding: "var(--mosaic-space-8) 0",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Loading memory recap...
            </div>
          )}

          {error && (
            <div
              style={{
                color: "var(--mosaic-color-status-danger)",
                textAlign: "center",
              }}
            >
              Failed to load Space summary.
            </div>
          )}

          {summary && (
            <div>
              {/* Title & Template Banner */}
              <div
                style={{
                  textAlign: "center",
                  padding: "var(--mosaic-space-5) var(--mosaic-space-4)",
                  backgroundColor: "var(--mosaic-color-brand-subtle)",
                  borderRadius: "var(--mosaic-radius-md)",
                  marginBottom: "var(--mosaic-space-6)",
                }}
              >
                <h3
                  style={{
                    fontSize: "1.375rem",
                    fontWeight: 800,
                    color: "var(--mosaic-color-text-primary)",
                    marginBottom: "4px",
                  }}
                >
                  {summary.title}
                </h3>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "8px",
                    fontSize: "0.8125rem",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  <span
                    style={{ textTransform: "capitalize", fontWeight: 600 }}
                  >
                    {summary.template}
                  </span>
                  <span>·</span>
                  <span>
                    Created {new Date(summary.created_at).toLocaleDateString()}
                  </span>
                  <span>·</span>
                  <span
                    style={{
                      fontWeight: 700,
                      color:
                        summary.status === "completed"
                          ? "var(--mosaic-color-brand-strong)"
                          : "inherit",
                    }}
                  >
                    {summary.status === "completed" ? "Completed" : "Active"}
                  </span>
                </div>
              </div>

              {/* Metrics Grid */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(2, 1fr)",
                  gap: "12px",
                  marginBottom: "var(--mosaic-space-6)",
                }}
              >
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <Users size={24} color="var(--mosaic-color-brand-primary)" />
                  <div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
                      {summary.member_count}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Participants
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <MessageSquare
                    size={24}
                    color="var(--mosaic-color-brand-primary)"
                  />
                  <div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
                      {summary.message_count}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Messages Sent
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <ImageIcon
                    size={24}
                    color="var(--mosaic-color-brand-primary)"
                  />
                  <div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
                      {summary.asset_count}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Media & Files (
                      {(summary.total_asset_bytes / (1024 * 1024)).toFixed(1)}{" "}
                      MB)
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <Vote size={24} color="var(--mosaic-color-brand-primary)" />
                  <div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
                      {summary.poll_count}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Group Polls
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <CheckSquare
                    size={24}
                    color="var(--mosaic-color-brand-primary)"
                  />
                  <div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 800 }}>
                      {summary.completed_checklist_items}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Checklist Tasks Done
                    </div>
                  </div>
                </div>

                <div
                  style={{
                    padding: "14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <Clock size={24} color="var(--mosaic-color-brand-primary)" />
                  <div>
                    <div style={{ fontSize: "1.125rem", fontWeight: 800 }}>
                      {formatDuration(summary.duration_seconds)}
                    </div>
                    <div
                      style={{
                        fontSize: "0.75rem",
                        color: "var(--mosaic-color-text-secondary)",
                      }}
                    >
                      Event Duration
                    </div>
                  </div>
                </div>
              </div>

              {/* Media Highlights */}
              {summary.media_previews && summary.media_previews.length > 0 && (
                <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "10px",
                      fontSize: "0.875rem",
                      fontWeight: 700,
                    }}
                  >
                    <ImageIcon size={16} color="var(--mosaic-color-brand-primary)" />
                    <span>Captured Media Vault</span>
                  </div>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(80px, 1fr))",
                      gap: "8px",
                    }}
                  >
                    {summary.media_previews.map((item, idx) => (
                      <div
                        key={item.id || idx}
                        style={{
                          aspectRatio: "1",
                          borderRadius: "var(--mosaic-radius-sm)",
                          overflow: "hidden",
                          backgroundColor: "var(--mosaic-color-surface-subtle)",
                          border: "1px solid var(--mosaic-color-border-subtle)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        {item.thumbnail_url || item.download_url ? (
                          <img
                            src={item.thumbnail_url || item.download_url || ""}
                            alt={item.name}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <ImageIcon size={20} color="var(--mosaic-color-text-muted)" />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Group Decisions & Poll Results */}
              {summary.key_decisions && summary.key_decisions.length > 0 && (
                <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "10px",
                      fontSize: "0.875rem",
                      fontWeight: 700,
                    }}
                  >
                    <Award size={16} color="var(--mosaic-color-brand-primary)" />
                    <span>Group Decisions & Milestones</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {summary.key_decisions.map((dec, idx) => (
                      <div
                        key={dec.id || idx}
                        style={{
                          padding: "10px 12px",
                          borderRadius: "var(--mosaic-radius-sm)",
                          backgroundColor: "var(--mosaic-color-surface-subtle)",
                          border: "1px solid var(--mosaic-color-border-subtle)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "8px",
                          fontSize: "0.8125rem",
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>{dec.title}</span>
                        {dec.outcome && (
                          <span
                            style={{
                              backgroundColor: "rgba(16, 185, 129, 0.12)",
                              color: "#065f46",
                              fontWeight: 700,
                              fontSize: "0.75rem",
                              padding: "2px 8px",
                              borderRadius: "var(--mosaic-radius-full)",
                            }}
                          >
                            {dec.outcome}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Tasks Done */}
              {summary.key_tasks && summary.key_tasks.length > 0 && (
                <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      marginBottom: "10px",
                      fontSize: "0.875rem",
                      fontWeight: 700,
                    }}
                  >
                    <CheckCircle2 size={16} color="var(--mosaic-color-status-success)" />
                    <span>Completed Checklist Tasks</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                    {summary.key_tasks.map((task, idx) => (
                      <div
                        key={idx}
                        style={{
                          padding: "8px 12px",
                          borderRadius: "var(--mosaic-radius-sm)",
                          backgroundColor: "var(--mosaic-color-surface-subtle)",
                          fontSize: "0.8125rem",
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          color: "var(--mosaic-color-text-secondary)",
                        }}
                      >
                        <CheckCircle2 size={14} color="var(--mosaic-color-status-success)" />
                        <span>{task}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* ORGANIZER SUITE & EVENT MEMORY CAPSULE */}
              <div
                style={{
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  borderRadius: "var(--mosaic-radius-md)",
                  padding: "16px",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "12px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <FolderDown size={18} color="var(--mosaic-color-brand-primary)" />
                    <h4 style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 700 }}>
                      Organizer Suite & Event Capsule
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={handlePrintRecap}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      padding: "4px 10px",
                      borderRadius: "6px",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      color: "var(--mosaic-color-text-secondary)",
                      cursor: "pointer",
                    }}
                    title="Print or Save as PDF"
                  >
                    <Printer size={13} />
                    <span>Print PDF</span>
                  </button>
                </div>

                <p style={{ margin: 0, fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", lineHeight: 1.4 }}>
                  Export verified participant rosters for event reporting, download high-res photo archives, or backup raw event state.
                </p>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                    gap: "8px",
                    marginTop: "4px",
                  }}
                >
                  {/* Action 1: Standalone HTML Memory Capsule */}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportCapsule}
                    isLoading={isExportingCapsule}
                    style={{
                      justifyContent: "flex-start",
                      gap: "8px",
                      borderColor: "rgba(168, 85, 247, 0.4)",
                      backgroundColor: "rgba(168, 85, 247, 0.08)",
                    }}
                  >
                    <Archive size={15} color="#9333ea" />
                    <span style={{ color: "#9333ea", fontWeight: 700 }}>
                      Memory Capsule (.html)
                    </span>
                  </Button>

                  {/* Action 2: Attendee Roster CSV */}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportRosterCSV}
                    isLoading={isExportingRoster}
                    style={{ justifyContent: "flex-start", gap: "8px" }}
                  >
                    <FileSpreadsheet size={15} color="#10b981" />
                    <span>Export Roster (.csv)</span>
                  </Button>

                  {/* Action 3: Media Vault Batch */}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExportMediaVault}
                    isLoading={isDownloadingMedia}
                    disabled={!summary.media_previews || summary.media_previews.length === 0}
                    style={{ justifyContent: "flex-start", gap: "8px" }}
                  >
                    <FolderDown size={15} color="#3b82f6" />
                    <span>Download Photos ({summary.media_previews?.length || 0})</span>
                  </Button>

                  {/* Action 4: Complete Raw Archive */}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExport}
                    isLoading={isExporting}
                    style={{ justifyContent: "flex-start", gap: "8px" }}
                  >
                    <Download size={15} />
                    <span>Raw JSON Archive</span>
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
