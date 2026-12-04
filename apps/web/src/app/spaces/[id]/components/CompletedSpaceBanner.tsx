"use client";

import React, { useState } from "react";
import { Lock, Sparkles, Download, Archive } from "lucide-react";
import { Button } from "../../../../components/Button";
import { api } from "../../../../lib/api";
import { downloadMemoryCapsuleHtml } from "../../../../lib/memoryCapsuleExporter";

interface CompletedSpaceBannerProps {
  spaceId: string;
  onOpenSummary: () => void;
}

export function CompletedSpaceBanner({ spaceId, onOpenSummary }: CompletedSpaceBannerProps) {
  const [isExporting, setIsExporting] = useState(false);
  const [isExportingCapsule, setIsExportingCapsule] = useState(false);

  const handleExportCapsule = async () => {
    try {
      setIsExportingCapsule(true);
      await downloadMemoryCapsuleHtml(spaceId);
    } catch {
      // Export failed
    } finally {
      setIsExportingCapsule(false);
    }
  };

  const handleExportJson = async () => {
    try {
      setIsExporting(true);
      const data = await api.exportSpace(spaceId);
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `mosaic-space-${data.space.slug || spaceId}-export.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      // Export failed
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="completed-space-banner" role="alert">
      <div className="completed-banner-content">
        <div className="completed-banner-icon">
          <Lock size={18} />
        </div>
        <div className="completed-banner-text">
          <strong>This Space is completed & read-only.</strong>
          <span> All shared memories, gallery media, and decisions are permanently preserved.</span>
        </div>
      </div>
      <div className="completed-banner-actions">
        <Button variant="secondary" size="sm" onClick={onOpenSummary}>
          <Sparkles size={14} />
          <span>View Recap</span>
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleExportCapsule}
          disabled={isExportingCapsule}
          style={{ borderColor: "var(--mosaic-color-brand-secondary)", color: "var(--mosaic-color-brand-strong)" }}
        >
          <Archive size={14} />
          <span>{isExportingCapsule ? "Compiling..." : "Memory Capsule"}</span>
        </Button>
        <Button variant="secondary" size="sm" onClick={handleExportJson} disabled={isExporting}>
          <Download size={14} />
          <span>{isExporting ? "Exporting..." : "Export JSON"}</span>
        </Button>
      </div>
    </div>
  );
}
