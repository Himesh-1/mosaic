"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Users,
  ArrowRight,
  Sparkles,
  Layers,
  QrCode,
  Search,
  Calendar,
  Compass,
  Trophy,
  Heart,
  Mic,
  Hash,
  Clock,
  Share2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { SpaceSummary } from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { Header } from "../../components/Header";
import { Button } from "../../components/Button";
import { CreateSpaceModal } from "../../components/CreateSpaceModal";
import { JoinSpaceModal } from "../../components/JoinSpaceModal";
import { InviteModal } from "../../components/InviteModal";
import {
  getSpaceCoverGradient,
  getSpaceTemplateLabel,
  getSpaceTemplateSubtitle,
} from "../../lib/spaceCover";

type SpaceFilterTab = "all" | "active" | "completed" | "hosting";

function getTemplateIcon(template?: string | null) {
  const key = (template || "").toLowerCase();
  if (key === "trip") return Compass;
  if (key === "hackathon") return Trophy;
  if (key === "wedding") return Heart;
  if (key === "conference" || key === "event") return Mic;
  if (key === "team") return Users;
  return Sparkles;
}

function getDefaultTemplateColor(sp: SpaceSummary): string | null | undefined {
  if (sp.cover_color && sp.cover_color.toUpperCase() !== "#246A5A") {
    return sp.cover_color;
  }
  const key = (sp.template || "").toLowerCase();
  if (key === "hackathon") return "#D97706";
  if (key === "wedding") return "#9E2A2B";
  if (key === "conference" || key === "event") return "#4F46E5";
  if (key === "team") return "#0284C7";
  if (key === "gathering" || key === "custom") return "#7C3AED";
  return sp.cover_color || "#246A5A";
}

function formatSpaceTiming(sp: SpaceSummary): string {
  try {
    if (sp.starts_at) {
      const d = new Date(sp.starts_at);
      if (!Number.isNaN(d.getTime())) {
        return `Starts ${d.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}`;
      }
    }
    if (sp.status === "completed") {
      return "Completed · Read-only";
    }
    if (sp.created_at) {
      const created = new Date(sp.created_at);
      if (!Number.isNaN(created.getTime())) {
        const diffDays = Math.floor(
          (Date.now() - created.getTime()) / (1000 * 60 * 60 * 24)
        );
        if (diffDays <= 0) return "Created today";
        if (diffDays === 1) return "Created yesterday";
        if (diffDays < 30) return `Created ${diffDays}d ago`;
        return `Created ${created.toLocaleDateString(undefined, {
          month: "short",
          day: "numeric",
        })}`;
      }
    }
  } catch {
    // Fallback below
  }
  return sp.status === "completed" ? "Read-only archive" : "Active hub";
}

const QUICK_TEMPLATES = [
  {
    id: "trip",
    title: "Weekend Trip",
    desc: "Itineraries, checklists, split bills & shared photo wall.",
    badge: "Trip",
    icon: Compass,
  },
  {
    id: "hackathon",
    title: "Hackathon Squad",
    desc: "Sprint polls, project expo, live dev chat & P2P drop.",
    badge: "Builders",
    icon: Trophy,
  },
  {
    id: "gathering",
    title: "Event or Party",
    desc: "Group chat, instant QR join, shared reels & polls.",
    badge: "Social",
    icon: Calendar,
  },
] as const;

export default function SpacesIndexPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const [filterTab, setFilterTab] = useState<SpaceFilterTab>("all");
  const [searchTerm, setSearchTerm] = useState("");

  // Inline quick join by link, PIN, or code
  const [quickJoinInput, setQuickJoinInput] = useState("");
  const [quickJoinError, setQuickJoinError] = useState<string | null>(null);
  const [isQuickJoining, setIsQuickJoining] = useState(false);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [createInitialTemplate, setCreateInitialTemplate] = useState<string>("trip");
  const [isJoinOpen, setIsJoinOpen] = useState(false);
  const [joinInitialCode, setJoinInitialCode] = useState("");
  const [inviteTarget, setInviteTarget] = useState<SpaceSummary | null>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadSpaces() {
      try {
        const list = await api.getMySpaces();
        if (isMounted) setSpaces(list);
      } catch (err) {
        console.error("Failed to load spaces:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    }
    void loadSpaces();
    return () => {
      isMounted = false;
    };
  }, [user]);

  const counts = useMemo(() => {
    let active = 0;
    let completed = 0;
    let hosting = 0;
    for (const sp of spaces) {
      if (sp.status === "completed") completed += 1;
      else active += 1;
      if (sp.current_role === "host") hosting += 1;
    }
    return { all: spaces.length, active, completed, hosting };
  }, [spaces]);

  const filteredSpaces = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return spaces.filter((sp) => {
      if (filterTab === "active" && sp.status === "completed") return false;
      if (filterTab === "completed" && sp.status !== "completed") return false;
      if (filterTab === "hosting" && sp.current_role !== "host") return false;
      if (!q) return true;
      return (
        sp.title.toLowerCase().includes(q) ||
        (sp.template || "").toLowerCase().includes(q) ||
        (sp.entry_pin || "").toLowerCase().includes(q) ||
        (sp.custom_slug || "").toLowerCase().includes(q)
      );
    });
  }, [spaces, filterTab, searchTerm]);

  const openCreateWithTemplate = (templateId = "trip") => {
    setCreateInitialTemplate(templateId);
    setIsCreateOpen(true);
  };

  const handleQuickJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickJoinError(null);
    const trimmed = quickJoinInput.trim();
    if (!trimmed) {
      setJoinInitialCode("");
      setIsJoinOpen(true);
      return;
    }

    const joinMatch = trimmed.match(/\/join\/([^/?#\s]+)/i);
    if (joinMatch?.[1]) {
      const token = decodeURIComponent(joinMatch[1]);
      setIsQuickJoining(true);
      try {
        const preview = await api.previewInvite(token);
        if (!preview.is_valid) {
          setQuickJoinError("This invite link is expired, revoked, or full.");
          return;
        }
        router.push(`/join/${encodeURIComponent(token)}`);
        return;
      } catch (err: any) {
        setQuickJoinError(err?.message || "Invalid invite link.");
        return;
      } finally {
        setIsQuickJoining(false);
      }
    }

    const eventMatch = trimmed.match(/\/e\/([^/?#\s]+)/i);
    if (eventMatch?.[1]) {
      const slug = decodeURIComponent(eventMatch[1]);
      setIsQuickJoining(true);
      try {
        await api.lookupSpace(slug);
        router.push(`/e/${encodeURIComponent(slug)}`);
        return;
      } catch (err: any) {
        setQuickJoinError(err?.message || "Space or event link not found.");
        return;
      } finally {
        setIsQuickJoining(false);
      }
    }

    const code = trimmed.replace(/^#/, "").trim();
    if (code.length < 2) {
      setQuickJoinError("Enter at least 2 characters, a #PIN, or an invite link.");
      return;
    }

    setIsQuickJoining(true);
    try {
      await api.lookupSpace(code);
      router.push(`/e/${encodeURIComponent(code)}`);
      return;
    } catch {
      if (code.length >= 16) {
        try {
          const preview = await api.previewInvite(code);
          if (preview.is_valid) {
            router.push(`/join/${encodeURIComponent(code)}`);
            return;
          }
          setQuickJoinError("This invite token is no longer active.");
          return;
        } catch {
          // Fall through
        }
      }
      setQuickJoinError(`No active Space found for "${trimmed}".`);
    } finally {
      setIsQuickJoining(false);
    }
  };

  return (
    <div
      className="mosaic-shell"
      style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}
    >
      <Header onOpenCreateSpace={() => openCreateWithTemplate("trip")} />

      <main className="mosaic-page-main spaces-hub-shell" style={{ flex: 1 }}>
        {/* Header */}
        <div className="spaces-index-header">
          <div>
            <div className="home-hub-eyebrow" style={{ marginBottom: "8px" }}>
              <Layers size={14} aria-hidden="true" />
              <span>Private Hubs</span>
            </div>
            <h1 className="spaces-index-title">My Spaces</h1>
            <p className="spaces-index-subtitle">
              Private collaborative environments for trips, events, hackathons,
              and gatherings.
            </p>
          </div>
          <div className="spaces-header-actions">
            <Button
              variant="secondary"
              onClick={() => {
                setJoinInitialCode(quickJoinInput);
                setIsJoinOpen(true);
              }}
            >
              <QrCode size={17} aria-hidden="true" />
              <span>Join with QR / Code</span>
            </Button>
            <Button variant="primary" onClick={() => openCreateWithTemplate("trip")}>
              <Plus size={18} aria-hidden="true" />
              <span>Create Space</span>
            </Button>
          </div>
        </div>

        {/* Filter & Quick-Join Toolbar */}
        <section className="spaces-toolbar" aria-label="Filter and join Spaces">
          <div className="spaces-filter-pills" role="tablist" aria-label="Space filters">
            {(
              [
                { id: "all", label: "All", count: counts.all },
                { id: "active", label: "Active", count: counts.active },
                { id: "completed", label: "Completed", count: counts.completed },
                { id: "hosting", label: "Hosting", count: counts.hosting },
              ] as const
            ).map((tab) => {
              const isActive = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setFilterTab(tab.id)}
                  className={`spaces-filter-pill ${isActive ? "is-active" : ""}`}
                >
                  <span>{tab.label}</span>
                  <span className="spaces-filter-count">{tab.count}</span>
                </button>
              );
            })}
          </div>

          <div className="spaces-toolbar-right">
            <div className="spaces-search-input-wrap">
              <Search size={15} aria-hidden="true" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search my Spaces…"
                aria-label="Search my Spaces"
              />
            </div>

            <form
              onSubmit={handleQuickJoinSubmit}
              className="spaces-quick-join-form"
              aria-label="Quick join a Space with link or PIN"
            >
              <Hash size={15} className="spaces-quick-join-icon" aria-hidden="true" />
              <input
                type="text"
                value={quickJoinInput}
                onChange={(e) => {
                  setQuickJoinInput(e.target.value);
                  if (quickJoinError) setQuickJoinError(null);
                }}
                placeholder="Paste invite link or #PIN…"
                aria-label="Invite link or Space PIN"
              />
              <button
                type="button"
                className="spaces-qr-icon-btn"
                title="Scan QR code"
                aria-label="Scan QR code"
                onClick={() => {
                  setJoinInitialCode(quickJoinInput);
                  setIsJoinOpen(true);
                }}
              >
                <QrCode size={15} aria-hidden="true" />
              </button>
              <button
                type="submit"
                className="spaces-quick-join-submit"
                disabled={isQuickJoining}
              >
                {isQuickJoining ? (
                  <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />
                ) : (
                  <span>Join</span>
                )}
              </button>
            </form>
          </div>
        </section>

        {quickJoinError && (
          <div className="spaces-quick-join-error" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{quickJoinError}</span>
          </div>
        )}

        {/* Main Grid */}
        {loading ? (
          <div className="home-spaces-loading" role="status">
            Loading your Spaces…
          </div>
        ) : spaces.length === 0 ? (
          <div className="home-empty-spaces-card">
            <div className="home-empty-spaces-icon">
              <Sparkles size={26} aria-hidden="true" />
            </div>
            <h3>No Spaces yet</h3>
            <p>
              Create a Space for an upcoming roadtrip, hackathon team, or casual
              hangout—or join a friend using their invite link or QR code.
            </p>
            <div className="home-empty-spaces-actions">
              <Button variant="primary" onClick={() => openCreateWithTemplate("trip")}>
                <Plus size={16} aria-hidden="true" />
                <span>Start Your First Space</span>
              </Button>
              <Button variant="secondary" onClick={() => setIsJoinOpen(true)}>
                <QrCode size={16} aria-hidden="true" />
                <span>Join via QR or #PIN</span>
              </Button>
            </div>
          </div>
        ) : filteredSpaces.length === 0 ? (
          <div className="spaces-empty-filter">
            <p>No Spaces match this filter or search.</p>
            <button
              type="button"
              className="spaces-reset-btn"
              onClick={() => {
                setFilterTab("all");
                setSearchTerm("");
              }}
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="home-spaces-grid">
            {filteredSpaces.map((sp) => {
              const TemplateIcon = getTemplateIcon(sp.template);
              const isCompleted = sp.status === "completed";
              const isHost = sp.current_role === "host";
              const pinLabel = `#${(sp.entry_pin || sp.id.slice(0, 8)).toUpperCase()}`;

              return (
                <article
                  key={sp.id}
                  className={`mosaic-space-card ${isCompleted ? "is-completed" : ""}`}
                >
                  <Link
                    href={`/spaces/${sp.id}`}
                    className="space-card-cover"
                    style={{
                      background: getSpaceCoverGradient(getDefaultTemplateColor(sp)),
                      textDecoration: "none",
                    }}
                  >
                    <div className="space-card-cover-pattern" />
                    <div className="space-card-cover-overlay" />
                    <div className="space-card-cover-top">
                      <span className="space-card-category">
                        <TemplateIcon size={12} aria-hidden="true" />
                        <span>{getSpaceTemplateLabel(sp.template)}</span>
                      </span>
                      <span
                        className={`space-card-status-pill ${isCompleted ? "is-completed" : "is-live"}`}
                        style={{ textTransform: "capitalize" }}
                      >
                        <span className="space-card-status-dot" aria-hidden="true" />
                        <span>{isCompleted ? "Completed" : sp.status}</span>
                      </span>
                    </div>
                    <div className="space-card-cover-bottom">
                      <h3 className="space-card-title">{sp.title}</h3>
                    </div>
                  </Link>

                  <div className="space-card-body">
                    <div className="spaces-card-info-stack">
                      <div className="spaces-card-time-row">
                        <span className="spaces-card-time">
                          <Clock size={12} aria-hidden="true" />
                          <span>{formatSpaceTiming(sp)}</span>
                        </span>
                        {!isCompleted && (
                          <span className="spaces-card-pin-chip" title="Quick Join Code">
                            {pinLabel}
                          </span>
                        )}
                      </div>
                      <p className="space-card-desc">
                        {getSpaceTemplateSubtitle(sp.template)}
                      </p>
                    </div>

                    <div className="space-card-footer">
                      <div className="space-card-meta">
                        <span className="space-card-members">
                          <Users size={14} aria-hidden="true" />
                          <span>
                            {sp.member_count}{" "}
                            {sp.member_count === 1 ? "member" : "members"}
                          </span>
                        </span>
                        {sp.current_role && (
                          <span
                            className={`space-card-role-badge ${isHost ? "is-host" : ""}`}
                          >
                            {sp.current_role}
                          </span>
                        )}
                      </div>
                      <div className="spaces-card-actions">
                        {isHost && !isCompleted && (
                          <button
                            type="button"
                            className="spaces-card-invite-btn"
                            title="Show QR code & invite link"
                            onClick={() => setInviteTarget(sp)}
                          >
                            <Share2 size={13} aria-hidden="true" />
                            <span>Invite</span>
                          </button>
                        )}
                        <Link href={`/spaces/${sp.id}`} className="space-card-open-btn">
                          <span>Open</span>
                          <ArrowRight size={14} aria-hidden="true" />
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Quick-Start Templates & Friend Invite Band */}
        <section className="spaces-quickstart-section" aria-label="Quick start a Space">
          <div className="spaces-quickstart-header">
            <h2>Quick-Start or Join Friends</h2>
            <span>Pick a template with pre-configured tools, or join using a link or QR</span>
          </div>
          <div className="spaces-quickstart-grid">
            {QUICK_TEMPLATES.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="spaces-quickstart-card"
                  onClick={() => openCreateWithTemplate(item.id)}
                >
                  <div className="spaces-quickstart-top">
                    <span className="spaces-quickstart-icon">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    <span className="spaces-quickstart-badge">{item.badge}</span>
                  </div>
                  <h3>{item.title}</h3>
                  <p>{item.desc}</p>
                  <span className="spaces-quickstart-cta">
                    Start Space <ArrowRight size={13} aria-hidden="true" />
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              className="spaces-quickstart-card spaces-quickstart-card--join"
              onClick={() => {
                setJoinInitialCode("");
                setIsJoinOpen(true);
              }}
            >
              <div className="spaces-quickstart-top">
                <span className="spaces-quickstart-icon">
                  <QrCode size={17} aria-hidden="true" />
                </span>
                <span className="spaces-quickstart-badge">Invite / QR</span>
              </div>
              <h3>Join a Friend&apos;s Space</h3>
              <p>Scan a QR code with your camera or enter a shared link or #PIN.</p>
              <span className="spaces-quickstart-cta">
                Scan or Enter Code <ArrowRight size={13} aria-hidden="true" />
              </span>
            </button>
          </div>
        </section>
      </main>

      <CreateSpaceModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        initialTemplate={createInitialTemplate}
      />

      <JoinSpaceModal
        isOpen={isJoinOpen}
        onClose={() => setIsJoinOpen(false)}
        initialCode={joinInitialCode}
      />

      {inviteTarget && (
        <InviteModal
          isOpen={true}
          onClose={() => setInviteTarget(null)}
          spaceId={inviteTarget.id}
          spaceTitle={inviteTarget.title}
          isHost={inviteTarget.current_role === "host"}
          entryPin={inviteTarget.entry_pin}
          customSlug={inviteTarget.custom_slug}
        />
      )}
    </div>
  );
}
