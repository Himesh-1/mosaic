"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Clock,
  Compass,
  Film,
  Flame,
  Globe,
  Hash,
  Heart,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageCircle,
  MessageSquare,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  CreatePostRequest,
  PostResponse,
  PostType,
  PostVisibility,
  SpaceSummary,
  StoryGroupResponse,
} from "@mosaic/contracts";
import { Header } from "../../components/Header";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { PostCard } from "../../components/feed/PostCard";
import { CreatePostModal } from "../../components/feed/CreatePostModal";
import { VerticalReelsViewer } from "../../components/feed/VerticalReelsViewer";
import { CameraCaptureModal, CaptureOptions } from "../../components/instagram/CameraCaptureModal";
import { StoryViewerModal, StoryItem } from "../../components/instagram/StoryViewerModal";
import { MomentsRecapModal } from "../../components/instagram/MomentsHighlightsRow";

type FeedTab = "for_you" | "following" | "communities" | "reels";
type CommunitySort = "hot" | "top" | "new";
type StreamFilter = "all" | PostType;

const VALID_TABS: FeedTab[] = ["for_you", "following", "communities", "reels"];
const RAIL_COLLAPSED_KEY = "mosaic_feed_rail_collapsed_v1";

function formatFeedError(err: unknown, tab: FeedTab, isSignedIn: boolean): string {
  if (tab === "following" && !isSignedIn) {
    return "Sign in to see posts from creators and friends you follow.";
  }
  if (
    err instanceof Error &&
    (err.message.includes("status 500") || err.message.includes("Failed to fetch"))
  ) {
    return "Feed is temporarily unavailable. Check your connection or try again.";
  }
  return err instanceof Error ? err.message : "Failed to load feed. Please try again.";
}

function compressPhotoForInlinePost(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image."));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new window.Image();
      img.onload = () => {
        const maxSide = 1280;
        const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        } else {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function FeedSkeletonList() {
  return (
    <div className="feed-skeleton-stack" aria-label="Loading feed" role="status">
      {[0, 1, 2].map((i) => (
        <div key={i} className="feed-skeleton-card">
          <div className="feed-skeleton-header">
            <div className="feed-skeleton-avatar" />
            <div className="feed-skeleton-lines">
              <div className="feed-skeleton-line feed-skeleton-line--short" />
              <div className="feed-skeleton-line feed-skeleton-line--tiny" />
            </div>
          </div>
          <div className="feed-skeleton-line feed-skeleton-line--full" />
          <div className="feed-skeleton-line feed-skeleton-line--mid" />
          {i === 0 && <div className="feed-skeleton-media" />}
        </div>
      ))}
    </div>
  );
}

function FeedPageContent() {
  const searchParams = useSearchParams();
  const rawTab = searchParams.get("tab") as FeedTab | null;
  const initialTab: FeedTab = rawTab && VALID_TABS.includes(rawTab) ? rawTab : "for_you";

  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { showToast, toast } = useToast();

  const [activeTab, setActiveTab] = useState<FeedTab>(initialTab);
  const [communitySort, setCommunitySort] = useState<CommunitySort>("hot");
  const [streamFilter, setStreamFilter] = useState<StreamFilter>("all");
  const desktopTabRefs = useRef<Partial<Record<FeedTab, HTMLButtonElement | null>>>({});
  const mobileTabRefs = useRef<Partial<Record<FeedTab, HTMLButtonElement | null>>>({});

  // Real inline composer state
  const [inlineBody, setInlineBody] = useState("");
  const [inlinePhotoUrl, setInlinePhotoUrl] = useState<string | null>(null);
  const [inlineVisibility, setInlineVisibility] = useState<PostVisibility>("public");
  const [inlineSubmitting, setInlineSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const inlineMutationIdRef = useRef<string | null>(null);
  const inlinePhotoInputRef = useRef<HTMLInputElement>(null);

  // Collapsible right-hand desktop rail
  const [isRailCollapsed, setIsRailCollapsed] = useState(false);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  // Create post modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createInitialType, setCreateInitialType] = useState<PostType>("post");

  // Selected reel for full viewer modal
  const [activeReelPost, setActiveReelPost] = useState<PostResponse | null>(null);

  // Stories & Moments Recap state
  const [isStoryCameraOpen, setIsStoryCameraOpen] = useState(false);
  const [isRecapModalOpen, setIsRecapModalOpen] = useState(false);
  const [activeStoryList, setActiveStoryList] = useState<StoryItem[] | null>(null);
  const [activeStoryStartIndex, setActiveStoryStartIndex] = useState(0);
  const [reelsViewMode, setReelsViewMode] = useState<"grid" | "theatre">("grid");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      setIsRailCollapsed(window.localStorage.getItem(RAIL_COLLAPSED_KEY) === "true");
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleRail = () => {
    setIsRailCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(RAIL_COLLAPSED_KEY, String(next));
        } catch {
          // ignore
        }
      }
      return next;
    });
  };

  // Sidebar queries (cached across visits)
  const mySpacesQuery = useQuery({
    queryKey: ["feed", "rail", "spaces", user?.id ?? "anon"],
    queryFn: () =>
      user ? api.getMySpaces().catch(() => [] as SpaceSummary[]) : Promise.resolve([] as SpaceSummary[]),
    staleTime: 60_000,
  });

  const discoverRailQuery = useQuery({
    queryKey: ["feed", "rail", "discover"],
    queryFn: () => api.searchDiscover({ limit: 8 }).catch(() => null),
    staleTime: 60_000,
  });

  const mySpaces = useMemo(
    () => (mySpacesQuery.data ?? []).filter((s) => s.status === "active").slice(0, 4),
    [mySpacesQuery.data]
  );
  const discoverCommunities = useMemo(
    () => (discoverRailQuery.data?.communities ?? []).slice(0, 4),
    [discoverRailQuery.data]
  );
  const upcomingEvents = useMemo(
    () => (discoverRailQuery.data?.events ?? []).slice(0, 3),
    [discoverRailQuery.data]
  );
  const suggestedPeople = useMemo(
    () =>
      (discoverRailQuery.data?.people ?? [])
        .filter((p) => p.id !== user?.id && Boolean(p.username))
        .slice(0, 4),
    [discoverRailQuery.data, user?.id]
  );
  const railLoading = mySpacesQuery.isLoading || discoverRailQuery.isLoading;

  // Stream queries keyed per tab so switching cached tabs renders in 0ms
  const requiresFollowingAuth = activeTab === "following" && !user;
  const postsQuery = useQuery({
    queryKey: [
      "feed",
      "stream",
      activeTab,
      activeTab === "communities" ? communitySort : null,
      user?.id ?? "anon",
    ],
    queryFn: () => {
      const params: { feed_type: FeedTab; limit: number; sort?: CommunitySort } = {
        feed_type: activeTab,
        limit: 30,
      };
      if (activeTab === "communities") {
        params.sort = communitySort;
      }
      return api.getPosts(params);
    },
    enabled: activeTab !== "reels" && !requiresFollowingAuth,
    staleTime: 60_000,
  });

  const reelsQuery = useQuery({
    queryKey: ["feed", "stream", "reels", null, user?.id ?? "anon"],
    queryFn: () => api.getPosts({ feed_type: "reels", limit: 30 }),
    enabled: activeTab === "reels",
    staleTime: 60_000,
  });

  const storiesQuery = useQuery({
    queryKey: ["feed", "stories", user?.id ?? "anon"],
    queryFn: () => api.listStories({ scope: "feed" }),
    enabled: Boolean(user),
    staleTime: 30_000,
  });
  const storyGroups: StoryGroupResponse[] = storiesQuery.data ?? [];

  const handleCaptureFeedStory = async (
    mediaUrl: string,
    caption: string,
    options?: CaptureOptions
  ) => {
    setIsStoryCameraOpen(false);
    if (!user) {
      toast.info("Sign in to share a Story or Instant Moment.");
      return;
    }
    try {
      await api.createStory({
        media_url: mediaUrl,
        caption: caption.trim() || null,
        story_kind: options?.storyKind || "story",
        visibility: options?.visibility || "followers",
        space_id: options?.spaceId || null,
        is_archived: true,
      });
      toast.success(
        options?.storyKind === "instant"
          ? "Instant Moment shared & saved to archive"
          : "Story posted for 24h"
      );
      void storiesQuery.refetch();
    } catch (err: any) {
      toast.error(err?.message || "Could not post Story.");
    }
  };

  const openStoryGroup = (group: StoryGroupResponse) => {
    const items: StoryItem[] = group.items.map((st) => ({
      id: st.id,
      authorId: st.author_id,
      authorName:
        group.group_type === "space"
          ? `${st.author.display_name} · ${group.label}`
          : st.author.display_name,
      mediaUrl: st.media_url,
      mimeType: st.mime_type,
      caption: st.caption || undefined,
      createdAt: st.created_at,
      likesCount: st.likes_count,
      viewsCount: st.views_count,
      storyKind: st.story_kind,
    }));
    if (items.length === 0) return;
    setActiveStoryList(items);
    setActiveStoryStartIndex(0);
  };

  const posts = useMemo(() => postsQuery.data ?? [], [postsQuery.data]);
  const reels = useMemo(() => reelsQuery.data ?? [], [reelsQuery.data]);
  const filteredPosts = useMemo(
    () => (streamFilter === "all" ? posts : posts.filter((p) => p.type === streamFilter)),
    [posts, streamFilter]
  );

  const activeQuery = activeTab === "reels" ? reelsQuery : postsQuery;
  const loading =
    activeTab === "reels" ? reelsQuery.isLoading : !requiresFollowingAuth && postsQuery.isLoading;
  const isRefreshing = activeQuery.isFetching && !activeQuery.isLoading;
  const error =
    !requiresFollowingAuth && postsQuery.isError
      ? formatFeedError(postsQuery.error, activeTab, Boolean(user))
      : activeTab === "reels" && reelsQuery.isError
      ? formatFeedError(reelsQuery.error, "reels", Boolean(user))
      : null;

  const selectTab = (nextTab: FeedTab) => {
    if (nextTab === activeTab) {
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      if (!requiresFollowingAuth) {
        void activeQuery.refetch();
      }
      return;
    }
    setActiveTab(nextTab);
    setStreamFilter("all");
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (nextTab === "for_you") url.searchParams.delete("tab");
      else url.searchParams.set("tab", nextTab);
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  };

  const handleOpenCreate = (type: PostType = "post") => {
    setCreateInitialType(type);
    setIsCreateModalOpen(true);
  };

  const handlePostCreated = (newPost: PostResponse) => {
    queryClient.setQueriesData<PostResponse[]>({ queryKey: ["feed", "stream"] }, (old) => {
      if (!old) return old;
      if (old.some((item) => item.id === newPost.id)) return old;
      return [newPost, ...old];
    });
  };

  const handlePostUpdated = (updated: PostResponse) => {
    queryClient.setQueriesData<PostResponse[]>({ queryKey: ["feed", "stream"] }, (old) =>
      old ? old.map((p) => (p.id === updated.id ? updated : p)) : old
    );
  };

  const handlePostDeleted = (id: string) => {
    queryClient.setQueriesData<PostResponse[]>({ queryKey: ["feed", "stream"] }, (old) =>
      old ? old.filter((p) => p.id !== id) : old
    );
    if (activeReelPost?.id === id) {
      setActiveReelPost(null);
    }
  };

  const handleInlinePhotoPick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setInlineError("Select a PNG, JPEG, or WebP image.");
      return;
    }
    try {
      const encoded = await compressPhotoForInlinePost(file);
      setInlinePhotoUrl(encoded);
      setInlineError(null);
    } catch {
      setInlineError("Could not process image.");
    }
  };

  const handleInlineSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setInlineError(null);

    if (!user) {
      setInlineError("Sign in to publish posts to the Feed.");
      return;
    }
    if (!inlineBody.trim() && !inlinePhotoUrl) {
      setInlineError("Write a thought or attach a photo first.");
      return;
    }

    if (!inlineMutationIdRef.current) {
      inlineMutationIdRef.current = `inline-post-${user.id}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    }

    setInlineSubmitting(true);
    try {
      const payload: CreatePostRequest = {
        type: "post",
        visibility: inlineVisibility,
        body: inlineBody.trim() || undefined,
        media_asset_ids: inlinePhotoUrl ? [inlinePhotoUrl] : [],
      };
      const created = await api.createPost(payload, inlineMutationIdRef.current);
      handlePostCreated(created);
      setInlineBody("");
      setInlinePhotoUrl(null);
      inlineMutationIdRef.current = null;
      showToast("Posted to feed!", "success");
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : "Could not publish post.");
    } finally {
      setInlineSubmitting(false);
    }
  };

  const handleQuickFollow = async (personId: string) => {
    if (!user) {
      showToast("Sign in to follow people.", "info");
      return;
    }
    try {
      const res = await api.followUser(personId);
      const isActive = Boolean(
        res.following || res.status === "accepted" || res.status === "pending"
      );
      setFollowedIds((prev) => {
        const next = new Set(prev);
        if (isActive) next.add(personId);
        else next.delete(personId);
        return next;
      });
      showToast(
        res.status === "pending"
          ? "Follow request sent"
          : isActive
          ? "Following!"
          : "Unfollowed",
        "success"
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not update follow.", "error");
    }
  };

  const tabs: Array<{ id: FeedTab; label: string; icon: LucideIcon }> = [
    { id: "for_you", label: "For You", icon: Sparkles },
    { id: "following", label: "Following", icon: Users },
    { id: "communities", label: "Communities", icon: MessageSquare },
    { id: "reels", label: "Reels", icon: Film },
  ];

  const handleTabKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    refsMap: React.MutableRefObject<Partial<Record<FeedTab, HTMLButtonElement | null>>>
  ) => {
    let nextIdx: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft" || e.key === "ArrowUp")
      nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const target = tabs[nextIdx];
    selectTab(target.id);
    refsMap.current[target.id]?.focus();
  };

  const canInlineSubmit =
    !inlineSubmitting && (inlineBody.trim().length > 0 || Boolean(inlinePhotoUrl));

  return (
    <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />

      <main className={`mosaic-page-main feed3-shell ${isRailCollapsed ? "is-rail-collapsed" : ""}`}>
        <div className={`feed3-grid ${isRailCollapsed ? "is-rail-collapsed" : ""}`}>
          {/* === COLUMN 1 (LEFT STICKY RAIL): Feed Navigation, Contextual Filters & CTA === */}
          <aside className="feed3-left-rail" aria-label="Feed navigation">
            <div className="feed3-left-sticky">
              <nav className="feed3-nav-card" aria-label="Feed views">
                <div className="feed3-nav-list" role="tablist" aria-label="Feed views">
                  {tabs.map((tab, idx) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          desktopTabRefs.current[tab.id] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => selectTab(tab.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx, desktopTabRefs)}
                        className={`feed3-nav-btn ${isActive ? "is-active" : ""}`}
                      >
                        <Icon size={17} aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Contextual Filters inside Left Rail */}
                <div className="feed3-nav-divider" />

                {activeTab === "communities" ? (
                  <div className="feed3-filter-group">
                    <span className="feed3-filter-heading">Sort discussions</span>
                    <div className="feed3-filter-chips" role="group" aria-label="Sort community posts">
                      {(
                        [
                          { id: "hot", label: "Hot", icon: Flame },
                          { id: "top", label: "Top", icon: TrendingUp },
                          { id: "new", label: "New", icon: Clock },
                        ] as const
                      ).map((opt) => {
                        const Icon = opt.icon;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCommunitySort(opt.id)}
                            className={`feed3-filter-chip ${communitySort === opt.id ? "is-active" : ""}`}
                          >
                            <Icon size={13} aria-hidden="true" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : activeTab === "reels" ? (
                  <div className="feed3-filter-group">
                    <span className="feed3-filter-heading">Reels layout</span>
                    <div className="feed3-filter-chips feed3-filter-chips--2col" role="group" aria-label="Reels view mode">
                      <button
                        type="button"
                        onClick={() => setReelsViewMode("grid")}
                        className={`feed3-filter-chip ${reelsViewMode === "grid" ? "is-active" : ""}`}
                      >
                        Grid
                      </button>
                      <button
                        type="button"
                        onClick={() => setReelsViewMode("theatre")}
                        className={`feed3-filter-chip ${reelsViewMode === "theatre" ? "is-active" : ""}`}
                      >
                        Player
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="feed3-filter-group">
                    <span className="feed3-filter-heading">Filter stream</span>
                    <div
                      className="feed3-filter-chips feed3-filter-chips--2col"
                      role="group"
                      aria-label="Filter post type"
                    >
                      {(
                        [
                          { id: "all", label: "All" },
                          { id: "post", label: "Posts" },
                          { id: "discussion", label: "Discussions" },
                          { id: "reel", label: "Clips" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setStreamFilter(opt.id)}
                          className={`feed3-filter-chip ${streamFilter === opt.id ? "is-active" : ""}`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenCreate(activeTab === "reels" ? "reel" : "post")}
                  className="feed3-primary-cta"
                >
                  <Plus size={16} aria-hidden="true" />
                  <span>{activeTab === "reels" ? "Upload Reel" : "New Post"}</span>
                </button>
              </nav>

              <button
                type="button"
                onClick={toggleRail}
                className="feed3-focus-toggle"
                aria-expanded={!isRailCollapsed}
              >
                {isRailCollapsed ? <PanelRightOpen size={15} /> : <PanelRightClose size={15} />}
                <span>{isRailCollapsed ? "Show Sidebar" : "Focus Mode"}</span>
              </button>
            </div>
          </aside>

          {/* === COLUMN 2 (CENTER STREAM): Optimal Reading Width === */}
          <div className="feed3-center-wrap">
            <div className="feed3-center-col">
              {/* Mobile/Tablet Tab Bar (visible only <= 960px when Left Rail collapses) */}
              <div className="feed3-mobile-nav">
                <div className="feed-segmented-track" role="tablist" aria-label="Feed views">
                  {tabs.map((tab, idx) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        ref={(el) => {
                          mobileTabRefs.current[tab.id] = el;
                        }}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        tabIndex={isActive ? 0 : -1}
                        onClick={() => selectTab(tab.id)}
                        onKeyDown={(e) => handleTabKeyDown(e, idx, mobileTabRefs)}
                        className={`feed-segmented-btn ${isActive ? "is-active" : ""}`}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{tab.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mobile-only contextual filter strip */}
              <div className="feed3-mobile-subbar">
                {activeTab === "communities" ? (
                  <div className="feed-sort-pills">
                    {(["hot", "top", "new"] as const).map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setCommunitySort(s)}
                        className={`feed-sort-pill ${communitySort === s ? "is-active" : ""}`}
                        style={{ textTransform: "capitalize" }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                ) : activeTab === "reels" ? (
                  <Button variant="primary" size="sm" onClick={() => handleOpenCreate("reel")}>
                    <Plus size={14} /> Upload Reel
                  </Button>
                ) : (
                  <div className="feed-sort-pills">
                    {(
                      [
                        { id: "all", label: "All" },
                        { id: "post", label: "Posts" },
                        { id: "discussion", label: "Discussions" },
                        { id: "reel", label: "Clips" },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setStreamFilter(f.id)}
                        className={`feed-sort-pill ${streamFilter === f.id ? "is-active" : ""}`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* STORIES & MOMENTS RING TRAY */}
              {activeTab !== "reels" && (
                <section className="feed3-stories-bar" aria-label="Stories and Moments">
                  <div className="feed3-stories-tray">
                    <button
                      type="button"
                      onClick={() => {
                        if (!user) {
                          toast.info("Sign in to share a Story or Moment.");
                          return;
                        }
                        setIsStoryCameraOpen(true);
                      }}
                      className="feed3-story-ring-btn feed3-story-ring-btn--add"
                    >
                      <span className="feed3-story-ring feed3-story-ring--add">
                        <Avatar name={user?.display_name || "You"} size="md" />
                        <span className="feed3-story-plus" aria-hidden="true">
                          <Plus size={12} />
                        </span>
                      </span>
                      <span className="feed3-story-label">Your Story</span>
                    </button>

                    {storyGroups.map((group) => (
                      <button
                        key={group.group_key}
                        type="button"
                        onClick={() => openStoryGroup(group)}
                        className="feed3-story-ring-btn"
                      >
                        <span
                          className={`feed3-story-ring ${
                            group.has_unviewed ? "is-unviewed" : "is-seen"
                          } ${group.group_type === "space" ? "is-space" : ""}`}
                        >
                          {group.items[0]?.media_url ? (
                            <img
                              src={group.items[0].media_url}
                              alt={group.label}
                              className="feed3-story-thumb"
                            />
                          ) : (
                            <Avatar name={group.label} size="md" />
                          )}
                        </span>
                        <span className="feed3-story-label">{group.label}</span>
                      </button>
                    ))}

                    {user && (
                      <button
                        type="button"
                        onClick={() => setIsRecapModalOpen(true)}
                        className="feed3-moments-recap-chip"
                        title="Bundle captured Moments into a Feed post"
                      >
                        <Sparkles size={14} aria-hidden="true" />
                        <span>Moments Recap</span>
                      </button>
                    )}
                  </div>
                </section>
              )}

              {/* REAL INLINE COMPOSER */}
              {activeTab !== "reels" && (
                <form onSubmit={handleInlineSubmit} className="feed3-composer-card">
                  <div className="feed3-composer-top">
                    <Avatar name={user?.display_name || "Guest"} size="sm" />
                    <div className="feed3-composer-input-wrap">
                      <textarea
                        rows={2}
                        aria-label="Share a post to Feed"
                        placeholder={
                          activeTab === "communities"
                            ? "Share an update or question with communities..."
                            : "What's happening across your Spaces?"
                        }
                        value={inlineBody}
                        onChange={(e) => {
                          setInlineBody(e.target.value);
                          if (inlineError) setInlineError(null);
                          e.currentTarget.style.height = "auto";
                          e.currentTarget.style.height = `${Math.min(e.currentTarget.scrollHeight, 180)}px`;
                        }}
                        className="feed3-composer-textarea"
                      />

                      {inlinePhotoUrl && (
                        <div className="feed3-composer-preview">
                          <img src={inlinePhotoUrl} alt="Upload preview" />
                          <button
                            type="button"
                            onClick={() => setInlinePhotoUrl(null)}
                            className="feed3-preview-remove"
                            aria-label="Remove attached image"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {inlineError && (
                    <div className="feed3-composer-error" role="alert">
                      {inlineError}
                    </div>
                  )}

                  <div className="feed3-composer-bottom">
                    <div className="feed3-composer-tools">
                      <input
                        ref={inlinePhotoInputRef}
                        type="file"
                        accept="image/*"
                        style={{ display: "none" }}
                        onChange={(e) => {
                          void handleInlinePhotoPick(e.target.files?.[0]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => inlinePhotoInputRef.current?.click()}
                        className="feed-composer-chip feed-composer-chip--photo"
                      >
                        <ImageIcon size={15} aria-hidden="true" />
                        <span>Photo</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCreate("reel")}
                        className="feed-composer-chip feed-composer-chip--reel"
                      >
                        <Film size={15} aria-hidden="true" />
                        <span>Reel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenCreate("discussion")}
                        className="feed-composer-chip feed-composer-chip--discuss"
                      >
                        <MessageSquare size={15} aria-hidden="true" />
                        <span>Discussion</span>
                      </button>
                    </div>

                    <div className="feed3-composer-submit-group">
                      <button
                        type="button"
                        onClick={() =>
                          setInlineVisibility((v) => (v === "public" ? "followers" : "public"))
                        }
                        className="feed3-visibility-pill"
                        title="Toggle visibility"
                      >
                        {inlineVisibility === "public" ? (
                          <>
                            <Globe size={12} aria-hidden="true" />
                            <span>Public</span>
                          </>
                        ) : (
                          <>
                            <Lock size={12} aria-hidden="true" />
                            <span>Followers</span>
                          </>
                        )}
                      </button>

                      <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={!canInlineSubmit}
                        isLoading={inlineSubmitting}
                        className="feed3-post-btn"
                      >
                        <Send size={13} aria-hidden="true" />
                        <span>Post</span>
                      </Button>
                    </div>
                  </div>
                </form>
              )}

              {/* Subtle Stream Bar */}
              {(activeTab === "communities" || activeTab === "reels" || posts.length > 0) && (
                <div className="feed3-stream-meta">
                  <div className="feed-stream-subheader-title">
                    {activeTab === "reels" ? (
                      <>
                        <Film size={15} aria-hidden="true" />
                        <span>Vertical Reels</span>
                      </>
                    ) : activeTab === "communities" ? (
                      <>
                        <Hash size={15} aria-hidden="true" />
                        <span>Community Discussions · {communitySort}</span>
                      </>
                    ) : activeTab === "following" ? (
                      <>
                        <Users size={15} aria-hidden="true" />
                        <span>Following Stream</span>
                      </>
                    ) : (
                      <>
                        <Sparkles size={15} aria-hidden="true" />
                        <span>For You</span>
                      </>
                    )}
                  </div>

                  <div className="feed-subheader-controls">
                    {activeTab === "reels" ? (
                      <Button variant="primary" size="sm" onClick={() => handleOpenCreate("reel")}>
                        <Plus size={14} aria-hidden="true" />
                        <span>Upload Reel</span>
                      </Button>
                    ) : (
                      !loading &&
                      posts.length > 0 && (
                        <span className="feed-stream-count">
                          {filteredPosts.length} {filteredPosts.length === 1 ? "post" : "posts"}
                        </span>
                      )
                    )}
                    {!requiresFollowingAuth && (
                      <button
                        type="button"
                        onClick={() => void activeQuery.refetch()}
                        className="feed-refresh-btn"
                        title="Refresh stream"
                        aria-label="Refresh stream"
                        disabled={activeQuery.isFetching}
                      >
                        <RefreshCw size={13} className={isRefreshing ? "is-spinning" : ""} aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* === TAB CONTENT === */}
              <div key={activeTab} className="feed-tab-panel" role="tabpanel">
                {activeTab === "reels" ? (
                  <div>
                    {loading ? (
                      <div className="feed-reels-grid" aria-label="Loading reels" role="status">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="feed-reel-skeleton" />
                        ))}
                      </div>
                    ) : error ? (
                      <div className="feed-empty-card">
                        <p className="feed-empty-desc" style={{ marginBottom: "16px" }}>
                          {error}
                        </p>
                        <Button variant="secondary" size="sm" onClick={() => void reelsQuery.refetch()}>
                          <RefreshCw size={14} aria-hidden="true" />
                          <span>Retry</span>
                        </Button>
                      </div>
                    ) : reels.length === 0 ? (
                      <div className="feed-empty-card feed-empty-card--reels">
                        <div className="feed-reel-empty-frame" aria-hidden="true">
                          <div className="feed-reel-empty-play">
                            <Play size={22} fill="currentColor" />
                          </div>
                          <span>9 : 16</span>
                        </div>
                        <h3 className="feed-empty-title">No Vertical Reels Yet</h3>
                        <p className="feed-empty-desc">
                          Share event highlights, quick behind-the-scenes clips, or demos in vertical video.
                        </p>
                        <Button variant="primary" size="md" onClick={() => handleOpenCreate("reel")}>
                          <Plus size={16} aria-hidden="true" />
                          <span>Upload First Reel</span>
                        </Button>
                      </div>
                    ) : reelsViewMode === "theatre" ? (
                      <VerticalReelsViewer reels={reels} onPostUpdated={handlePostUpdated} />
                    ) : (
                      <div className="feed-reels-grid">
                        {reels.map((reel) => {
                          const thumb = reel.thumbnail_asset_id;
                          return (
                            <button
                              key={reel.id}
                              type="button"
                              onClick={() => setActiveReelPost(reel)}
                              className="feed-reel-tile"
                            >
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={reel.title || "Reel thumbnail"}
                                  className="feed-reel-tile-media"
                                />
                              ) : (
                                <div className="feed-reel-tile-fallback">
                                  <Film size={28} />
                                </div>
                              )}
                              <div className="feed-reel-tile-overlay">
                                <span className="feed-reel-tile-play">
                                  <Play size={14} fill="currentColor" />
                                </span>
                                <div className="feed-reel-tile-meta">
                                  <div className="feed-reel-tile-author">
                                    {reel.author?.display_name || "Creator"}
                                  </div>
                                  {reel.title && <div className="feed-reel-tile-title">{reel.title}</div>}
                                  <div className="feed-reel-tile-stats">
                                    <span>
                                      <Heart size={11} /> {reel.likes_count}
                                    </span>
                                    <span>
                                      <MessageCircle size={11} /> {reel.comments_count}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    {requiresFollowingAuth ? (
                      <div className="feed-empty-card">
                        <div className="feed-empty-icon">
                          <Users size={24} aria-hidden="true" />
                        </div>
                        <h3 className="feed-empty-title">Sign In for Your Following Feed</h3>
                        <p className="feed-empty-desc">
                          Sign in to see posts from creators and friends you follow, or explore public Spaces right now.
                        </p>
                        <div className="feed-empty-actions">
                          <Link href="/discover" className="feed-empty-primary-link">
                            <Compass size={15} aria-hidden="true" />
                            <span>Explore Discover</span>
                          </Link>
                        </div>
                      </div>
                    ) : loading ? (
                      <FeedSkeletonList />
                    ) : error ? (
                      <div className="feed-empty-card">
                        <p className="feed-empty-desc" style={{ marginBottom: "16px" }}>
                          {error}
                        </p>
                        <Button variant="secondary" size="sm" onClick={() => void postsQuery.refetch()}>
                          <RefreshCw size={14} aria-hidden="true" />
                          <span>Retry</span>
                        </Button>
                      </div>
                    ) : posts.length === 0 ? (
                      activeTab === "following" ? (
                        <div className="feed-empty-card">
                          <div className="feed-empty-icon">
                            <Users size={24} aria-hidden="true" />
                          </div>
                          <h3 className="feed-empty-title">Your Following Feed Is Quiet</h3>
                          <p className="feed-empty-desc">
                            Follow friends, hosts, and creators across Mosaic to see their posts in chronological order.
                          </p>
                          <div className="feed-empty-actions">
                            <Link href="/discover?tab=people" className="feed-empty-primary-link">
                              <Compass size={15} aria-hidden="true" />
                              <span>Find People</span>
                            </Link>
                          </div>
                        </div>
                      ) : activeTab === "communities" ? (
                        <div className="feed-empty-card">
                          <div className="feed-empty-icon">
                            <MessageSquare size={24} aria-hidden="true" />
                          </div>
                          <h3 className="feed-empty-title">No Community Discussions Yet</h3>
                          <p className="feed-empty-desc">
                            Start a discussion above or explore active community Spaces across Mosaic.
                          </p>
                          <div className="feed-empty-actions">
                            <Button variant="primary" size="sm" onClick={() => handleOpenCreate("discussion")}>
                              <Plus size={15} aria-hidden="true" />
                              <span>Start a Discussion</span>
                            </Button>
                            <Link href="/discover?tab=communities" className="feed-empty-secondary-link">
                              <span>Browse Communities</span>
                              <ArrowUpRight size={14} aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      ) : (
                        <div className="feed-empty-card">
                          <div className="feed-empty-icon">
                            <Sparkles size={24} aria-hidden="true" />
                          </div>
                          <h3 className="feed-empty-title">Your Feed Starts With One Post</h3>
                          <p className="feed-empty-desc">
                            Use the composer above to drop a thought or photo, or jump back into your active Spaces.
                          </p>
                          <div className="feed-starter-chips">
                            <button
                              type="button"
                              onClick={() => inlinePhotoInputRef.current?.click()}
                              className="feed-starter-chip"
                            >
                              <ImageIcon size={14} aria-hidden="true" />
                              <span>Upload a photo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleOpenCreate("discussion")}
                              className="feed-starter-chip"
                            >
                              <MessageSquare size={14} aria-hidden="true" />
                              <span>Ask the community</span>
                            </button>
                            <Link href="/discover" className="feed-starter-chip">
                              <Compass size={14} aria-hidden="true" />
                              <span>Browse Discover</span>
                            </Link>
                          </div>
                        </div>
                      )
                    ) : filteredPosts.length === 0 ? (
                      <div className="feed-empty-card">
                        <h3 className="feed-empty-title">No matching posts</h3>
                        <p className="feed-empty-desc">
                          No items matched the selected filter in this stream.
                        </p>
                        <Button variant="secondary" size="sm" onClick={() => setStreamFilter("all")}>
                          Show all posts
                        </Button>
                      </div>
                    ) : (
                      <div>
                        {filteredPosts.map((post) => (
                          <PostCard
                            key={post.id}
                            post={post}
                            onPostUpdated={handlePostUpdated}
                            onPostDeleted={handlePostDeleted}
                            onOpenReel={(reelPost) => setActiveReelPost(reelPost)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* === COLUMN 3 (RIGHT STICKY RAIL): Context & Discovery === */}
          {!isRailCollapsed && (
            <aside className="feed-right-rail" aria-label="Spaces and Suggestions">
              <div className="feed-rail-sticky">
                {/* Your Active Spaces */}
                <section className="feed-rail-card">
                  <div className="feed-rail-card-header">
                    <div className="feed-rail-card-title">
                      <Layers size={15} aria-hidden="true" />
                      <h3>Your Active Spaces</h3>
                    </div>
                    <Link href="/spaces" className="feed-rail-link">
                      All
                    </Link>
                  </div>

                  {railLoading ? (
                    <div className="feed-rail-skeleton">
                      <div className="feed-skeleton-line feed-skeleton-line--full" />
                      <div className="feed-skeleton-line feed-skeleton-line--mid" />
                    </div>
                  ) : mySpaces.length === 0 ? (
                    <div className="feed-rail-empty">
                      <p>Spin up a private Space for a trip, event, or group project.</p>
                      <Link href="/create" className="feed-rail-cta">
                        <Plus size={14} aria-hidden="true" />
                        <span>Create Space</span>
                      </Link>
                    </div>
                  ) : (
                    <div className="feed-rail-list">
                      {mySpaces.map((sp) => (
                        <Link key={sp.id} href={`/spaces/${sp.id}`} className="feed-rail-row">
                          <span
                            className="feed-rail-dot"
                            style={{
                              backgroundColor: sp.cover_color || "var(--mosaic-color-brand-primary)",
                            }}
                          />
                          <div className="feed-rail-row-text">
                            <span className="feed-rail-row-title">{sp.title}</span>
                            <span className="feed-rail-row-sub">{sp.template}</span>
                          </div>
                          <ArrowUpRight size={14} className="feed-rail-row-arrow" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                {/* Trending Communities */}
                <section className="feed-rail-card">
                  <div className="feed-rail-card-header">
                    <div className="feed-rail-card-title">
                      <Compass size={15} aria-hidden="true" />
                      <h3>Trending Communities</h3>
                    </div>
                    <Link href="/discover" className="feed-rail-link">
                      Explore
                    </Link>
                  </div>

                  {railLoading ? (
                    <div className="feed-rail-skeleton">
                      <div className="feed-skeleton-line feed-skeleton-line--full" />
                      <div className="feed-skeleton-line feed-skeleton-line--mid" />
                    </div>
                  ) : discoverCommunities.length === 0 ? (
                    <div className="feed-rail-empty">
                      <p>Discover public events, hackathons, and open communities.</p>
                      <Link href="/discover" className="feed-rail-cta">
                        <Compass size={14} aria-hidden="true" />
                        <span>Open Discover</span>
                      </Link>
                    </div>
                  ) : (
                    <div className="feed-rail-list">
                      {discoverCommunities.map((comm) => (
                        <Link
                          key={comm.id}
                          href={`/spaces/${comm.custom_slug || comm.slug || comm.id}`}
                          className="feed-rail-row"
                        >
                          <span
                            className="feed-rail-dot"
                            style={{
                              backgroundColor: comm.cover_color || "var(--mosaic-color-accent-coral)",
                            }}
                          />
                          <div className="feed-rail-row-text">
                            <span className="feed-rail-row-title">{comm.title}</span>
                            <span className="feed-rail-row-sub">
                              {comm.member_count} member{comm.member_count === 1 ? "" : "s"}
                            </span>
                          </div>
                          <ArrowUpRight size={14} className="feed-rail-row-arrow" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  )}
                </section>

                {/* Upcoming Events */}
                {upcomingEvents.length > 0 && (
                  <section className="feed-rail-card">
                    <div className="feed-rail-card-header">
                      <div className="feed-rail-card-title">
                        <Clock size={15} aria-hidden="true" />
                        <h3>Upcoming Events</h3>
                      </div>
                      <Link href="/discover?tab=events" className="feed-rail-link">
                        All
                      </Link>
                    </div>
                    <div className="feed-rail-list">
                      {upcomingEvents.map((ev) => (
                        <Link
                          key={ev.id}
                          href={`/events/${encodeURIComponent(ev.slug)}`}
                          className="feed-rail-row"
                        >
                          <span
                            className="feed-rail-dot"
                            style={{ backgroundColor: "var(--mosaic-color-brand-primary)" }}
                          />
                          <div className="feed-rail-row-text">
                            <span className="feed-rail-row-title">{ev.title}</span>
                            <span className="feed-rail-row-sub">
                              {new Date(ev.starts_at).toLocaleDateString(undefined, {
                                month: "short",
                                day: "numeric",
                              })}
                              {ev.city ? ` · ${ev.city}` : ""}
                            </span>
                          </div>
                          <ArrowUpRight size={14} className="feed-rail-row-arrow" aria-hidden="true" />
                        </Link>
                      ))}
                    </div>
                  </section>
                )}

                {/* Curated Creators */}
                {suggestedPeople.length > 0 && (
                  <section className="feed-rail-card">
                    <div className="feed-rail-card-header">
                      <div className="feed-rail-card-title">
                        <Users size={15} aria-hidden="true" />
                        <h3>Creators to Follow</h3>
                      </div>
                      <Link href="/discover?tab=people" className="feed-rail-link">
                        More
                      </Link>
                    </div>
                    <div className="feed-rail-list">
                      {suggestedPeople.map((person) => {
                        const isFollowed = followedIds.has(person.id);
                        return (
                          <div key={person.id} className="feed-rail-person">
                            <Link
                              href={person.username ? `/${person.username}` : "/discover"}
                              className="feed-rail-person-info"
                            >
                              <Avatar name={person.display_name} size="sm" />
                              <div className="feed-rail-row-text">
                                <span className="feed-rail-row-title">{person.display_name}</span>
                                <span className="feed-rail-row-sub">@{person.username}</span>
                              </div>
                            </Link>
                            <button
                              type="button"
                              onClick={() => void handleQuickFollow(person.id)}
                              className={`feed-rail-follow-btn ${isFollowed ? "is-following" : ""}`}
                              aria-label={`Follow ${person.display_name}`}
                            >
                              <UserPlus size={12} aria-hidden="true" />
                              <span>{isFollowed ? "Following" : "Follow"}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            </aside>
          )}
        </div>

        {/* Modal Reels Viewer */}
        {activeReelPost && (
          <div
            onClick={() => setActiveReelPost(null)}
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1100,
              background: "rgba(0, 0, 0, 0.9)",
              backdropFilter: "blur(8px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
            }}
          >
            <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: "460px" }}>
              <VerticalReelsViewer
                reels={activeTab === "reels" ? reels : posts.filter((p) => p.type === "reel")}
                initialPostId={activeReelPost.id}
                onClose={() => setActiveReelPost(null)}
                onPostUpdated={handlePostUpdated}
              />
            </div>
          </div>
        )}

        {/* Create Post Modal */}
        <CreatePostModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onPostCreated={handlePostCreated}
          initialType={createInitialType}
        />

        {/* Capture Story / Instant Moment Modal */}
        {isStoryCameraOpen && (
          <CameraCaptureModal
            captureContext="story"
            spaces={mySpaces.map((s) => ({ id: s.id, title: s.title }))}
            onClose={() => setIsStoryCameraOpen(false)}
            onCapture={(mediaUrl, caption, opts) =>
              void handleCaptureFeedStory(mediaUrl, caption, opts)
            }
          />
        )}

        {/* Full-screen Story Viewer */}
        {activeStoryList && (
          <StoryViewerModal
            stories={activeStoryList}
            initialIndex={activeStoryStartIndex}
            onClose={() => {
              setActiveStoryList(null);
              void storiesQuery.refetch();
            }}
            onStoryViewed={(sid) => {
              void api.markStoryViewed(sid).catch(() => {});
            }}
            onLikeStory={(sid) => {
              void api.toggleStoryLike(sid).catch(() => {});
            }}
            onSendReply={(sid, replyText) => {
              const target = activeStoryList.find((s) => s.id === sid);
              if (!target || !user || target.authorId === user.id) return;
              void api
                .createConversation({ type: "direct", participant_ids: [target.authorId] })
                .then((conv) =>
                  api.sendConversationMessage(conv.id, {
                    body: `Replied to your story: "${replyText}"`,
                  })
                )
                .then(() => toast.success(`Sent reply to ${target.authorName}`))
                .catch(() => toast.error("Could not deliver story reply."));
            }}
            onPinToHighlight={(st) => {
              if (!user) return;
              void api
                .createHighlight({
                  title: st.caption?.slice(0, 24) || "Moment",
                  story_ids: [st.id],
                })
                .then(() => toast.success("Pinned to your Profile Highlights!"))
                .catch((err: any) =>
                  toast.error(err?.message || "Could not pin Highlight.")
                );
            }}
          />
        )}

        {/* Moments Archive & Recap Composer */}
        <MomentsRecapModal
          isOpen={isRecapModalOpen}
          onClose={() => setIsRecapModalOpen(false)}
          onPublished={() => {
            void postsQuery.refetch();
          }}
        />
      </main>
    </div>
  );
}

export default function FeedPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading feed…</div>}>
      <FeedPageContent />
    </Suspense>
  );
}
