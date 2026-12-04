"use client";

import React from "react";
import { useQuery } from "@tanstack/react-query";
import { X, Download, Users, Mail, Linkedin, Github, FileText, Calendar, ExternalLink } from "lucide-react";
import { SponsorLead } from "@mosaic/contracts";
import { api } from "../../../../../lib/api";
import { Button } from "../../../../../components/Button";

interface LeadsDeskModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  boothId: string;
  boothName: string;
}

export function LeadsDeskModal({
  isOpen,
  onClose,
  spaceId,
  boothId,
  boothName,
}: LeadsDeskModalProps) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["sponsor-leads", spaceId, boothId],
    queryFn: () => api.getSponsorLeads(spaceId, boothId),
    enabled: isOpen,
    refetchInterval: isOpen ? 5000 : false,
  });

  if (!isOpen) return null;

  const leads: SponsorLead[] = data?.leads || [];

  const handleDownloadCsv = () => {
    if (leads.length === 0) return;

    const headers = ["Full Name", "Email", "LinkedIn", "GitHub", "Note", "Dropped At"];
    const rows = leads.map((l) => [
      `"${(l.display_name || "").replace(/"/g, '""')}"`,
      `"${(l.email || "").replace(/"/g, '""')}"`,
      `"${(l.linkedin_url || "").replace(/"/g, '""')}"`,
      `"${(l.github_url || "").replace(/"/g, '""')}"`,
      `"${(l.note || "").replace(/"/g, '""')}"`,
      `"${l.dropped_at || ""}"`,
    ]);

    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `sponsor_leads_${boothName.toLowerCase().replace(/\s+/g, "_")}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      style={{ zIndex: 1000 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="leads-desk-title"
        className="mosaic-modal-panel"
        style={{
          maxWidth: "760px",
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* HEADER */}
        <div
          style={{
            padding: "20px 24px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            background: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <div
              style={{
                width: "40px",
                height: "40px",
                borderRadius: "12px",
                backgroundColor: "var(--mosaic-color-status-info-subtle)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--mosaic-color-status-info)",
              }}
            >
              <Users size={20} aria-hidden="true" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <h2
                  id="leads-desk-title"
                  style={{
                    margin: 0,
                    fontSize: "1.25rem",
                    fontWeight: 800,
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  {boothName} — Leads Desk
                </h2>
                <span
                  style={{
                    backgroundColor: "var(--mosaic-color-brand-primary)",
                    color: "#ffffff",
                    fontSize: "0.6875rem",
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: "999px",
                  }}
                >
                  {leads.length} {leads.length === 1 ? "lead" : "leads"}
                </span>
              </div>
              <p
                style={{
                  margin: "2px 0 0",
                  fontSize: "0.8125rem",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                Direct contact submissions from event attendees interested in your booth.
              </p>
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Button
              variant="secondary"
              onClick={handleDownloadCsv}
              disabled={leads.length === 0}
              size="sm"
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                fontWeight: 700,
              }}
            >
              <Download size={14} aria-hidden="true" /> Download CSV
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="mosaic-clear-icon-btn"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* BODY */}
        <div
          style={{
            flex: 1,
            overflowY: "auto",
            padding: "20px 24px",
          }}
        >
          {isLoading ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--mosaic-color-text-secondary)" }}>
              Loading captured booth leads...
            </div>
          ) : error ? (
            <div
              role="alert"
              style={{
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                padding: "16px",
                borderRadius: "8px",
                fontSize: "0.875rem",
              }}
            >
              Failed to load leads: {(error as any)?.message || "Unauthorized access."}
            </div>
          ) : leads.length === 0 ? (
            <div className="mosaic-empty-state">
              <div className="mosaic-empty-state-icon">
                <Users size={28} aria-hidden="true" />
              </div>
              <h3 style={{ margin: 0, fontSize: "1.125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                No Captured Leads Yet
              </h3>
              <p style={{ margin: "4px auto 0", fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", maxWidth: "380px" }}>
                When attendees tap <strong>&ldquo;Drop Contact&rdquo;</strong> on your booth card, their profiles and resumes will appear here in real time.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {leads.map((lead, idx) => (
                <div
                  key={idx}
                  className="mosaic-card"
                  style={{
                    padding: "16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "12px",
                      marginBottom: "8px",
                    }}
                  >
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontSize: "1rem",
                            fontWeight: 800,
                            color: "var(--mosaic-color-text-primary)",
                          }}
                        >
                          {lead.display_name}
                        </span>
                        <a
                          href={`mailto:${lead.email}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            fontSize: "0.8125rem",
                            color: "var(--mosaic-color-brand-strong)",
                            textDecoration: "none",
                            fontWeight: 600,
                          }}
                        >
                          <Mail size={13} aria-hidden="true" /> {lead.email}
                        </a>
                      </div>
                      <div
                        style={{
                          fontSize: "0.6875rem",
                          color: "var(--mosaic-color-text-muted)",
                          marginTop: "2px",
                        }}
                      >
                        Dropped {new Date(lead.dropped_at).toLocaleString()}
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                      {lead.linkedin_url && (
                        <a
                          href={lead.linkedin_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "4px 8px",
                            borderRadius: "6px",
                            backgroundColor: "var(--mosaic-color-status-info-subtle)",
                            color: "var(--mosaic-color-status-info)",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            textDecoration: "none",
                          }}
                        >
                          <Linkedin size={13} aria-hidden="true" /> LinkedIn <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      )}
                      {lead.github_url && (
                        <a
                          href={lead.github_url}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "4px",
                            padding: "4px 8px",
                            borderRadius: "6px",
                            backgroundColor: "var(--mosaic-color-surface-subtle)",
                            color: "var(--mosaic-color-text-primary)",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                            fontSize: "0.75rem",
                            fontWeight: 700,
                            textDecoration: "none",
                          }}
                        >
                          <Github size={13} aria-hidden="true" /> GitHub <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  {lead.note && (
                    <div
                      style={{
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        padding: "8px 12px",
                        borderRadius: "8px",
                        fontSize: "0.8125rem",
                        color: "var(--mosaic-color-text-secondary)",
                        fontStyle: "italic",
                        borderLeft: "3px solid var(--mosaic-color-brand-primary)",
                      }}
                    >
                      &ldquo;{lead.note}&rdquo;
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
