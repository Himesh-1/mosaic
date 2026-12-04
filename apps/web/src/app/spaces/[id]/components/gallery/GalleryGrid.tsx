"use client";

import React from "react";
import { Image as ImageIcon } from "lucide-react";
import { AssetResponse } from "@mosaic/contracts";
import { GalleryItem } from "./GalleryItem";

interface GalleryGridProps {
  assets: AssetResponse[];
  onSelectAsset: (asset: AssetResponse) => void;
  onOpenUpload?: () => void;
  isCompleted?: boolean;
}

export function GalleryGrid({ assets, onSelectAsset, onOpenUpload, isCompleted }: GalleryGridProps) {
  if (assets.length === 0) {
    return (
      <div
        className="gallery-empty-state"
        style={{
          padding: "48px 24px",
          textAlign: "center",
          borderRadius: "24px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          border: "1px dashed var(--mosaic-color-border-strong)",
          boxShadow: "var(--mosaic-shadow-sm)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          maxWidth: "520px",
          margin: "32px auto",
        }}
      >
        <div
          style={{
            width: "60px",
            height: "60px",
            borderRadius: "var(--mosaic-radius-full)",
            background: "var(--mosaic-gradient-brand)",
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            marginBottom: "16px",
            boxShadow: "var(--mosaic-shadow-glow)",
          }}
        >
          <ImageIcon size={28} />
        </div>
        <h3
          style={{
            fontSize: "1.125rem",
            fontWeight: 700,
            color: "var(--mosaic-color-text-primary)",
            marginBottom: "6px",
          }}
        >
          Capture the memories together
        </h3>
        <p
          style={{
            fontSize: "0.875rem",
            color: "var(--mosaic-color-text-muted)",
            maxWidth: "380px",
            lineHeight: 1.5,
            marginBottom: onOpenUpload && !isCompleted ? "20px" : "0",
          }}
        >
          Photos, videos, and files shared here stay private and preserved for everyone in this Space.
        </p>

        {onOpenUpload && !isCompleted && (
          <button
            type="button"
            onClick={onOpenUpload}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 20px",
              borderRadius: "var(--mosaic-radius-full)",
              background: "var(--mosaic-color-brand-primary)",
              color: "#ffffff",
              fontSize: "0.875rem",
              fontWeight: 600,
              border: "none",
              cursor: "pointer",
              transition: "all 0.2s ease",
              boxShadow: "var(--mosaic-shadow-md)",
            }}
          >
            Upload your first photo
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="gallery-grid-container">
      {assets.map((asset) => (
        <GalleryItem key={asset.id} asset={asset} onSelect={onSelectAsset} />
      ))}
    </div>
  );
}
