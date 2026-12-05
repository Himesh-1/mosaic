"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  UploadCloud,
  Tv,
  Camera,
  Sparkles,
  QrCode,
  Heart,
  Filter,
  Check,
  Download,
  Printer,
} from "lucide-react";
import { AssetResponse } from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { SpaceStoriesBar } from "../../../../components/instagram/SpaceStoriesBar";
import { InstagramMediaFeed } from "../../../../components/instagram/InstagramMediaFeed";
import { StoryItem } from "../../../../components/instagram/StoryViewerModal";
import { MomentsHighlightsRow } from "../../../../components/instagram/MomentsHighlightsRow";
import { api, WeddingFunction } from "../../../../lib/api";
import { PhotographerWorkspaceModal } from "../../../../components/wedding/PhotographerWorkspaceModal";
import { PrintableWeddingQRModal } from "../../../../components/wedding/PrintableWeddingQRModal";

interface GalleryTabProps {
  spaceId?: string;
  assets: AssetResponse[];
  isCompleted: boolean;
  onOpenUpload: () => void;
  onSelectAsset: (asset: AssetResponse) => void;
  currentUser?: { id: string; display_name: string };
  spaceType?: string;
  eventType?: string;
  template?: string;
}

export function GalleryTab({
  spaceId,
  assets,
  isCompleted,
  onOpenUpload,
  onSelectAsset,
  currentUser,
  spaceType,
  eventType,
  template,
}: GalleryTabProps) {
  const [persistedStories, setPersistedStories] = useState<StoryItem[]>([]);
  const [functions, setFunctions] = useState<WeddingFunction[]>([]);
  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("all");
  const [photographerOnly, setPhotographerOnly] = useState<boolean>(false);
  const [isSeeding, setIsSeeding] = useState<boolean>(false);
  const [isPhotographerModalOpen, setIsPhotographerModalOpen] = useState<boolean>(false);
  const [isQRModalOpen, setIsQRModalOpen] = useState<boolean>(false);
  const [isExportingVault, setIsExportingVault] = useState<boolean>(false);

  const handleExportVault = () => {
    if (!spaceId) return;
    setIsExportingVault(true);
    const exportUrl = api.getWeddingVaultExportUrl(spaceId);
    window.location.href = exportUrl;
    setTimeout(() => setIsExportingVault(false), 3000);
  };

  const isWedding =
    template === "wedding" ||
    eventType === "wedding" ||
    functions.length > 0;

  // Fetch wedding functions if in a space
  useEffect(() => {
    if (!spaceId) return;
    let isMounted = true;

    async function loadFunctions() {
      try {
        const res = await api.getWeddingFunctions(spaceId!);
        if (isMounted) {
          setFunctions(res.functions || []);
        }
      } catch {
        // Not a wedding space or no functions yet
      }
    }

    loadFunctions();
    return () => {
      isMounted = false;
    };
  }, [spaceId]);

  const handleSeedPresets = async () => {
    if (!spaceId) return;
    setIsSeeding(true);
    try {
      const res = await api.seedWeddingPresets(spaceId);
      setFunctions(res.functions || []);
    } catch (err) {
      console.error("Failed to seed wedding functions:", err);
    } finally {
      setIsSeeding(false);
    }
  };

  // Filter assets by selected function & photographer toggle
  const filteredAssets = assets.filter((a) => {
    if (selectedFunctionId !== "all") {
      if (a.function_id !== selectedFunctionId) return false;
    }
    if (photographerOnly) {
      if (!a.is_photographer) return false;
    }
    return true;
  });

  useEffect(() => {
    if (!spaceId) return;
    let active = true;
    api
      .listStories({ spaceId })
      .then((groups) => {
        if (!active) return;
        const flat: StoryItem[] = groups.flatMap((g) =>
          g.items.map((st) => ({
            id: st.id,
            authorId: st.author_id,
            authorName: st.author.display_name,
            mediaUrl: st.media_url,
            mimeType: st.mime_type,
            caption: st.caption || undefined,
            createdAt: st.created_at,
            likesCount: st.likes_count,
            viewsCount: st.views_count,
            storyKind: st.story_kind,
          }))
        );
        setPersistedStories(flat);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [spaceId]);

  // Derive stories from image assets
  const assetStories: StoryItem[] = assets
    .filter(
      (a) =>
        a.mime_type?.startsWith("image") ||
        a.thumbnail_url ||
        a.download_url?.includes("unsplash"),
    )
    .map((a) => ({
      id: a.id,
      authorId: a.uploader_id,
      authorName: a.author_name || a.uploader?.display_name || "Space Member",
      mediaUrl: a.download_url || a.thumbnail_url || "#",
      mimeType: a.mime_type || "image/jpeg",
      caption: a.caption || `${a.original_name.replace(/\.[^/.]+$/, "")} • Saved in Vault`,
      createdAt: a.created_at,
    }));

  const combinedStories = [...persistedStories, ...assetStories];

  const handleAddStory = async (mediaUrl: string, caption: string) => {
    if (!spaceId) return;
    try {
      const created = await api.createStory({
        space_id: spaceId,
        media_url: mediaUrl,
        caption: caption.trim() || null,
        visibility: "space",
        story_kind: "story",
        is_archived: true,
      });
      const newStory: StoryItem = {
        id: created.id,
        authorId: created.author_id,
        authorName: created.author.display_name,
        mediaUrl: created.media_url,
        mimeType: created.mime_type,
        caption: created.caption || undefined,
        createdAt: created.created_at,
        likesCount: created.likes_count,
        viewsCount: created.views_count,
        storyKind: created.story_kind,
      };
      setPersistedStories((prev) => [newStory, ...prev]);
    } catch {
      const fallback: StoryItem = {
        id: `story-${Date.now()}`,
        authorId: currentUser?.id || "you",
        authorName: currentUser?.display_name || "You",
        mediaUrl,
        mimeType: "image/jpeg",
        caption,
        createdAt: new Date().toISOString(),
      };
      setPersistedStories((prev) => [fallback, ...prev]);
    }
  };

  return (
    <div className="gallery-tab-content">
      {/* 1. Instagram-Style Event Stories Bar */}
      <SpaceStoriesBar
        stories={combinedStories}
        currentUser={currentUser}
        onAddStory={isCompleted ? undefined : (url, cap) => void handleAddStory(url, cap)}
      />

      {/* 1b. Permanent Space Highlights */}
      {spaceId && (
        <div style={{ marginBottom: "16px" }}>
          <MomentsHighlightsRow
            spaceId={spaceId}
            canManage={!isCompleted}
            title="Space Highlights"
            authorFallbackName="Space Highlight"
          />
        </div>
      )}

      {/* 2. Vault Header Row */}
      <div
        className="gallery-header-row"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "16px",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            {isWedding && <Sparkles size={18} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />}
            <h2 style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0 }}>
              {isWedding ? "Shared Wedding Memories" : "Visual Feed & Vault"}
            </h2>
          </div>
          <p
            style={{
              fontSize: "0.8125rem",
              color: "var(--mosaic-color-text-secondary)",
              margin: "2px 0 0",
            }}
          >
            {filteredAssets.length} of {assets.length} file{assets.length === 1 ? "" : "s"} preserved
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {/* Guest QR Drop Link */}
          {spaceId && (
            <Link
              href={`/spaces/${spaceId}/drop`}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: isWedding ? "var(--mosaic-color-accent-peach)" : "var(--mosaic-color-surface-container)",
                color: isWedding ? "var(--mosaic-color-accent-coral)" : "var(--mosaic-color-text-primary)",
                border: isWedding ? "1px solid var(--mosaic-color-accent-coral)" : "1px solid var(--mosaic-color-border-subtle)",
                fontSize: "0.8125rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
              title="Open frictionless mobile QR photo drop for guests"
            >
              <QrCode size={15} />
              <span>Guest Drop</span>
            </Link>
          )}

          {/* TV / Venue Kiosk Link */}
          {spaceId && (
            <Link
              href={isWedding ? `/spaces/${spaceId}/wall` : `/spaces/${spaceId}/live`}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 12px",
                borderRadius: "var(--mosaic-radius-md, 8px)",
                backgroundColor: "var(--mosaic-color-surface-container)",
                color: "var(--mosaic-color-text-primary)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                fontSize: "0.8125rem",
                fontWeight: 600,
                textDecoration: "none",
              }}
              title={isWedding ? "Open live wedding photo wall for projectors and venue screens" : "Open full-screen living room TV photo stream"}
            >
              <Tv size={15} />
              <span>{isWedding ? "Photo Wall" : "TV Kiosk"}</span>
            </Link>
          )}

          {/* Photographer Pro Dropzone (Wedding Specific) */}
          {isWedding && spaceId && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsPhotographerModalOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
              title="Open bulk upload dropzone for hired wedding photographers"
            >
              <Camera size={15} style={{ color: "var(--mosaic-color-status-info)" }} aria-hidden="true" />
              <span>Pro Upload</span>
            </Button>
          )}

          {/* Printable Wedding QR Cards (Wedding Specific) */}
          {isWedding && spaceId && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setIsQRModalOpen(true)}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                borderColor: "var(--mosaic-color-status-warning)",
                color: "var(--mosaic-color-status-warning)",
              }}
              title="Generate printable table tent cards and easel welcome posters with QR codes"
            >
              <Printer size={15} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />
              <span>Print QR Cards</span>
            </Button>
          )}

          {/* Keepsake Archive Export (.ZIP) */}
          {spaceId && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleExportVault}
              disabled={isExportingVault}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
              title="Download full multi-folder keepsake archive (.ZIP) with photos, blessings, and offline scrapbook"
            >
              <Download size={15} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
              <span>{isExportingVault ? "Exporting..." : "Export Vault (.ZIP)"}</span>
            </Button>
          )}

          {!isCompleted && (
            <Button variant="primary" size="sm" onClick={onOpenUpload}>
              <UploadCloud size={16} />
              <span>Upload Media</span>
            </Button>
          )}
        </div>
      </div>

      {/* 3. Function Filter Bar (Indian Wedding Functions) */}
      {isWedding && functions.length > 0 && (
        <div
          className="mosaic-pill-row"
          style={{
            paddingBottom: "12px",
            marginBottom: "16px",
          }}
        >
          <button
            type="button"
            onClick={() => setSelectedFunctionId("all")}
            className={`mosaic-pill ${selectedFunctionId === "all" ? "is-active" : ""}`}
          >
            All Moments ({assets.length})
          </button>

          {functions.map((f) => {
            const isSelected = selectedFunctionId === f.id;
            const count = assets.filter((a) => a.function_id === f.id).length;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFunctionId(f.id)}
                className={`mosaic-pill ${isSelected ? "is-active" : ""}`}
              >
                {f.name} ({count})
              </button>
            );
          })}

          {/* Photographer Filter Toggle */}
          <button
            type="button"
            onClick={() => setPhotographerOnly(!photographerOnly)}
            className={`mosaic-pill ${photographerOnly ? "is-active" : ""}`}
            style={{ marginLeft: "auto" }}
          >
            <Camera size={14} aria-hidden="true" />
            <span>Photographer Shots</span>
          </button>
        </div>
      )}

      {/* If Wedding Space with no functions yet, allow 1-click seeding */}
      {isWedding && functions.length === 0 && (
        <div
          style={{
            padding: "12px 16px",
            borderRadius: "var(--mosaic-radius-md)",
            backgroundColor: "var(--mosaic-color-status-warning-subtle)",
            border: "1px dashed var(--mosaic-color-status-warning)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "16px",
            flexWrap: "wrap",
            gap: "10px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Sparkles size={16} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />
            <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-primary)", fontWeight: 500 }}>
              Indian wedding functions (Haldi, Mehendi, Sangeet, Phere, Reception) not initialized yet.
            </span>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSeedPresets}
            disabled={isSeeding}
          >
            {isSeeding ? "Setting up..." : "Setup Ceremonies & Functions"}
          </Button>
        </div>
      )}

      {/* 4. Instagram-Style Media Feed & Grid Switcher */}
      <InstagramMediaFeed
        assets={filteredAssets}
        onSelectAsset={onSelectAsset}
        onOpenUpload={onOpenUpload}
      />

      {/* 5. Photographer Bulk Workspace Modal */}
      {spaceId && (
        <PhotographerWorkspaceModal
          isOpen={isPhotographerModalOpen}
          onClose={() => setIsPhotographerModalOpen(false)}
          spaceId={spaceId}
          functions={functions}
        />
      )}

      {/* 6. Printable Wedding QR Station Modal */}
      {spaceId && (
        <PrintableWeddingQRModal
          isOpen={isQRModalOpen}
          onClose={() => setIsQRModalOpen(false)}
          spaceId={spaceId}
          spaceTitle={isWedding ? "Wedding Celebration" : "Space Memories"}
          functions={functions}
        />
      )}
    </div>
  );
}
