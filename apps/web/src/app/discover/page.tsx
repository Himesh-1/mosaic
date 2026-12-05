"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  Gamepad2,
  Globe,
  Heart,
  Layers,
  MapPin,
  Mountain,
  Music,
  Palette,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trophy,
  UserCheck,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import type {
  DiscoveredCommunity,
  DiscoveredContent,
  DiscoveredEvent,
  DiscoveredPerson,
  UnifiedSearchParams,
  UnifiedSearchResponse,
} from "@mosaic/contracts";
import { Header } from "../../components/Header";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { AuthModal } from "../../components/AuthModal";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { getSpaceCoverGradient } from "../../lib/spaceCover";

type DiscoverView =
  | "all"
  | "events"
  | "people"
  | "communities"
  | "hackathons"
  | "music"
  | "gaming"
  | "content";
type WhenFilter = "anytime" | "today" | "week" | "month";

const VALID_VIEWS: DiscoverView[] = [
  "all",
  "events",
  "people",
  "communities",
  "hackathons",
  "music",
  "gaming",
  "content",
];

const CATEGORY_TABS: Array<{ id: DiscoverView; label: string; icon: LucideIcon }> = [
  { id: "all", label: "For You", icon: Compass },
  { id: "events", label: "Events", icon: Calendar },
  { id: "people", label: "People", icon: Users },
  { id: "communities", label: "Communities", icon: Layers },
  { id: "hackathons", label: "Hackathons", icon: Trophy },
  { id: "music", label: "Music & Shows", icon: Music },
  { id: "gaming", label: "Gaming", icon: Gamepad2 },
  { id: "content", label: "Feed Highlights", icon: Flame },
];

const INTEREST_CATEGORIES: Array<{
  id: string;
  title: string;
  subtitle: string;
  targetView: DiscoverView;
  icon: LucideIcon;
}> = [
  {
    id: "hackathons",
    title: "Hackathons & Builders",
    subtitle: "48h sprints, AI demos & local builder jams",
    targetView: "hackathons",
    icon: Trophy,
  },
  {
    id: "music",
    title: "Concerts & Acoustic Nights",
    subtitle: "Open-air gigs, indie songwriters & showcases",
    targetView: "music",
    icon: Music,
  },
  {
    id: "tech",
    title: "Workshops & Summits",
    subtitle: "Deep-dive talks, hardware labs & design reviews",
    targetView: "events",
    icon: Layers,
  },
  {
    id: "gaming",
    title: "Gaming & LAN Nights",
    subtitle: "Co-op tournaments & local watch parties",
    targetView: "gaming",
    icon: Gamepad2,
  },
  {
    id: "communities",
    title: "Open Community Spaces",
    subtitle: "Ongoing topic channels & shared galleries",
    targetView: "communities",
    icon: Users,
  },
  {
    id: "art",
    title: "Art, Film & Culture",
    subtitle: "Gallery walks, zine swaps & creative showcases",
    targetView: "events",
    icon: Palette,
  },
];

const SPACE_FORMATS: Array<{
  id: string;
  title: string;
  description: string;
  badge: string;
  icon: LucideIcon;
}> = [
  {
    id: "trip",
    title: "Trips & Treks",
    description: "Packing lists, route notes, shared albums & offline sync.",
    badge: "Outdoor",
    icon: Mountain,
  },
  {
    id: "event",
    title: "Event Gatherings",
    description: "Live stage reactions, schedules, polls & guest channels.",
    badge: "Events",
    icon: Calendar,
  },
  {
    id: "hackathon",
    title: "Hackathon Squads",
    description: "Sprint boards, direct browser file drop & dev chat.",
    badge: "Builders",
    icon: Trophy,
  },
  {
    id: "club",
    title: "Watch & Music Clubs",
    description: "Weekly picks, threads, voice rooms & shared playlists.",
    badge: "Culture",
    icon: Music,
  },
];

const POPULAR_CITIES: Array<{ city: string; label: string; tag: string; isOnline?: boolean }> = [
  { city: "Bengaluru", label: "Bengaluru", tag: "Tech, indie gigs & builder hubs" },
  { city: "Mumbai", label: "Mumbai", tag: "Film, live shows & studio nights" },
  { city: "Delhi", label: "Delhi NCR", tag: "Design, cultural fests & meetups" },
  { city: "Hyderabad", label: "Hyderabad", tag: "AI communities & maker jams" },
  { city: "Pune", label: "Pune", tag: "Acoustic evenings & student labs" },
  { city: "", label: "Online Events", tag: "Remote streams & global sprints", isOnline: true },
];

const DISMISSED_PEOPLE_KEY = "mosaic_discover_dismissed_people_v1";
const SAVED_EVENTS_KEY = "mosaic_discover_saved_events_v1";

function getWhenBounds(when: WhenFilter): { starts_after?: string; starts_before?: string } {
  if (when === "anytime") return {};
  const now = new Date();
  const end = new Date(now);
  if (when === "today") {
    end.setHours(23, 59, 59, 999);
  } else if (when === "week") {
    end.setDate(end.getDate() + 7);
  } else if (when === "month") {
    end.setMonth(end.getMonth() + 1);
  }
  return {
    starts_after: now.toISOString(),
    starts_before: end.toISOString(),
  };
}

function formatMonthDay(dateStr: string): { month: string; day: string } | null {
  try {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    return {
      month: d.toLocaleDateString(undefined, { month: "short" }).toUpperCase(),
      day: String(d.getDate()),
    };
  } catch {
    return null;
  }
}

function formatDateTimeLine(dateStr: string, city?: string | null, venue?: string | null): string {
  try {
    const d = new Date(dateStr);
    const datePart = d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
    });
    const place = city || venue || "Online";
    return `${datePart} · ${place}`;
  } catch {
    return city || venue || "Online";
  }
}

function formatShortDate(dateStr: string): string {
  try {
    return new Date(dateStr).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
    });
  } catch {
    return dateStr;
  }
}

function isCuratedProfile(person: DiscoveredPerson): boolean {
  const hasHandle = Boolean(person.username && person.username.trim().length > 0);
  const hasDetails = Boolean(
    (person.bio && person.bio.trim().length > 0) ||
      (person.skills && person.skills.length > 0) ||
      (person.interests && person.interests.length > 0) ||
      person.avatar_asset_id
  );
  return hasHandle && hasDetails;
}

function DiscoverSkeleton() {
  return (
    <div className="disc2-skeleton-grid" aria-label="Loading Discover" role="status">
      {[0, 1, 2].map((i) => (
        <div key={i} className="disc2-skeleton-card" />
      ))}
    </div>
  );
}

function DiscoverPageContent() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as DiscoverView | null;
  const initialView: DiscoverView = rawTab && VALID_VIEWS.includes(rawTab) ? rawTab : "all";

  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Separate search state for Explore/Events vs People
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [cityFilter, setCityFilter] = useState("");
  const [debouncedCity, setDebouncedCity] = useState("");
  const [whenFilter, setWhenFilter] = useState<WhenFilter>("anytime");
  const [showFiltersPopover, setShowFiltersPopover] = useState(false);

  const [peopleSearchTerm, setPeopleSearchTerm] = useState("");
  const [debouncedPeopleSearch, setDebouncedPeopleSearch] = useState("");

  const [activeView, setActiveView] = useState<DiscoverView>(initialView);
  const [heroIndex, setHeroIndex] = useState(0);

  const [followOverrides, setFollowOverrides] = useState<
    Record<string, { isFollowing: boolean; status: string | null }>
  >({});
  const [followingLoading, setFollowingLoading] = useState<Record<string, boolean>>({});
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(new Set());
  const [savedEventIds, setSavedEventIds] = useState<Set<string>>(new Set());

  const tabRefs = useRef<Partial<Record<DiscoverView, HTMLButtonElement | null>>>({});
  const filterPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      const savedPeople = window.localStorage.getItem(DISMISSED_PEOPLE_KEY);
      if (savedPeople) {
        const parsed = JSON.parse(savedPeople);
        if (Array.isArray(parsed)) setDismissedIds(new Set(parsed));
      }
      const savedEvents = window.localStorage.getItem(SAVED_EVENTS_KEY);
      if (savedEvents) {
        const parsed = JSON.parse(savedEvents);
        if (Array.isArray(parsed)) setSavedEventIds(new Set(parsed));
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!showFiltersPopover) return;
    const onOutside = (e: PointerEvent) => {
      if (filterPopoverRef.current && !filterPopoverRef.current.contains(e.target as Node)) {
        setShowFiltersPopover(false);
      }
    };
    document.addEventListener("pointerdown", onOutside);
    return () => document.removeEventListener("pointerdown", onOutside);
  }, [showFiltersPopover]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm.trim()), 240);
    return () => clearTimeout(t);
  }, [searchTerm]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedCity(cityFilter.trim()), 240);
    return () => clearTimeout(t);
  }, [cityFilter]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedPeopleSearch(peopleSearchTerm.trim()), 240);
    return () => clearTimeout(t);
  }, [peopleSearchTerm]);

  const isPeopleTab = activeView === "people";

  const queryCategory =
    activeView === "hackathons"
      ? "hackathon"
      : activeView === "music"
      ? "fest"
      : activeView === "gaming"
      ? "gaming"
      : undefined;

  // Baseline overview query for Spotlight + Right Rail
  const overviewQuery = useQuery<UnifiedSearchResponse>({
    queryKey: ["discover", "overview", currentUser?.id ?? "anon"],
    queryFn: () => api.searchDiscover({ type: "all", limit: 16 }),
    staleTime: 1000 * 60,
    retry: 1,
  });

  // Active filtered Explore query
  const exploreQueryParams = useMemo<UnifiedSearchParams>(() => {
    const bounds = getWhenBounds(whenFilter);
    return {
      q: debouncedSearch || undefined,
      category: queryCategory,
      type: "all",
      city: debouncedCity || undefined,
      starts_after: bounds.starts_after,
      starts_before: bounds.starts_before,
      limit: 24,
    };
  }, [debouncedSearch, queryCategory, debouncedCity, whenFilter]);

  const exploreQuery = useQuery<UnifiedSearchResponse>({
    queryKey: ["discover", "explore", exploreQueryParams, currentUser?.id ?? "anon"],
    queryFn: () => api.searchDiscover(exploreQueryParams),
    enabled: !isPeopleTab,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  // Dedicated independent People search query
  const peopleQueryParams = useMemo<UnifiedSearchParams>(
    () => ({
      q: debouncedPeopleSearch || undefined,
      type: "people",
      limit: 24,
    }),
    [debouncedPeopleSearch]
  );

  const peopleQuery = useQuery<UnifiedSearchResponse>({
    queryKey: ["discover", "people", peopleQueryParams, currentUser?.id ?? "anon"],
    queryFn: () => api.searchDiscover(peopleQueryParams),
    enabled: isPeopleTab,
    staleTime: 1000 * 30,
    placeholderData: keepPreviousData,
    retry: 1,
  });

  const activeQuery = isPeopleTab ? peopleQuery : exploreQuery;
  const isLoading = activeQuery.isLoading;
  const isError = activeQuery.isError;
  const refetch = activeQuery.refetch;

  const events = useMemo(() => exploreQuery.data?.events ?? [], [exploreQuery.data]);
  const communities = useMemo(() => exploreQuery.data?.communities ?? [], [exploreQuery.data]);
  const content = useMemo(() => exploreQuery.data?.content ?? [], [exploreQuery.data]);

  const overviewEvents = useMemo(() => overviewQuery.data?.events ?? [], [overviewQuery.data]);
  const overviewCommunities = useMemo(
    () => overviewQuery.data?.communities ?? [],
    [overviewQuery.data]
  );

  const spotlightEvents = overviewEvents.length > 0 ? overviewEvents.slice(0, 4) : events.slice(0, 4);
  const safeHeroIndex = spotlightEvents.length > 0 ? heroIndex % spotlightEvents.length : 0;
  const activeHeroEvent = spotlightEvents[safeHeroIndex] ?? null;

  const hackathonRailEvents = useMemo(
    () =>
      overviewEvents
        .filter((ev) => {
          const cat = (ev.category || "").toLowerCase();
          const title = ev.title.toLowerCase();
          const tags = (ev.tags || []).join(" ").toLowerCase();
          return (
            cat.includes("hack") ||
            cat.includes("tech") ||
            title.includes("hack") ||
            tags.includes("hack")
          );
        })
        .slice(0, 3),
    [overviewEvents]
  );

  const rawPeople = useMemo(
    () => (isPeopleTab ? peopleQuery.data?.people ?? [] : exploreQuery.data?.people ?? []),
    [isPeopleTab, peopleQuery.data, exploreQuery.data]
  );

  const isSearchMode = isPeopleTab ? Boolean(debouncedPeopleSearch) : Boolean(debouncedSearch);

  const curatedPeople = useMemo(() => {
    if (isSearchMode) return rawPeople;
    return rawPeople.filter((p) => {
      if (currentUser && p.id === currentUser.id) return false;
      if (dismissedIds.has(p.id)) return false;
      return isCuratedProfile(p);
    });
  }, [rawPeople, isSearchMode, currentUser, dismissedIds]);

  const selectView = (nextView: DiscoverView) => {
    setActiveView(nextView);
    if (nextView === "people") setShowFiltersPopover(false);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextView === "all") url.searchParams.delete("tab");
      else url.searchParams.set("tab", nextView);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const applyCityQuickFilter = (city: string) => {
    setCityFilter(city);
    setDebouncedCity(city);
    selectView("events");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const clearAllFilters = () => {
    if (isPeopleTab) {
      setPeopleSearchTerm("");
      setDebouncedPeopleSearch("");
      return;
    }
    setSearchTerm("");
    setDebouncedSearch("");
    setCityFilter("");
    setDebouncedCity("");
    setWhenFilter("anytime");
    selectView("all");
  };

  const toggleSaveEvent = (eventId: string) => {
    setSavedEventIds((prev) => {
      const next = new Set(prev);
      const added = !next.has(eventId);
      if (added) next.add(eventId);
      else next.delete(eventId);
      try {
        window.localStorage.setItem(SAVED_EVENTS_KEY, JSON.stringify([...next].slice(-50)));
      } catch {
        // ignore
      }
      toast.success(added ? "Saved to your interested events" : "Removed from saved events");
      return next;
    });
  };

  const handleFollowUser = async (userId: string) => {
    if (!currentUser) {
      setIsAuthOpen(true);
      toast.info("Sign in to follow creators and hosts.");
      return;
    }
    setFollowingLoading((prev) => ({ ...prev, [userId]: true }));
    try {
      const res = await api.followUser(userId, `follow-${userId}-${Date.now()}`);
      const activeFollow = Boolean(
        res.following || res.status === "accepted" || res.status === "pending"
      );
      setFollowOverrides((prev) => ({
        ...prev,
        [userId]: { isFollowing: activeFollow, status: res.status },
      }));
      toast.success(
        res.status === "pending"
          ? "Follow request sent"
          : activeFollow
          ? "Following!"
          : "Unfollowed"
      );
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update follow status.");
    } finally {
      setFollowingLoading((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const handleDismissPerson = (personId: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(personId);
      try {
        window.localStorage.setItem(DISMISSED_PEOPLE_KEY, JSON.stringify([...next].slice(-40)));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % CATEGORY_TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + CATEGORY_TABS.length) % CATEGORY_TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = CATEGORY_TABS.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = CATEGORY_TABS[nextIdx];
    selectView(target.id);
    tabRefs.current[target.id]?.focus();
  };

  const hasActiveFilter = isPeopleTab
    ? Boolean(peopleSearchTerm)
    : Boolean(searchTerm || cityFilter || whenFilter !== "anytime" || activeView !== "all");

  const activeFilterCount = (cityFilter ? 1 : 0) + (whenFilter !== "anytime" ? 1 : 0);

  return (
    <div className="public-page" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Existing Header navbar preserved completely untouched */}
      <Header onOpenAuth={() => setIsAuthOpen(true)} />

      <main className="mosaic-page-main disc2-shell">
        {/* === ROW 1: SPLIT HERO + EDITORIAL SPOTLIGHT === */}
        <section className="disc2-hero-grid" aria-label="Discover highlight">
          <div className="disc2-hero-left">
            <h1 className="disc2-hero-title">
              Explore events, spaces, and{" "}
              <span className="disc2-hero-accent">people near you.</span>
            </h1>

            <p className="disc2-hero-subtitle">
              Real-world gatherings, local communities, and active groups across Mosaic.
            </p>

            {/* Context-Aware Search Bar (Separate People search omits City/When) */}
            <div className="disc2-search-wrap" ref={filterPopoverRef}>
              <div className="disc2-search-bar">
                <Search size={17} className="disc2-search-icon" aria-hidden="true" />
                {isPeopleTab ? (
                  <input
                    type="text"
                    aria-label="Search people by name, @username, or skill"
                    placeholder="Search people by name, @username, or skill..."
                    value={peopleSearchTerm}
                    onChange={(e) => setPeopleSearchTerm(e.target.value)}
                  />
                ) : (
                  <input
                    type="text"
                    aria-label="Search events, communities, or topics"
                    placeholder="Search events, communities, or topics..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                )}

                {(isPeopleTab ? peopleSearchTerm : searchTerm) && (
                  <button
                    type="button"
                    onClick={() => (isPeopleTab ? setPeopleSearchTerm("") : setSearchTerm(""))}
                    className="mosaic-clear-icon-btn"
                    aria-label="Clear search"
                  >
                    <X size={14} aria-hidden="true" />
                  </button>
                )}

                {!isPeopleTab && (
                  <button
                    type="button"
                    onClick={() => setShowFiltersPopover((v) => !v)}
                    className={`disc2-filter-trigger ${activeFilterCount > 0 || showFiltersPopover ? "is-active" : ""}`}
                    aria-label="Filter by city and date"
                    aria-expanded={showFiltersPopover}
                    title="Filter by city & date"
                  >
                    <SlidersHorizontal size={16} aria-hidden="true" />
                    {activeFilterCount > 0 && (
                      <span className="disc2-filter-dot">{activeFilterCount}</span>
                    )}
                  </button>
                )}
              </div>

              {!isPeopleTab && showFiltersPopover && (
                <div className="disc2-filter-popover" role="region" aria-label="Event location and date filters">
                  <label className="disc2-popover-field">
                    <span>City or location</span>
                    <div className="disc2-popover-input">
                      <MapPin size={14} aria-hidden="true" />
                      <input
                        type="text"
                        placeholder="e.g. Bengaluru"
                        value={cityFilter}
                        onChange={(e) => setCityFilter(e.target.value)}
                      />
                    </div>
                  </label>
                  <label className="disc2-popover-field">
                    <span>When</span>
                    <select
                      value={whenFilter}
                      onChange={(e) => setWhenFilter(e.target.value as WhenFilter)}
                    >
                      <option value="anytime">Anytime</option>
                      <option value="today">Today</option>
                      <option value="week">This week</option>
                      <option value="month">This month</option>
                    </select>
                  </label>
                  <div className="disc2-popover-footer">
                    <button type="button" onClick={clearAllFilters} className="disc2-popover-reset">
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFiltersPopover(false)}
                      className="disc2-popover-done"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Featured Event Spotlight Card */}
          <div className="disc2-spotlight-card">
            {activeHeroEvent ? (
              <>
                <div className="disc2-spotlight-bg">
                  {activeHeroEvent.banner_url ? (
                    <img
                      src={activeHeroEvent.banner_url}
                      alt={activeHeroEvent.title}
                      className="disc2-spotlight-img"
                    />
                  ) : (
                    <div className="disc2-spotlight-matte" />
                  )}
                  <div className="disc2-spotlight-scrim" />
                </div>

                <div className="disc2-spotlight-content">
                  <div className="disc2-spotlight-top">
                    <span className="disc2-spotlight-date-pill">
                      <Calendar size={12} aria-hidden="true" />
                      <span>
                        {formatShortDate(activeHeroEvent.starts_at)}
                        {activeHeroEvent.city ? ` · ${activeHeroEvent.city}` : ""}
                      </span>
                    </span>
                    {spotlightEvents.length > 1 && (
                      <span className="disc2-spotlight-counter">
                        {safeHeroIndex + 1} / {spotlightEvents.length}
                      </span>
                    )}
                  </div>

                  <h2 className="disc2-spotlight-title">{activeHeroEvent.title}</h2>
                  {activeHeroEvent.short_description && (
                    <p className="disc2-spotlight-desc">{activeHeroEvent.short_description}</p>
                  )}

                  <div className="disc2-spotlight-bottom">
                    <Link
                      href={`/events/${encodeURIComponent(activeHeroEvent.slug)}`}
                      className="disc2-spotlight-cta"
                    >
                      <span>
                        {activeHeroEvent.registration_policy &&
                        activeHeroEvent.registration_policy !== "disabled"
                          ? "Register Now"
                          : "View Event"}
                      </span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>

                    {spotlightEvents.length > 1 && (
                      <div className="disc2-spotlight-nav">
                        <button
                          type="button"
                          onClick={() =>
                            setHeroIndex(
                              (i) => (i - 1 + spotlightEvents.length) % spotlightEvents.length
                            )
                          }
                          aria-label="Previous featured event"
                        >
                          <ChevronLeft size={16} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeroIndex((i) => (i + 1) % spotlightEvents.length)}
                          aria-label="Next featured event"
                        >
                          <ChevronRight size={16} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <div className="disc2-spotlight-bg">
                <div className="disc2-spotlight-matte" />
                <div className="disc2-spotlight-content">
                  <div className="disc2-spotlight-top">
                    <span className="disc2-spotlight-date-pill">
                      <Calendar size={12} aria-hidden="true" />
                      <span>Featured</span>
                    </span>
                  </div>
                  <h2 className="disc2-spotlight-title">Host a Public Event</h2>
                  <p className="disc2-spotlight-desc">
                    Publish a public landing page with cover photography, schedules, and registration.
                  </p>
                  <div className="disc2-spotlight-bottom">
                    <Link href="/events/create" className="disc2-spotlight-cta">
                      <span>Organize Event</span>
                      <ArrowRight size={15} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* === ROW 2: CATEGORY PILL STRIP === */}
        <section className="disc2-cat-bar" aria-label="Discover categories">
          <div className="disc2-cat-pills" role="tablist" aria-label="Category tabs">
            {CATEGORY_TABS.map((tab, idx) => {
              const Icon = tab.icon;
              const isActive = activeView === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabRefs.current[tab.id] = el;
                  }}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  tabIndex={isActive ? 0 : -1}
                  onClick={() => selectView(tab.id)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`disc2-cat-pill ${isActive ? "is-active" : ""}`}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="disc2-cat-right">
            {hasActiveFilter && (
              <button type="button" onClick={clearAllFilters} className="disc2-reset-link">
                Reset
              </button>
            )}
            <Link href="/events/create" className="disc2-explore-all-pill">
              <Plus size={14} aria-hidden="true" />
              <span>Organize</span>
            </Link>
          </div>
        </section>

        {/* Loading / Error */}
        {isLoading && <DiscoverSkeleton />}

        {!isLoading && isError && (
          <div className="feed-empty-card">
            <h3 className="feed-empty-title">Could not load Discover</h3>
            <p className="feed-empty-desc">Check your connection and try again.</p>
            <Button variant="secondary" size="sm" onClick={() => void refetch()}>
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry</span>
            </Button>
          </div>
        )}

        {/* === ROW 3+: SCROLLABLE MULTI-BAND CONTENT === */}
        {!isLoading && !isError && (
          <div key={activeView} className="feed-tab-panel" role="tabpanel">
            {activeView === "all" && (
              <div className="disc2-scroll-stack">
                {/* BAND A: Trending Near You + Right Rail */}
                <div className="disc2-bento-layout">
                  <div className="disc2-bento-main">
                    <section className="disc2-section">
                      <div className="disc2-section-header">
                        <h2 className="disc2-section-title">
                          <Calendar size={17} aria-hidden="true" />
                          <span>{debouncedCity ? `Events in ${debouncedCity}` : "Trending Near You"}</span>
                        </h2>
                        {events.length > 0 && (
                          <button
                            type="button"
                            onClick={() => selectView("events")}
                            className="disc2-see-all"
                          >
                            <span>See all</span>
                            <ArrowRight size={13} aria-hidden="true" />
                          </button>
                        )}
                      </div>

                      {events.length === 0 ? (
                        <div className="disc2-empty-inline">
                          <p>
                            {hasActiveFilter
                              ? "No events matched these filters."
                              : "No public events listed yet. Host one with custom cover artwork."}
                          </p>
                          {hasActiveFilter ? (
                            <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                              Reset filters
                            </Button>
                          ) : (
                            <Link href="/events/create" className="disc2-inline-cta">
                              <Plus size={14} /> Organize Event
                            </Link>
                          )}
                        </div>
                      ) : (
                        <div className="disc2-photo-grid">
                          {events.slice(0, 6).map((ev) => (
                            <EditorialEventCard
                              key={ev.id}
                              event={ev}
                              isSaved={savedEventIds.has(ev.id)}
                              onToggleSave={() => toggleSaveEvent(ev.id)}
                            />
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Right Rail */}
                  <aside className="disc2-bento-rail" aria-label="Popular communities and hackathons">
                    <div className="disc2-rail-card">
                      <div className="disc2-section-header">
                        <h2 className="disc2-rail-title">
                          <Users size={15} aria-hidden="true" />
                          <span>Popular Communities</span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => selectView("communities")}
                          className="disc2-see-all"
                        >
                          <span>See all</span>
                          <ArrowRight size={12} aria-hidden="true" />
                        </button>
                      </div>

                      {(communities.length > 0 ? communities : overviewCommunities).length === 0 ? (
                        <div className="disc2-rail-empty">
                          <p>No public community spaces yet. Launch an open hub for your topic.</p>
                          <Link href="/create" className="disc2-rail-join-btn">
                            Create Space
                          </Link>
                        </div>
                      ) : (
                        <div className="disc2-rail-list">
                          {(communities.length > 0 ? communities : overviewCommunities)
                            .slice(0, 4)
                            .map((comm) => (
                              <CommunityRailRow key={comm.id} community={comm} />
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="disc2-rail-card">
                      <div className="disc2-section-header">
                        <h2 className="disc2-rail-title">
                          <Trophy size={15} aria-hidden="true" />
                          <span>Upcoming Hackathons</span>
                        </h2>
                        <button
                          type="button"
                          onClick={() => selectView("hackathons")}
                          className="disc2-see-all"
                        >
                          <span>See all</span>
                          <ArrowRight size={12} aria-hidden="true" />
                        </button>
                      </div>

                      {hackathonRailEvents.length === 0 ? (
                        <div className="disc2-rail-empty">
                          <p>No hackathons scheduled right now. Start a builder sprint for your team.</p>
                          <Link href="/events/create" className="disc2-rail-join-btn">
                            Organize
                          </Link>
                        </div>
                      ) : (
                        <div className="disc2-rail-list">
                          {hackathonRailEvents.map((ev) => (
                            <HackathonRailRow key={ev.id} event={ev} />
                          ))}
                        </div>
                      )}
                    </div>
                  </aside>
                </div>

                {/* BAND B: Browse by Interest */}
                <section className="disc2-section" aria-label="Browse by category">
                  <div className="disc2-section-header">
                    <h2 className="disc2-section-title">
                      <Compass size={17} aria-hidden="true" />
                      <span>Browse by Interest</span>
                    </h2>
                  </div>
                  <div className="disc2-interest-grid">
                    {INTEREST_CATEGORIES.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            selectView(item.targetView);
                            if (typeof window !== "undefined") {
                              window.scrollTo({ top: 0, behavior: "smooth" });
                            }
                          }}
                          className="disc2-interest-card"
                        >
                          <span className="disc2-interest-icon">
                            <Icon size={18} aria-hidden="true" />
                          </span>
                          <div className="disc2-interest-copy">
                            <strong>{item.title}</strong>
                            <span>{item.subtitle}</span>
                          </div>
                          <ArrowUpRight size={15} className="disc2-interest-arrow" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* BAND C: Explore by City & Online */}
                <section className="disc2-section" aria-label="Explore by city">
                  <div className="disc2-section-header">
                    <h2 className="disc2-section-title">
                      <MapPin size={17} aria-hidden="true" />
                      <span>Explore Cities &amp; Hubs</span>
                    </h2>
                  </div>
                  <div className="disc2-cities-grid">
                    {POPULAR_CITIES.map((hub) => (
                      <button
                        key={hub.label}
                        type="button"
                        onClick={() => applyCityQuickFilter(hub.city)}
                        className={`disc2-city-card ${cityFilter === hub.city ? "is-active" : ""}`}
                      >
                        <span className="disc2-city-icon">
                          {hub.isOnline ? <Globe size={16} /> : <MapPin size={16} />}
                        </span>
                        <div className="disc2-city-copy">
                          <strong>{hub.label}</strong>
                          <span>{hub.tag}</span>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* BAND D: Launch a Space by Format */}
                <section className="disc2-section" aria-label="Start a Space">
                  <div className="disc2-section-header">
                    <h2 className="disc2-section-title">
                      <Layers size={17} aria-hidden="true" />
                      <span>Start a Space for Your Group</span>
                    </h2>
                    <Link href="/create" className="disc2-see-all">
                      <span>All options</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="disc2-formats-grid">
                    {SPACE_FORMATS.map((fmt) => {
                      const Icon = fmt.icon;
                      return (
                        <Link key={fmt.id} href="/create" className="disc2-format-card">
                          <div className="disc2-format-top">
                            <span className="disc2-format-icon">
                              <Icon size={17} aria-hidden="true" />
                            </span>
                            <span className="disc2-format-badge">{fmt.badge}</span>
                          </div>
                          <h3>{fmt.title}</h3>
                          <p>{fmt.description}</p>
                          <span className="disc2-format-cta">
                            Create Space <ArrowRight size={12} aria-hidden="true" />
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </section>

                {/* BAND E: Suggested Creators */}
                {curatedPeople.length > 0 && (
                  <section className="disc2-section">
                    <div className="disc2-section-header">
                      <h2 className="disc2-section-title">
                        <Users size={17} aria-hidden="true" />
                        <span>{isSearchMode ? "Matching People" : "Suggested Creators"}</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => selectView("people")}
                        className="disc2-see-all"
                      >
                        <span>See all</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="discover-ig-strip">
                      {curatedPeople.slice(0, 8).map((person) => {
                        const override = followOverrides[person.id];
                        const isFollowing = override
                          ? override.isFollowing
                          : Boolean(person.is_following);
                        const followStatus = override
                          ? override.status
                          : person.follow_status ?? null;
                        return (
                          <InstagramCreatorTile
                            key={person.id}
                            person={person}
                            showDismiss={!isSearchMode}
                            isFollowing={isFollowing}
                            followStatus={followStatus}
                            isLoading={Boolean(followingLoading[person.id])}
                            onFollow={() => void handleFollowUser(person.id)}
                            onDismiss={() => handleDismissPerson(person.id)}
                          />
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* BAND F: From the Feed */}
                {content.length > 0 && (
                  <section className="disc2-section">
                    <div className="disc2-section-header">
                      <h2 className="disc2-section-title">
                        <Flame size={17} aria-hidden="true" />
                        <span>From the Feed</span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => selectView("content")}
                        className="disc2-see-all"
                      >
                        <span>See all</span>
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    </div>
                    <div className="disc2-photo-grid">
                      {content.slice(0, 3).map((post) => (
                        <ContentPostTile key={post.id} post={post} />
                      ))}
                    </div>
                  </section>
                )}

                {/* BAND G: Clean Matte Bottom Callout */}
                <section className="disc2-footer-band" aria-label="Participate on Mosaic">
                  <div className="disc2-footer-copy">
                    <h3>Bring your next gathering onto Mosaic</h3>
                    <p>
                      Host a public event, spin up an invite-only Space with direct peer file transfer, or join live discussions on the Feed.
                    </p>
                  </div>
                  <div className="disc2-footer-actions">
                    <Link href="/events/create" className="disc2-btn-primary">
                      <Plus size={14} aria-hidden="true" />
                      <span>Organize Event</span>
                    </Link>
                    <Link href="/feed" className="disc2-btn-secondary">
                      <span>Open Feed</span>
                    </Link>
                  </div>
                </section>
              </div>
            )}

            {/* PEOPLE TAB */}
            {activeView === "people" && (
              <section className="disc2-section">
                <div className="disc2-section-header">
                  <h2 className="disc2-section-title">
                    <Users size={17} aria-hidden="true" />
                    <span>
                      {debouncedPeopleSearch
                        ? `People matching "${debouncedPeopleSearch}"`
                        : "Suggested People"}
                    </span>
                  </h2>
                  <span className="disc2-count-muted">{curatedPeople.length}</span>
                </div>

                {curatedPeople.length === 0 ? (
                  <div className="feed-empty-card">
                    <div className="feed-empty-icon">
                      <Users size={22} aria-hidden="true" />
                    </div>
                    <h3 className="feed-empty-title">
                      {debouncedPeopleSearch
                        ? `No people matched "${debouncedPeopleSearch}"`
                        : "Search for creators & friends"}
                    </h3>
                    <p className="feed-empty-desc">
                      {debouncedPeopleSearch
                        ? "Try searching by display name, @username, bio, or skill."
                        : "Use the search bar above to find anyone on Mosaic by name, @username, or interest."}
                    </p>
                    {debouncedPeopleSearch && (
                      <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                        Clear search
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="discover-people-grid">
                    {curatedPeople.map((person) => {
                      const override = followOverrides[person.id];
                      const isFollowing = override
                        ? override.isFollowing
                        : Boolean(person.is_following);
                      const followStatus = override
                        ? override.status
                        : person.follow_status ?? null;
                      return (
                        <InstagramCreatorTile
                          key={person.id}
                          person={person}
                          showDismiss={!debouncedPeopleSearch}
                          isFollowing={isFollowing}
                          followStatus={followStatus}
                          isLoading={Boolean(followingLoading[person.id])}
                          onFollow={() => void handleFollowUser(person.id)}
                          onDismiss={() => handleDismissPerson(person.id)}
                        />
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* EVENTS / HACKATHONS / MUSIC / GAMING TABS */}
            {(activeView === "events" ||
              activeView === "hackathons" ||
              activeView === "music" ||
              activeView === "gaming") && (
              <section className="disc2-section">
                <div className="disc2-section-header">
                  <h2 className="disc2-section-title">
                    <Compass size={17} aria-hidden="true" />
                    <span>
                      {activeView === "hackathons"
                        ? "Hackathons & Builder Jams"
                        : activeView === "music"
                        ? "Music, Fests & Live Shows"
                        : activeView === "gaming"
                        ? "Gaming & Esports"
                        : debouncedCity
                        ? `Public Events in ${debouncedCity}`
                        : "All Public Events"}
                    </span>
                  </h2>
                  <span className="disc2-count-muted">{events.length}</span>
                </div>

                {events.length === 0 ? (
                  <div className="feed-empty-card">
                    <div className="feed-empty-icon">
                      <Calendar size={22} aria-hidden="true" />
                    </div>
                    <h3 className="feed-empty-title">No matching events</h3>
                    <p className="feed-empty-desc">
                      Try clearing your search filters or host an event in this category.
                    </p>
                    <div className="feed-empty-actions">
                      {hasActiveFilter ? (
                        <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                          Reset filters
                        </Button>
                      ) : (
                        <Link href="/events/create" className="feed-empty-primary-link">
                          <Plus size={15} aria-hidden="true" />
                          <span>Organize Event</span>
                        </Link>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="disc2-photo-grid disc2-photo-grid--3col">
                    {events.map((ev) => (
                      <EditorialEventCard
                        key={ev.id}
                        event={ev}
                        isSaved={savedEventIds.has(ev.id)}
                        onToggleSave={() => toggleSaveEvent(ev.id)}
                      />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* COMMUNITIES TAB */}
            {activeView === "communities" && (
              <section className="disc2-section">
                <div className="disc2-section-header">
                  <h2 className="disc2-section-title">
                    <Layers size={17} aria-hidden="true" />
                    <span>Community Spaces</span>
                  </h2>
                  <span className="disc2-count-muted">{communities.length}</span>
                </div>

                {communities.length === 0 ? (
                  <div className="feed-empty-card">
                    <div className="feed-empty-icon">
                      <Layers size={22} aria-hidden="true" />
                    </div>
                    <h3 className="feed-empty-title">No Public Communities Yet</h3>
                    <p className="feed-empty-desc">
                      Launch a public Space for builders, musicians, or local crews to gather.
                    </p>
                    <Link href="/create" className="feed-empty-primary-link">
                      <Plus size={15} aria-hidden="true" />
                      <span>Create Community Space</span>
                    </Link>
                  </div>
                ) : (
                  <div className="disc2-photo-grid disc2-photo-grid--3col">
                    {communities.map((comm) => (
                      <CommunityFullCard key={comm.id} community={comm} />
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* FEED HIGHLIGHTS TAB */}
            {activeView === "content" && (
              <section className="disc2-section">
                <div className="disc2-section-header">
                  <h2 className="disc2-section-title">
                    <Flame size={17} aria-hidden="true" />
                    <span>Feed Highlights</span>
                  </h2>
                  <span className="disc2-count-muted">{content.length}</span>
                </div>

                {content.length === 0 ? (
                  <div className="feed-empty-card">
                    <div className="feed-empty-icon">
                      <Flame size={22} aria-hidden="true" />
                    </div>
                    <h3 className="feed-empty-title">No Feed Highlights Yet</h3>
                    <p className="feed-empty-desc">
                      Share a public post, discussion, or vertical reel from the Feed to appear here.
                    </p>
                    <Link href="/feed" className="feed-empty-primary-link">
                      <Flame size={15} aria-hidden="true" />
                      <span>Open Feed</span>
                    </Link>
                  </div>
                ) : (
                  <div className="disc2-photo-grid disc2-photo-grid--3col">
                    {content.map((post) => (
                      <ContentPostTile key={post.id} post={post} />
                    ))}
                  </div>
                )}
              </section>
            )}
          </div>
        )}
      </main>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}

export default function DiscoverPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          Loading Discover…
        </div>
      }
    >
      <DiscoverPageContent />
    </Suspense>
  );
}

// -------------------------------------------------------------
// Sub-components: District / Airbnb Clean Photo-First Cards
// -------------------------------------------------------------

function EditorialEventCard({
  event,
  isSaved,
  onToggleSave,
}: {
  event: DiscoveredEvent;
  isSaved: boolean;
  onToggleSave: () => void;
}) {
  const stamp = formatMonthDay(event.starts_at);
  const metaLine = formatDateTimeLine(event.starts_at, event.city, event.venue_name);
  const hasReg = event.registration_policy && event.registration_policy !== "disabled";

  return (
    <article className="disc2-clean-card">
      <div className="disc2-clean-media">
        {event.banner_url ? (
          <img src={event.banner_url} alt={event.title} className="disc2-clean-img" />
        ) : (
          <div className="disc2-clean-placeholder" aria-hidden="true">
            <Calendar size={26} />
          </div>
        )}

        {stamp && (
          <div className="disc2-clean-date">
            <span className="disc2-clean-month">{stamp.month}</span>
            <span className="disc2-clean-day">{stamp.day}</span>
          </div>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSave();
          }}
          className={`disc2-clean-heart ${isSaved ? "is-saved" : ""}`}
          aria-label={isSaved ? "Remove saved event" : "Save event"}
        >
          <Heart size={14} fill={isSaved ? "currentColor" : "none"} aria-hidden="true" />
        </button>
      </div>

      <div className="disc2-clean-body">
        <div className="disc2-clean-kicker">
          <span>{metaLine}</span>
          {event.category && <span className="disc2-clean-cat">{event.category}</span>}
        </div>

        <h3 className="disc2-clean-title">
          <Link href={`/events/${encodeURIComponent(event.slug)}`} className="discover-stretched-link">
            {event.title}
          </Link>
        </h3>

        {event.short_description && (
          <p className="disc2-clean-desc">{event.short_description}</p>
        )}

        <div className="disc2-clean-footer">
          <span className="disc2-clean-venue">
            {event.venue_name || event.city || "Public Event"}
          </span>
          <Link
            href={
              event.associated_space_id
                ? `/spaces/${event.associated_space_id}`
                : `/events/${encodeURIComponent(event.slug)}`
            }
            className="disc2-clean-cta"
          >
            <span>{hasReg ? "Join" : "View"}</span>
            <ArrowRight size={12} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function CommunityRailRow({ community }: { community: DiscoveredCommunity }) {
  const targetSlug = community.custom_slug || community.slug || community.id;
  const coverGradient = getSpaceCoverGradient(community.cover_color);

  return (
    <div className="disc2-rail-row">
      <div className="disc2-rail-thumb" style={{ background: coverGradient }}>
        <Layers size={16} aria-hidden="true" />
      </div>
      <div className="disc2-rail-info">
        <Link href={`/spaces/${targetSlug}`} className="disc2-rail-name">
          {community.title}
        </Link>
        <span className="disc2-rail-sub">
          {community.member_count} {community.member_count === 1 ? "member" : "members"}
        </span>
      </div>
      <Link href={`/spaces/${targetSlug}`} className="disc2-rail-join-btn">
        Join
      </Link>
    </div>
  );
}

function HackathonRailRow({ event }: { event: DiscoveredEvent }) {
  return (
    <div className="disc2-rail-row">
      <div className="disc2-rail-thumb disc2-rail-thumb--neutral">
        {event.banner_url ? (
          <img src={event.banner_url} alt={event.title} />
        ) : (
          <Trophy size={16} aria-hidden="true" />
        )}
      </div>
      <div className="disc2-rail-info">
        <Link href={`/events/${encodeURIComponent(event.slug)}`} className="disc2-rail-name">
          {event.title}
        </Link>
        <span className="disc2-rail-sub">
          {formatShortDate(event.starts_at)} · {event.city || "Online"}
        </span>
      </div>
      <Link href={`/events/${encodeURIComponent(event.slug)}`} className="disc2-rail-join-btn">
        Register →
      </Link>
    </div>
  );
}

function CommunityFullCard({ community }: { community: DiscoveredCommunity }) {
  const targetSlug = community.custom_slug || community.slug || community.id;
  const coverGradient = getSpaceCoverGradient(community.cover_color);

  return (
    <article className="disc2-clean-card">
      <div className="disc2-clean-media" style={{ background: coverGradient }}>
        <span className="disc2-clean-date" style={{ top: "auto", bottom: "10px", padding: "3px 8px" }}>
          <span className="disc2-clean-month" style={{ color: "#f8fafc" }}>{community.event_type}</span>
        </span>
      </div>
      <div className="disc2-clean-body">
        <div className="disc2-clean-kicker">
          <span>
            {community.member_count} {community.member_count === 1 ? "member" : "members"}
          </span>
        </div>
        <h3 className="disc2-clean-title">
          <Link href={`/spaces/${targetSlug}`} className="discover-stretched-link">
            {community.title}
          </Link>
        </h3>
        {community.description && <p className="disc2-clean-desc">{community.description}</p>}
      </div>
    </article>
  );
}

function InstagramCreatorTile({
  person,
  showDismiss,
  isFollowing,
  followStatus,
  isLoading,
  onFollow,
  onDismiss,
}: {
  person: DiscoveredPerson;
  showDismiss: boolean;
  isFollowing: boolean;
  followStatus: string | null;
  isLoading: boolean;
  onFollow: () => void;
  onDismiss: () => void;
}) {
  const profileHref = person.username ? `/${encodeURIComponent(person.username)}` : null;

  return (
    <article className="discover-ig-card">
      {showDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="discover-ig-dismiss"
          aria-label={`Dismiss ${person.display_name}`}
          title="Dismiss suggestion"
        >
          <X size={13} aria-hidden="true" />
        </button>
      )}

      <div className="discover-ig-avatar-ring">
        <Avatar name={person.display_name} size="lg" />
      </div>

      <div className="discover-ig-info">
        {profileHref ? (
          <Link href={profileHref} className="discover-ig-name discover-stretched-link">
            {person.display_name}
          </Link>
        ) : (
          <span className="discover-ig-name">{person.display_name}</span>
        )}
        <span className="discover-ig-handle">
          {person.username ? `@${person.username}` : "Mosaic member"}
        </span>
        {person.bio && <p className="discover-ig-bio">{person.bio}</p>}
      </div>

      <button
        type="button"
        onClick={onFollow}
        disabled={isLoading}
        className={`discover-ig-follow-btn ${isFollowing ? "is-following" : ""}`}
      >
        {isFollowing ? (
          <>
            <UserCheck size={13} aria-hidden="true" />
            <span>{followStatus === "pending" ? "Requested" : "Following"}</span>
          </>
        ) : (
          <>
            <UserPlus size={13} aria-hidden="true" />
            <span>Follow</span>
          </>
        )}
      </button>
    </article>
  );
}

function ContentPostTile({ post }: { post: DiscoveredContent }) {
  const targetHref = post.author.username
    ? `/${encodeURIComponent(post.author.username)}`
    : "/feed";
  const kindLabel =
    post.type === "reel" ? "Reel" : post.type === "discussion" ? "Discussion" : "Post";

  return (
    <article className="discover-post-tile">
      <div className="discover-post-top">
        <div className="discover-content-author">
          <Avatar name={post.author.display_name} size="sm" />
          <span className="discover-content-author-name">{post.author.display_name}</span>
        </div>
        <span className="disc2-clean-cat">{kindLabel}</span>
      </div>

      {post.title && (
        <h3 className="disc2-clean-title">
          <Link href={targetHref} className="discover-stretched-link">
            {post.title}
          </Link>
        </h3>
      )}

      {post.body && (
        <p className="disc2-clean-desc">
          {!post.title ? (
            <Link href={targetHref} className="discover-stretched-link" style={{ color: "inherit" }}>
              {post.body}
            </Link>
          ) : (
            post.body
          )}
        </p>
      )}

      <div className="discover-content-stats">
        <span>
          <Heart size={12} aria-hidden="true" /> {post.likes_count}
        </span>
        <span>
          <ArrowUpRight size={13} aria-hidden="true" /> View
        </span>
      </div>
    </article>
  );
}
