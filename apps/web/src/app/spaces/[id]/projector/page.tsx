"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  Maximize2,
  Minimize2,
  Users,
  Vote,
  Image as ImageIcon,
  Calendar,
  Clock,
  Play,
  Pause,
  ArrowLeft,
  Flame,
  CheckCircle2,
  Award,
  Hash,
  Share2,
  HelpCircle,
  Pin,
  ArrowUp,
  EyeOff,
  Trophy,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../../../../lib/api";
import { useSpaceRealtime } from "../../../../hooks/useSpaceRealtime";
import { QRCodeDisplay } from "../../../../components/QRCodeDisplay";
import {
  SpaceResponse,
  ArtifactResponse,
  AssetResponse,
  MemberProfile,
  SponsorItem,
  TriviaQuizContent,
} from "@mosaic/contracts";

type ProjectorMode = "photos" | "polls" | "schedule" | "qa" | "trivia";

interface FloatingStageReaction {
  id: string;
  emoji: string;
  x: number;
  createdAt: number;
}

export default function StageProjectorPage() {
  const params = useParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const spaceId = params?.id as string;

  // View state
  const [activeMode, setActiveMode] = useState<ProjectorMode>("photos");
  const [isAutoCycle, setIsAutoCycle] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [floatingReactions, setFloatingReactions] = useState<FloatingStageReaction[]>([]);

  // 1. Fetch Space details
  const {
    data: space,
    isLoading: spaceLoading,
    error: spaceError,
  } = useQuery({
    queryKey: ["space", spaceId],
    queryFn: () => api.getSpace(spaceId),
    enabled: !!spaceId,
  });

  // 2. Fetch Members
  const { data: membersData } = useQuery({
    queryKey: ["space-members", spaceId],
    queryFn: () => api.getMembers(spaceId),
    enabled: !!spaceId,
    refetchInterval: 10000,
  });
  const members: MemberProfile[] = membersData?.members || [];

  // 3. Fetch Artifacts
  const { data: artifactsData } = useQuery({
    queryKey: ["space-artifacts", spaceId],
    queryFn: () => api.listArtifacts(spaceId),
    enabled: !!spaceId,
    refetchInterval: 5000,
  });
  const artifacts: ArtifactResponse[] = useMemo(() => artifactsData?.artifacts || [], [artifactsData?.artifacts]);

  // 4. Fetch Assets
  const { data: assetsData } = useQuery({
    queryKey: ["space-assets", spaceId],
    queryFn: () => api.listAssets(spaceId),
    enabled: !!spaceId,
    refetchInterval: 5000,
  });
  const assets: AssetResponse[] = useMemo(() => assetsData?.assets || [], [assetsData?.assets]);

  // 5. Derive Polls & Q&A Questions
  const polls: ArtifactResponse[] = useMemo(
    () => artifacts.filter((a: ArtifactResponse) => a.type === "poll"),
    [artifacts]
  );

  const questions: ArtifactResponse[] = useMemo(
    () => artifacts.filter((a: ArtifactResponse) => a.type === "question"),
    [artifacts]
  );

  const topQuestions = useMemo(() => {
    return [...questions].sort((a, b) => {
      if (a.content?.is_pinned && !b.content?.is_pinned) return -1;
      if (!a.content?.is_pinned && b.content?.is_pinned) return 1;
      const upA = a.content?.upvote_count || 0;
      const upB = b.content?.upvote_count || 0;
      return upB - upA;
    });
  }, [questions]);

  const pinnedQuestion = topQuestions.find((q) => q.content?.is_pinned);

  const triviaQuizzes: ArtifactResponse[] = useMemo(
    () => artifacts.filter((a: ArtifactResponse) => a.type === "trivia_quiz"),
    [artifacts]
  );
  const activeTrivia = triviaQuizzes[0];
  const triviaContent = (activeTrivia?.content as TriviaQuizContent) || null;

  // 6. Realtime WebSocket subscription for live stage updates
  const { events, connectionStatus } = useSpaceRealtime({
    spaceId,
    onEventReceived: (event) => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      queryClient.invalidateQueries({ queryKey: ["space-assets", spaceId] });
      queryClient.invalidateQueries({ queryKey: ["space-members", spaceId] });
      queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
    },
    onRawMessageReceived: (msg: any) => {
      if (msg.type === "stage.reaction_stream" && msg.emoji) {
        const newReaction: FloatingStageReaction = {
          id: `${Date.now()}-${Math.random()}`,
          emoji: msg.emoji,
          x: 10 + Math.random() * 80,
          createdAt: Date.now(),
        };
        setFloatingReactions((prev) => [...prev.slice(-30), newReaction]);
      }
    },
  });

  // Reaction cleanup loop
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setFloatingReactions((prev) => prev.filter((r) => now - r.createdAt < 3600));
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  // 3. Auto-cycling timer between Photos and Polls
  useEffect(() => {
    if (!isAutoCycle) return;
    const interval = setInterval(() => {
      setActiveMode((prev) => {
        if (prev === "photos") return polls.length > 0 ? "polls" : "photos";
        if (prev === "polls") return "photos";
        return "photos";
      });
    }, 20000); // 20s cycle

    return () => clearInterval(interval);
  }, [isAutoCycle, polls.length]);

  // 4. Keyboard Shortcuts for A/V Technicians
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      } else if (e.key === "1") {
        setActiveMode("photos");
        setIsAutoCycle(false);
      } else if (e.key === "2") {
        setActiveMode("polls");
        setIsAutoCycle(false);
      } else if (e.key === "3") {
        setActiveMode("schedule");
        setIsAutoCycle(false);
      } else if (e.code === "Space") {
        e.preventDefault();
        setIsAutoCycle((prev) => !prev);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
      }
    }
  };

  // Compute active poll (latest open poll)
  const activePoll = useMemo(() => {
    if (!polls || polls.length === 0) return null;
    const open = polls.filter((p) => !p.content?.closed);
    return open.length > 0 ? open[open.length - 1] : polls[polls.length - 1];
  }, [polls]);

  // Filter image assets
  const photoAssets = useMemo(() => {
    if (!assets || assets.length === 0) return [];
    return assets.filter(
      (a) =>
        a.mime_type.startsWith("image/") ||
        a.original_name.match(/\.(jpg|jpeg|png|webp|gif)$/i)
    );
  }, [assets]);

  // Flash announcement for Stage Emergency / Alert Takeover
  const latestFlashAnnouncement = useMemo(() => {
    if (!artifacts || artifacts.length === 0) return null;
    const flashList = artifacts.filter(
      (a) =>
        a.type === "announcement" &&
        (a.content?.title?.includes("[FLASH]") || a.content?.title?.startsWith("⚡"))
    );
    return flashList.length > 0 ? flashList[flashList.length - 1] : null;
  }, [artifacts]);

  // Rotate selected spotlight photo
  useEffect(() => {
    if (photoAssets.length <= 1) return;
    const photoInterval = setInterval(() => {
      setSelectedPhotoIndex((prev) => (prev + 1) % photoAssets.length);
    }, 6000);
    return () => clearInterval(photoInterval);
  }, [photoAssets.length]);

  // Generate join URL for QR code
  const joinUrl = useMemo(() => {
    if (typeof window === "undefined") return "";
    const origin = window.location.origin;
    if (space?.custom_slug) {
      return `${origin}/e/${space.custom_slug}`;
    }
    return `${origin}/e/${space?.entry_pin || spaceId.slice(0, 8).toUpperCase()}`;
  }, [space, spaceId]);

  const coverColor = space?.cover_color || "#4F46E5";
  const pinDisplay = space?.entry_pin || spaceId.slice(0, 8).toUpperCase();
  const sponsors: SponsorItem[] = space?.sponsors || [];

  if (spaceLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#07090e",
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: "var(--mosaic-font-sans)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Sparkles size={48} color={coverColor} style={{ animation: "spin 2s linear infinite", marginBottom: "16px" }} />
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700 }}>Initializing Stage Projector Wall...</h2>
          <p style={{ color: "#64748b", fontSize: "0.875rem" }}>Preparing live auditorium broadcast for #{pinDisplay}</p>
        </div>
      </div>
    );
  }

  if (spaceError || !space) {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "#07090e",
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div style={{ textAlign: "center", maxWidth: "400px" }}>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "8px" }}>Event Space Not Found</h2>
          <p style={{ color: "#94a3b8", marginBottom: "16px" }}>Unable to load stage projector for space {spaceId}.</p>
          <Link href="/" style={{ color: coverColor, textDecoration: "underline" }}>Return to Home</Link>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "#07090e",
        color: "#f8fafc",
        fontFamily: "var(--mosaic-font-sans)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        position: "relative",
      }}
    >
      {/* Ambient Radial Stage Glow */}
      <div
        style={{
          position: "absolute",
          top: "-20%",
          left: "20%",
          width: "60vw",
          height: "60vw",
          borderRadius: "50%",
          background: `radial-gradient(circle, ${coverColor}22 0%, transparent 70%)`,
          filter: "blur(100px)",
          pointerEvents: "none",
          zIndex: 0,
        }}
      />

      {/* STAGE FLASH BROADCAST BANNER TAKEOVER */}
      {latestFlashAnnouncement && (
        <div
          role="alert"
          style={{
            backgroundColor: "#dc2626",
            color: "#ffffff",
            padding: "12px 32px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            boxShadow: "0 4px 25px rgba(220, 38, 38, 0.6)",
            zIndex: 30,
            animation: "pulse 1.5s infinite ease-in-out",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span
              style={{
                backgroundColor: "#ffffff",
                color: "#b91c1c",
                padding: "2px 8px",
                borderRadius: "4px",
                fontSize: "0.75rem",
                fontWeight: 900,
                letterSpacing: "0.06em",
              }}
            >
              STAGE ALERT
            </span>
            <span style={{ fontSize: "1.0625rem", fontWeight: 800 }}>
              {latestFlashAnnouncement.content?.title.replace("⚡ [FLASH] ", "")}:
            </span>
            <span style={{ fontSize: "1rem", fontWeight: 500, color: "rgba(255, 255, 255, 0.95)" }}>
              {latestFlashAnnouncement.content?.body}
            </span>
          </div>
          <span style={{ fontSize: "0.75rem", opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Live Organizer Broadcast
          </span>
        </div>
      )}

      {/* 1. TOP STAGE APP BAR */}
      <header
        style={{
          padding: "16px 32px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
          backgroundColor: "rgba(10, 14, 22, 0.8)",
          backdropFilter: "blur(12px)",
          zIndex: 10,
        }}
      >
        {/* Left: Event Identity */}
        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          <Link
            href={`/spaces/${spaceId}`}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "36px",
              height: "36px",
              borderRadius: "8px",
              backgroundColor: "rgba(255, 255, 255, 0.06)",
              color: "#94a3b8",
              textDecoration: "none",
              transition: "all 0.15s ease",
            }}
            title="Exit Projector Wall"
          >
            <ArrowLeft size={18} />
          </Link>

          <div
            style={{
              width: "40px",
              height: "40px",
              borderRadius: "10px",
              background: `linear-gradient(135deg, ${coverColor}, #8127cf)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontWeight: 800,
              fontSize: "1.125rem",
              color: "#ffffff",
              boxShadow: `0 0 20px ${coverColor}55`,
            }}
          >
            {space.title ? space.title.charAt(0).toUpperCase() : "M"}
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <h1 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#ffffff", letterSpacing: "-0.01em" }}>
                {space.title}
              </h1>
              <span
                style={{
                  fontSize: "0.6875rem",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.06em",
                  padding: "3px 8px",
                  borderRadius: "999px",
                  backgroundColor: `${coverColor}33`,
                  color: "#ffffff",
                  border: `1px solid ${coverColor}66`,
                }}
              >
                {space.event_type || space.template}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "0.75rem", color: "#94a3b8" }}>
              Live Stage Wall • Auditorium Display Mode
            </p>
          </div>
        </div>

        {/* Center: Interactive Mode Switcher */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "4px",
            padding: "4px",
            borderRadius: "999px",
            backgroundColor: "rgba(255, 255, 255, 0.05)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }}
        >
          <button
            type="button"
            onClick={() => {
              setActiveMode("photos");
              setIsAutoCycle(false);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "999px",
              fontSize: "0.8125rem",
              fontWeight: 600,
              border: "none",
              backgroundColor: activeMode === "photos" ? coverColor : "transparent",
              color: activeMode === "photos" ? "#ffffff" : "#94a3b8",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <ImageIcon size={14} />
            <span>Live Photos ({photoAssets.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMode("polls");
              setIsAutoCycle(false);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "999px",
              fontSize: "0.8125rem",
              fontWeight: 600,
              border: "none",
              backgroundColor: activeMode === "polls" ? coverColor : "transparent",
              color: activeMode === "polls" ? "#ffffff" : "#94a3b8",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <Vote size={14} />
            <span>Audience Polls ({polls.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveMode("qa");
              setIsAutoCycle(false);
            }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 14px",
              borderRadius: "999px",
              fontSize: "0.8125rem",
              fontWeight: 600,
              border: "none",
              backgroundColor: activeMode === "qa" ? coverColor : "transparent",
              color: activeMode === "qa" ? "#ffffff" : "#94a3b8",
              cursor: "pointer",
              transition: "all 0.15s ease",
            }}
          >
            <HelpCircle size={14} />
            <span>Audience Q&A ({questions.length})</span>
          </button>

          {activeTrivia && (
            <button
              type="button"
              onClick={() => {
                setActiveMode("trivia");
                setIsAutoCycle(false);
              }}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                padding: "6px 14px",
                borderRadius: "999px",
                fontSize: "0.8125rem",
                fontWeight: 600,
                border: "none",
                backgroundColor: activeMode === "trivia" ? "#d97706" : "rgba(245, 158, 11, 0.15)",
                color: activeMode === "trivia" ? "#ffffff" : "#fbbf24",
                cursor: "pointer",
                transition: "all 0.15s ease",
              }}
            >
              <Trophy size={14} />
              <span>Live Pub Trivia</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsAutoCycle(!isAutoCycle)}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 12px",
              borderRadius: "999px",
              fontSize: "0.75rem",
              fontWeight: 600,
              border: "none",
              backgroundColor: isAutoCycle ? "rgba(16, 185, 129, 0.2)" : "transparent",
              color: isAutoCycle ? "#10b981" : "#64748b",
              cursor: "pointer",
            }}
            title="Auto-cycle between photos & polls every 20s"
          >
            {isAutoCycle ? <Pause size={12} /> : <Play size={12} />}
            <span>{isAutoCycle ? "Auto-Cycling" : "Auto-Cycle Off"}</span>
          </button>
        </div>

        {/* Right: Live Attendance & Fullscreen Toggle */}
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              padding: "6px 14px",
              borderRadius: "999px",
              backgroundColor: "rgba(16, 185, 129, 0.15)",
              border: "1px solid rgba(16, 185, 129, 0.3)",
              fontSize: "0.8125rem",
              fontWeight: 700,
              color: "#34d399",
            }}
          >
            <span
              style={{
                width: "8px",
                height: "8px",
                borderRadius: "50%",
                backgroundColor: "#10b981",
                boxShadow: "0 0 10px #10b981",
              }}
            />
            <span>{members.length} Attendees Live</span>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: "36px",
              height: "36px",
              borderRadius: "8px",
              backgroundColor: "rgba(255, 255, 255, 0.06)",
              border: "1px solid rgba(255, 255, 255, 0.1)",
              color: "#ffffff",
              cursor: "pointer",
            }}
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* 2. MAIN STAGE CONTENT ARENA */}
      <div
        style={{
          flex: 1,
          display: "grid",
          gridTemplateColumns: "360px 1fr",
          gap: "24px",
          padding: "24px 32px",
          position: "relative",
          zIndex: 1,
          overflow: "hidden",
        }}
      >
        {/* LEFT COLUMN: AUDIENCE JOIN TERMINAL */}
        <aside
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "rgba(15, 23, 42, 0.65)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
            borderRadius: "20px",
            padding: "24px",
            backdropFilter: "blur(16px)",
            boxShadow: "0 20px 40px rgba(0, 0, 0, 0.5)",
          }}
        >
          {/* Join Instructions */}
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px" }}>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "24px",
                  height: "24px",
                  borderRadius: "50%",
                  backgroundColor: coverColor,
                  fontSize: "0.75rem",
                  fontWeight: 800,
                  color: "#ffffff",
                }}
              >
                1
              </span>
              <span style={{ fontSize: "0.9375rem", fontWeight: 700, color: "#ffffff" }}>
                Scan to Enter Live Event
              </span>
            </div>

            {/* Huge QR Code Card */}
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                padding: "20px",
                backgroundColor: "#ffffff",
                borderRadius: "16px",
                marginBottom: "20px",
                boxShadow: `0 0 35px ${coverColor}44`,
              }}
            >
              <QRCodeDisplay value={joinUrl} size={220} />
              <div
                style={{
                  marginTop: "12px",
                  fontSize: "0.8125rem",
                  fontWeight: 800,
                  color: "#0f172a",
                  fontFamily: "var(--mosaic-font-mono)",
                  letterSpacing: "0.04em",
                }}
              >
                mosaic.app/e/{space.custom_slug || pinDisplay}
              </div>
            </div>

            {/* PIN Code Badge */}
            <div
              style={{
                backgroundColor: "rgba(0, 0, 0, 0.4)",
                border: `1.5px solid ${coverColor}88`,
                borderRadius: "12px",
                padding: "12px 16px",
                textAlign: "center",
                marginBottom: "16px",
              }}
            >
              <span style={{ display: "block", fontSize: "0.6875rem", textTransform: "uppercase", letterSpacing: "0.08em", color: "#94a3b8" }}>
                OR ENTER 6-LETTER PIN ON PHONE
              </span>
              <span
                style={{
                  display: "block",
                  fontSize: "1.75rem",
                  fontWeight: 900,
                  color: "#ffffff",
                  fontFamily: "var(--mosaic-font-mono)",
                  letterSpacing: "0.1em",
                  marginTop: "2px",
                  textShadow: `0 0 15px ${coverColor}`,
                }}
              >
                #{pinDisplay}
              </span>
            </div>

            {/* Zero App Install Feature Callout */}
            <div
              style={{
                fontSize: "0.75rem",
                color: "#94a3b8",
                lineHeight: 1.5,
                backgroundColor: "rgba(255, 255, 255, 0.03)",
                padding: "10px 14px",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.05)",
              }}
            >
              <strong style={{ color: "#ffffff" }}>⚡ Zero App Download: </strong>
              Works in Safari, Chrome, and Firefox. Snap photos, cast votes, and participate directly from your phone.
            </div>
          </div>

          {/* Bottom Live Squad Ticker */}
          <div style={{ borderTop: "1px solid rgba(255, 255, 255, 0.08)", paddingTop: "14px", marginTop: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "0.75rem", color: "#64748b" }}>
              <span>Recent Squad Activity</span>
              <span style={{ color: "#34d399", fontWeight: 600 }}>Active Now</span>
            </div>
            <div style={{ marginTop: "8px", display: "flex", flexDirection: "column", gap: "6px" }}>
              {members.slice(0, 3).map((m) => (
                <div
                  key={m.user_id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    fontSize: "0.75rem",
                    padding: "4px 8px",
                    borderRadius: "6px",
                    backgroundColor: "rgba(255, 255, 255, 0.03)",
                  }}
                >
                  <span style={{ fontWeight: 600, color: "#e2e8f0" }}>{m.display_name}</span>
                  {m.role_tag && (
                    <span
                      style={{
                        fontSize: "0.6875rem",
                        padding: "2px 6px",
                        borderRadius: "999px",
                        backgroundColor: `${coverColor}22`,
                        color: "#ffffff",
                      }}
                    >
                      {m.role_tag}
                    </span>
                  )}
                </div>
              ))}
            </div>
          </div>
        </aside>

        {/* RIGHT COLUMN: MAIN STAGE ARENA */}
        <main
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
            backgroundColor: "rgba(15, 23, 42, 0.4)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
            borderRadius: "20px",
            padding: "28px",
            backdropFilter: "blur(16px)",
            overflow: "hidden",
            position: "relative",
          }}
        >
          {/* MODE A: LIVE PHOTO STREAM WALL */}
          {activeMode === "photos" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "18px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <ImageIcon size={20} color={coverColor} />
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#ffffff" }}>
                    Live Shared Photo Stream
                  </h2>
                </div>
                <span style={{ fontSize: "0.8125rem", color: "#94a3b8" }}>
                  Photos uploaded by attendees appear here in real time
                </span>
              </div>

              {photoAssets.length === 0 ? (
                /* Empty Photo State Prompt */
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px dashed rgba(255, 255, 255, 0.1)",
                    borderRadius: "16px",
                    padding: "40px",
                    textAlign: "center",
                  }}
                >
                  <div
                    style={{
                      width: "64px",
                      height: "64px",
                      borderRadius: "50%",
                      backgroundColor: `${coverColor}22`,
                      color: coverColor,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: "16px",
                    }}
                  >
                    <ImageIcon size={32} />
                  </div>
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginBottom: "8px" }}>
                    Be the First to Share a Moment!
                  </h3>
                  <p style={{ color: "#94a3b8", maxWidth: "420px", fontSize: "0.875rem", lineHeight: 1.5, margin: 0 }}>
                    Scan the QR code on the left with your phone camera, tap <strong>Share Media</strong>, and watch your photo light up the main stage wall!
                  </p>
                </div>
              ) : (
                /* Spotlight + Grid Photo Stream */
                <div
                  style={{
                    flex: 1,
                    display: "grid",
                    gridTemplateColumns: "1.6fr 1fr",
                    gap: "20px",
                    height: "calc(100% - 40px)",
                  }}
                >
                  {/* Big Spotlight Ken Burns Photo */}
                  <div
                    style={{
                      position: "relative",
                      borderRadius: "16px",
                      overflow: "hidden",
                      backgroundColor: "#000000",
                      border: "1px solid rgba(255, 255, 255, 0.12)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    {photoAssets[selectedPhotoIndex] && (
                      <>
                        <img
                          src={photoAssets[selectedPhotoIndex].download_url || photoAssets[selectedPhotoIndex].thumbnail_url || ""}
                          alt={photoAssets[selectedPhotoIndex].original_name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "contain",
                            transition: "all 0.5s ease",
                          }}
                        />
                        <div
                          style={{
                            position: "absolute",
                            bottom: 0,
                            left: 0,
                            right: 0,
                            padding: "16px 20px",
                            background: "linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 100%)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                          }}
                        >
                          <div>
                            <span style={{ fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.06em", color: "#38bdf8", fontWeight: 700 }}>
                              LIVE STAGE SPOTLIGHT
                            </span>
                            <h4 style={{ margin: "2px 0 0 0", fontSize: "1rem", fontWeight: 700, color: "#ffffff" }}>
                              {photoAssets[selectedPhotoIndex].original_name}
                            </h4>
                          </div>
                          <span
                            style={{
                              fontSize: "0.75rem",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              backgroundColor: "rgba(255, 255, 255, 0.15)",
                              color: "#ffffff",
                              backdropFilter: "blur(6px)",
                            }}
                          >
                            Moment #{selectedPhotoIndex + 1}
                          </span>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Thumbnail Stream Strip */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 1fr",
                      gridTemplateRows: "1fr 1fr",
                      gap: "12px",
                      height: "100%",
                    }}
                  >
                    {photoAssets.slice(0, 4).map((asset, idx) => (
                      <div
                        key={asset.id}
                        onClick={() => setSelectedPhotoIndex(idx)}
                        style={{
                          borderRadius: "12px",
                          overflow: "hidden",
                          border: selectedPhotoIndex === idx ? `2px solid ${coverColor}` : "1px solid rgba(255, 255, 255, 0.1)",
                          cursor: "pointer",
                          position: "relative",
                          backgroundColor: "#0b0f17",
                        }}
                      >
                        <img
                          src={asset.thumbnail_url || asset.download_url || ""}
                          alt={asset.original_name}
                          style={{
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE B: LIVE POLL BATTLE ARENA */}
          {activeMode === "polls" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <Vote size={20} color={coverColor} />
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#ffffff" }}>
                    Audience Voting Arena
                  </h2>
                </div>
                <span style={{ fontSize: "0.8125rem", color: "#34d399", fontWeight: 600 }}>
                  ● Realtime Results from Attendee Phones
                </span>
              </div>

              {!activePoll ? (
                /* Empty Poll State Prompt */
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px dashed rgba(255, 255, 255, 0.1)",
                    borderRadius: "16px",
                    padding: "40px",
                    textAlign: "center",
                  }}
                >
                  <Vote size={48} color={coverColor} style={{ marginBottom: "16px" }} />
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginBottom: "8px" }}>
                    No Active Audience Poll
                  </h3>
                  <p style={{ color: "#94a3b8", maxWidth: "420px", fontSize: "0.875rem", lineHeight: 1.5, margin: 0 }}>
                    Launch an audience poll from the Space Dashboard or Organizer Deck to see live vote bars duel in real time on this stage!
                  </p>
                </div>
              ) : (
                /* Live Interactive Poll Bars */
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "center",
                    gap: "20px",
                    padding: "20px",
                    backgroundColor: "rgba(0, 0, 0, 0.3)",
                    borderRadius: "16px",
                    border: "1px solid rgba(255, 255, 255, 0.08)",
                  }}
                >
                  <div style={{ marginBottom: "12px" }}>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                        color: coverColor,
                        fontWeight: 800,
                      }}
                    >
                      ACTIVE AUDIENCE VOTE
                    </span>
                    <h3 style={{ fontSize: "1.5rem", fontWeight: 800, color: "#ffffff", margin: "4px 0 0 0" }}>
                      {activePoll.content?.question || "Question"}
                    </h3>
                  </div>

                  {/* Poll Options and Animated Progress Bars */}
                  <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                    {(() => {
                      const options: Array<{ id: string; text: string; votes?: string[] }> =
                        activePoll.content?.options || [];
                      const totalVotes = options.reduce((sum, opt) => sum + (opt.votes?.length || 0), 0);

                      return options.map((opt, idx) => {
                        const count = opt.votes?.length || 0;
                        const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                        const isLeading = totalVotes > 0 && Math.max(...options.map((o) => o.votes?.length || 0)) === count;

                        return (
                          <div
                            key={opt.id || idx}
                            style={{
                              position: "relative",
                              backgroundColor: "rgba(255, 255, 255, 0.04)",
                              borderRadius: "12px",
                              padding: "16px 20px",
                              overflow: "hidden",
                              border: isLeading
                                ? `1.5px solid ${coverColor}`
                                : "1px solid rgba(255, 255, 255, 0.08)",
                              transition: "all 0.3s ease",
                            }}
                          >
                            {/* Animated Background Fill */}
                            <div
                              style={{
                                position: "absolute",
                                top: 0,
                                left: 0,
                                bottom: 0,
                                width: `${pct}%`,
                                backgroundColor: isLeading ? `${coverColor}44` : "rgba(255, 255, 255, 0.06)",
                                transition: "width 0.6s cubic-bezier(0.4, 0, 0.2, 1)",
                                zIndex: 0,
                              }}
                            />

                            <div
                              style={{
                                position: "relative",
                                zIndex: 1,
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                              }}
                            >
                              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                                {isLeading && count > 0 && <Award size={18} color="#fbbf24" />}
                                <span style={{ fontSize: "1.125rem", fontWeight: 700, color: "#ffffff" }}>
                                  {opt.text}
                                </span>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                                <span style={{ fontSize: "1rem", fontWeight: 600, color: "#94a3b8" }}>
                                  {count} vote{count === 1 ? "" : "s"}
                                </span>
                                <span
                                  style={{
                                    fontSize: "1.25rem",
                                    fontWeight: 900,
                                    color: isLeading ? "#ffffff" : "#cbd5e1",
                                    minWidth: "50px",
                                    textAlign: "right",
                                  }}
                                >
                                  {pct}%
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      });
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MODE C: LIVE AUDIENCE Q&A & SPEAKER AMA ARENA */}
          {activeMode === "qa" && (
            <div style={{ flex: 1, display: "flex", flexDirection: "column", height: "100%" }}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "18px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <HelpCircle size={20} color={coverColor} />
                  <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0, color: "#ffffff" }}>
                    Live Audience Q&A & Speaker AMA
                  </h2>
                </div>
                <span style={{ fontSize: "0.8125rem", color: "#38bdf8", fontWeight: 700 }}>
                  ● Top Questions from Attendees
                </span>
              </div>

              {topQuestions.length === 0 ? (
                /* Empty Q&A State */
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px dashed rgba(255, 255, 255, 0.1)",
                    borderRadius: "16px",
                    padding: "40px",
                    textAlign: "center",
                  }}
                >
                  <HelpCircle size={48} color={coverColor} style={{ marginBottom: "16px", opacity: 0.6 }} />
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginBottom: "8px" }}>
                    No Audience Questions Yet
                  </h3>
                  <p style={{ color: "#94a3b8", maxWidth: "420px", fontSize: "0.875rem", lineHeight: 1.5, margin: 0 }}>
                    Scan the QR code on your phone, open <strong>Live Stage Q&A</strong>, and submit questions for the keynote speaker or panel!
                  </p>
                </div>
              ) : (
                /* Q&A Stage Display */
                <div
                  style={{
                    flex: 1,
                    display: "grid",
                    gridTemplateColumns: pinnedQuestion ? "1.2fr 1fr" : "1fr",
                    gap: "20px",
                    height: "calc(100% - 40px)",
                  }}
                >
                  {/* Spotlight Pinned Question Card */}
                  {pinnedQuestion && (
                    <div
                      style={{
                        position: "relative",
                        borderRadius: "16px",
                        backgroundColor: "rgba(245, 158, 11, 0.08)",
                        border: "2px solid #f59e0b",
                        padding: "28px",
                        display: "flex",
                        flexDirection: "column",
                        justifyContent: "space-between",
                        boxShadow: "0 0 40px rgba(245, 158, 11, 0.2)",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
                          <span
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              gap: "4px",
                              backgroundColor: "#f59e0b",
                              color: "#000000",
                              padding: "4px 10px",
                              borderRadius: "999px",
                              fontSize: "0.75rem",
                              fontWeight: 900,
                              letterSpacing: "0.06em",
                              textTransform: "uppercase",
                            }}
                          >
                            <Pin size={12} />
                            STAGE SPOTLIGHT QUESTION
                          </span>
                        </div>
                        <h3
                          style={{
                            fontSize: "1.75rem",
                            fontWeight: 800,
                            color: "#ffffff",
                            lineHeight: 1.35,
                            margin: 0,
                          }}
                        >
                          &ldquo;{pinnedQuestion.content.question}&rdquo;
                        </h3>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          borderTop: "1px solid rgba(255, 255, 255, 0.12)",
                          paddingTop: "16px",
                          marginTop: "20px",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                          <div
                            style={{
                              width: "32px",
                              height: "32px",
                              borderRadius: "50%",
                              backgroundColor: "rgba(255, 255, 255, 0.15)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "#ffffff",
                            }}
                          >
                            {pinnedQuestion.content.is_anonymous ? <EyeOff size={16} /> : <Users size={16} />}
                          </div>
                          <div>
                            <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "#ffffff" }}>
                              {pinnedQuestion.content.is_anonymous
                                ? "Anonymous Attendee"
                                : pinnedQuestion.creator?.display_name || "Attendee"}
                            </span>
                            {pinnedQuestion.content.author_role_tag && (
                              <span
                                style={{
                                  marginLeft: "8px",
                                  backgroundColor: "rgba(245, 158, 11, 0.2)",
                                  color: "#fbbf24",
                                  border: "1px solid rgba(245, 158, 11, 0.4)",
                                  padding: "2px 8px",
                                  borderRadius: "6px",
                                  fontSize: "0.6875rem",
                                  fontWeight: 700,
                                }}
                              >
                                {pinnedQuestion.content.author_role_tag}
                              </span>
                            )}
                          </div>
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            backgroundColor: "rgba(245, 158, 11, 0.25)",
                            color: "#fbbf24",
                            padding: "6px 14px",
                            borderRadius: "999px",
                            fontWeight: 800,
                            fontSize: "1rem",
                          }}
                        >
                          <ArrowUp size={16} style={{ strokeWidth: 3 }} />
                          <span>{pinnedQuestion.content.upvote_count || 1} Upvotes</span>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Leaderboard of Top Questions */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "12px",
                      overflowY: "auto",
                    }}
                  >
                    {topQuestions
                      .filter((q) => !pinnedQuestion || q.id !== pinnedQuestion.id)
                      .slice(0, 4)
                      .map((q) => {
                        const content = q.content || {};
                        const upvotes = content.upvote_count || (content.upvotes?.length || 0);

                        return (
                          <div
                            key={q.id}
                            style={{
                              backgroundColor: "rgba(255, 255, 255, 0.04)",
                              border: "1px solid rgba(255, 255, 255, 0.08)",
                              borderRadius: "14px",
                              padding: "16px 20px",
                              display: "flex",
                              gap: "16px",
                              alignItems: "flex-start",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                alignItems: "center",
                                justifyContent: "center",
                                minWidth: "48px",
                                padding: "8px 6px",
                                borderRadius: "10px",
                                backgroundColor: "rgba(99, 102, 241, 0.15)",
                                border: "1px solid rgba(99, 102, 241, 0.3)",
                                color: "#818cf8",
                                flexShrink: 0,
                              }}
                            >
                              <ArrowUp size={16} style={{ strokeWidth: 3 }} />
                              <span style={{ fontSize: "0.875rem", fontWeight: 800, marginTop: "2px" }}>
                                {upvotes}
                              </span>
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <p
                                style={{
                                  margin: 0,
                                  fontSize: "1.0625rem",
                                  fontWeight: 600,
                                  lineHeight: 1.4,
                                  color: "#ffffff",
                                }}
                              >
                                {content.question}
                              </p>
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "8px",
                                  marginTop: "8px",
                                  fontSize: "0.75rem",
                                  color: "#94a3b8",
                                }}
                              >
                                <span>
                                  {content.is_anonymous
                                    ? "Anonymous"
                                    : q.creator?.display_name || "Attendee"}
                                </span>
                                {content.author_role_tag && (
                                  <span
                                    style={{
                                      backgroundColor: "rgba(255, 255, 255, 0.08)",
                                      color: "#cbd5e1",
                                      padding: "1px 6px",
                                      borderRadius: "4px",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {content.author_role_tag}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. LIVE PUB TRIVIA & QUIZ ENGINE (STAGE MODE) */}
          {activeMode === "trivia" && (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
              }}
            >
              {!activeTrivia || !triviaContent ? (
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px dashed rgba(255, 255, 255, 0.1)",
                    borderRadius: "16px",
                    padding: "40px",
                    textAlign: "center",
                  }}
                >
                  <Trophy size={48} color="#d97706" style={{ marginBottom: "16px" }} />
                  <h3 style={{ fontSize: "1.25rem", fontWeight: 700, color: "#ffffff", marginBottom: "8px" }}>
                    No Active Trivia Game
                  </h3>
                  <p style={{ color: "#94a3b8", maxWidth: "420px", fontSize: "0.875rem", lineHeight: 1.5, margin: 0 }}>
                    Launch a Trivia Round from the Space or host deck to turn the room into a live buzzer arena!
                  </p>
                </div>
              ) : (
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    gap: "20px",
                    padding: "24px",
                    backgroundColor: "rgba(0, 0, 0, 0.4)",
                    borderRadius: "20px",
                    border: "1px solid rgba(245, 158, 11, 0.25)",
                    boxShadow: "0 8px 32px rgba(0, 0, 0, 0.5)",
                  }}
                >
                  {/* TRIVIA TOP BANNER */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
                      paddingBottom: "16px",
                    }}
                  >
                    <div>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          fontWeight: 800,
                          textTransform: "uppercase",
                          letterSpacing: "0.1em",
                          color: "#fbbf24",
                        }}
                      >
                        STAGE GAME SHOW ARENA
                      </span>
                      <h2 style={{ fontSize: "1.75rem", fontWeight: 900, color: "#ffffff", margin: "4px 0 0 0" }}>
                        {triviaContent.title}
                      </h2>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <span
                        style={{
                          padding: "6px 14px",
                          borderRadius: "999px",
                          backgroundColor: "rgba(245, 158, 11, 0.15)",
                          color: "#fbbf24",
                          fontWeight: 700,
                          fontSize: "0.875rem",
                          fontFamily: "monospace",
                          border: "1px solid rgba(245, 158, 11, 0.3)",
                        }}
                      >
                        ROUND {(triviaContent.current_question_index || 0) + 1} / {triviaContent.questions.length}
                      </span>
                      <span
                        style={{
                          padding: "6px 14px",
                          borderRadius: "999px",
                          backgroundColor: "rgba(16, 185, 129, 0.15)",
                          color: "#34d399",
                          fontWeight: 700,
                          fontSize: "0.875rem",
                          border: "1px solid rgba(16, 185, 129, 0.3)",
                        }}
                      >
                        {triviaContent.leaderboard?.length || 0} Players Joined
                      </span>
                    </div>
                  </div>

                  {/* LOBBY / WAITING */}
                  {triviaContent.phase === "waiting" && (
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        textAlign: "center",
                      }}
                    >
                      <div
                        style={{
                          width: "80px",
                          height: "80px",
                          borderRadius: "24px",
                          backgroundColor: "rgba(245, 158, 11, 0.15)",
                          border: "1px solid rgba(245, 158, 11, 0.3)",
                          color: "#fbbf24",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          marginBottom: "20px",
                          animation: "pulse 2s infinite ease-in-out",
                        }}
                      >
                        <Trophy size={42} />
                      </div>
                      <h3 style={{ fontSize: "2rem", fontWeight: 900, color: "#ffffff", marginBottom: "8px" }}>
                        Waiting for Host to Launch Round 1...
                      </h3>
                      <p style={{ color: "#94a3b8", fontSize: "1.125rem", maxWidth: "500px", margin: "0 auto 24px auto" }}>
                        Grab your phones, scan the QR code on screen, and open the <strong>Live Stage Trivia</strong> tab to lock in your answers!
                      </p>
                      <div style={{ display: "flex", gap: "20px", fontSize: "0.875rem", color: "#64748b" }}>
                        <span>▲ Red: Option 1</span>
                        <span>◆ Blue: Option 2</span>
                        <span>● Yellow: Option 3</span>
                        <span>■ Green: Option 4</span>
                      </div>
                    </div>
                  )}

                  {/* ACTIVE QUESTION OR REVEALED QUESTION */}
                  {(triviaContent.phase === "question" || triviaContent.phase === "revealed") && (() => {
                    const currQ = triviaContent.questions[triviaContent.current_question_index || 0];
                    if (!currQ) return null;

                    // calculate answer counts
                    const allAnswers = Object.values(triviaContent.answers || {});
                    const optCounts: Record<string, number> = {};
                    let totalAnswers = 0;
                    currQ.options.forEach((opt) => (optCounts[opt.id] = 0));
                    allAnswers.forEach((uAns) => {
                      const qAns = uAns[currQ.id];
                      if (qAns && optCounts[qAns.option_id] !== undefined) {
                        optCounts[qAns.option_id]++;
                        totalAnswers++;
                      }
                    });

                    return (
                      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "24px" }}>
                        {/* Big Question Card */}
                        <div
                          style={{
                            backgroundColor: "rgba(255, 255, 255, 0.04)",
                            border: "1px solid rgba(255, 255, 255, 0.12)",
                            borderRadius: "16px",
                            padding: "32px",
                            textAlign: "center",
                          }}
                        >
                          <span
                            style={{
                              fontSize: "0.8125rem",
                              fontWeight: 800,
                              color: "#fbbf24",
                              textTransform: "uppercase",
                              letterSpacing: "0.1em",
                            }}
                          >
                            QUESTION {(triviaContent.current_question_index || 0) + 1}
                          </span>
                          <h2
                            style={{
                              fontSize: "2rem",
                              fontWeight: 800,
                              color: "#ffffff",
                              margin: "8px 0 0 0",
                              lineHeight: 1.3,
                            }}
                          >
                            {currQ.question}
                          </h2>
                          <div style={{ marginTop: "12px", fontSize: "0.875rem", color: "#94a3b8" }}>
                            {totalAnswers} Responses Received on Mobile Buzzers
                          </div>
                        </div>

                        {/* 4 Colored Option Cards */}
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: "16px",
                            flex: 1,
                          }}
                        >
                          {currQ.options.map((opt) => {
                            const isCorrect = opt.id === currQ.correct_option_id;
                            const isRevealed = triviaContent.phase === "revealed";
                            const count = optCounts[opt.id] || 0;
                            const pct = totalAnswers > 0 ? Math.round((count / totalAnswers) * 100) : 0;

                            let bgColor = "#1e293b";
                            let borderColor = "rgba(255, 255, 255, 0.1)";
                            if (opt.color === "red") bgColor = "#e11d48";
                            if (opt.color === "blue") bgColor = "#2563eb";
                            if (opt.color === "yellow") bgColor = "#d97706";
                            if (opt.color === "green") bgColor = "#059669";

                            if (isRevealed && isCorrect) {
                              borderColor = "#4ade80";
                            }

                            return (
                              <div
                                key={opt.id}
                                style={{
                                  backgroundColor: isRevealed && !isCorrect ? "rgba(15, 23, 42, 0.6)" : bgColor,
                                  border: isRevealed && isCorrect ? "3px solid #4ade80" : `1px solid ${borderColor}`,
                                  borderRadius: "16px",
                                  padding: "24px",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  color: "#ffffff",
                                  opacity: isRevealed && !isCorrect ? 0.35 : 1,
                                  boxShadow: isRevealed && isCorrect ? "0 0 30px rgba(74, 222, 128, 0.4)" : "none",
                                  transition: "all 0.3s ease",
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
                                  <span
                                    style={{
                                      fontSize: "1.75rem",
                                      fontWeight: 900,
                                      width: "48px",
                                      height: "48px",
                                      borderRadius: "12px",
                                      backgroundColor: "rgba(0, 0, 0, 0.25)",
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                    }}
                                  >
                                    {opt.symbol}
                                  </span>
                                  <span style={{ fontSize: "1.375rem", fontWeight: 700 }}>
                                    {opt.text}
                                  </span>
                                </div>

                                {isRevealed && (
                                  <div style={{ textAlign: "right", fontFamily: "monospace" }}>
                                    <div style={{ fontSize: "1.25rem", fontWeight: 900 }}>
                                      {pct}%
                                    </div>
                                    <div style={{ fontSize: "0.75rem", opacity: 0.8 }}>
                                      {count} votes
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* Explanation Note on Reveal */}
                        {triviaContent.phase === "revealed" && currQ.explanation && (
                          <div
                            style={{
                              backgroundColor: "rgba(245, 158, 11, 0.1)",
                              border: "1px solid rgba(245, 158, 11, 0.3)",
                              borderRadius: "12px",
                              padding: "16px 20px",
                              color: "#fde68a",
                              fontSize: "0.9375rem",
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            }}
                          >
                            <Trophy size={18} color="#fbbf24" style={{ flexShrink: 0 }} />
                            <span><strong>Trivia Fact:</strong> {currQ.explanation}</span>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* GRAND FINALE PODIUM */}
                  {triviaContent.phase === "finished" && (
                    <div
                      style={{
                        flex: 1,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "center",
                        textAlign: "center",
                        padding: "32px",
                      }}
                    >
                      <Trophy size={64} color="#fbbf24" style={{ marginBottom: "16px" }} />
                      <h2 style={{ fontSize: "2.5rem", fontWeight: 900, color: "#ffffff", marginBottom: "8px" }}>
                        Stage Trivia Grand Podium!
                      </h2>
                      <p style={{ color: "#94a3b8", fontSize: "1.125rem", marginBottom: "36px" }}>
                        Give it up for our top trivia masterminds!
                      </p>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1.3fr 1fr",
                          gap: "24px",
                          width: "100%",
                          maxWidth: "700px",
                          alignItems: "end",
                        }}
                      >
                        {/* 2nd Place */}
                        <div
                          style={{
                            backgroundColor: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.1)",
                            borderRadius: "16px",
                            padding: "24px",
                            height: "180px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                          }}
                        >
                          <div style={{ fontSize: "2.5rem" }}>🥈</div>
                          <div style={{ fontSize: "1.125rem", fontWeight: 700, color: "#ffffff", marginTop: "8px" }}>
                            {triviaContent.leaderboard?.[1]?.user_name || "Runner-Up"}
                          </div>
                          <div style={{ fontSize: "1rem", fontWeight: 800, color: "#fbbf24", fontFamily: "monospace" }}>
                            {triviaContent.leaderboard?.[1]?.score || 0} pts
                          </div>
                        </div>

                        {/* 1st Place Champion */}
                        <div
                          style={{
                            backgroundColor: "rgba(245, 158, 11, 0.15)",
                            border: "2px solid #fbbf24",
                            borderRadius: "20px",
                            padding: "32px",
                            height: "230px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            boxShadow: "0 0 40px rgba(245, 158, 11, 0.3)",
                          }}
                        >
                          <div style={{ fontSize: "3.5rem" }}>👑</div>
                          <div style={{ fontSize: "1.375rem", fontWeight: 900, color: "#ffffff", marginTop: "8px" }}>
                            {triviaContent.leaderboard?.[0]?.user_name || "Champion"}
                          </div>
                          <div style={{ fontSize: "1.25rem", fontWeight: 900, color: "#fbbf24", fontFamily: "monospace" }}>
                            {triviaContent.leaderboard?.[0]?.score || 0} pts
                          </div>
                        </div>

                        {/* 3rd Place */}
                        <div
                          style={{
                            backgroundColor: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.1)",
                            borderRadius: "16px",
                            padding: "24px",
                            height: "150px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                          }}
                        >
                          <div style={{ fontSize: "2rem" }}>🥉</div>
                          <div style={{ fontSize: "1rem", fontWeight: 700, color: "#ffffff", marginTop: "8px" }}>
                            {triviaContent.leaderboard?.[2]?.user_name || "Contender"}
                          </div>
                          <div style={{ fontSize: "0.875rem", fontWeight: 800, color: "#fbbf24", fontFamily: "monospace" }}>
                            {triviaContent.leaderboard?.[2]?.score || 0} pts
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}


          {/* FLOATING LIVE STAGE REACTIONS STREAM */}
          {floatingReactions.map((r) => (
            <div
              key={r.id}
              className="stage-floating-bubble"
              style={{
                left: `${r.x}%`,
                bottom: "70px",
                fontSize: "2.75rem",
              }}
            >
              {r.emoji}
            </div>
          ))}

          {/* BOTTOM SPONSORS / PARTNERS SHOWCASE RIBBON */}
          <footer
            style={{
              borderTop: "1px solid rgba(255, 255, 255, 0.08)",
              paddingTop: "16px",
              marginTop: "20px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <span
                style={{
                  fontSize: "0.6875rem",
                  fontWeight: 800,
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  color: "#64748b",
                }}
              >
                EVENT PARTNERS
              </span>

              {sponsors.length === 0 ? (
                <div style={{ fontSize: "0.75rem", color: "#475569", fontStyle: "italic" }}>
                  Powered by Mosaic • Zero-App-Install Event Platform
                </div>
              ) : (
                <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
                  {sponsors.map((sp) => (
                    <div
                      key={sp.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "3px 10px",
                        borderRadius: "6px",
                        backgroundColor: "rgba(255, 255, 255, 0.05)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "#cbd5e1",
                      }}
                    >
                      {sp.logo_url && (
                        <img src={sp.logo_url} alt={sp.name} style={{ height: "16px", objectFit: "contain" }} />
                      )}
                      <span>{sp.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div style={{ fontSize: "0.75rem", color: "#64748b", fontFamily: "var(--mosaic-font-mono)" }}>
              Press <strong>F</strong> for Fullscreen • <strong>Space</strong> to Pause
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
