"use client";

import React, { useState, useEffect, useCallback } from "react";
import { X, Download, File, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import { AssetResponse } from "@mosaic/contracts";
import { api } from "../lib/api";

interface MediaLightboxProps {
  asset: AssetResponse | null;
  assets?: AssetResponse[];
  spaceId: string;
  onClose: () => void;
  onNavigate?: (asset: AssetResponse) => void;
}

export const MediaLightbox: React.FC<MediaLightboxProps> = ({
  asset,
  assets = [],
  spaceId,
  onClose,
  onNavigate,
}) => {
  const [downloadUrl, setDownloadUrl] = useState<string | null>(asset?.download_url || null);
  const [isLoading, setIsLoading] = useState(false);

  // Determine current index and navigation availability
  const currentIndex = asset && assets.length > 0 ? assets.findIndex((a) => a.id === asset.id) : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex >= 0 && currentIndex < assets.length - 1;

  const handlePrev = useCallback(() => {
    if (hasPrev && onNavigate) {
      onNavigate(assets[currentIndex - 1]);
    }
  }, [hasPrev, currentIndex, assets, onNavigate]);

  const handleNext = useCallback(() => {
    if (hasNext && onNavigate) {
      onNavigate(assets[currentIndex + 1]);
    }
  }, [hasNext, currentIndex, assets, onNavigate]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowLeft") {
        handlePrev();
      } else if (e.key === "ArrowRight") {
        handleNext();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, handlePrev, handleNext]);

  useEffect(() => {
    if (asset) {
      if (asset.download_url) {
        setDownloadUrl(asset.download_url);
      } else {
        setIsLoading(true);
        api
          .getAssetUrl(spaceId, asset.id)
          .then((res) => setDownloadUrl(res.download_url))
          .catch(() => setDownloadUrl(null))
          .finally(() => setIsLoading(false));
      }
    } else {
      setDownloadUrl(null);
    }
  }, [asset, spaceId]);

  if (!asset) return null;

  const isImage = asset.mime_type.startsWith("image/");
  const isVideo = asset.mime_type.startsWith("video/");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lightbox-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(20, 22, 20, 0.85)",
        backdropFilter: "blur(8px)",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          position: "relative",
          width: "100%",
          maxWidth: "840px",
          maxHeight: "90vh",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-lg)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}
      >
        {/* Previous Button */}
        {hasPrev && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous item"
            className="lightbox-nav-btn lightbox-nav-prev"
            style={{
              position: "absolute",
              left: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 10,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              color: "#fff",
              border: "none",
              borderRadius: "50%",
              width: "40px",
              height: "40px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <ChevronLeft size={24} />
          </button>
        )}

        {/* Next Button */}
        {hasNext && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next item"
            className="lightbox-nav-btn lightbox-nav-next"
            style={{
              position: "absolute",
              right: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              zIndex: 10,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              color: "#fff",
              border: "none",
              borderRadius: "50%",
              width: "40px",
              height: "40px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
            }}
          >
            <ChevronRight size={24} />
          </button>
        )}

        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "var(--mosaic-space-4) var(--mosaic-space-6)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div>
            <h3
              id="lightbox-title"
              style={{ fontSize: "1rem", fontWeight: 700, margin: 0 }}
            >
              {asset.original_name}
            </h3>
            <div
              style={{
                fontSize: "0.8125rem",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Uploaded by {asset.uploader?.display_name || "Member"} ·{" "}
              {(asset.size_bytes / (1024 * 1024)).toFixed(2)} MB
              {assets.length > 1 && currentIndex >= 0 && (
                <span> · ({currentIndex + 1} of {assets.length})</span>
              )}
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {downloadUrl && (
              <a
                href={downloadUrl}
                target="_blank"
                rel="noreferrer"
                download={asset.original_name}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  backgroundColor: "var(--mosaic-color-brand-primary)",
                  color: "#FFFFFF",
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  textDecoration: "none",
                }}
              >
                <Download size={16} />
                <span>Download</span>
              </a>
            )}
            <button
              onClick={onClose}
              aria-label="Close preview"
              style={{
                padding: "6px",
                borderRadius: "var(--mosaic-radius-sm)",
                color: "var(--mosaic-color-text-secondary)",
                border: "none",
                background: "transparent",
                cursor: "pointer",
              }}
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Preview Area */}
        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "var(--mosaic-space-6)",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            overflow: "hidden",
            minHeight: "300px",
          }}
        >
          {isLoading ? (
            <RefreshCw
              size={28}
              style={{ animation: "spin 1s linear infinite" }}
            />
          ) : isImage && downloadUrl ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={downloadUrl}
              alt={asset.original_name}
              style={{
                maxWidth: "100%",
                maxHeight: "65vh",
                objectFit: "contain",
                borderRadius: "var(--mosaic-radius-md)",
                boxShadow: "var(--mosaic-shadow-md)",
              }}
            />
          ) : isVideo && downloadUrl ? (
            <video
              controls
              playsInline
              autoPlay
              src={downloadUrl}
              style={{
                maxWidth: "100%",
                maxHeight: "65vh",
                borderRadius: "var(--mosaic-radius-md)",
                boxShadow: "var(--mosaic-shadow-md)",
              }}
            >
              Your browser does not support video playback.
            </video>
          ) : (
            <div
              style={{ textAlign: "center", padding: "var(--mosaic-space-8)" }}
            >
              <File
                size={64}
                color="var(--mosaic-color-brand-primary)"
                style={{ margin: "0 auto 16px auto" }}
              />
              <div
                style={{
                  fontSize: "1.125rem",
                  fontWeight: 700,
                  marginBottom: "6px",
                }}
              >
                {asset.original_name}
              </div>
              <div
                style={{
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "var(--mosaic-space-5)",
                }}
              >
                {asset.mime_type} ·{" "}
                {(asset.size_bytes / (1024 * 1024)).toFixed(2)} MB
              </div>
              {downloadUrl && (
                <a
                  href={downloadUrl}
                  target="_blank"
                  rel="noreferrer"
                  download={asset.original_name}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "10px 18px",
                    borderRadius: "var(--mosaic-radius-md)",
                    backgroundColor: "var(--mosaic-color-brand-primary)",
                    color: "#FFFFFF",
                    fontSize: "0.9375rem",
                    fontWeight: 600,
                    textDecoration: "none",
                  }}
                >
                  <Download size={18} />
                  <span>Download File</span>
                </a>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
