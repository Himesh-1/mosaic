"use client";

import React, { useState, useEffect } from "react";
import {
  Wifi,
  Key,
  MapPin,
  FileText,
  Copy,
  Check,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Edit2,
  Save,
  X,
} from "lucide-react";
import { useToast } from "../context/ToastContext";

export interface SpaceCheatSheetData {
  wifiSsid?: string;
  wifiPassword?: string;
  doorCode?: string;
  location?: string;
  houseRules?: string;
}

interface SpaceCheatSheetProps {
  spaceId: string;
  isHost?: boolean;
  initialData?: SpaceCheatSheetData;
  onSave?: (data: SpaceCheatSheetData) => Promise<void>;
}

export function SpaceCheatSheet({
  spaceId,
  isHost = false,
  initialData,
  onSave,
}: SpaceCheatSheetProps) {
  const { toast } = useToast();
  const storageKey = `mosaic_cheat_sheet_${spaceId}`;
  const collapseKey = `mosaic_cheat_sheet_collapsed_${spaceId}`;

  const [data, setData] = useState<SpaceCheatSheetData>(() => {
    if (initialData && (initialData.wifiSsid || initialData.doorCode || initialData.location)) {
      return initialData;
    }
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return {
      wifiSsid: "",
      wifiPassword: "",
      doorCode: "",
      location: "",
      houseRules: "",
    };
  });

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(collapseKey) === "true";
    }
    return false;
  });

  const [showDoorCode, setShowDoorCode] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [editForm, setEditForm] = useState<SpaceCheatSheetData>(data);

  // Sync initialData changes
  useEffect(() => {
    if (initialData) {
      setData((prev) => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  // Persist collapse state
  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(collapseKey, String(next));
      } catch {}
      return next;
    });
  };

  const copyToClipboard = async (text: string, label: string, fieldKey: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldKey);
      toast.success(`${label} copied to clipboard!`);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      toast.error(`Failed to copy ${label}`);
    }
  };

  const handleSave = async () => {
    try {
      setData(editForm);
      if (typeof window !== "undefined") {
        localStorage.setItem(storageKey, JSON.stringify(editForm));
      }
      if (onSave) {
        await onSave(editForm);
      }
      setIsEditing(false);
      toast.success("Space Cheat Sheet updated!");
    } catch {
      toast.error("Failed to save Cheat Sheet.");
    }
  };

  const hasAnyData =
    Boolean(data.wifiSsid) ||
    Boolean(data.wifiPassword) ||
    Boolean(data.doorCode) ||
    Boolean(data.location) ||
    Boolean(data.houseRules);

  if (!hasAnyData && !isHost) {
    return null;
  }

  return (
    <div
      className="mosaic-card"
      style={{
        margin: "0 0 16px 0",
        overflow: "hidden",
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
          backgroundColor: "var(--mosaic-color-surface-subtle)",
          borderBottom: isCollapsed
            ? "none"
            : "1px solid var(--mosaic-color-border-subtle)",
          cursor: "pointer",
        }}
        onClick={toggleCollapse}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              padding: "6px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-brand-subtle)",
              color: "var(--mosaic-color-brand-primary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Sparkles size={16} aria-hidden="true" />
          </div>
          <div>
            <span
              style={{
                fontSize: "0.875rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
              }}
            >
              Space Cheat Sheet
            </span>
            <span
              style={{
                display: "block",
                fontSize: "0.6875rem",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Wi-Fi, access codes &amp; house rules
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {isHost && !isEditing && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setEditForm(data);
                setIsEditing(true);
                setIsCollapsed(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "4px",
                padding: "4px 8px",
                borderRadius: "6px",
                backgroundColor: "transparent",
                border: "1px solid var(--mosaic-color-border-subtle)",
                color: "var(--mosaic-color-text-secondary)",
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              <Edit2 size={12} />
              <span>Edit</span>
            </button>
          )}

          <button
            type="button"
            aria-label={isCollapsed ? "Expand Cheat Sheet" : "Collapse Cheat Sheet"}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--mosaic-color-text-secondary)",
              display: "flex",
              alignItems: "center",
              padding: "2px",
              cursor: "pointer",
            }}
          >
            {isCollapsed ? <ChevronDown size={18} /> : <ChevronUp size={18} />}
          </button>
        </div>
      </div>

      {/* Collapsed Glanceable Summary Bar */}
      {isCollapsed && hasAnyData && (
        <div
          style={{
            padding: "8px 16px",
            fontSize: "0.75rem",
            color: "var(--mosaic-color-text-secondary)",
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            cursor: "pointer",
          }}
          onClick={toggleCollapse}
        >
          {data.wifiSsid && (
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Wifi size={12} color="var(--mosaic-color-brand-primary)" />
              <b>{data.wifiSsid}</b>
            </span>
          )}
          {data.doorCode && (
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <Key size={12} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />
              <span>Door: {showDoorCode ? data.doorCode : "••••"}</span>
            </span>
          )}
          {data.location && (
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <MapPin size={12} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
              <span>{data.location}</span>
            </span>
          )}
        </div>
      )}

      {/* Expanded Content or Edit Mode */}
      {!isCollapsed && (
        <div style={{ padding: "16px" }}>
          {isEditing ? (
            /* Host Editing Form */
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Wi-Fi Network (SSID)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. MountainView_Guest"
                    value={editForm.wifiSsid || ""}
                    onChange={(e) => setEditForm({ ...editForm, wifiSsid: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Wi-Fi Password
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. sunset2026!"
                    value={editForm.wifiPassword || ""}
                    onChange={(e) => setEditForm({ ...editForm, wifiPassword: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Door Lock / Gate PIN
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. #4829"
                    value={editForm.doorCode || ""}
                    onChange={(e) => setEditForm({ ...editForm, doorCode: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Location / Address
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 142 Pine Crest Rd"
                    value={editForm.location || ""}
                    onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  House Rules &amp; Key Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Shoes off inside, quiet hours after 10 PM, trash bin is by the side gate."
                  value={editForm.houseRules || ""}
                  onChange={(e) => setEditForm({ ...editForm, houseRules: e.target.value })}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                    resize: "none",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                <button
                  type="button"
                  onClick={() => setIsEditing(false)}
                  style={{
                    padding: "6px 12px",
                    borderRadius: "6px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "transparent",
                    color: "var(--mosaic-color-text-secondary)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "6px 14px",
                    borderRadius: "6px",
                    backgroundColor: "var(--mosaic-color-brand-primary)",
                    color: "#ffffff",
                    border: "none",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  <Save size={14} aria-hidden="true" />
                  <span>Save Cheat Sheet</span>
                </button>
              </div>
            </div>
          ) : (
            /* Cards View */
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "10px" }}>
              {/* Wi-Fi Card */}
              {(data.wifiSsid || data.wifiPassword) && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)" }}>
                      <Wifi size={14} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
                      <span>Wi-Fi</span>
                    </div>
                    {data.wifiPassword && (
                      <button
                        type="button"
                        onClick={() => copyToClipboard(data.wifiPassword!, "Wi-Fi Password", "wifi")}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: "2px",
                          cursor: "pointer",
                          color: copiedField === "wifi" ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
                        }}
                        title="Copy password"
                        aria-label="Copy Wi-Fi password"
                      >
                        {copiedField === "wifi" ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    )}
                  </div>
                  <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                    {data.wifiSsid || "Wi-Fi"}
                  </div>
                  {data.wifiPassword && (
                    <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", marginTop: "2px", fontFamily: "var(--mosaic-font-mono)" }}>
                      Pass: {data.wifiPassword}
                    </div>
                  )}
                </div>
              )}

              {/* Door Code Card */}
              {data.doorCode && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)" }}>
                      <Key size={14} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />
                      <span>Door Code</span>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                      <button
                        type="button"
                        onClick={() => setShowDoorCode(!showDoorCode)}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: "2px",
                          cursor: "pointer",
                          color: "var(--mosaic-color-text-secondary)",
                        }}
                        title={showDoorCode ? "Hide code" : "Reveal code"}
                        aria-label={showDoorCode ? "Hide door code" : "Reveal door code"}
                      >
                        {showDoorCode ? <EyeOff size={14} /> : <Eye size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(data.doorCode!, "Door Code", "door")}
                        style={{
                          background: "transparent",
                          border: "none",
                          padding: "2px",
                          cursor: "pointer",
                          color: copiedField === "door" ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
                        }}
                        title="Copy door code"
                        aria-label="Copy door code"
                      >
                        {copiedField === "door" ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                  </div>
                  <div style={{ fontSize: "1rem", fontWeight: 800, fontFamily: "var(--mosaic-font-mono)", letterSpacing: "0.08em", color: "var(--mosaic-color-text-primary)" }}>
                    {showDoorCode ? data.doorCode : "••••••••"}
                  </div>
                </div>
              )}

              {/* Location Card */}
              {data.location && (
                <div
                  style={{
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "4px" }}>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)" }}>
                      <MapPin size={14} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
                      <span>Location</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(data.location!, "Address", "location")}
                      style={{
                        background: "transparent",
                        border: "none",
                        padding: "2px",
                        cursor: "pointer",
                        color: copiedField === "location" ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
                      }}
                      title="Copy location"
                      aria-label="Copy location"
                    >
                      {copiedField === "location" ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                  <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)", lineHeight: 1.3 }}>
                    {data.location}
                  </div>
                </div>
              )}

              {/* House Rules */}
              {data.houseRules && (
                <div
                  style={{
                    gridColumn: "1 / -1",
                    padding: "10px 12px",
                    borderRadius: "10px",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)", marginBottom: "4px" }}>
                    <FileText size={14} style={{ color: "var(--mosaic-color-brand-secondary)" }} aria-hidden="true" />
                    <span>House Rules &amp; Notes</span>
                  </div>
                  <div style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)", whiteSpace: "pre-line", lineHeight: 1.4 }}>
                    {data.houseRules}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
