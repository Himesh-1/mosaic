"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Users,
  Calendar,
  Lock,
  Globe,
  Edit3,
  UserPlus,
  UserCheck,
  ExternalLink,
  Sparkles,
  ArrowLeft,
  Shield,
  Layers,
  Grid,
  Film,
  Heart,
  MessageCircle,
  MessageSquare,
  Ban,
  BellOff,
  Bell,
  Play,
  Image as ImageIcon,
  Flag,
} from "lucide-react";
import { PublicUserProfileResponse, PostResponse } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Header } from "../../components/Header";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { EditProfileModal } from "../../components/EditProfileModal";
import { ClaimUsernameModal } from "../../components/ClaimUsernameModal";
import { ReportModal } from "../../components/ReportModal";
import { VerticalReelsViewer } from "../../components/feed/VerticalReelsViewer";
import { PostCard } from "../../components/feed/PostCard";
import { MomentsHighlightsRow } from "../../components/instagram/MomentsHighlightsRow";

export default function UserProfilePage() {
  const params = useParams();
  const router = useRouter();
  const { user: currentUser } = useAuth();
  const { toast, confirm } = useToast();

  const rawUsername = Array.isArray(params?.username)
    ? params.username[0]
    : (params?.username as string) || "";
  const cleanUsername = decodeURIComponent(rawUsername).replace(/^%40|^@/, "").trim().toLowerCase();

  const [profile, setProfile] = useState<PublicUserProfileResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isClaimModalOpen, setIsClaimModalOpen] = useState(false);
  const [isFollowLoading, setIsFollowLoading] = useState(false);
  const [isMessaging, setIsMessaging] = useState(false);
  const [isPrivacyLoading, setIsPrivacyLoading] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);

  // Profile tabs state
  const [activeTab, setActiveTab] = useState<"posts" | "reels" | "spaces">("posts");
  const [userPosts, setUserPosts] = useState<PostResponse[]>([]);
  const [userReels, setUserReels] = useState<PostResponse[]>([]);
  const [loadingPosts, setLoadingPosts] = useState(false);
  const [activeReelPost, setActiveReelPost] = useState<PostResponse | null>(null);
  const [activeDetailPost, setActiveDetailPost] = useState<PostResponse | null>(null);

  const isOwner = Boolean(
    currentUser &&
      (currentUser.id === profile?.id ||
        (currentUser.username &&
          currentUser.username.toLowerCase() === profile?.username?.toLowerCase()))
  );

  useEffect(() => {
    let isMounted = true;
    async function fetchProfile() {
      if (!cleanUsername) return;
      setLoading(true);
      setError(null);
      try {
        const data = await api.getUserProfile(cleanUsername);
        if (isMounted) setProfile(data);
      } catch (err: any) {
        if (isMounted) setError(err.message || "User profile not found.");
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, [cleanUsername, currentUser]);

  // Fetch user posts and reels
  useEffect(() => {
    let isMounted = true;
    async function fetchUserContent() {
      if (!cleanUsername) return;
      setLoadingPosts(true);
      try {
        const allContent = await api.getPosts({ username: cleanUsername, limit: 60 });
        if (isMounted) {
          setUserPosts(allContent.filter((p) => p.type !== "reel"));
          setUserReels(allContent.filter((p) => p.type === "reel"));
        }
      } catch (err) {
        console.error("Failed to load user content:", err);
      } finally {
        if (isMounted) setLoadingPosts(false);
      }
    }
    fetchUserContent();
    return () => {
      isMounted = false;
    };
  }, [cleanUsername, profile]);

  const handleToggleFollow = async () => {
    if (!profile || !currentUser) {
      router.push("/create?auth=1");
      return;
    }

    setIsFollowLoading(true);
    // Optimistic toggle
    const prevFollowing = profile.is_following;
    const prevCount = profile.followers_count;
    setProfile({
      ...profile,
      is_following: !prevFollowing,
      followers_count: prevFollowing ? Math.max(0, prevCount - 1) : prevCount + 1,
    });

    try {
      const mutationId = `follow-${currentUser.id}-${profile.id}-${Date.now()}`;
      const res = await api.toggleFollow(profile.id, mutationId);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_following: res.following,
              follow_status: res.status,
              followers_count: res.followers_count,
            }
          : null
      );
    } catch (err) {
      // Revert on error
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_following: prevFollowing,
              followers_count: prevCount,
            }
          : null
      );
    } finally {
      setIsFollowLoading(false);
    }
  };

  const handleStartMessage = async () => {
    if (!currentUser) {
      router.push("/create?auth=1");
      return;
    }
    if (!profile) return;
    setIsMessaging(true);
    try {
      const conv = await api.createConversation({
        type: "direct",
        participant_ids: [profile.id],
      });
      router.push(`/messages?conversation=${conv.id}`);
    } catch (err: any) {
      toast.error(err.message || "Failed to start conversation. The user might have blocked you or privacy settings prevent direct messaging.");
    } finally {
      setIsMessaging(false);
    }
  };

  const handleToggleBlock = async () => {
    if (!currentUser) {
      router.push("/create?auth=1");
      return;
    }
    if (!profile) return;
    const confirmMsg = profile.is_blocked
      ? `Unblock @${profile.username || profile.display_name}?`
      : `Block @${profile.username || profile.display_name}? They won't be able to message or follow you.`;
    const ok = await confirm({
      title: profile.is_blocked ? "Unblock User" : "Block User",
      message: confirmMsg,
      confirmLabel: profile.is_blocked ? "Unblock" : "Block",
      danger: !profile.is_blocked,
    });
    if (!ok) return;

    setIsPrivacyLoading(true);
    try {
      const res = await api.blockUser(profile.id);
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_blocked: res.blocked,
              is_following: res.blocked ? false : prev.is_following,
            }
          : null
      );
      toast.info(res.blocked ? "User blocked" : "User unblocked");
    } catch (err: any) {
      toast.error(err.message || "Failed to update block state.");
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  const handleToggleMute = async () => {
    if (!currentUser) {
      router.push("/create?auth=1");
      return;
    }
    if (!profile) return;
    setIsPrivacyLoading(true);
    try {
      const res = await api.muteUser(profile.id);
      setProfile((prev) => (prev ? { ...prev, is_muted: res.muted } : null));
      toast.info(res.muted ? "User muted" : "User unmuted");
    } catch (err: any) {
      toast.error(err.message || "Failed to update mute state.");
    } finally {
      setIsPrivacyLoading(false);
    }
  };

  return (
    <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />

      <main className="mosaic-page-main mosaic-page-main--medium">
        <div style={{ marginBottom: "16px" }}>
          <button
            type="button"
            onClick={() => router.back()}
            className="mosaic-back-btn"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back</span>
          </button>
        </div>

        {loading ? (
          <div style={{ display: "flex", justifyContent: "center", padding: "80px 0", color: "var(--mosaic-color-text-muted)" }}>
            Loading profile...
          </div>
        ) : error || !profile ? (
          <div className="mosaic-empty-state">
            <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "8px", color: "var(--mosaic-color-text-primary)" }}>
              Profile not found
            </h2>
            <p style={{ color: "var(--mosaic-color-text-secondary)", marginBottom: "20px" }}>
              The user @{cleanUsername} does not exist or may have changed their handle.
            </p>
            <Link href="/discover">
              <Button variant="primary">Discover People & Events</Button>
            </Link>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
            {/* Profile Card Header */}
            <div className="mosaic-card" style={{ overflow: "hidden" }}>
              {/* Cover Banner */}
              <div
                style={{
                  height: "140px",
                  background: "var(--mosaic-gradient-brand)",
                  position: "relative",
                }}
              />

              <div style={{ padding: "0 24px 24px", position: "relative" }}>
                {/* Avatar and Top Actions */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "flex-end",
                    marginTop: "-44px",
                    marginBottom: "16px",
                    flexWrap: "wrap",
                    gap: "12px",
                  }}
                >
                  <div
                    style={{
                      border: "4px solid var(--mosaic-color-surface)",
                      borderRadius: "50%",
                      background: "var(--mosaic-color-surface)",
                      boxShadow: "var(--mosaic-shadow-md)",
                    }}
                  >
                    <Avatar name={profile.display_name} size="lg" />
                  </div>

                  <div style={{ display: "flex", gap: "10px" }}>
                    {isOwner ? (
                      <>
                        {!profile.username && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setIsClaimModalOpen(true)}
                          >
                            <Sparkles size={15} /> Claim @handle
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setIsEditModalOpen(true)}
                        >
                          <Edit3 size={15} /> Edit Profile
                        </Button>
                      </>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                        <Button
                          variant={profile.is_following ? "secondary" : "primary"}
                          size="sm"
                          onClick={handleToggleFollow}
                          isLoading={isFollowLoading}
                        >
                          {profile.is_following ? (
                            <>
                              <UserCheck size={16} /> Following
                            </>
                          ) : profile.follow_status === "pending" ? (
                            <>Requested</>
                          ) : (
                            <>
                              <UserPlus size={16} /> Follow
                            </>
                          )}
                        </Button>

                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={handleStartMessage}
                          isLoading={isMessaging}
                        >
                          <MessageSquare size={16} /> Message
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleToggleMute}
                          title={profile.is_muted ? "Unmute user" : "Mute user"}
                          style={{
                            color: profile.is_muted
                              ? "var(--mosaic-color-warning)"
                              : "var(--mosaic-color-text-secondary)",
                          }}
                        >
                          {profile.is_muted ? <BellOff size={16} /> : <Bell size={16} />}
                          {profile.is_muted ? "Muted" : "Mute"}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleToggleBlock}
                          title={profile.is_blocked ? "Unblock user" : "Block user"}
                          style={{
                            color: profile.is_blocked
                              ? "var(--mosaic-color-danger)"
                              : "var(--mosaic-color-text-secondary)",
                          }}
                        >
                          <Ban size={16} />
                          {profile.is_blocked ? "Blocked" : "Block"}
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setIsReportModalOpen(true)}
                          title="Report user"
                          style={{ color: "var(--mosaic-color-danger)" }}
                        >
                          <Flag size={16} />
                          Report
                        </Button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Name & Handle */}
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <h1 style={{ fontSize: "1.5rem", fontWeight: 800, margin: 0 }}>
                      {profile.display_name}
                    </h1>
                    {profile.is_private && (
                      <span
                        title="Private account"
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                          fontSize: "0.75rem",
                          padding: "2px 6px",
                          borderRadius: "999px",
                          background: "var(--mosaic-color-surface-sunken)",
                          color: "var(--mosaic-color-text-secondary)",
                        }}
                      >
                        <Lock size={12} /> Private
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: "0.9375rem",
                      color: "var(--mosaic-color-brand-primary)",
                      fontWeight: 600,
                      marginTop: "2px",
                    }}
                  >
                    {profile.username ? `@${profile.username}` : "No username handle set"}
                  </div>
                </div>

                {/* Bio */}
                {profile.bio && (
                  <p
                    style={{
                      margin: "12px 0 0",
                      fontSize: "0.9375rem",
                      lineHeight: 1.6,
                      color: "var(--mosaic-color-text-primary)",
                      whiteSpace: "pre-line",
                    }}
                  >
                    {profile.bio}
                  </p>
                )}

                {/* Stats Row */}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "24px",
                    margin: "16px 0 0",
                    paddingTop: "16px",
                    borderTop: "1px solid var(--mosaic-color-border-subtle)",
                  }}
                >
                  <div style={{ display: "flex", gap: "6px", fontSize: "0.875rem" }}>
                    <strong>{profile.followers_count}</strong>
                    <span style={{ color: "var(--mosaic-color-text-secondary)" }}>
                      {profile.followers_count === 1 ? "Follower" : "Followers"}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: "6px", fontSize: "0.875rem" }}>
                    <strong>{profile.following_count}</strong>
                    <span style={{ color: "var(--mosaic-color-text-secondary)" }}>Following</span>
                  </div>
                  <div style={{ display: "flex", gap: "6px", fontSize: "0.875rem" }}>
                    <strong>{profile.attended_events?.length || 0}</strong>
                    <span style={{ color: "var(--mosaic-color-text-secondary)" }}>Spaces</span>
                  </div>
                </div>

                {/* Instagram-style Permanent Highlights */}
                <div style={{ marginTop: "16px" }}>
                  <MomentsHighlightsRow
                    userId={profile.id}
                    canManage={isOwner}
                    title="Highlights"
                    authorFallbackName={profile.display_name}
                  />
                </div>

                {/* Skills Chips */}
                {profile.skills && profile.skills.length > 0 && (
                  <div style={{ marginTop: "16px" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--mosaic-color-text-secondary)", marginBottom: "8px" }}>
                      Skills & Tech
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                      {profile.skills.map((skill) => (
                        <span
                          key={skill}
                          style={{
                            fontSize: "0.8125rem",
                            fontWeight: 600,
                            padding: "4px 10px",
                            borderRadius: "999px",
                            background: "var(--mosaic-color-brand-subtle)",
                            color: "var(--mosaic-color-brand-primary)",
                          }}
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Links */}
                {profile.links && profile.links.length > 0 && (
                  <div style={{ marginTop: "16px" }}>
                    <div style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--mosaic-color-text-secondary)", marginBottom: "8px" }}>
                      Links
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "10px" }}>
                      {profile.links.map((link) => (
                        <a
                          key={link}
                          href={link.startsWith("http") ? link : `https://${link}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "5px",
                            fontSize: "0.8125rem",
                            color: "var(--mosaic-color-brand-primary)",
                            textDecoration: "none",
                            fontWeight: 500,
                          }}
                        >
                          <ExternalLink size={13} />
                          {link.replace(/^https?:\/\//, "")}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Profile Navigation Tabs (Posts, Reels, Spaces) */}
            <div style={{ marginTop: "28px" }}>
              <div
                className="mosaic-tab-bar"
                style={{ justifyContent: "center", borderTop: "1px solid var(--mosaic-color-border-subtle)" }}
              >
                <div className="mosaic-tab-list" role="tablist" aria-label="Profile sections" style={{ gap: "20px" }}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "posts"}
                    onClick={() => setActiveTab("posts")}
                    className={`mosaic-tab-btn ${activeTab === "posts" ? "is-active" : ""}`}
                    style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.8125rem" }}
                  >
                    <Grid size={16} aria-hidden="true" /> Posts ({userPosts.length})
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "reels"}
                    onClick={() => setActiveTab("reels")}
                    className={`mosaic-tab-btn ${activeTab === "reels" ? "is-active" : ""}`}
                    style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.8125rem" }}
                  >
                    <Film size={16} aria-hidden="true" /> Reels ({userReels.length})
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === "spaces"}
                    onClick={() => setActiveTab("spaces")}
                    className={`mosaic-tab-btn ${activeTab === "spaces" ? "is-active" : ""}`}
                    style={{ textTransform: "uppercase", letterSpacing: "0.05em", fontSize: "0.8125rem" }}
                  >
                    <Layers size={16} aria-hidden="true" /> Spaces ({profile.attended_events?.length || 0})
                  </button>
                </div>
              </div>

              {/* Private account restriction check */}
              {profile.is_private && !isOwner && !profile.is_following ? (
                <div
                  style={{
                    padding: "48px 20px",
                    textAlign: "center",
                    borderRadius: "var(--mosaic-radius-lg)",
                    background: "var(--mosaic-color-surface)",
                    border: "1px dashed var(--mosaic-color-border-subtle)",
                    color: "var(--mosaic-color-text-secondary)",
                  }}
                >
                  <Lock size={32} style={{ marginBottom: "12px", color: "var(--mosaic-color-text-muted)" }} />
                  <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px" }}>This Account is Private</h3>
                  <p style={{ margin: 0, fontSize: "0.875rem" }}>
                    Follow @{profile.username || cleanUsername} to see their photos, reels, and spaces.
                  </p>
                </div>
              ) : activeTab === "posts" ? (
                /* 1. Posts Grid (Instagram style 3-column grid) */
                loadingPosts ? (
                  <div style={{ textAlign: "center", padding: "40px 0", color: "var(--mosaic-color-text-muted)" }}>
                    Loading posts...
                  </div>
                ) : userPosts.length === 0 ? (
                  <div
                    style={{
                      padding: "48px 20px",
                      textAlign: "center",
                      borderRadius: "var(--mosaic-radius-lg)",
                      background: "var(--mosaic-color-surface)",
                      border: "1px dashed var(--mosaic-color-border-subtle)",
                      color: "var(--mosaic-color-text-secondary)",
                    }}
                  >
                    <Grid size={32} style={{ marginBottom: "10px", color: "var(--mosaic-color-brand-primary)" }} />
                    <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 4px" }}>No Posts Yet</h3>
                    <p style={{ fontSize: "0.875rem", margin: 0 }}>
                      {isOwner ? "Share your first photo or discussion in the feed!" : "This user hasn't shared any posts yet."}
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(240px, 1fr))",
                      gap: "12px",
                    }}
                  >
                    {userPosts.map((post) => {
                      const firstImage = Array.isArray(post.media_asset_ids)
                        ? post.media_asset_ids.find(
                            (item) =>
                              typeof item === "string" &&
                              (item.startsWith("http") ||
                                item.startsWith("/") ||
                                item.startsWith("data:") ||
                                item.startsWith("blob:"))
                          )
                        : null;

                      return (
                        <div
                          key={post.id}
                          onClick={() => setActiveDetailPost(post)}
                          style={{
                            position: "relative",
                            aspectRatio: "1/1",
                            borderRadius: "var(--mosaic-radius-md)",
                            overflow: "hidden",
                            background: "var(--mosaic-color-surface-sunken)",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          {firstImage ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={firstImage}
                              alt="Post thumbnail"
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <div style={{ padding: "16px", textAlign: "center" }}>
                              <div style={{ fontWeight: 700, fontSize: "0.9375rem", marginBottom: "6px", lineClamp: 2 }}>
                                {post.title || post.body?.slice(0, 60) || "Post"}
                              </div>
                              <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                                {post.type === "discussion" ? "Discussion" : "Text Post"}
                              </span>
                            </div>
                          )}

                          {/* Hover info badge */}
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background: "rgba(0, 0, 0, 0.45)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              gap: "16px",
                              color: "#FFF",
                              opacity: 0,
                              transition: "opacity 0.2s ease",
                            }}
                            onMouseEnter={(e) => (e.currentTarget.style.opacity = "1")}
                            onMouseLeave={(e) => (e.currentTarget.style.opacity = "0")}
                          >
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 700 }}>
                              <Heart size={18} fill="#FFF" /> {post.likes_count}
                            </span>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontWeight: 700 }}>
                              <MessageCircle size={18} fill="#FFF" /> {post.comments_count}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : activeTab === "reels" ? (
                /* 2. Reels Grid (9:16 vertical video thumbnails) */
                loadingPosts ? (
                  <div style={{ textAlign: "center", padding: "40px 0", color: "var(--mosaic-color-text-muted)" }}>
                    Loading reels...
                  </div>
                ) : userReels.length === 0 ? (
                  <div
                    style={{
                      padding: "48px 20px",
                      textAlign: "center",
                      borderRadius: "var(--mosaic-radius-lg)",
                      background: "var(--mosaic-color-surface)",
                      border: "1px dashed var(--mosaic-color-border-subtle)",
                      color: "var(--mosaic-color-text-secondary)",
                    }}
                  >
                    <Film size={32} style={{ marginBottom: "10px", color: "var(--mosaic-color-brand-primary)" }} />
                    <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: "0 0 4px" }}>No Reels Yet</h3>
                    <p style={{ fontSize: "0.875rem", margin: 0 }}>
                      {isOwner ? "Publish a vertical video reel to showcase moments!" : "This user hasn't posted any reels yet."}
                    </p>
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))",
                      gap: "12px",
                    }}
                  >
                    {userReels.map((reel) => {
                      const videoSrc =
                        reel.video_asset_id &&
                        (reel.video_asset_id.startsWith("http") ||
                          reel.video_asset_id.startsWith("/") ||
                          reel.video_asset_id.startsWith("data:") ||
                          reel.video_asset_id.startsWith("blob:"))
                          ? reel.video_asset_id
                          : Array.isArray(reel.media_asset_ids)
                          ? reel.media_asset_ids.find(
                              (item) =>
                                typeof item === "string" &&
                                (item.startsWith("http") ||
                                  item.startsWith("/") ||
                                  item.startsWith("data:") ||
                                  item.startsWith("blob:"))
                            )
                          : null;

                      return (
                        <div
                          key={reel.id}
                          onClick={() => setActiveReelPost(reel)}
                          style={{
                            position: "relative",
                            aspectRatio: "9/16",
                            borderRadius: "var(--mosaic-radius-md)",
                            overflow: "hidden",
                            background: "#000",
                            cursor: "pointer",
                            boxShadow: "var(--mosaic-shadow-sm)",
                          }}
                        >
                          {videoSrc ? (
                            <video
                              src={videoSrc}
                              muted
                              playsInline
                              style={{ width: "100%", height: "100%", objectFit: "cover" }}
                            />
                          ) : (
                            <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#FFF" }}>
                              <Film size={32} />
                            </div>
                          )}

                          {/* Gradient and play icon */}
                          <div
                            style={{
                              position: "absolute",
                              inset: 0,
                              background: "linear-gradient(to top, rgba(0,0,0,0.7) 0%, transparent 60%)",
                              display: "flex",
                              flexDirection: "column",
                              justifyContent: "flex-end",
                              padding: "10px",
                              color: "#FFF",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.75rem", fontWeight: 700 }}>
                              <Play size={12} fill="#FFF" />
                              <Heart size={12} fill="#FFF" /> {reel.likes_count}
                            </div>
                            {reel.body && (
                              <p style={{ margin: "4px 0 0", fontSize: "0.75rem", overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
                                {reel.body}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : (
                /* 3. Spaces & Events Grid (Existing) */
                profile.attended_events?.length === 0 ? (
                  <div
                    style={{
                      padding: "32px 20px",
                      textAlign: "center",
                      borderRadius: "var(--mosaic-radius-lg)",
                      background: "var(--mosaic-color-surface)",
                      border: "1px dashed var(--mosaic-color-border-subtle)",
                      color: "var(--mosaic-color-text-secondary)",
                    }}
                  >
                    No public spaces or events to display.
                  </div>
                ) : (
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))",
                      gap: "16px",
                    }}
                  >
                    {profile.attended_events.map((sp) => (
                      <Link
                        key={sp.id}
                        href={`/spaces/${sp.id}`}
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          textDecoration: "none",
                          color: "inherit",
                          borderRadius: "var(--mosaic-radius-md)",
                          background: "var(--mosaic-color-surface)",
                          border: "1px solid var(--mosaic-color-border-subtle)",
                          overflow: "hidden",
                          boxShadow: "var(--mosaic-shadow-sm)",
                        }}
                      >
                        <div
                          style={{
                            height: "64px",
                            backgroundColor: sp.cover_color || "var(--mosaic-color-brand-primary)",
                            padding: "10px 14px",
                            display: "flex",
                            alignItems: "flex-end",
                            color: "#FFF",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.6875rem",
                              fontWeight: 700,
                              textTransform: "uppercase",
                              letterSpacing: "0.05em",
                              background: "rgba(0,0,0,0.4)",
                              padding: "2px 6px",
                              borderRadius: "var(--mosaic-radius-sm)",
                            }}
                          >
                            {sp.space_type || sp.template}
                          </span>
                        </div>
                        <div style={{ padding: "12px 14px" }}>
                          <h4 style={{ margin: "0 0 4px", fontSize: "0.9375rem", fontWeight: 700 }}>
                            {sp.title}
                          </h4>
                          <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                            View Space →
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )
              )}
            </div>
          </div>
        )}

        {/* Modal for viewing single post details */}
        {activeDetailPost && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1050,
              background: "rgba(0, 0, 0, 0.7)",
              backdropFilter: "blur(6px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "16px",
            }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setActiveDetailPost(null);
            }}
          >
            <div style={{ width: "100%", maxWidth: "620px", maxHeight: "90vh", overflowY: "auto" }}>
              <PostCard
                post={activeDetailPost}
                onPostUpdated={(updated) => {
                  setActiveDetailPost(updated);
                  setUserPosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
                }}
                onPostDeleted={(id) => {
                  setActiveDetailPost(null);
                  setUserPosts((prev) => prev.filter((p) => p.id !== id));
                  setUserReels((prev) => prev.filter((p) => p.id !== id));
                }}
              />
            </div>
          </div>
        )}

        {/* Modal for viewing user's reels */}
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
              reels={userReels}
              initialPostId={activeReelPost.id}
              onClose={() => setActiveReelPost(null)}
              onPostUpdated={(updated) => {
                setUserReels((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
              }}
            />
          </div>
        )}
      </main>

      <EditProfileModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        onUpdated={(updated) => {
          setProfile((prev) =>
            prev
              ? {
                  ...prev,
                  display_name: updated.display_name,
                  username: updated.username,
                  bio: updated.bio,
                  skills: updated.skills || [],
                  interests: updated.interests || [],
                  links: updated.links || [],
                  is_private: updated.is_private || false,
                }
              : null
          );
          if (updated.username && updated.username !== cleanUsername) {
            router.push(`/${updated.username}`);
          }
        }}
      />

      <ClaimUsernameModal
        isOpen={isClaimModalOpen}
        onClose={() => setIsClaimModalOpen(false)}
        onClaimed={(newUsername) => {
          setProfile((prev) => (prev ? { ...prev, username: newUsername } : null));
          router.push(`/${newUsername}`);
        }}
      />

      {isReportModalOpen && profile && (
        <ReportModal
          targetType="user"
          targetId={profile.id}
          targetName={`@${profile.username || profile.display_name}`}
          onClose={() => setIsReportModalOpen(false)}
        />
      )}
    </div>
  );
}
