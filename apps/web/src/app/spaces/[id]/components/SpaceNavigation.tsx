"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import {
  Activity,
  Award,
  CalendarDays,
  ChevronRight,
  Coffee,
  Gift,
  Grid2X2,
  Heart,
  HelpCircle,
  Image as ImageIcon,
  MessageSquare,
  MonitorPlay,
  Radio,
  Receipt,
  Sparkles,
  Timer,
  Trophy,
  Users,
  Vote,
  X,
  Zap,
  Gamepad2,
  SlidersHorizontal,
} from "lucide-react";

export type TabId =
  | "home"
  | "event"
  | "qa"
  | "expo"
  | "foodrun"
  | "trivia"
  | "bills"
  | "focus"
  | "games"
  | "orchestra"
  | "intelligence"
  | "chat"
  | "gallery"
  | "guestbook"
  | "organize"
  | "people"
  | "sponsors"
  | "teams";

interface SpaceNavigationProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  spaceId?: string;
  spaceType?: string;
  template?: string;
  eventType?: string;
  enabledCapabilities?: string[];
  messageCount?: number;
  assetCount?: number;
  guestbookCount?: number;
  organizeCount?: number;
  memberCount?: number;
  qaCount?: number;
  billCount?: number;
  sponsorCount?: number;
  teamCount?: number;
  onOpenShare?: () => void;
  isHost?: boolean;
  onOpenManageModules?: () => void;
}

type NavigationItem = {
  id: TabId;
  label: string;
  icon: typeof Activity;
  count?: number;
};

export function SpaceNavigation({
  activeTab,
  onSelectTab,
  spaceId,
  spaceType = "personal",
  template,
  eventType,
  enabledCapabilities,
  messageCount,
  assetCount,
  guestbookCount,
  organizeCount,
  memberCount,
  qaCount,
  billCount,
  sponsorCount,
  teamCount,
  onOpenShare,
  isHost,
  onOpenManageModules,
}: SpaceNavigationProps) {
  const isCapabilityEnabled = (tabId: TabId): boolean => {
    // Active tab is always visible so a user never gets stranded
    if (tabId === activeTab) return true;

    // Timeline feed, members, chat, gallery, and organize are fundamental core to every Space
    if (
      tabId === "home" ||
      tabId === "people" ||
      tabId === "chat" ||
      tabId === "gallery" ||
      tabId === "organize"
    ) {
      return true;
    }

    if (enabledCapabilities && enabledCapabilities.length > 0) {
      if (tabId === "event") {
        return enabledCapabilities.includes("event") || enabledCapabilities.includes("events");
      }
      if (tabId === "intelligence") {
        return enabledCapabilities.includes("intelligence") || enabledCapabilities.includes("gallery");
      }
      if (tabId === "teams") {
        return enabledCapabilities.includes("teams");
      }
      if (tabId === "guestbook") {
        return (
          enabledCapabilities.includes("guestbook") ||
          enabledCapabilities.includes("wedding_suite") ||
          template === "wedding" ||
          eventType === "wedding"
        );
      }
      return enabledCapabilities.includes(tabId);
    }

    // Default template fallback if enabledCapabilities not yet loaded
    if (template === "wedding" || eventType === "wedding") {
      return ["guestbook", "event", "foodrun"].includes(tabId);
    }
    if (template === "hackathon" || eventType === "hackathon") {
      return ["teams", "event", "focus", "expo", "qa"].includes(tabId);
    }
    if (template === "conference" || eventType === "conference") {
      return ["event", "qa", "sponsors", "expo"].includes(tabId);
    }
    if (template === "trip") {
      return ["bills", "foodrun"].includes(tabId);
    }
    if (template === "team") {
      return ["focus"].includes(tabId);
    }
    if (template === "gathering") {
      return ["games", "trivia", "secretsanta", "foodrun", "bills"].includes(tabId);
    }

    return false;
  };

  const isWedding = template === "wedding" || eventType === "wedding";
  const isHackathon = template === "hackathon" || eventType === "hackathon";

  const coreItems: NavigationItem[] = [
    { id: "home", label: "Timeline Feed", icon: Activity },
    { id: "chat", label: "Channels & Chat", icon: MessageSquare, count: messageCount },
    { id: "gallery", label: "Media Gallery", icon: ImageIcon, count: assetCount },
    { id: "organize", label: "Polls & Tasks", icon: Vote, count: organizeCount },
    { id: "people", label: "Members & Directory", icon: Users, count: memberCount },
  ];

  const allAddons: NavigationItem[] = [
    { id: "event", label: "Event OS & Passes", icon: CalendarDays },
    { id: "teams", label: isHackathon ? "Hackathon Teams" : "Teams & Squads", icon: Users, count: teamCount },
    { id: "qa", label: "Live Stage Q&A", icon: HelpCircle, count: qaCount },
    { id: "expo", label: "Project Expo", icon: Award },
    { id: "sponsors", label: "Sponsor Hub", icon: Gift, count: sponsorCount },
    { id: "orchestra", label: "Orchestra Mesh", icon: Radio },
    { id: "bills", label: "Group Tab & Bills", icon: Receipt, count: billCount },
    { id: "foodrun", label: "Food Runs", icon: Coffee },
    { id: "guestbook", label: isWedding ? "Wedding Guestbook" : "Guestbook & Wishes", icon: Heart, count: guestbookCount },
    { id: "games", label: "Party Games", icon: Gamepad2 },
    { id: "trivia", label: "Live Trivia", icon: Trophy },
    { id: "focus", label: "Focus Huddle", icon: Timer },
    { id: "intelligence", label: "Memory Highlights", icon: Sparkles },
  ];

  const enabledAddons = allAddons.filter((item) => isCapabilityEnabled(item.id));
  const [isMobileSheetOpen, setIsMobileSheetOpen] = React.useState(false);

  useEffect(() => {
    if (!isMobileSheetOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsMobileSheetOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [isMobileSheetOpen]);

  const select = (tabId: TabId) => {
    setIsMobileSheetOpen(false);
    onSelectTab(tabId);
  };

  const renderItem = (item: NavigationItem, mobile = false) => {
    const Icon = item.icon;
    const isActive = activeTab === item.id;
    return (
      <button
        key={item.id}
        type="button"
        className={`${mobile ? "space-menu-item" : "space-tab-button"} ${isActive ? "is-active active" : ""}`}
        onClick={() => select(item.id)}
        aria-current={isActive ? "page" : undefined}
      >
        <Icon size={17} className="tab-icon" aria-hidden="true" />
        <span className="tab-label">{item.label}</span>
        {typeof item.count === "number" && item.count > 0 && (
          <span className="space-tab-badge" aria-label={`${item.count} items`}>
            {item.count}
          </span>
        )}
        {mobile && <ChevronRight size={15} aria-hidden="true" />}
      </button>
    );
  };

  const isChatTabActive = activeTab === "chat" || activeTab === "focus";
  const isVaultTabActive = activeTab === "gallery" || activeTab === "intelligence";
  const isLogisticsTabActive =
    activeTab === "organize" ||
    activeTab === "bills" ||
    activeTab === "foodrun" ||
    activeTab === "qa" ||
    activeTab === "event";
  const isMoreActive =
    isMobileSheetOpen ||
    (activeTab !== "home" &&
      !isChatTabActive &&
      !isVaultTabActive &&
      !isLogisticsTabActive);

  return (
    <>
      <nav className="space-tabs hide-on-mobile" aria-label="Space sections">
        {/* Host Action: + Add / Manage Modules (Placed prominently at TOP) */}
        {isHost && onOpenManageModules && (
          <div className="space-manage-modules-wrap">
            <button
              type="button"
              onClick={onOpenManageModules}
              className="space-manage-modules-btn"
              title="Add or remove modular components for this space"
            >
              <SlidersHorizontal size={14} aria-hidden="true" />
              <span>Add / Manage Modules</span>
            </button>
          </div>
        )}

        <section className="nav-group-section" aria-label="Core">
          <div className="nav-section-label">Core</div>
          <div className="nav-buttons-stack">
            {coreItems.map((item) => renderItem(item))}
          </div>
        </section>

        {enabledAddons.length > 0 && (
          <section className="nav-group-section" aria-label="Active Add-ons">
            <div className="nav-section-label">Active Add-ons</div>
            <div className="nav-buttons-stack">
              {enabledAddons.map((item) => renderItem(item))}
            </div>
          </section>
        )}

        <div className="nav-group-divider" />
        <div className="nav-buttons-stack">
          <Link href="/drop" className="space-tab-button space-utility-link">
            <Zap size={16} className="tab-icon" aria-hidden="true" />
            <span className="tab-label">QuickDrop</span>
          </Link>
          {spaceId && (isCapabilityEnabled("event") || isCapabilityEnabled("expo") || isWedding || isHackathon) && (
            <Link
              href={`/spaces/${spaceId}/projector`}
              target="_blank"
              rel="noreferrer"
              className="space-tab-button space-utility-link"
            >
              <MonitorPlay size={17} className="tab-icon" aria-hidden="true" />
              <span className="tab-label">Stage projector</span>
            </Link>
          )}
        </div>
      </nav>

      <nav
        className="mobile-bottom-nav show-on-mobile"
        aria-label="Space navigation"
      >
        <button
          type="button"
          className={`mobile-nav-item ${activeTab === "home" ? "active" : ""}`}
          onClick={() => select("home")}
          aria-current={activeTab === "home" ? "page" : undefined}
        >
          <span className="mobile-nav-icon-wrap">
            <Activity size={20} aria-hidden="true" />
          </span>
          <span className="mobile-nav-label">Timeline</span>
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${isChatTabActive ? "active" : ""}`}
          onClick={() => select("chat")}
          aria-current={isChatTabActive ? "page" : undefined}
        >
          <span className="mobile-nav-icon-wrap">
            <MessageSquare size={20} aria-hidden="true" />
          </span>
          <span className="mobile-nav-label">Chat</span>
          {typeof messageCount === "number" && messageCount > 0 && (
            <span className="mobile-badge-count mobile-badge-count--nav" aria-label={`${messageCount} messages`}>
              {messageCount > 99 ? "99+" : messageCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${isVaultTabActive ? "active" : ""}`}
          onClick={() => select("gallery")}
          aria-current={isVaultTabActive ? "page" : undefined}
        >
          <span className="mobile-nav-icon-wrap">
            <ImageIcon size={20} aria-hidden="true" />
          </span>
          <span className="mobile-nav-label">Vault</span>
          {typeof assetCount === "number" && assetCount > 0 && (
            <span className="mobile-badge-count mobile-badge-count--nav" aria-label={`${assetCount} media items`}>
              {assetCount > 99 ? "99+" : assetCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${isLogisticsTabActive ? "active" : ""}`}
          onClick={() => select("organize")}
          aria-current={isLogisticsTabActive ? "page" : undefined}
        >
          <span className="mobile-nav-icon-wrap">
            <Vote size={20} aria-hidden="true" />
          </span>
          <span className="mobile-nav-label">Logistics</span>
          {typeof organizeCount === "number" && organizeCount > 0 && (
            <span className="mobile-badge-count mobile-badge-count--nav" aria-label={`${organizeCount} items`}>
              {organizeCount > 99 ? "99+" : organizeCount}
            </span>
          )}
        </button>
        <button
          type="button"
          className={`mobile-nav-item ${isMoreActive ? "active" : ""}`}
          onClick={() => setIsMobileSheetOpen(true)}
          aria-expanded={isMobileSheetOpen}
          aria-controls="space-sections-sheet"
          aria-current={!isMobileSheetOpen && isMoreActive ? "page" : undefined}
        >
          <span className="mobile-nav-icon-wrap">
            <Grid2X2 size={20} aria-hidden="true" />
          </span>
          <span className="mobile-nav-label">More</span>
        </button>
      </nav>

      {isMobileSheetOpen && (
        <div
          className="mobile-sheet-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget)
              setIsMobileSheetOpen(false);
          }}
        >
          <section
            id="space-sections-sheet"
            className="mobile-sheet-drawer space-sections-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby="space-sections-title"
          >
            <header className="mobile-sheet-header">
              <div className="sheet-title-group">
                <Grid2X2 size={18} aria-hidden="true" />
                <h2 id="space-sections-title" className="sheet-title">
                  Space sections
                </h2>
              </div>
              <button
                type="button"
                className="sheet-close-btn"
                onClick={() => setIsMobileSheetOpen(false)}
                aria-label="Close Space sections"
                data-autofocus
              >
                <X size={16} aria-hidden="true" />
              </button>
            </header>
            <div className="space-sections-drawer-content">
              {/* Host Action: + Add / Manage Modules (Placed prominently at TOP) */}
              {isHost && onOpenManageModules && (
                <div className="space-manage-modules-wrap space-manage-modules-wrap--mobile">
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileSheetOpen(false);
                      onOpenManageModules();
                    }}
                    className="space-manage-modules-btn space-manage-modules-btn--mobile"
                  >
                    <SlidersHorizontal size={16} aria-hidden="true" />
                    <span>Add / Manage Modules</span>
                  </button>
                </div>
              )}

              <section className="space-menu-group">
                <h3>Core</h3>
                <div className="space-menu-group-content">
                  {coreItems.map((item) => renderItem(item, true))}
                </div>
              </section>

              {enabledAddons.length > 0 && (
                <section className="space-menu-group">
                  <h3>Active Add-ons</h3>
                  <div className="space-menu-group-content">
                    {enabledAddons.map((item) => renderItem(item, true))}
                  </div>
                </section>
              )}
              <section className="space-menu-group space-menu-utilities">
                <h3>Standalone tools</h3>
                <Link
                  href="/drop"
                  className="space-menu-item"
                  onClick={() => setIsMobileSheetOpen(false)}
                >
                  <Zap size={17} aria-hidden="true" />
                  <span className="tab-label">QuickDrop</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </Link>
                {spaceId && (isCapabilityEnabled("event") || isCapabilityEnabled("expo") || isWedding || isHackathon) && (
                  <Link
                    href={`/spaces/${spaceId}/projector`}
                    target="_blank"
                    rel="noreferrer"
                    className="space-menu-item"
                    onClick={() => setIsMobileSheetOpen(false)}
                  >
                    <MonitorPlay size={17} aria-hidden="true" />
                    <span className="tab-label">Stage projector</span>
                    <ChevronRight size={15} aria-hidden="true" />
                  </Link>
                )}
              </section>
            </div>
          </section>
        </div>
      )}
    </>
  );
}
