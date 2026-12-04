"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  Compass,
  Search,
  X,
  Calendar,
  MapPin,
  Users,
  Sparkles,
  Flame,
  UserCheck,
  UserPlus,
  Heart,
  MessageCircle,
  ArrowRight,
  Play,
  Tag,
  ExternalLink,
  Layers,
  ArrowBigUp,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import type {
  UnifiedSearchParams,
  UnifiedSearchResponse,
  DiscoveredEvent,
  DiscoveredCommunity,
  DiscoveredPerson,
  DiscoveredContent,
} from "@mosaic/contracts";
import { Header } from "../../components/Header";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { AuthModal } from "../../components/AuthModal";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { getSpaceCoverGradient } from "../../lib/spaceCover";

type CategoryFilter = "all" | "hackathons" | "fests" | "communities" | "people" | "trending";
type ResultTab = "all" | "events" | "communities" | "people" | "content";

const CATEGORY_PILLS: { id: CategoryFilter; label: string; icon: any }[] = [
  { id: "all", label: "All", icon: Compass },
  { id: "hackathons", label: "Hackathons", icon: Sparkles },
  { id: "fests", label: "Fests & Shows", icon: Calendar },
  { id: "communities", label: "Communities", icon: Users },
  { id: "people", label: "Creators & People", icon: UserPlus },
  { id: "trending", label: "Trending", icon: Flame },
];

export default function DiscoverPage() {
  const { user: currentUser } = useAuth();
  const { toast } = useToast();
  const [isAuthOpen, setIsAuthOpen] = useState(false);

  // Search input state & debounce
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>("all");
  const [activeTab, setActiveTab] = useState<ResultTab>("all");
  const [cityFilter, setCityFilter] = useState("");

  // Track following IDs locally for immediate UI feedback
  const [followingMap, setFollowingMap] = useState<Record<string, boolean>>({});
  const [followingLoading, setFollowingLoading] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchTerm.trim());
    }, 280);
    return () => clearTimeout(handler);
  }, [searchTerm]);

  // Determine query parameters based on filters
  const searchParams = useMemo<UnifiedSearchParams>(() => {
    let typeParam: UnifiedSearchParams["type"] = "all";
    let catParam: string | undefined = undefined;

    if (selectedCategory === "hackathons") {
      catParam = "hackathon";
    } else if (selectedCategory === "fests") {
      catParam = "fest";
    } else if (selectedCategory === "communities") {
      typeParam = "communities";
    } else if (selectedCategory === "people") {
      typeParam = "people";
    } else if (selectedCategory === "trending") {
      typeParam = "content";
    }

    if (activeTab !== "all") {
      typeParam = activeTab;
    }

    return {
      q: debouncedSearch || undefined,
      category: catParam,
      type: typeParam,
      city: cityFilter.trim() || undefined,
      limit: 24,
    };
  }, [debouncedSearch, selectedCategory, activeTab, cityFilter]);

  const {
    data: searchData,
    isLoading,
    isError,
    refetch,
  } = useQuery<UnifiedSearchResponse>({
    queryKey: ["unified-search", searchParams],
    queryFn: () => api.searchDiscover(searchParams),
    staleTime: 1000 * 30, // 30 seconds
    retry: 1,
  });

  const handleFollowUser = async (userId: string) => {
    if (!currentUser) {
      setIsAuthOpen(true);
      toast.info("Sign in to follow creators and friends.");
      return;
    }
    setFollowingLoading((prev) => ({ ...prev, [userId]: true }));

    try {
      const res = await api.followUser(userId, `follow-${userId}-${Date.now()}`);
      setFollowingMap((prev) => ({ ...prev, [userId]: res.status === "following" || res.status === "pending" }));
      toast.success(res.status === "pending" ? "Follow request sent" : res.status === "following" ? "Following!" : "Updated follow status");
    } catch (err: any) {
      toast.error(err.message || "Failed to update follow status.");
    } finally {
      setFollowingLoading((prev) => ({ ...prev, [userId]: false }));
    }
  };

  const clearAllFilters = () => {
    setSearchTerm("");
    setDebouncedSearch("");
    setSelectedCategory("all");
    setActiveTab("all");
    setCityFilter("");
  };

  const hasActiveFilters = Boolean(
    searchTerm || selectedCategory !== "all" || cityFilter || activeTab !== "all"
  );

  const events = searchData?.events || [];
  const communities = searchData?.communities || [];
  const people = searchData?.people || [];
  const content = searchData?.content || [];
  const totalCount = searchData?.total_matches || (events.length + communities.length + people.length + content.length);

  return (
    <div className="public-page" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header onOpenAuth={() => setIsAuthOpen(true)} />

      <main className="mosaic-page-main">
        {/* Hero Header */}
        <section className="mosaic-page-hero">
          <div>
            <div className="mosaic-page-eyebrow">
              <Compass size={14} aria-hidden="true" />
              <span>Unified Discover</span>
            </div>
            <h1 className="mosaic-page-title">
              Explore What&rsquo;s Happening
            </h1>
            <p className="mosaic-page-subtitle">
              Find events, join active community spaces, meet creators, and see trending ideas.
            </p>
          </div>

          <Link href="/events/create" style={{ textDecoration: "none" }}>
            <Button variant="primary" size="md">
              + Organize an Event
            </Button>
          </Link>
        </section>

        {/* Instant Search Bar & Location Filter */}
        <section
          className="mosaic-panel"
          style={{
            marginBottom: "20px",
            display: "flex",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap", alignItems: "center" }}>
            {/* Search Input */}
            <div className="mosaic-input-shell" style={{ flex: "2 1 280px" }}>
              <Search size={18} style={{ color: "var(--mosaic-color-text-secondary)", flexShrink: 0 }} aria-hidden="true" />
              <input
                type="text"
                aria-label="Search public Events"
                placeholder="Search events, communities, people, or topics..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="mosaic-clear-icon-btn"
                  aria-label="Clear search text"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            {/* City / Location Input */}
            <div className="mosaic-input-shell" style={{ flex: "1 1 200px" }}>
              <MapPin size={18} style={{ color: "var(--mosaic-color-text-secondary)", flexShrink: 0 }} aria-hidden="true" />
              <input
                type="text"
                aria-label="Filter by city or location"
                placeholder="City or location"
                value={cityFilter}
                onChange={(e) => setCityFilter(e.target.value)}
              />
              {cityFilter && (
                <button
                  type="button"
                  onClick={() => setCityFilter("")}
                  className="mosaic-clear-icon-btn"
                  aria-label="Clear city filter"
                >
                  <X size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={clearAllFilters}>
                Clear filters
              </Button>
            )}
          </div>

          {/* Category Filter Pills */}
          <div className="mosaic-pill-row">
            {CATEGORY_PILLS.map((pill) => {
              const Icon = pill.icon;
              const isActive = selectedCategory === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    setSelectedCategory(pill.id);
                    if (pill.id === "communities") setActiveTab("communities");
                    else if (pill.id === "people") setActiveTab("people");
                    else if (pill.id === "trending") setActiveTab("content");
                    else setActiveTab("all");
                  }}
                  className={`mosaic-pill ${isActive ? "is-active" : ""}`}
                >
                  <Icon size={14} aria-hidden="true" />
                  <span>{pill.label}</span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Results Navigation Tabs */}
        <section className="mosaic-tab-bar">
          <div className="mosaic-tab-list" role="tablist" aria-label="Search result types">
            {(
              [
                { id: "all", label: "All Results", count: totalCount },
                { id: "events", label: "Events", count: events.length },
                { id: "communities", label: "Communities", count: communities.length },
                { id: "people", label: "People", count: people.length },
                { id: "content", label: "Content", count: content.length },
              ] as const
            ).map((tab) => {
              const isTabActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isTabActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`mosaic-tab-btn ${isTabActive ? "is-active" : ""}`}
                >
                  <span>{tab.label}</span>
                  <span className="mosaic-tab-count">{tab.count}</span>
                </button>
              );
            })}
          </div>

          {searchData && (
            <div style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", paddingBottom: "8px" }}>
              {totalCount} {totalCount === 1 ? "result" : "results"} found
            </div>
          )}
        </section>

        {/* Loading State */}
        {isLoading && (
          <div
            style={{
              padding: "60px 20px",
              textAlign: "center",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            <div
              style={{
                display: "inline-block",
                width: "36px",
                height: "36px",
                border: "3px solid var(--mosaic-color-border-subtle)",
                borderTopColor: "var(--mosaic-color-brand-primary)",
                borderRadius: "50%",
                animation: "spin 0.8s linear infinite",
                marginBottom: "12px",
              }}
            />
            <p style={{ margin: 0, fontSize: "0.9375rem" }}>Searching events, communities & people...</p>
          </div>
        )}

        {/* Error State */}
        {isError && (
          <div
            style={{
              padding: "40px 20px",
              textAlign: "center",
              background: "var(--mosaic-color-surface)",
              borderRadius: "var(--mosaic-radius-lg)",
              border: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <h3 style={{ margin: "0 0 8px" }}>Could not load search results</h3>
            <p style={{ color: "var(--mosaic-color-text-secondary)", margin: "0 0 16px" }}>
              Please check your connection and try again.
            </p>
            <Button variant="secondary" onClick={() => refetch()}>
              Retry
            </Button>
          </div>
        )}

        {/* Results Content */}
        {!isLoading && !isError && (
          <div style={{ display: "flex", flexDirection: "column", gap: "36px" }}>
            {/* Empty State */}
            {totalCount === 0 && (
              <div className="mosaic-empty-state">
                <div className="mosaic-empty-state-icon">
                  <Search size={24} aria-hidden="true" />
                </div>
                <h3 style={{ margin: "0 0 8px", fontSize: "1.125rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>No results found</h3>
                <p style={{ margin: "0 0 16px", color: "var(--mosaic-color-text-secondary)", fontSize: "0.875rem" }}>
                  We couldn’t find matches for &ldquo;{debouncedSearch || selectedCategory}&rdquo;. Try another keyword or clear filters.
                </p>
                {hasActiveFilters && (
                  <Button variant="secondary" size="sm" onClick={clearAllFilters}>
                    Clear all filters
                  </Button>
                )}
              </div>
            )}

            {/* 1. Events Section */}
            {(activeTab === "all" || activeTab === "events") && events.length > 0 && (
              <section>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <Calendar size={20} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
                    Public Events
                  </h2>
                  {activeTab === "all" && events.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("events")}
                      style={{ background: "none", border: "none", color: "var(--mosaic-color-brand-primary)", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer" }}
                    >
                      View all ({events.length}) &rarr;
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 300px), 1fr))",
                    gap: "16px",
                  }}
                >
                  {events.map((event) => (
                    <EventDiscoveryCard key={event.id} event={event} />
                  ))}
                </div>
              </section>
            )}

            {/* 2. Communities Section */}
            {(activeTab === "all" || activeTab === "communities") && communities.length > 0 && (
              <section>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <Users size={20} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
                    Community Spaces
                  </h2>
                  {activeTab === "all" && communities.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("communities")}
                      style={{ background: "none", border: "none", color: "var(--mosaic-color-brand-primary)", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer" }}
                    >
                      View all ({communities.length}) &rarr;
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 280px), 1fr))",
                    gap: "16px",
                  }}
                >
                  {communities.map((comm) => (
                    <CommunityDiscoveryCard key={comm.id} community={comm} />
                  ))}
                </div>
              </section>
            )}

            {/* 3. People Section */}
            {(activeTab === "all" || activeTab === "people") && people.length > 0 && (
              <section>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <UserPlus size={20} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
                    Creators & People
                  </h2>
                  {activeTab === "all" && people.length > 8 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("people")}
                      style={{ background: "none", border: "none", color: "var(--mosaic-color-brand-primary)", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer" }}
                    >
                      View all ({people.length}) &rarr;
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 260px), 1fr))",
                    gap: "16px",
                  }}
                >
                  {people.map((person) => (
                    <PersonDiscoveryCard
                      key={person.id}
                      person={person}
                      isFollowing={Boolean(followingMap[person.id])}
                      isLoading={Boolean(followingLoading[person.id])}
                      onFollow={() => handleFollowUser(person.id)}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* 4. Content Section */}
            {(activeTab === "all" || activeTab === "content") && content.length > 0 && (
              <section>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px" }}>
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, display: "flex", alignItems: "center", gap: "8px" }}>
                    <Flame size={20} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
                    Trending Content & Discussions
                  </h2>
                  {activeTab === "all" && content.length > 6 && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("content")}
                      style={{ background: "none", border: "none", color: "var(--mosaic-color-brand-primary)", fontWeight: 600, fontSize: "0.875rem", cursor: "pointer" }}
                    >
                      View all ({content.length}) &rarr;
                    </button>
                  )}
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 320px), 1fr))",
                    gap: "16px",
                  }}
                >
                  {content.map((post) => (
                    <ContentDiscoveryCard key={post.id} post={post} />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}

// -------------------------------------------------------------
// Sub-components: Cards
// -------------------------------------------------------------

function EventDiscoveryCard({ event }: { event: DiscoveredEvent }) {
  const formatEventDate = (dateStr: string) => {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  return (
    <article
      className="mosaic-card mosaic-card--interactive"
      style={{
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div style={{ padding: "16px 18px", flex: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", marginBottom: "10px" }}>
          {event.category && (
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                padding: "2px 8px",
                borderRadius: "999px",
                background: "var(--mosaic-color-brand-subtle)",
                color: "var(--mosaic-color-brand-primary)",
              }}
            >
              {event.category}
            </span>
          )}
          <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", fontWeight: 600, display: "flex", alignItems: "center", gap: "4px" }}>
            <Calendar size={13} /> {formatEventDate(event.starts_at)}
          </span>
        </div>

        <h3 style={{ fontSize: "1.125rem", fontWeight: 800, margin: "0 0 6px", lineHeight: 1.3 }}>
          <Link
            href={`/events/${encodeURIComponent(event.slug)}`}
            style={{ color: "var(--mosaic-color-text-primary)", textDecoration: "none" }}
          >
            {event.title}
          </Link>
        </h3>

        {event.short_description && (
          <p
            style={{
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-secondary)",
              margin: "0 0 12px",
              lineHeight: 1.4,
              flex: 1,
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {event.short_description}
          </p>
        )}

        <div style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)", marginTop: "auto" }}>
          {event.city && (
            <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
              <MapPin size={13} /> {event.city}
            </span>
          )}
          {event.registration_policy && event.registration_policy !== "disabled" && (
            <span style={{ display: "flex", alignItems: "center", gap: "3px", color: "var(--mosaic-color-brand-primary)", fontWeight: 600 }}>
              <Tag size={12} /> Tickets Available
            </span>
          )}
        </div>
      </div>

      <div
        style={{
          padding: "12px 18px",
          background: "var(--mosaic-color-surface-sunken)",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
        }}
      >
        <Link href={`/events/${encodeURIComponent(event.slug)}`} style={{ textDecoration: "none", flex: 1 }}>
          <Button variant="secondary" size="sm" style={{ width: "100%" }}>
            View Details
          </Button>
        </Link>

        {event.associated_space_id && (
          <Link href={`/spaces/${event.associated_space_id}`} style={{ textDecoration: "none", flex: 1 }}>
            <Button variant="primary" size="sm" style={{ width: "100%" }}>
              Enter Space &rarr;
            </Button>
          </Link>
        )}
      </div>
    </article>
  );
}

function CommunityDiscoveryCard({ community }: { community: DiscoveredCommunity }) {
  const coverGradient = getSpaceCoverGradient(community.cover_color);

  return (
    <article
      className="mosaic-card mosaic-card--interactive"
      style={{
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Top Banner */}
      <div
        style={{
          height: "52px",
          background: coverGradient,
        }}
      />

      <div style={{ padding: "16px 18px", flex: 1, display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 700,
              textTransform: "uppercase",
              padding: "2px 6px",
              borderRadius: "4px",
              background: "var(--mosaic-color-surface-sunken)",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            {community.event_type}
          </span>
          <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)", display: "flex", alignItems: "center", gap: "4px", fontWeight: 600 }}>
            <Users size={13} /> {community.member_count} {community.member_count === 1 ? "member" : "members"}
          </span>
        </div>

        <h3 style={{ fontSize: "1.125rem", fontWeight: 800, margin: "0 0 6px" }}>
          <Link
            href={`/spaces/${community.id}`}
            style={{ color: "var(--mosaic-color-text-primary)", textDecoration: "none" }}
          >
            {community.title}
          </Link>
        </h3>

        {community.description && (
          <p
            style={{
              fontSize: "0.875rem",
              color: "var(--mosaic-color-text-secondary)",
              margin: "0 0 16px",
              lineHeight: 1.4,
              flex: 1,
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}
          >
            {community.description}
          </p>
        )}

        <div style={{ marginTop: "auto" }}>
          <Link href={`/spaces/${community.id}`} style={{ textDecoration: "none" }}>
            <Button variant="primary" size="sm" style={{ width: "100%" }}>
              Join Community
            </Button>
          </Link>
        </div>
      </div>
    </article>
  );
}

function PersonDiscoveryCard({
  person,
  isFollowing,
  isLoading,
  onFollow,
}: {
  person: DiscoveredPerson;
  isFollowing: boolean;
  isLoading: boolean;
  onFollow: () => void;
}) {
  return (
    <article
      className="mosaic-card mosaic-card--interactive"
      style={{
        padding: "16px",
        display: "flex",
        flexDirection: "column",
        gap: "12px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <Link href={person.username ? `/${person.username}` : "#"} style={{ textDecoration: "none" }}>
          <Avatar name={person.display_name} size="md" />
        </Link>

        <div style={{ flex: 1, minWidth: 0 }}>
          <Link
            href={person.username ? `/${person.username}` : "#"}
            style={{
              fontSize: "0.9375rem",
              fontWeight: 700,
              color: "var(--mosaic-color-text-primary)",
              textDecoration: "none",
              display: "block",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {person.display_name}
          </Link>
          {person.username && (
            <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)" }}>
              @{person.username}
            </span>
          )}
        </div>
      </div>

      {person.bio && (
        <p
          style={{
            fontSize: "0.8125rem",
            color: "var(--mosaic-color-text-secondary)",
            margin: 0,
            lineHeight: 1.4,
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {person.bio}
        </p>
      )}

      {person.skills && person.skills.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px" }}>
          {person.skills.slice(0, 3).map((skill, i) => (
            <span
              key={i}
              style={{
                fontSize: "0.6875rem",
                padding: "2px 6px",
                borderRadius: "4px",
                background: "var(--mosaic-color-surface-sunken)",
                color: "var(--mosaic-color-text-secondary)",
                fontWeight: 600,
              }}
            >
              #{skill}
            </span>
          ))}
          {person.skills.length > 3 && (
            <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-muted)" }}>
              +{person.skills.length - 3}
            </span>
          )}
        </div>
      )}

      <div style={{ marginTop: "auto", display: "flex", gap: "8px" }}>
        <button
          type="button"
          onClick={onFollow}
          disabled={isLoading}
          className={`mosaic-pill ${!isFollowing ? "is-active" : ""}`}
          style={{
            flex: 1,
            justifyContent: "center",
            borderRadius: "var(--mosaic-radius-md)",
          }}
        >
          {isFollowing ? (
            <>
              <UserCheck size={14} /> Following
            </>
          ) : (
            <>
              <UserPlus size={14} /> Follow
            </>
          )}
        </button>

        <Link href={person.username ? `/${person.username}` : "#"} style={{ textDecoration: "none" }}>
          <Button variant="secondary" size="sm">
            Profile
          </Button>
        </Link>
      </div>
    </article>
  );
}

function ContentDiscoveryCard({ post }: { post: DiscoveredContent }) {
  const isReel = post.type === "reel";

  return (
    <article
      className="mosaic-card mosaic-card--interactive"
      style={{
        padding: "16px 18px",
        display: "flex",
        flexDirection: "column",
        gap: "10px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Avatar name={post.author.display_name} size="sm" />
          <div>
            <div style={{ fontSize: "0.875rem", fontWeight: 700 }}>{post.author.display_name}</div>
            {post.author.username && (
              <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                @{post.author.username}
              </span>
            )}
          </div>
        </div>

        <span
          style={{
            fontSize: "0.6875rem",
            fontWeight: 700,
            padding: "2px 6px",
            borderRadius: "4px",
            background: isReel ? "var(--mosaic-color-accent-peach)" : "var(--mosaic-color-surface-sunken)",
            color: isReel ? "var(--mosaic-color-accent-coral)" : "var(--mosaic-color-text-secondary)",
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          {isReel && <Play size={10} aria-hidden="true" />}
          {isReel ? "Reel" : post.type === "discussion" ? "Discussion" : "Post"}
        </span>
      </div>

      {post.title && (
        <h4 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
          {post.title}
        </h4>
      )}

      {post.body && (
        <p
          style={{
            fontSize: "0.875rem",
            color: "var(--mosaic-color-text-secondary)",
            margin: 0,
            lineHeight: 1.4,
            display: "-webkit-box",
            WebkitLineClamp: 3,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
          }}
        >
          {post.body}
        </p>
      )}

      <div
        style={{
          marginTop: "auto",
          paddingTop: "8px",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          fontSize: "0.8125rem",
          color: "var(--mosaic-color-text-secondary)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <Heart size={14} style={{ color: "var(--mosaic-color-accent-coral)" }} aria-hidden="true" /> {post.likes_count}
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
            <MessageCircle size={14} aria-hidden="true" /> {post.comments_count}
          </span>
          {post.upvotes_count > 0 && (
            <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
              <ArrowBigUp size={14} style={{ color: "var(--mosaic-color-accent-sun)" }} aria-hidden="true" /> {post.upvotes_count}
            </span>
          )}
        </div>

        <Link
          href={post.author.username ? `/${post.author.username}` : "/feed"}
          style={{
            color: "var(--mosaic-color-brand-primary)",
            fontSize: "0.8125rem",
            fontWeight: 600,
            textDecoration: "none",
            display: "inline-flex",
            alignItems: "center",
            gap: "2px",
          }}
        >
          View &rarr;
        </Link>
      </div>
    </article>
  );
}
