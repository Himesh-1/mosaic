"use client";

import React, { useState, useEffect } from "react";
import { File, Download, Cloud, CheckCircle2, CloudOff } from "lucide-react";
import { AssetResponse } from "@mosaic/contracts";
import { Avatar } from "../../../../../components/Avatar";
import { connectivityMonitor } from "../../../../../lib/offline/connectivity";
import { useToast } from "../../../../../context/ToastContext";

interface GalleryItemProps {
  asset: AssetResponse;
  onSelect: (asset: AssetResponse) => void;
}

export function GalleryItem({ asset, onSelect }: GalleryItemProps) {
  const { toast } = useToast();
  const [isOnline, setIsOnline] = useState(true);
  const [isCachedLocally, setIsCachedLocally] = useState(false);
  const isImage = asset.mime_type.startsWith("image/");
  const displayUrl = asset.thumbnail_url || asset.download_url;

  useEffect(() => {
    const unsub = connectivityMonitor.subscribe((online) => {
      setIsOnline(online);
    });

    // Check Cache API if available in browser
    if (typeof window !== "undefined" && "caches" in window && displayUrl) {
      window.caches
        .match(displayUrl)
        .then((resp) => {
          if (resp) setIsCachedLocally(true);
        })
        .catch(() => {});
    }

    return () => unsub();
  }, [displayUrl]);

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleClick = () => {
    if (!isOnline && !isCachedLocally && !isImage) {
      toast.warning(
        "This file is stored in private cloud storage and requires network connectivity to download.",
      );
      return;
    }
    onSelect(asset);
  };

  return (
    <div
      className="gallery-grid-item"
      onClick={handleClick}
      tabIndex={0}
      role="button"
      onKeyDown={(e) => e.key === "Enter" && handleClick()}
      style={{ position: "relative" }}
    >
      {/* Availability Indicator Badge */}
      <div
        style={{
          position: "absolute",
          top: "8px",
          right: "8px",
          zIndex: 2,
          padding: "2px 6px",
          borderRadius: "var(--mosaic-radius-full)",
          backgroundColor: isCachedLocally
            ? "var(--mosaic-color-status-success)"
            : !isOnline
            ? "var(--mosaic-color-status-danger)"
            : "var(--mosaic-color-surface-overlay)",
          color: "var(--mosaic-color-text-inverse)",
          fontSize: "0.625rem",
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          gap: "4px",
          backdropFilter: "blur(2px)",
        }}
        title={
          isCachedLocally
            ? "Available locally in cache"
            : !isOnline
            ? "Network needed for original file"
            : "Stored in cloud object storage"
        }
      >
        {isCachedLocally ? (
          <>
            <CheckCircle2 size={10} />
            <span>Cached</span>
          </>
        ) : !isOnline ? (
          <>
            <CloudOff size={10} />
            <span>Remote</span>
          </>
        ) : (
          <>
            <Cloud size={10} />
            <span>Cloud</span>
          </>
        )}
      </div>

      <div className="gallery-thumbnail-wrapper">
        {isImage && displayUrl ? (
          <img
            src={displayUrl}
            alt={asset.original_name}
            className="gallery-thumbnail-img"
            loading="lazy"
          />
        ) : (
          <div className="gallery-file-placeholder">
            <File size={32} />
            <span className="gallery-file-ext">
              {asset.original_name.split(".").pop()?.toUpperCase() || "FILE"}
            </span>
          </div>
        )}
      </div>

      <div className="gallery-item-footer">
        <div className="gallery-item-info">
          <span className="gallery-item-name" title={asset.original_name}>
            {asset.original_name}
          </span>
          <span className="gallery-item-size">{formatFileSize(asset.size_bytes)}</span>
        </div>

        <div className="gallery-item-uploader">
          <Avatar name={asset.uploader.display_name} size="sm" />
          <span className="gallery-uploader-name">{asset.uploader.display_name}</span>
        </div>
      </div>
    </div>
  );
}
