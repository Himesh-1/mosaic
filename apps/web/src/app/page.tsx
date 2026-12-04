"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Plus,
  QrCode,
  ArrowRight,
  ShieldCheck,
  Zap,
  Layers,
  Users,
  Compass,
  MessageSquare,
  CheckCircle2,
  Mountain,
  Code2,
  PartyPopper,
  Briefcase,
  Image as ImageIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useAuth } from "../context/AuthContext";
import { Header } from "../components/Header";
import { Avatar } from "../components/Avatar";
import { MosaicLogo } from "../components/MosaicLogo";
import { AuthModal } from "../components/AuthModal";
import { CreateSpaceModal } from "../components/CreateSpaceModal";
import { JoinSpaceModal } from "../components/JoinSpaceModal";
import { FastP2PShareModal } from "../components/FastP2PShareModal";
import { ClaimUsernameModal } from "../components/ClaimUsernameModal";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { api } from "../lib/api";
import {
  getSpaceCoverGradient,
  getSpaceTemplateLabel,
  getSpaceTemplateSubtitle,
} from "../lib/spaceCover";

const USE_CASES = [
  {
    id: "trips",
    label: "Trips & Hikes",
    icon: Mountain,
    title: "Sierra Backcountry Trek",
    category: "Trip",
    coverColor: "#246A5A",
    members: ["Maya", "Jordan", "Alex", "Sam"],
    stats: "4 members · 3 days left · 24 items synced",
    chatSender: "Maya",
    chatSnippet:
      "Meet at the trailhead café at 7:00 AM! Coffee & snacks are packed.",
    pollSnippet: {
      question: "Saturday Campsite Spot?",
      option: "Eagle Peak Meadow",
      votes: "3 of 4 voted",
      pct: 75,
    },
    gallerySnippet: "18 summit photos & offline trail notes",
    vaultBadge: "Synced & offline-ready",
  },
  {
    id: "hackathons",
    label: "Hackathons",
    icon: Code2,
    title: "HackSprint 2026",
    category: "Hackathon",
    coverColor: "#4F46E5",
    members: ["Dev", "Riya", "Kabir", "Elena"],
    stats: "5 members · 18 hrs left · Direct drop active",
    chatSender: "Riya",
    chatSnippet: "API contracts exported and live on staging — ready for demo!",
    pollSnippet: {
      question: "Final Demo Pitch Angle?",
      option: "Direct peer-to-peer file sharing",
      votes: "4 of 5 voted",
      pct: 80,
    },
    gallerySnippet: "6 UI mockups, architecture diagrams & slides",
    vaultBadge: "Direct browser transfer",
  },
  {
    id: "parties",
    label: "Celebrations",
    icon: PartyPopper,
    title: "Maya's Rooftop Celebration",
    category: "Celebration",
    coverColor: "#9E2A2B",
    members: ["Maya", "Leo", "Priya", "Carlos"],
    stats: "12 members · Tonight · Photo drop open",
    chatSender: "Leo",
    chatSnippet: "Surprise toast is at 8:30 sharp — drop your candid photos here!",
    pollSnippet: {
      question: "Playlist Vibe for 9 PM?",
      option: "Late-night indie & disco",
      votes: "7 of 11 voted",
      pct: 64,
    },
    gallerySnippet: "52 full-resolution party photos captured",
    vaultBadge: "Shared memory vault",
  },
  {
    id: "offsite",
    label: "Offsites",
    icon: Briefcase,
    title: "Quarterly Team Retreat",
    category: "Team",
    coverColor: "#D97706",
    members: ["Elena", "Marcus", "Dave", "Sarah"],
    stats: "6 members · 2 days left · Decisions pinned",
    chatSender: "Elena",
    chatSnippet: "Whiteboard snapshots are in the gallery — review before 3 PM.",
    pollSnippet: {
      question: "Team Dinner Venue?",
      option: "Woodfire Terrace",
      votes: "5 of 6 voted",
      pct: 83,
    },
    gallerySnippet: "14 workshop notes & planning sketches",
    vaultBadge: "Pinned team decisions",
  },
];

export default function HomePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [isFastShareOpen, setIsFastShareOpen] = useState(false);
  const [isClaimOpen, setIsClaimOpen] = useState(false);
  const [activeUseCase, setActiveUseCase] = useState(0);
  const [votedUseCases, setVotedUseCases] = useState<Record<string, boolean>>({});

  const {
    data: spaces,
    isLoading: isSpacesLoading,
    isError: isSpacesError,
    refetch: refetchSpaces,
  } = useQuery({
    queryKey: ["my-spaces"],
    queryFn: api.getMySpaces,
    enabled: !!user,
    refetchInterval: 10000,
  });

  const handleCreateClick = () => {
    if (!user) {
      setIsAuthOpen(true);
    } else {
      setIsCreateOpen(true);
    }
  };

  const handleCreateChoice = () => router.push("/create");
  const handleJoinClick = () => setIsJoinOpen(true);

  const activeSpaces = spaces?.filter((s) => s.status === "active") || [];
  const completedSpaces = spaces?.filter((s) => s.status === "completed") || [];

  return (
    <div className="landing-page">
      <Header onOpenAuth={() => setIsAuthOpen(true)} />

      <main className="home-main">
        <div className="container">
          {user ? (
            /* ==========================================================
               AUTHENTICATED HOME HUB
               ========================================================== */
            <div className="home-dashboard-wrapper">
              {/* Welcome Hero */}
              <section className="home-welcome-hero">
                <div className="home-welcome-header">
                  <div>
                    <div className="home-hub-eyebrow">
                      <Layers size={14} aria-hidden="true" />
                      <span>Your Spaces</span>
                    </div>
                    <h1 className="home-welcome-title">
                      Welcome back, {user.display_name}
                    </h1>
                    <p className="home-welcome-subtitle">
                      Jump back into an active Space or spin up a fresh one for
                      your group.
                    </p>
                  </div>

                  <div className="home-cta-actions">
                    <Button
                      variant="primary"
                      size="md"
                      onClick={handleCreateChoice}
                    >
                      <Plus size={16} aria-hidden="true" />
                      <span>Create</span>
                    </Button>
                    <Button
                      variant="secondary"
                      size="md"
                      onClick={handleJoinClick}
                    >
                      <QrCode size={16} aria-hidden="true" />
                      <span>Join with Code</span>
                    </Button>
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={() => setIsFastShareOpen(true)}
                    >
                      <Zap size={16} aria-hidden="true" />
                      <span>Fast Share</span>
                    </Button>
                  </div>
                </div>

                {/* Tactile Quick-Launch Strip */}
                <div className="home-quick-actions">
                  <button
                    type="button"
                    className="quick-action-card"
                    onClick={handleCreateClick}
                  >
                    <div className="quick-action-icon quick-action-icon--brand">
                      <Plus size={20} aria-hidden="true" />
                    </div>
                    <div className="quick-action-info">
                      <span className="quick-action-title">Start a Space</span>
                      <span className="quick-action-desc">
                        Trip, hackathon, party, or team hub
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="quick-action-card"
                    onClick={() => router.push("/drop")}
                  >
                    <div className="quick-action-icon quick-action-icon--mint">
                      <Zap size={20} aria-hidden="true" />
                    </div>
                    <div className="quick-action-info">
                      <span className="quick-action-title">
                        QuickDrop Transfer
                      </span>
                      <span className="quick-action-desc">
                        Beam files &amp; notes via 4-digit PIN
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className="quick-action-card"
                    onClick={() => router.push("/discover")}
                  >
                    <div className="quick-action-icon quick-action-icon--sun">
                      <Compass size={20} aria-hidden="true" />
                    </div>
                    <div className="quick-action-info">
                      <span className="quick-action-title">
                        Discover Events
                      </span>
                      <span className="quick-action-desc">
                        Browse public meetups, fests &amp; talks
                      </span>
                    </div>
                  </button>
                </div>
              </section>

              {/* Claim Handle Prompt Banner */}
              {user && !user.username && (
                <div className="home-claim-banner">
                  <div className="home-claim-banner-info">
                    <div className="home-claim-banner-icon">
                      <Sparkles size={18} aria-hidden="true" />
                    </div>
                    <div>
                      <div className="home-claim-banner-title">
                        Claim your @username handle
                      </div>
                      <div className="home-claim-banner-desc">
                        Make your profile easy to share with friends and
                        teammates.
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setIsClaimOpen(true)}
                  >
                    Claim Handle
                  </Button>
                </div>
              )}

              {/* Active Spaces Section */}
              <section className="home-active-spaces-section" id="my-spaces">
                <div className="home-section-header">
                  <div className="home-section-title-group">
                    <h2>Your active Spaces</h2>
                  </div>
                  <span className="home-section-count">
                    {activeSpaces.length}{" "}
                    {activeSpaces.length === 1 ? "Space" : "Spaces"}
                  </span>
                </div>

                {isSpacesError && (
                  <div className="home-spaces-error" role="alert">
                    <span>
                      {spaces?.length
                        ? "Some Space details may be out of date."
                        : "Your Spaces could not load. Check your connection and try again."}
                    </span>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => void refetchSpaces()}
                    >
                      Retry
                    </Button>
                  </div>
                )}

                {isSpacesLoading ? (
                  <Card
                    className="home-spaces-loading"
                    padding="lg"
                    role="status"
                  >
                    Loading your Spaces…
                  </Card>
                ) : !spaces && isSpacesError ? null : activeSpaces.length >
                  0 ? (
                  <div className="home-spaces-grid">
                    {activeSpaces.map((s) => {
                      const gradient = getSpaceCoverGradient(s.cover_color);
                      let expiryLabel = "Active";
                      if (s.ends_at) {
                        const diff = new Date(s.ends_at).getTime() - Date.now();
                        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                        if (days >= 1) expiryLabel = `${days}d left`;
                        else if (diff > 0) expiryLabel = "<1d left";
                        else expiryLabel = "Ending soon";
                      }

                      return (
                        <Link
                          key={s.id}
                          href={`/spaces/${s.id}`}
                          className="mosaic-space-card"
                        >
                          <div
                            className="space-card-cover"
                            style={{ background: gradient }}
                          >
                            <div className="space-card-cover-pattern" />
                            <div className="space-card-cover-overlay" />
                            <div className="space-card-cover-top">
                              <span className="space-card-category">
                                {getSpaceTemplateLabel(s.template)}
                              </span>
                              <span className="space-card-status-pill">
                                {expiryLabel}
                              </span>
                            </div>
                            <div className="space-card-cover-bottom">
                              <h3 className="space-card-title">{s.title}</h3>
                            </div>
                          </div>

                          <div className="space-card-body">
                            <p className="space-card-desc">
                              {getSpaceTemplateSubtitle(s.template)}
                            </p>

                            <div className="space-card-footer">
                              <div className="space-card-meta">
                                <div className="space-card-members">
                                  <Users size={14} aria-hidden="true" />
                                  <span>
                                    {s.member_count}{" "}
                                    {s.member_count === 1
                                      ? "member"
                                      : "members"}
                                  </span>
                                </div>
                                <span className="space-card-role-badge">
                                  {s.current_role}
                                </span>
                              </div>

                              <span className="space-card-open-btn">
                                <span>Open</span>
                                <ArrowRight size={14} aria-hidden="true" />
                              </span>
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                ) : (
                  <Card padding="lg" className="home-empty-spaces-card">
                    <div className="home-empty-spaces-icon">
                      <Layers size={26} aria-hidden="true" />
                    </div>
                    <h3>No active Spaces yet</h3>
                    <p>
                      Create a temporary Space for a trip, hackathon, or
                      celebration with friends.
                    </p>
                    <div className="home-empty-spaces-actions">
                      <Button variant="primary" onClick={handleCreateClick}>
                        Create your first Space
                      </Button>
                      <Button variant="secondary" onClick={handleJoinClick}>
                        Join with Code
                      </Button>
                    </div>
                  </Card>
                )}
              </section>

              {/* Completed Spaces */}
              {completedSpaces.length > 0 && (
                <section
                  className="home-completed-spaces-section"
                  id="completed-spaces"
                >
                  <div className="home-section-header">
                    <div className="home-section-title-group">
                      <h3>
                        Completed Spaces ({completedSpaces.length}) — Read-Only
                        Archive
                      </h3>
                    </div>
                  </div>
                  <div className="home-spaces-grid">
                    {completedSpaces.map((s) => (
                      <Link
                        key={s.id}
                        href={`/spaces/${s.id}`}
                        className="mosaic-space-card is-completed"
                      >
                        <div
                          className="space-card-cover"
                          style={{
                            background: getSpaceCoverGradient("#374151"),
                          }}
                        >
                          <div className="space-card-cover-pattern" />
                          <div className="space-card-cover-overlay" />
                          <div className="space-card-cover-top">
                            <span className="space-card-category">
                              {getSpaceTemplateLabel(s.template)}
                            </span>
                            <span className="space-card-status-pill">
                              Completed
                            </span>
                          </div>
                          <div className="space-card-cover-bottom">
                            <h3 className="space-card-title">{s.title}</h3>
                          </div>
                        </div>

                        <div className="space-card-body">
                          <p className="space-card-desc">
                            Preserved photos, decisions, and shared activity
                            timeline.
                          </p>

                          <div className="space-card-footer">
                            <span className="space-card-members">
                              <Users size={14} aria-hidden="true" />
                              <span>
                                {s.member_count}{" "}
                                {s.member_count === 1 ? "member" : "members"}
                              </span>
                            </span>
                            <span className="space-card-open-btn">
                              <span>View Recap</span>
                              <ArrowRight size={14} aria-hidden="true" />
                            </span>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : (
            /* ==========================================================
               PUBLIC LANDING
               ========================================================== */
            <div className="landing-content-stack">
              <section className="landing-hero">
                <div className="eyebrow">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>Private spaces for real-world groups</span>
                </div>

                <h1 className="landing-title">
                  A shared place for what you’re doing together.
                </h1>

                <p className="landing-copy">
                  Spin up a private Space in seconds for a trip, event,
                  hackathon, or celebration. Chat, share full-res photos, vote on
                  plans, and send files directly between devices — right in the
                  browser.
                </p>

                <div className="landing-hero-actions">
                  <Button
                    variant="primary"
                    size="lg"
                    onClick={handleCreateClick}
                  >
                    <Plus size={18} aria-hidden="true" />
                    <span>Create a Space</span>
                  </Button>
                  <Button
                    variant="secondary"
                    size="lg"
                    onClick={handleJoinClick}
                  >
                    <QrCode size={18} aria-hidden="true" />
                    <span>Join with QR / link</span>
                  </Button>
                  <Button
                    variant="subtle"
                    size="lg"
                    onClick={() => {
                      router.push("/spaces/demo");
                    }}
                    className="landing-demo-btn"
                  >
                    <Sparkles size={17} aria-hidden="true" />
                    <span>Explore Demo Space</span>
                  </Button>
                </div>

                {/* Interactive Use-Case Switcher */}
                <div
                  className="use-case-switcher"
                  role="tablist"
                  aria-label="Example Space types"
                >
                  {USE_CASES.map((uc, idx) => {
                    const Icon = uc.icon;
                    const isActive = activeUseCase === idx;
                    return (
                      <button
                        key={uc.id}
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setActiveUseCase(idx)}
                        type="button"
                        className={`use-case-pill ${isActive ? "is-active" : ""}`}
                      >
                        <Icon size={15} aria-hidden="true" />
                        <span>{uc.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Interactive Living Space Preview */}
                {(() => {
                  const currentUc = USE_CASES[activeUseCase] || USE_CASES[0];
                  return (
                    <div className="preview-teaser-card">
                      {/* Teaser Header Banner */}
                      <div
                        className="preview-teaser-banner"
                        style={{
                          background: getSpaceCoverGradient(
                            currentUc.coverColor,
                          ),
                        }}
                      >
                        <div className="space-card-cover-pattern" />
                        <div className="preview-teaser-banner-inner">
                          <div>
                            <div className="preview-teaser-badges">
                              <span className="preview-teaser-category">
                                {currentUc.category}
                              </span>
                              <span className="preview-teaser-sample-tag">
                                Sample preview
                              </span>
                            </div>
                            <h2 className="preview-teaser-title">
                              {currentUc.title}
                            </h2>
                            <p className="preview-teaser-stats">
                              {currentUc.stats}
                            </p>
                          </div>

                          <div className="preview-teaser-members">
                            <div className="preview-avatar-stack">
                              {currentUc.members.map((member) => (
                                <div
                                  key={member}
                                  className="preview-avatar-ring"
                                >
                                  <Avatar name={member} size="sm" />
                                </div>
                              ))}
                            </div>
                            <span className="preview-members-label">
                              In this Space
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Teaser 3-Column Cards */}
                      <div className="preview-teaser-grid">
                        {/* 1. Chat Snippet */}
                        <div className="preview-mini-card">
                          <div className="preview-mini-label preview-mini-label--brand">
                            <MessageSquare size={14} aria-hidden="true" />
                            <span>Group Chat</span>
                          </div>
                          <div className="preview-chat-bubble">
                            <strong className="preview-chat-sender">
                              {currentUc.chatSender}
                            </strong>
                            <p>&ldquo;{currentUc.chatSnippet}&rdquo;</p>
                          </div>
                          <span className="preview-mini-footnote">
                            Live sync · offline queue supported
                          </span>
                        </div>

                        {/* 2. Squad Poll (Interactive sample) */}
                        <div className="preview-mini-card">
                          <div className="preview-mini-label preview-mini-label--sun">
                            <CheckCircle2 size={14} aria-hidden="true" />
                            <span>Group Decision</span>
                          </div>
                          <div className="preview-poll-question">
                            {currentUc.pollSnippet.question}
                          </div>
                          {(() => {
                            const hasVoted = Boolean(votedUseCases[currentUc.id]);
                            const displayPct = hasVoted
                              ? Math.min(96, currentUc.pollSnippet.pct + 12)
                              : currentUc.pollSnippet.pct;
                            return (
                              <>
                                <button
                                  type="button"
                                  className={`preview-poll-bar-wrap ${hasVoted ? "is-voted" : ""}`}
                                  onClick={() =>
                                    setVotedUseCases((prev) => ({
                                      ...prev,
                                      [currentUc.id]: !prev[currentUc.id],
                                    }))
                                  }
                                  aria-pressed={hasVoted}
                                  title="Click to test a sample vote"
                                >
                                  <div
                                    className="preview-poll-bar-fill"
                                    style={{ width: `${displayPct}%` }}
                                  />
                                  <div className="preview-poll-bar-content">
                                    <span>{currentUc.pollSnippet.option}</span>
                                    <span>{displayPct}%</span>
                                  </div>
                                </button>
                                <span className="preview-mini-footnote">
                                  {hasVoted
                                    ? "Your sample vote counted · tap to undo"
                                    : `${currentUc.pollSnippet.votes} · tap option to try`}
                                </span>
                              </>
                            );
                          })()}
                        </div>

                        {/* 3. Shared Gallery & Direct Drop */}
                        <div className="preview-mini-card">
                          <div className="preview-mini-label preview-mini-label--mint">
                            <ImageIcon size={14} aria-hidden="true" />
                            <span>Gallery &amp; Drop</span>
                          </div>
                          <p className="preview-vault-copy">
                            {currentUc.gallerySnippet}
                          </p>
                          <div className="preview-vault-footer">
                            <span className="preview-vault-badge">
                              <Zap size={12} aria-hidden="true" />
                              <span>{currentUc.vaultBadge}</span>
                            </span>
                            <Link href="/spaces/demo" className="preview-demo-link">
                              <span>Try live demo</span>
                              <ArrowRight size={12} aria-hidden="true" />
                            </Link>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </section>

              {/* How It Works Strip */}
              <section className="how-it-works-section">
                <div className="how-it-works-header">
                  <span className="section-kicker">How it works</span>
                  <h2>From idea to shared group hub in under a minute</h2>
                </div>
                <div className="how-it-works-grid">
                  <div className="how-step-card">
                    <span className="how-step-number">01</span>
                    <h3>Create a Space</h3>
                    <p>
                      Pick a template for a trip, event, hackathon, or hangout
                      and customize what tools you need.
                    </p>
                  </div>
                  <div className="how-step-card">
                    <span className="how-step-number">02</span>
                    <h3>Invite with a QR or link</h3>
                    <p>
                      Friends scan from their phone camera or enter a short code
                      — zero app store downloads.
                    </p>
                  </div>
                  <div className="how-step-card">
                    <span className="how-step-number">03</span>
                    <h3>Share, decide &amp; remember</h3>
                    <p>
                      Exchange messages, drop photos, settle polls, and keep a
                      read-only archive when it ends.
                    </p>
                  </div>
                </div>
              </section>
            </div>
          )}

          {/* Value Pillars */}
          <section className="feature-grid">
            <Card className="feature-card" padding="md">
              <div className="feature-icon feature-icon--brand">
                <ShieldCheck size={22} aria-hidden="true" />
              </div>
              <h3>Private by Default</h3>
              <p>
                No public feeds, follower counts, or algorithms. A Space exists
                only for your invited group and turns into a lasting memory
                archive afterward.
              </p>
            </Card>

            <Card className="feature-card" padding="md">
              <div className="feature-icon feature-icon--sun">
                <Zap size={22} aria-hidden="true" />
              </div>
              <h3>Fast Direct Sharing</h3>
              <p>
                Send full-resolution photos and files straight between connected
                browsers, with reliable cloud upload ready whenever someone is
                offline.
              </p>
            </Card>

            <Card className="feature-card" padding="md">
              <div className="feature-icon feature-icon--mint">
                <Users size={22} aria-hidden="true" />
              </div>
              <h3>Made for Real Groups</h3>
              <p>
                Chronological activity timeline, group chat, shared gallery,
                polls, and checklists crafted for 2–15 people gathering
                together.
              </p>
            </Card>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="site-footer">
        <div className="container site-footer-inner">
          <div className="site-footer-brand">
            <MosaicLogo size={22} />
            <span>Mosaic — Private spaces for real-world groups</span>
          </div>
          <nav className="site-footer-links" aria-label="Footer navigation">
            <Link href="/discover">Discover</Link>
            <Link href="/drop">QuickDrop</Link>
            <Link href="/create">Create</Link>
            <Link href="/spaces/demo">Demo Space</Link>
          </nav>
        </div>
      </footer>

      {/* Modals */}
      <ClaimUsernameModal
        isOpen={isClaimOpen}
        onClose={() => setIsClaimOpen(false)}
        onClaimed={(username) => router.push(`/${username}`)}
      />
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      <CreateSpaceModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
      />
      <JoinSpaceModal
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
      />
      <FastP2PShareModal
        isOpen={isFastShareOpen}
        onClose={() => setIsFastShareOpen(false)}
        activeSpaces={activeSpaces}
        onCreateSpace={() => setIsCreateOpen(true)}
        onJoinSpace={() => setIsJoinOpen(true)}
        onSelectSpaceForTransfer={(spaceId) => {
          window.location.href = `/spaces/${spaceId}?action=direct-transfer`;
        }}
      />
    </div>
  );
}
