"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Share2,
  Sparkles,
  Settings,
  Shield,
  RefreshCw,
  Lock,
  Wifi,
  Bell,
  Megaphone,
  QrCode,
  Copy,
  Check,
  Flame,
  Clock,
  Compass,
  HelpCircle,
  Ghost,
  Mountain,
  Code2,
  Heart,
  Mic,
  PartyPopper,
  Users,
  Layers,
} from "lucide-react";
import { SpaceResponse, MemberProfile } from "@mosaic/contracts";
import { Button } from "../../../../components/Button";
import { NotificationCenter } from "./NotificationCenter";
import { ConnectionStatus } from "../../../../hooks/useSpaceRealtime";
import { Avatar } from "../../../../components/Avatar";
import { SyncStatusIndicator } from "../../../../components/SyncStatusIndicator";
import { ThemeToggle } from "../../../../components/ThemeToggle";
import { SpaceOptionsMenu } from "./SpaceOptionsMenu";
import { getSpaceCoverGradient, getSpaceTemplateLabel } from "../../../../lib/spaceCover";

interface SpaceHeaderProps {
  space: SpaceResponse;
  connectionStatus: ConnectionStatus;
  unreadNotificationsCount: number;
  members?: MemberProfile[];
  onOpenInvite: () => void;
  onOpenSummary: () => void;
  onOpenSettings: () => void;
  onOpenAnnouncement: () => void;
  onOpenDiagnostics: () => void;
  onOpenCompleteModal: () => void;
  onReopenSpace: () => void;
  isReopening?: boolean;
  onOpenTour?: () => void;
  onOpenDoorCheckIn?: () => void;
  onOpenAutoDestruct?: () => void;
  onOpenGhostMode?: () => void;
  ghostAlias?: string | null;
  onOpenRadar?: () => void;
  onOpenNfc?: () => void;
  onOpenManageModules?: () => void;
}

export function SpaceHeader({
  space,
  connectionStatus,
  unreadNotificationsCount,
  members = [],
  onOpenInvite,
  onOpenSummary,
  onOpenSettings,
  onOpenAnnouncement,
  onOpenDiagnostics,
  onOpenCompleteModal,
  onReopenSpace,
  isReopening = false,
  onOpenTour,
  onOpenDoorCheckIn,
  onOpenAutoDestruct,
  onOpenGhostMode,
  ghostAlias,
  onOpenRadar,
  onOpenNfc,
  onOpenManageModules,
}: SpaceHeaderProps) {
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const isHost = space.current_role === "host";
  const isCompleted = space.status === "completed";

  // Calculate expiration countdown if applicable
  const getExpirationBadge = () => {
    if (isCompleted) {
      return {
        label: "Completed",
        icon: Lock,
        isWarning: false,
      };
    }
    if (!space.ends_at) {
      return {
        label: "Active",
        icon: null,
        isWarning: false,
      };
    }
    const diffMs = new Date(space.ends_at).getTime() - Date.now();
    if (diffMs <= 0) {
      return {
        label: "Expiring soon",
        icon: Flame,
        isWarning: true,
      };
    }
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    if (days >= 1) {
      return {
        label: `${days}d left`,
        icon: days <= 3 ? Flame : Clock,
        isWarning: days <= 3,
      };
    }
    return {
      label: `${hours}h left`,
      icon: Flame,
      isWarning: true,
    };
  };

  const expBadge = getExpirationBadge();
  const onlineMembers = members.filter((m) => m.presence_status === "online");
  const displayMembers = members.slice(0, 5);
  const extraMembersCount = Math.max(0, members.length - 5);

  const handleCopyLink = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  // Generate harmonious cover background gradient
  const coverGradient = getSpaceCoverGradient(space.cover_color);

  const renderSpaceEmblemIcon = () => {
    const t = (space.template || space.event_type || "").toLowerCase();
    if (t === "trip") return <Mountain size={26} color="#ffffff" aria-hidden="true" />;
    if (t === "hackathon") return <Code2 size={26} color="#ffffff" aria-hidden="true" />;
    if (t === "wedding") return <Heart size={26} color="#ffffff" aria-hidden="true" />;
    if (t === "conference") return <Mic size={26} color="#ffffff" aria-hidden="true" />;
    if (t === "gathering") return <PartyPopper size={26} color="#ffffff" aria-hidden="true" />;
    if (t === "team") return <Users size={26} color="#ffffff" aria-hidden="true" />;
    return <Layers size={24} color="#ffffff" aria-hidden="true" />;
  };

  return (
    <div className="space-header-wrapper">
      {/* 1. STICKY TOP APP BAR */}
      <header className="space-header-container">
        <div className="space-header-inner">
          {/* Left: Breadcrumbs navigation */}
          <div className="space-header-left">
            <Link href="/" className="space-back-btn" aria-label="Back to Spaces">
              <ArrowLeft size={18} />
            </Link>
            <div className="space-breadcrumb">
              <Link href="/" className="breadcrumb-root">
                Spaces
              </Link>
              <span className="breadcrumb-separator">/</span>
              <span className="breadcrumb-current" title={space.title}>
                {space.title}
              </span>
            </div>
          </div>

          {/* Right: Realtime status & actions */}
          <div className="space-header-actions">
            {/* Realtime & Offline Sync Status Indicator */}
            <SyncStatusIndicator onOpenDiagnostics={onOpenDiagnostics} />

            {/* Theme Palette Switcher */}
            <ThemeToggle compact />

            {/* Notifications Bell */}
            <div className="notification-bell-wrapper">
              <button
                type="button"
                className="notification-bell-btn"
                onClick={() => setIsNotificationsOpen(!isNotificationsOpen)}
                aria-label="View notifications"
                title="Notifications"
              >
                <Bell size={18} />
                {unreadNotificationsCount > 0 && (
                  <span className="notification-badge">
                    {unreadNotificationsCount > 99 ? "99+" : unreadNotificationsCount}
                  </span>
                )}
              </button>
              {isNotificationsOpen && (
                <NotificationCenter
                  spaceId={space.id}
                  onClose={() => setIsNotificationsOpen(false)}
                />
              )}
            </div>

            {/* Ghost Mode Active Pill */}
            {ghostAlias && (
              <button
                type="button"
                onClick={onOpenGhostMode}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "5px 11px",
                  borderRadius: "9999px",
                  backgroundColor: "var(--mosaic-color-brand-lavender-subtle)",
                  border: "1px solid var(--mosaic-color-brand-secondary)",
                  color: "var(--mosaic-color-brand-strong)",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  cursor: "pointer",
                  transition: "all 0.15s ease",
                }}
                title="Ghost Mode Active. Click to configure or exit."
              >
                <Ghost size={13} />
                <span>Ghost: {ghostAlias}</span>
              </button>
            )}

            {/* Consolidated Space Options Overflow Menu */}
            <SpaceOptionsMenu
              spaceId={space.id}
              isHost={isHost}
              isCompleted={isCompleted}
              spaceType={space.space_type}
              template={space.template}
              enabledCapabilities={space.enabled_capabilities}
              onOpenAnnouncement={onOpenAnnouncement}
              onOpenSummary={onOpenSummary}
              onOpenTour={onOpenTour}
              onOpenSettings={onOpenSettings}
              onOpenCompleteModal={onOpenCompleteModal}
              onReopenSpace={onReopenSpace}
              isReopening={isReopening}
              onOpenDiagnostics={onOpenDiagnostics}
              onOpenDoorCheckIn={onOpenDoorCheckIn}
              onOpenAutoDestruct={onOpenAutoDestruct}
              onOpenGhostMode={onOpenGhostMode}
              onOpenRadar={onOpenRadar}
              onOpenNfc={onOpenNfc}
              onOpenManageModules={onOpenManageModules}
            />
          </div>
        </div>
      </header>

      {/* 2. COVER BANNER */}
      <div className="space-cover-banner" style={{ background: coverGradient }}>
        <div className="space-card-cover-pattern" />
        <div className="space-cover-overlay" />
        <div className="space-cover-content container">
          <div className="cover-floating-badges">
            <span className="cover-chip">
              <span className="status-dot live" />
              <span>Direct Share Ready</span>
            </span>
            <span className="cover-chip hide-on-mobile">
              <Compass size={13} />
              <span>{getSpaceTemplateLabel(space.template)}</span>
            </span>
          </div>
        </div>
      </div>

      {/* 3. FLOATING SPACE IDENTITY CARD (Overlays banner) */}
      <div className="container space-identity-container">
        <div className="space-identity-card">
          <div className="identity-top-row">
            {/* Space Avatar Emblem */}
            <div
              className="space-emblem"
              style={{
                background: coverGradient,
                borderColor: "var(--mosaic-color-surface-base)",
              }}
              aria-hidden="true"
            >
              {renderSpaceEmblemIcon()}
            </div>

            {/* Info Section */}
            <div className="identity-info-block">
              <div className="identity-title-row">
                <h1 className="space-main-title">{space.title}</h1>
                <span
                  className={`space-expiry-pill ${expBadge.isWarning ? "pill-warning" : "pill-active"
                    }`}
                >
                  {expBadge.icon && (
                    <expBadge.icon size={13} className="pill-icon" />
                  )}
                  <span>{expBadge.label}</span>
                </span>
              </div>
              {space.description && (
                <p className="space-description-paragraph">{space.description}</p>
              )}
            </div>

            {/* Quick Action Button Cluster */}
            <div className="identity-actions-cluster">
              <button
                type="button"
                className="secondary-pill-btn"
                onClick={handleCopyLink}
                title="Copy space link"
              >
                {copiedLink ? <Check size={15} /> : <Copy size={15} />}
                <span>{copiedLink ? "Copied" : "Copy Link"}</span>
              </button>

              <button
                type="button"
                className="secondary-pill-btn"
                onClick={onOpenInvite}
                title="View QR Code"
              >
                <QrCode size={15} />
                <span className="hide-on-mobile">QR Code</span>
              </button>

              {!isCompleted && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={onOpenInvite}
                  title="Invite People to Space"
                  className="invite-primary-cta"
                >
                  <Share2 size={16} />
                  <span>+ Invite</span>
                </Button>
              )}
            </div>
          </div>

          {/* Bottom Row: Presence Stack */}
          <div className="identity-presence-row">
            <div className="living-room-presence">
              <span className="presence-label">In this Space</span>
              <div className="avatar-stack">
                {displayMembers.map((m) => (
                  <div key={m.user_id} className="avatar-stack-item" title={m.display_name}>
                    <Avatar
                      name={m.display_name}
                      size="sm"
                      status={m.presence_status === "online" ? "online" : undefined}
                    />
                  </div>
                ))}
                {extraMembersCount > 0 && (
                  <div className="avatar-stack-extra" title={`${extraMembersCount} more members`}>
                    +{extraMembersCount}
                  </div>
                )}
              </div>
              <span className="presence-subtext">
                {onlineMembers.length > 0
                  ? `${onlineMembers.length} active now`
                  : `${members.length} ${members.length === 1 ? "member" : "members"}`}
              </span>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              {space.custom_slug && (
                <div
                  className="space-pin-tag hide-on-mobile"
                  style={{
                    backgroundColor: "var(--mosaic-color-brand-subtle)",
                    color: "var(--mosaic-color-brand-strong)",
                  }}
                  title={`Event vanity link: /e/${space.custom_slug}`}
                >
                  <span>/e/{space.custom_slug}</span>
                </div>
              )}
              <div className="space-pin-tag hide-on-mobile" title="Attendees can join via this PIN">
                <span>PIN #{space.entry_pin || space.id.slice(0, 8).toUpperCase()}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
