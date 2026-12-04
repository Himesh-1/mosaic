"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Sparkles,
  Users,
  MessageSquare,
  Film,
  Plus,
  Flame,
  TrendingUp,
  Clock,
  RefreshCw,
  Image as ImageIcon,
} from "lucide-react";
import { Header } from "../../components/Header";
import { PostResponse, PostType } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { PostCard } from "../../components/feed/PostCard";
import { CreatePostModal } from "../../components/feed/CreatePostModal";
import { VerticalReelsViewer } from "../../components/feed/VerticalReelsViewer";

type FeedTab = "for_you" | "following" | "communities" | "reels";
type CommunitySort = "hot" | "top" | "new";

function FeedPageContent() {
  const searchParams = useSearchParams();
  const initialTab = (searchParams.get("tab") as FeedTab) || "for_you";

  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<FeedTab>(initialTab);
  const [communitySort, setCommunitySort] = useState<CommunitySort>("hot");

  const [posts, setPosts] = useState<PostResponse[]>([]);
  const [reels, setReels] = useState<PostResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create post modal state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [createInitialType, setCreateInitialType] = useState<PostType>("post");

  // Selected reel for full viewer modal
  const [activeReelPost, setActiveReelPost] = useState<PostResponse | null>(null);

  // Fetch feed items
  const fetchFeed = async () => {
    setLoading(true);
    setError(null);
    try {
      if (activeTab === "reels") {
        const data = await api.getPosts({ feed_type: "reels", limit: 30 });
        setReels(data);
      } else {
        const params: any = { feed_type: activeTab, limit: 30 };
        if (activeTab === "communities") {
          params.sort = communitySort;
        }
        const data = await api.getPosts(params);
        setPosts(data);
      }
    } catch (err: any) {
      if (activeTab === "following" && !user) {
        setError("Sign in to see posts from creators and friends you follow.");
      } else if (err?.message?.includes("status 500") || err?.message?.includes("Failed to fetch")) {
        setError("Feed is temporarily unavailable. Check your connection or try again.");
      } else {
        setError(err.message || "Failed to load feed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFeed();
  }, [activeTab, communitySort, user]);

  const handleOpenCreate = (type: PostType = "post") => {
    setCreateInitialType(type);
    setIsCreateModalOpen(true);
  };

  const handlePostCreated = (newPost: PostResponse) => {
    if (newPost.type === "reel") {
      setReels((prev) => [newPost, ...prev]);
    }
    setPosts((prev) => [newPost, ...prev]);
  };

  const handlePostDeleted = (id: string) => {
    setPosts((prev) => prev.filter((p) => p.id !== id));
    setReels((prev) => prev.filter((p) => p.id !== id));
    if (activeReelPost?.id === id) {
      setActiveReelPost(null);
    }
  };

  return (
    <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />

      <main className="mosaic-page-main mosaic-page-main--narrow">
        {/* Navigation Tabs */}
        <div className="mosaic-tab-bar">
          <div className="mosaic-tab-list" role="tablist" aria-label="Feed views">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "for_you"}
              onClick={() => setActiveTab("for_you")}
              className={`mosaic-tab-btn ${activeTab === "for_you" ? "is-active" : ""}`}
            >
              <Sparkles size={16} aria-hidden="true" /> For You
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "following"}
              onClick={() => setActiveTab("following")}
              className={`mosaic-tab-btn ${activeTab === "following" ? "is-active" : ""}`}
            >
              <Users size={16} aria-hidden="true" /> Following
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "communities"}
              onClick={() => setActiveTab("communities")}
              className={`mosaic-tab-btn ${activeTab === "communities" ? "is-active" : ""}`}
            >
              <MessageSquare size={16} aria-hidden="true" /> Communities
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "reels"}
              onClick={() => setActiveTab("reels")}
              className={`mosaic-tab-btn ${activeTab === "reels" ? "is-active" : ""}`}
            >
              <Film size={16} aria-hidden="true" /> Reels
            </button>
          </div>

          <Button variant="primary" size="sm" onClick={() => handleOpenCreate("post")}>
            <Plus size={15} aria-hidden="true" /> Create
          </Button>
        </div>

        {/* Communities Sub-filter Pill Bar */}
        {activeTab === "communities" && (
          <div className="mosaic-pill-row" style={{ marginBottom: "18px" }}>
            <button
              type="button"
              onClick={() => setCommunitySort("hot")}
              className={`mosaic-pill ${communitySort === "hot" ? "is-active" : ""}`}
            >
              <Flame size={14} aria-hidden="true" /> Hot
            </button>
            <button
              type="button"
              onClick={() => setCommunitySort("top")}
              className={`mosaic-pill ${communitySort === "top" ? "is-active" : ""}`}
            >
              <TrendingUp size={14} aria-hidden="true" /> Top
            </button>
            <button
              type="button"
              onClick={() => setCommunitySort("new")}
              className={`mosaic-pill ${communitySort === "new" ? "is-active" : ""}`}
            >
              <Clock size={14} aria-hidden="true" /> New
            </button>
          </div>
        )}

        {/* Top Quick Composer Bar (for post, reel, discussion) */}
        {activeTab !== "reels" && (
          <div className="mosaic-composer-card">
            <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "12px" }}>
              <Avatar name={user?.display_name || "Guest"} size="sm" />
              <button
                type="button"
                onClick={() => handleOpenCreate("post")}
                className="mosaic-composer-trigger"
              >
                What&apos;s happening? Share a post, reel, or discussion...
              </button>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-around",
                borderTop: "1px solid var(--mosaic-color-border-subtle)",
                paddingTop: "10px",
                flexWrap: "wrap",
                gap: "4px",
              }}
            >
              <button
                type="button"
                onClick={() => handleOpenCreate("post")}
                className="mosaic-composer-action-btn"
              >
                <ImageIcon size={16} style={{ color: "var(--mosaic-color-status-info)" }} aria-hidden="true" /> Photo Post
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreate("reel")}
                className="mosaic-composer-action-btn"
              >
                <Film size={16} style={{ color: "var(--mosaic-color-accent-coral)" }} aria-hidden="true" /> Vertical Reel
              </button>
              <button
                type="button"
                onClick={() => handleOpenCreate("discussion")}
                className="mosaic-composer-action-btn"
              >
                <MessageSquare size={16} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" /> Discussion
              </button>
            </div>
          </div>
        )}

        {/* Tab Content */}
        {activeTab === "reels" ? (
          <div>
            {loading ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: "var(--mosaic-color-text-secondary)" }}>
                Loading vertical reels...
              </div>
            ) : reels.length === 0 ? (
              <div className="mosaic-empty-state">
                <div className="mosaic-empty-state-icon">
                  <Film size={28} aria-hidden="true" />
                </div>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px", color: "var(--mosaic-color-text-primary)" }}>No Vertical Reels Yet</h3>
                <p style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.875rem", marginBottom: "18px" }}>
                  Share moments, event clips, or quick developer tutorials with vertical video.
                </p>
                <Button variant="primary" onClick={() => handleOpenCreate("reel")}>
                  Upload First Reel
                </Button>
              </div>
            ) : (
              <VerticalReelsViewer
                reels={reels}
                onPostUpdated={(updated) => {
                  setReels((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
                }}
              />
            )}
          </div>
        ) : (
          <div>
            {loading ? (
              <div style={{ textAlign: "center", padding: "60px 0", color: "var(--mosaic-color-text-secondary)" }}>
                Loading feed...
              </div>
            ) : error ? (
              <div className="mosaic-empty-state">
                <p style={{ color: "var(--mosaic-color-text-secondary)", marginBottom: "16px" }}>{error}</p>
                <Button variant="secondary" size="sm" onClick={fetchFeed}>
                  <RefreshCw size={14} aria-hidden="true" /> Retry
                </Button>
              </div>
            ) : posts.length === 0 ? (
              <div className="mosaic-empty-state">
                <div className="mosaic-empty-state-icon">
                  <Sparkles size={28} aria-hidden="true" />
                </div>
                <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px", color: "var(--mosaic-color-text-primary)" }}>
                  {activeTab === "following" ? "No Posts from Following" : "No Posts Yet"}
                </h3>
                <p style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.875rem", marginBottom: "18px" }}>
                  {activeTab === "following"
                    ? "Follow more friends or creators to see their latest posts here."
                    : "Be the first to share something with the community!"}
                </p>
                <Button variant="primary" onClick={() => handleOpenCreate("post")}>
                  Create First Post
                </Button>
              </div>
            ) : (
              <div>
                {posts.map((post) => (
                  <PostCard
                    key={post.id}
                    post={post}
                    onPostUpdated={(updated) => {
                      setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                    }}
                    onPostDeleted={handlePostDeleted}
                    onOpenReel={(reelPost) => setActiveReelPost(reelPost)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal Reels Viewer when clicking 'Watch in Reels' from feed card */}
        {activeReelPost && (
          <div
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
            <VerticalReelsViewer
              reels={posts.filter((p) => p.type === "reel")}
              initialPostId={activeReelPost.id}
              onClose={() => setActiveReelPost(null)}
              onPostUpdated={(updated) => {
                setPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
              }}
            />
          </div>
        )}

        {/* Create Post Modal */}
        <CreatePostModal
          isOpen={isCreateModalOpen}
          onClose={() => setIsCreateModalOpen(false)}
          onPostCreated={handlePostCreated}
          initialType={createInitialType}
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
