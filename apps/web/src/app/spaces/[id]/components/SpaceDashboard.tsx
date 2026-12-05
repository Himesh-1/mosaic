"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Activity,
  AlertCircle,
  BellRing,
  Calendar,
  CheckSquare,
  ChevronRight,
  Clock,
  FileText,
  Flame,
  Megaphone,
  Sparkles,
  Vote,
  X,
  SlidersHorizontal,
} from "lucide-react";
import {
  ActivityEventResponse,
  ArtifactResponse,
  AssetResponse,
} from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { ActivityEventCard } from "./activity/ActivityEventCard";
import { CommunalShareDock } from "./CommunalShareDock";
import { SpaceStoriesBar } from "../../../../components/instagram/SpaceStoriesBar";
import { MomentsHighlightsRow } from "../../../../components/instagram/MomentsHighlightsRow";
import { CheckCircle2 } from "lucide-react";

interface SpaceDashboardProps {
  events: ActivityEventResponse[];
  artifacts: ArtifactResponse[];
  memberCount: number;
  membersLoading: boolean;
  membersUnavailable: boolean;
  assets: AssetResponse[];
  polls: ArtifactResponse[];
  checklists: ArtifactResponse[];
  connectionStatus: "connected" | "connecting" | "offline" | "reconnecting";
  isCompleted: boolean;
  artifactsLoading: boolean;
  assetsLoading: boolean;
  artifactsUnavailable: boolean;
  assetsUnavailable: boolean;
  onNavigateTab: (tab: string) => void;
  onRetryOverview: () => void;
  onOpenUpload: () => void;
  onOpenDirectTransfer: () => void;
  onOpenPollModal: () => void;
  onOpenChecklistModal: () => void;
  onOpenInvite: () => void;
  onOpenSummary: () => void;
  onSendReaction?: (emoji: string) => void;
  template?: string;
  eventType?: string;
  spaceId?: string;
  isHost?: boolean;
  onOpenManageModules?: () => void;
}

export function SpaceDashboard({
  events,
  artifacts,
  membersUnavailable,
  assets,
  polls,
  checklists,
  connectionStatus,
  isCompleted,
  artifactsLoading,
  assetsLoading,
  artifactsUnavailable,
  assetsUnavailable,
  onNavigateTab,
  onRetryOverview,
  onOpenUpload,
  onOpenDirectTransfer,
  onOpenPollModal,
  onOpenChecklistModal,
  onOpenInvite,
  onOpenSummary,
  onSendReaction,
  template = "gathering",
  eventType,
  spaceId,
  isHost,
  onOpenManageModules,
}: SpaceDashboardProps) {
  // The artifact API is the source for pending actions and announcement snapshots.
  const openPolls = polls.filter(
    (poll) => !poll.content?.closed && !poll.content?.decision,
  );
  const pendingChecklistItems: Array<{
    id: string;
    text: string;
    checklistTitle: string;
  }> = [];
  checklists.forEach((chk) => {
    const items = chk.content?.items || [];
    items.forEach((it: any) => {
      if (!it.completed) {
        pendingChecklistItems.push({
          id: it.id,
          text: it.text || it.title || "Task item",
          checklistTitle: chk.content?.title || "Checklist",
        });
      }
    });
  });

  // Overview only shows future items; past schedule entries belong in Event OS history.
  const now = Date.now();
  const scheduleArtifacts = artifacts
    .filter((a) => a.type === "schedule")
    .map((s) => ({
      id: s.id,
      title: s.content?.title || "Scheduled Event",
      startTime: s.content?.start_time ? new Date(s.content.start_time) : null,
      venue:
        s.content?.venue_name || s.content?.venue_address || "Location TBD",
    }))
    .filter(
      (s) =>
        s.startTime !== null &&
        Number.isFinite(s.startTime.getTime()) &&
        s.startTime.getTime() >= now,
    )
    .sort((a, b) => a.startTime!.getTime() - b.startTime!.getTime());

  // 3. Recent Shared Assets
  const recentAssets = [...assets].slice(0, 4);

  // Find latest announcement
  const announcements = artifacts.filter((a) => a.type === "announcement");
  const sortedAnnouncements = [...announcements].sort(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  );
  const latestAnnouncement =
    sortedAnnouncements[sortedAnnouncements.length - 1] ?? null;

  const isFlashAnnouncement = Boolean(
    latestAnnouncement?.content?.title?.includes("[FLASH]") ||
    latestAnnouncement?.content?.title?.startsWith("⚡"),
  );

  const [dismissedFlashId, setDismissedFlashId] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);
  const [activityFilter, setActivityFilter] = useState<"all" | "decisions" | "announcements" | "media">("all");
  const lastPlayedAnnId = useRef<string | null>(null);
  const unavailableOverviewData = [
    artifactsUnavailable ? "Space updates" : null,
    assetsUnavailable ? "recent media" : null,
    membersUnavailable ? "member information" : null,
  ].filter(Boolean);

  // Synthesize dual-tone Web Audio chime for urgent flash announcements
  useEffect(() => {
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (
      isFlashAnnouncement &&
      latestAnnouncement &&
      latestAnnouncement.id !== lastPlayedAnnId.current
    ) {
      lastPlayedAnnId.current = latestAnnouncement.id;
      try {
        const AudioContextClass =
          window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          const ctx = new AudioContextClass();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = "sine";
          osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
          osc.frequency.exponentialRampToValueAtTime(
            880,
            ctx.currentTime + 0.12,
          ); // A5
          gain.gain.setValueAtTime(0.25, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          osc.stop(ctx.currentTime + 0.35);
        }
      } catch {
        // Audio autoplay policy or not supported
      }
    }
  }, [isFlashAnnouncement, latestAnnouncement]);

  const renderTemplateHero = () => {
    const heroConfig: Record<
      string,
      {
        accent: string;
        badge: string;
        title: string;
        description: string;
        primaryLabel: string;
        primaryTab: string;
        secondaryActions: Array<{ label: string; tab?: string; href?: string }>;
      }
    > = {
      wedding: {
        accent: "#E11D48",
        badge: "Wedding & Celebration",
        title: "Wedding Memories & Guestbook",
        description:
          "Gather candid photos across Haldi, Mehendi, Sangeet, and Reception — guests can share directly without an app.",
        primaryLabel: "Open Photo Drop",
        primaryTab: "gallery",
        secondaryActions: [
          { label: "Leave a Blessing", tab: "guestbook" },
          ...(spaceId
            ? [{ label: "Live Photo Wall", href: `/spaces/${spaceId}/wall` }]
            : []),
        ],
      },
      hackathon: {
        accent: "#4F46E5",
        badge: "Hackathon Sprint",
        title: "Team & Builder Hub",
        description:
          "Form squads, hop into drop-in voice rooms, track sprint milestones, and showcase projects at the expo.",
        primaryLabel: "Find Teammates",
        primaryTab: "teams",
        secondaryActions: [
          { label: "Voice Lounge", tab: "chat" },
          { label: "Project Expo", tab: "expo" },
        ],
      },
      trip: {
        accent: "#0D9488",
        badge: "Trip & Adventure",
        title: "Trip Planning & Shared Expenses",
        description:
          "Keep packing checklists, pool food runs, and split group expenses cleanly without spreadsheet headaches.",
        primaryLabel: "Split a Bill",
        primaryTab: "bills",
        secondaryActions: [
          { label: "Packing Checklist", tab: "organize" },
          { label: "Food Run Pool", tab: "foodrun" },
        ],
      },
      conference: {
        accent: "#0284C7",
        badge: "Conference & Stage",
        title: "Stage Agendas & Live Q&A",
        description:
          "Follow track schedules, keep digital passes handy, and upvote questions for speakers.",
        primaryLabel: "Stage Agendas & Passes",
        primaryTab: "event",
        secondaryActions: [
          { label: "Audience Q&A", tab: "qa" },
          { label: "Sponsor Hall", tab: "sponsors" },
        ],
      },
      team: {
        accent: "#059669",
        badge: "Team Workspace",
        title: "Sprint & Focus Hub",
        description:
          "Run synchronized focus huddles, track sprint checklists, and jump into team voice channels.",
        primaryLabel: "Focus Huddle Timer",
        primaryTab: "focus",
        secondaryActions: [
          { label: "Team Voice", tab: "chat" },
          { label: "Sprint Checklists", tab: "organize" },
        ],
      },
      gathering: {
        accent: "#D97706",
        badge: "Gathering & Party",
        title: "Hangout & Party Hub",
        description:
          "Vote on music and plans, challenge friends in live trivia, and pool group orders.",
        primaryLabel: "Live Trivia",
        primaryTab: "trivia",
        secondaryActions: [
          { label: "Party Games & Santa", tab: "games" },
          { label: "Food & Drink Run", tab: "foodrun" },
        ],
      },
    };

    const config = heroConfig[template];

    if (!config) {
      if (!isHost || !onOpenManageModules) return null;
      return (
        <div className="space-template-hero space-template-hero--modular">
          <div className="space-template-hero-copy">
            <h3>Customize this Space</h3>
            <p>Add polls, schedules, bill splitting, or games anytime.</p>
          </div>
          <Button variant="primary" size="sm" onClick={onOpenManageModules}>
            <SlidersHorizontal size={14} aria-hidden="true" />
            <span>Add Components</span>
          </Button>
        </div>
      );
    }

    return (
      <div
        className="space-template-hero"
        style={{ "--template-accent": config.accent } as React.CSSProperties}
      >
        <div className="space-template-hero-top">
          <div className="space-template-hero-copy">
            <span className="space-template-hero-badge">{config.badge}</span>
            <h2>{config.title}</h2>
            <p>{config.description}</p>
          </div>
          {isHost && onOpenManageModules && (
            <button
              type="button"
              onClick={onOpenManageModules}
              className="space-template-customize-btn"
            >
              <SlidersHorizontal size={13} aria-hidden="true" />
              <span>Customize</span>
            </button>
          )}
        </div>

        <div className="space-template-hero-actions">
          <button
            type="button"
            onClick={() => onNavigateTab(config.primaryTab)}
            className="space-template-primary-btn"
          >
            <span>{config.primaryLabel}</span>
          </button>
          {config.secondaryActions.map((act) =>
            act.href ? (
              <a
                key={act.label}
                href={act.href}
                target="_blank"
                rel="noreferrer"
                className="space-template-secondary-btn"
              >
                <span>{act.label}</span>
              </a>
            ) : (
              <button
                key={act.label}
                type="button"
                onClick={() => act.tab && onNavigateTab(act.tab)}
                className="space-template-secondary-btn"
              >
                <span>{act.label}</span>
              </button>
            ),
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="space-dashboard-container"
      style={{ display: "flex", flexDirection: "column", gap: "24px" }}
    >
      {/* 1. URGENT FLASH BROADCAST TAKEOVER BANNER */}
      {isFlashAnnouncement &&
      latestAnnouncement &&
      dismissedFlashId !== latestAnnouncement.id ? (
        <div
          role="alert"
          aria-live="assertive"
          style={{
            position: "relative",
            background:
              "linear-gradient(135deg, rgba(239, 68, 68, 0.95), rgba(185, 28, 28, 0.95))",
            color: "#ffffff",
            padding: "16px 20px",
            borderRadius: "var(--mosaic-radius-lg)",
            boxShadow: "0 10px 25px rgba(239, 68, 68, 0.35)",
            border: "1px solid rgba(254, 202, 202, 0.4)",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
            animation: "pulse 2s infinite ease-in-out",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "2px 8px",
                  borderRadius: "999px",
                  backgroundColor: "#ffffff",
                  color: "#b91c1c",
                  fontSize: "0.6875rem",
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                }}
              >
                URGENT STAGE BROADCAST
              </span>
              <BellRing
                size={16}
                color="#ffffff"
                style={{ animation: "bounce 1s infinite" }}
              />
            </div>
            <button
              type="button"
              onClick={() => setDismissedFlashId(latestAnnouncement.id)}
              style={{
                background: "rgba(0, 0, 0, 0.2)",
                border: "none",
                borderRadius: "50%",
                width: "24px",
                height: "24px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#ffffff",
                cursor: "pointer",
              }}
              title="Dismiss Broadcast"
            >
              <X size={14} />
            </button>
          </div>
          <h3
            style={{
              margin: "2px 0 0 0",
              fontSize: "1.125rem",
              fontWeight: 800,
              color: "#ffffff",
            }}
          >
            {latestAnnouncement.content?.title.replace("⚡ [FLASH] ", "")}
          </h3>
          <p
            style={{
              margin: 0,
              fontSize: "0.875rem",
              color: "rgba(255, 255, 255, 0.95)",
              lineHeight: 1.4,
            }}
          >
            {latestAnnouncement.content?.body}
          </p>
        </div>
      ) : latestAnnouncement ? (
        /* Standard Announcement Banner */
        <div
          className="pinned-announcement-card"
          role="region"
          aria-label="Pinned Announcement"
        >
          <div className="pinned-announcement-layout">
            <div className="pinned-announcement-icon-wrap" aria-hidden="true">
              <Megaphone size={17} />
            </div>
            <div className="pinned-announcement-content">
              <div className="pinned-announcement-badge">
                <span>Announcement</span>
              </div>
              <h3 className="pinned-announcement-title">
                {latestAnnouncement.content?.title}
              </h3>
              <p className="pinned-announcement-body">
                {latestAnnouncement.content?.body}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {unavailableOverviewData.length > 0 && (
        <div className="overview-data-notice" role="alert">
          <span>Could not load {unavailableOverviewData.join(", ")}.</span>
          <button
            type="button"
            className="overview-inline-action"
            onClick={onRetryOverview}
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. COMMUNAL SHARE DOCK */}
      <CommunalShareDock
        onOpenUpload={onOpenUpload}
        onOpenDirectTransfer={onOpenDirectTransfer}
        onOpenPollModal={onOpenPollModal}
        onOpenChecklistModal={onOpenChecklistModal}
        onNavigateTab={onNavigateTab}
        onOpenInvite={onOpenInvite}
        isCompleted={isCompleted}
      />

      {/* Template Identity Hero Card */}
      {renderTemplateHero()}

      {/* Instagram-Style Event Stories Roll */}
      {assets && assets.length > 0 && (
        <SpaceStoriesBar
          stories={assets
            .filter(
              (a) =>
                a.mime_type?.startsWith("image") ||
                a.thumbnail_url ||
                a.download_url?.includes("unsplash"),
            )
            .map((a) => ({
              id: a.id,
              authorId: a.uploader_id,
              authorName: a.uploader?.display_name || "Space Member",
              mediaUrl: a.download_url || a.thumbnail_url || "#",
              mimeType: a.mime_type || "image/jpeg",
              caption: `${a.original_name.replace(/\.[^/.]+$/, "")} • Preserved in Vault`,
              createdAt: a.created_at,
            }))}
        />
      )}

      {/* Permanent Space Highlights */}
      {spaceId && (
        <MomentsHighlightsRow
          spaceId={spaceId}
          canManage={!isCompleted}
          title="Space Highlights"
          authorFallbackName="Space Highlight"
        />
      )}

      {!isCompleted && (
        <details className="overview-reactions">
          <summary>
            <Flame size={17} aria-hidden="true" />
            <span>Send a quick reaction to the stage</span>
            <span className="overview-reactions-hint">Optional</span>
          </summary>
          <div className="overview-reaction-buttons">
            {["❤️", "🔥", "🚀", "🎉", "👏", "⚡"].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => {
                  onSendReaction?.(emoji);
                  if (typeof navigator !== "undefined" && navigator.vibrate)
                    navigator.vibrate(30);
                }}
                aria-label={`Send ${emoji} to the stage`}
                title={`Send ${emoji} to the stage`}
              >
                {emoji}
              </button>
            ))}
          </div>
        </details>
      )}

      {isCompleted && (
        <div className="completed-memory-ribbon">
          <div className="ribbon-text">
            <Sparkles size={18} className="text-brand" />
            <span>This Space is completed and in read-only memory mode.</span>
          </div>
          <Button variant="secondary" size="sm" onClick={onOpenSummary}>
            <span>View Memory Recap</span>
          </Button>
        </div>
      )}

      {/* 4. MAIN SPLIT: NEEDS ATTENTION & UPCOMING / CONTENT */}
      <div className="space-overview-grid">
        {/* Needs Attention Column */}
        <section
          className="space-overview-panel space-overview-panel--attention"
          aria-labelledby="space-overview-attention-title"
        >
          <div className="space-overview-panel-heading">
            <div className="space-overview-panel-title">
              <AlertCircle size={18} color="var(--mosaic-color-brand-strong)" />
              <h3 id="space-overview-attention-title">Needs Attention</h3>
              {openPolls.length + pendingChecklistItems.length > 0 && (
                <span className="overview-count-pill">
                  {openPolls.length + pendingChecklistItems.length} open
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("organize")}
              className="space-overview-section-link"
            >
              View Organize →
            </button>
          </div>

          {artifactsLoading ? (
            <div className="overview-empty-state" role="status">
              Loading polls and checklist tasks…
            </div>
          ) : artifactsUnavailable ? (
            <div className="overview-empty-state">
              Actions are unavailable until Space updates load.
            </div>
          ) : openPolls.length === 0 && pendingChecklistItems.length === 0 ? (
            <div className="overview-empty-state">
              <CheckCircle2 size={23} aria-hidden="true" />
              <span>All caught up — no open polls or tasks right now.</span>
            </div>
          ) : (
            <div className="overview-item-list">
              {openPolls.slice(0, 3).map((poll) => (
                <button
                  key={poll.id}
                  type="button"
                  className="overview-item-button poll"
                  onClick={() => onNavigateTab("organize")}
                >
                  <span className="overview-item-icon overview-item-icon--poll" aria-hidden="true">
                    <Vote size={15} />
                  </span>
                  <span className="overview-item-content">
                    <span className="overview-item-title">
                      {poll.content?.question || "Group poll"}
                    </span>
                    <span className="overview-item-meta">
                      Open for group votes
                    </span>
                  </span>
                  <ChevronRight size={15} className="overview-item-chevron" aria-hidden="true" />
                </button>
              ))}

              {pendingChecklistItems.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="overview-item-button task"
                  onClick={() => onNavigateTab("organize")}
                >
                  <span className="overview-item-icon overview-item-icon--task" aria-hidden="true">
                    <CheckSquare size={15} />
                  </span>
                  <span className="overview-item-content">
                    <span className="overview-item-title">{item.text}</span>
                    <span className="overview-item-meta">
                      From {item.checklistTitle}
                    </span>
                  </span>
                  <ChevronRight size={15} className="overview-item-chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Upcoming Schedules & Shared Content */}
        <section
          className="space-overview-panel space-overview-panel--secondary"
          aria-labelledby="space-overview-schedule-title"
        >
          <div className="space-overview-panel-heading">
            <div className="space-overview-panel-title">
              <Calendar size={18} color="var(--mosaic-color-brand-primary)" />
              <h3 id="space-overview-schedule-title">Upcoming Schedule</h3>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab("event")}
              className="space-overview-section-link"
            >
              Event OS →
            </button>
          </div>

          {artifactsLoading ? (
            <div className="overview-empty-state" role="status">
              Loading schedule…
            </div>
          ) : artifactsUnavailable ? (
            <div className="overview-empty-state">
              Schedule is unavailable until Space updates load.
            </div>
          ) : scheduleArtifacts.length === 0 ? (
            <div className="overview-empty-state">
              <Clock size={21} aria-hidden="true" />
              <span>No upcoming schedule items.</span>
            </div>
          ) : (
            <div className="overview-item-list">
              {scheduleArtifacts.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="overview-item-button schedule"
                  onClick={() => onNavigateTab("event")}
                >
                  <span className="overview-item-icon overview-item-icon--schedule" aria-hidden="true">
                    <Calendar size={15} />
                  </span>
                  <span className="overview-item-content">
                    <span className="overview-item-title">{item.title}</span>
                    <span className="overview-item-meta">
                      <time
                        dateTime={
                          hasHydrated ? item.startTime?.toISOString() : undefined
                        }
                      >
                        {hasHydrated && item.startTime
                          ? item.startTime.toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "Local time"}
                      </time>
                      <span>•</span>
                      <span>{item.venue}</span>
                    </span>
                  </span>
                  <ChevronRight size={15} className="overview-item-chevron" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}

          {/* Shared Content preview */}
          {(recentAssets.length > 0 || assetsLoading || assetsUnavailable) && (
            <div className="overview-gallery-preview">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "10px",
                }}
              >
                <div style={{ fontSize: "0.8125rem", fontWeight: 700 }}>
                  Recent shared media
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab("gallery")}
                  className="space-overview-section-link"
                >
                  Gallery ({assets.length}) →
                </button>
              </div>
              {assetsLoading ? (
                <div className="overview-empty-state" role="status">
                  Loading shared media…
                </div>
              ) : assetsUnavailable ? (
                <div className="overview-empty-state">
                  Recent media is unavailable.
                </div>
              ) : recentAssets.length === 0 ? (
                <div className="overview-empty-state">
                  <span>No shared media yet.</span>
                  {!isCompleted && (
                    <button
                      type="button"
                      className="overview-inline-action"
                      onClick={onOpenUpload}
                    >
                      Share media
                    </button>
                  )}
                </div>
              ) : (
                <div className="overview-gallery-grid">
                  {recentAssets.map((asset) => {
                    const thumbSrc = asset.thumbnail_url || asset.download_url;
                    const isImg = asset.mime_type.startsWith("image/") && thumbSrc;
                    return (
                      <button
                        key={asset.id}
                        type="button"
                        className="overview-gallery-item"
                        onClick={() => onNavigateTab("gallery")}
                        aria-label={`Open gallery, including ${asset.original_name}`}
                        title={asset.original_name}
                      >
                        {isImg ? (
                          <img
                            src={thumbSrc}
                            alt={asset.original_name}
                            className="overview-gallery-thumb"
                          />
                        ) : (
                          <FileText size={16} aria-hidden="true" />
                        )}
                        <span>{asset.original_name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* 5. RECENT ACTIVITY FEED */}
      <section
        className="space-overview-activity"
        aria-labelledby="space-overview-activity-title"
      >
        <div className="space-overview-panel-heading">
          <div className="space-overview-panel-title">
            <Activity size={18} color="var(--mosaic-color-brand-primary)" />
            <h3 id="space-overview-activity-title">Recent Space Activity</h3>
            {events.length > 0 && (
              <span className="overview-count-pill">{events.length}</span>
            )}
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("chat")}
            className="space-overview-section-link"
          >
            Open Chat &amp; History →
          </button>
        </div>

        {events.length > 0 && (
          <div className="tl-filter-bar" role="tablist" aria-label="Filter timeline activity">
            {(
              [
                { id: "all", label: "All" },
                { id: "decisions", label: "Polls & Tasks" },
                { id: "announcements", label: "Announcements" },
                { id: "media", label: "Media & Members" },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={activityFilter === f.id}
                onClick={() => setActivityFilter(f.id)}
                className={`tl-filter-pill ${activityFilter === f.id ? "active" : ""}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="activity-timeline-feed tl-feed-container">
          {(() => {
            const orderedEvents = [...events].sort((a, b) => b.sequence - a.sequence);
            const filteredEvents = orderedEvents.filter((evt) => {
              if (activityFilter === "all") return true;
              const dType = evt.data?.type;
              if (activityFilter === "decisions") {
                return (
                  evt.type === "poll.voted" ||
                  evt.type === "checklist.updated" ||
                  evt.type === "decision.recorded" ||
                  (evt.type === "artifact.created" && (dType === "poll" || dType === "checklist" || dType === "decision"))
                );
              }
              if (activityFilter === "announcements") {
                return (
                  evt.type === "announcement.created" ||
                  (evt.type === "artifact.created" && dType === "announcement")
                );
              }
              if (activityFilter === "media") {
                return (
                  evt.type === "membership.joined" ||
                  evt.type === "membership.removed" ||
                  (evt.type === "artifact.created" && dType === "file")
                );
              }
              return true;
            });
            const visibleEvents = filteredEvents.slice(0, 12);

            if (orderedEvents.length === 0) {
              return (
                <div
                  className="overview-empty-state"
                  role={connectionStatus === "connected" ? "status" : "alert"}
                >
                  <Activity size={21} aria-hidden="true" />
                  <span>
                    {connectionStatus === "connected"
                      ? "No activity recorded in this Space yet."
                      : connectionStatus === "offline"
                        ? "Recent activity is unavailable offline and will appear when the connection returns."
                        : "Connecting to load recent activity…"}
                  </span>
                </div>
              );
            }

            if (visibleEvents.length === 0) {
              return (
                <div className="overview-empty-state">
                  <span>No updates match this filter yet.</span>
                </div>
              );
            }

            return visibleEvents.map((evt, idx) => (
              <ActivityEventCard
                key={evt.event_id}
                event={evt}
                isLast={idx === visibleEvents.length - 1}
              />
            ));
          })()}
        </div>
      </section>
    </div>
  );
}
