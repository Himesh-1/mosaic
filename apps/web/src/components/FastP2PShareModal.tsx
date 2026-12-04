"use client";

import React, { useState } from "react";
import {
  X,
  Zap,
  Users,
  ArrowRight,
  ShieldCheck,
  Plus,
  LogIn,
  AlertCircle,
} from "lucide-react";
import { SpaceResponse, SpaceSummary } from "@mosaic/contracts";
import { Button } from "./Button";

interface FastP2PShareModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeSpaces: (SpaceSummary | SpaceResponse)[];
  onCreateSpace: () => void;
  onJoinSpace: () => void;
  onSelectSpaceForTransfer: (spaceId: string) => void;
}

export const FastP2PShareModal: React.FC<FastP2PShareModalProps> = ({
  isOpen,
  onClose,
  activeSpaces,
  onCreateSpace,
  onJoinSpace,
  onSelectSpaceForTransfer,
}) => {
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>(
    activeSpaces.length > 0 ? activeSpaces[0].id : "",
  );

  if (!isOpen) return null;

  const hasSpaces = activeSpaces.length > 0;

  const handleProceed = () => {
    if (selectedSpaceId) {
      onSelectSpaceForTransfer(selectedSpaceId);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="fast-share-modal-title"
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
          maxWidth: "480px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-lg)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          overflow: "hidden",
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
            <Zap size={20} color="var(--mosaic-color-status-success)" />
            <h2
              id="fast-share-modal-title"
              style={{ fontSize: "1.125rem", fontWeight: 700 }}
            >
              Fast P2P Direct Share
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

        {/* Content */}
        <div style={{ padding: "var(--mosaic-space-6)" }}>
          {hasSpaces ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "12px",
                  backgroundColor: "rgba(16, 185, 129, 0.08)",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid rgba(16, 185, 129, 0.2)",
                  fontSize: "0.875rem",
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                <ShieldCheck
                  size={20}
                  color="var(--mosaic-color-status-success)"
                  style={{ flexShrink: 0, marginTop: "2px" }}
                />
                <div>
                  <strong>Direct Browser-to-Browser Transfer</strong>
                  <div style={{ color: "var(--mosaic-color-text-secondary)", marginTop: "2px" }}>
                    Select an active Space to establish a secure WebRTC DataChannel connection with fellow members.
                  </div>
                </div>
              </div>

              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    marginBottom: "8px",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  Choose Active Space
                </label>
                <select
                  value={selectedSpaceId}
                  onChange={(e) => setSelectedSpaceId(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    fontSize: "0.9375rem",
                    color: "var(--mosaic-color-text-primary)",
                  }}
                >
                  {activeSpaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title} ({s.member_count} member{s.member_count !== 1 ? "s" : ""})
                    </option>
                  ))}
                </select>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingTop: "8px",
                  borderTop: "1px solid var(--mosaic-color-border-subtle)",
                }}
              >
                <span
                  style={{
                    fontSize: "0.8125rem",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  Opens recipient-approved transfer
                </span>
                <Button variant="primary" size="md" onClick={handleProceed}>
                  <span>Start Transfer</span>
                  <ArrowRight size={16} />
                </Button>
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "10px",
                  padding: "12px",
                  backgroundColor: "rgba(245, 158, 11, 0.08)",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid rgba(245, 158, 11, 0.25)",
                  fontSize: "0.875rem",
                }}
              >
                <AlertCircle
                  size={20}
                  color="var(--mosaic-color-brand-strong)"
                  style={{ flexShrink: 0, marginTop: "2px" }}
                />
                <div>
                  <strong>Space Required for Direct Transfer</strong>
                  <div style={{ color: "var(--mosaic-color-text-secondary)", marginTop: "4px" }}>
                    WebRTC direct transfers require an authorized connection between members within a private Space.
                    Create a Space and invite participants, or join an existing Space to begin sharing files peer-to-peer.
                  </div>
                </div>
              </div>

              <div style={{ display: "flex", gap: "10px", marginTop: "8px" }}>
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => {
                    onClose();
                    onCreateSpace();
                  }}
                  style={{ flex: 1 }}
                >
                  <Plus size={16} />
                  <span>Create a Space</span>
                </Button>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => {
                    onClose();
                    onJoinSpace();
                  }}
                  style={{ flex: 1 }}
                >
                  <LogIn size={16} />
                  <span>Join Space</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
