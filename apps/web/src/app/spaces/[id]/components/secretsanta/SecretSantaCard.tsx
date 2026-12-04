"use client";

import React, { useState, useEffect } from "react";
import {
  Gift,
  Users,
  DollarSign,
  Calendar,
  Sparkles,
  CheckCircle2,
  Lock,
  Eye,
  RotateCcw,
  Check,
  AlertCircle,
  HelpCircle,
  Shuffle,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { ArtifactResponse, SecretSantaContent } from "@mosaic/contracts";
import { Button } from "../../../../../components/Button";
import { api } from "../../../../../lib/api";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";
import { useToast } from "../../../../../context/ToastContext";

interface SecretSantaCardProps {
  artifact: ArtifactResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted?: boolean;
  onRefresh: () => void;
}

export function SecretSantaCard({
  artifact,
  currentUserId,
  isHost,
  isCompleted = false,
  onRefresh,
}: SecretSantaCardProps) {
  const { toast, confirm } = useToast();
  const content = (artifact.content || {}) as SecretSantaContent;
  const participants = content.participants || [];
  const assignments = content.assignments || {};
  const status = content.status || "open";

  const isParticipant = !!participants.find((p) => p.user_id === currentUserId);
  const myParticipant = participants.find((p) => p.user_id === currentUserId);
  const myAssignment = currentUserId ? assignments[currentUserId] : null;

  // Local state for scratch / reveal card
  const [isRevealed, setIsRevealed] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [isDrawing, setIsDrawing] = useState(false);
  const [wishlistInput, setWishlistInput] = useState("");
  const [isEditingWishlist, setIsEditingWishlist] = useState(false);
  const [showRoster, setShowRoster] = useState(false);

  // Restore revealed state from localStorage
  useEffect(() => {
    if (currentUserId && artifact.id) {
      try {
        const saved = localStorage.getItem(
          `mosaic_santa_revealed_${artifact.id}_${currentUserId}`
        );
        if (saved === "true") setIsRevealed(true);
      } catch {}
    }
  }, [artifact.id, currentUserId]);

  useEffect(() => {
    if (myParticipant?.wishlist) {
      setWishlistInput(myParticipant.wishlist);
    }
  }, [myParticipant]);

  const handleReveal = () => {
    setIsRevealed(true);
    triggerConfetti();
    if (currentUserId && artifact.id) {
      try {
        localStorage.setItem(
          `mosaic_santa_revealed_${artifact.id}_${currentUserId}`,
          "true"
        );
      } catch {}
    }
  };

  const handleJoin = async () => {
    try {
      setIsJoining(true);
      await api.joinSecretSanta(artifact.space_id, artifact.id, {
        wishlist: wishlistInput.trim() || undefined,
      });
      setIsEditingWishlist(false);
      toast.success("Wishlist saved for Secret Santa!");
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to join Secret Santa.");
    } finally {
      setIsJoining(false);
    }
  };

  const handleLeave = async () => {
    const ok = await confirm({
      title: "Leave Gift Exchange",
      message: "Are you sure you want to leave this gift exchange?",
      confirmLabel: "Leave",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.leaveSecretSanta(artifact.space_id, artifact.id);
      toast.info("Left the Secret Santa exchange.");
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to leave exchange.");
    }
  };

  const handleDraw = async () => {
    if (participants.length < 2) {
      toast.warning("You need at least 2 participants to draw names.");
      return;
    }
    try {
      setIsDrawing(true);
      await api.drawSecretSanta(artifact.space_id, artifact.id);
      triggerConfetti();
      toast.success("Secret Santa matches drawn!");
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to draw Secret Santa names.");
    } finally {
      setIsDrawing(false);
    }
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: "Reset Secret Santa Draw",
      message: "Reset draw and reopen signups? All existing matches will be cleared.",
      confirmLabel: "Reset Draw",
      danger: true,
    });
    if (!ok) return;
    try {
      await api.resetSecretSanta(artifact.space_id, artifact.id);
      setIsRevealed(false);
      if (currentUserId) {
        try {
          localStorage.removeItem(`mosaic_santa_revealed_${artifact.id}_${currentUserId}`);
        } catch {}
      }
      toast.info("Secret Santa draw reset.");
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to reset draw.");
    }
  };

  const handleComplete = async () => {
    try {
      await api.completeSecretSanta(artifact.space_id, artifact.id);
      toast.success("Gift exchange marked complete!");
      onRefresh();
    } catch (err: any) {
      toast.error(err.message || "Failed to complete exchange.");
    }
  };

  const isDrawn = status === "drawn" || status === "completed";

  return (
    <div
      className="mosaic-card"
      style={{
        padding: "22px",
        marginBottom: "16px",
      }}
    >
      {/* 1. HEADER ROW */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          gap: "12px",
          marginBottom: "14px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "42px",
              height: "42px",
              borderRadius: "12px",
              background: "var(--mosaic-gradient-warm)",
              color: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "var(--mosaic-shadow-sm)",
              flexShrink: 0,
            }}
          >
            <Gift size={22} aria-hidden="true" />
          </div>
          <div>
            <h3
              style={{
                fontSize: "1.125rem",
                fontWeight: 800,
                color: "var(--mosaic-color-text-primary)",
                margin: 0,
              }}
            >
              {content.title}
            </h3>
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              {participants.length} squad member{participants.length !== 1 ? "s" : ""} joined
            </span>
          </div>
        </div>

        {/* STATUS BADGE */}
        <div>
          {status === "open" && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 10px",
                borderRadius: "9999px",
                backgroundColor: "var(--mosaic-color-status-success-subtle)",
                border: "1px solid var(--mosaic-color-status-success)",
                color: "var(--mosaic-color-status-success)",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
            >
              <Sparkles size={12} aria-hidden="true" />
              <span>Signups Open</span>
            </span>
          )}
          {status === "drawn" && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 10px",
                borderRadius: "9999px",
                backgroundColor: "var(--mosaic-color-brand-lavender-subtle)",
                border: "1px solid var(--mosaic-color-brand-secondary)",
                color: "var(--mosaic-color-brand-strong)",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
            >
              <Lock size={12} aria-hidden="true" />
              <span>Matches Drawn</span>
            </span>
          )}
          {status === "completed" && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "5px",
                padding: "4px 10px",
                borderRadius: "9999px",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                color: "var(--mosaic-color-text-muted)",
                fontSize: "0.75rem",
                fontWeight: 700,
              }}
            >
              <CheckCircle2 size={12} aria-hidden="true" />
              <span>Exchange Complete</span>
            </span>
          )}
        </div>
      </div>

      {/* 2. META CHIPS */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          gap: "8px",
          marginBottom: "16px",
        }}
      >
        {content.budget_limit && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 10px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-status-success-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              color: "var(--mosaic-color-status-success)",
              fontSize: "0.75rem",
              fontWeight: 700,
            }}
          >
            <DollarSign size={13} aria-hidden="true" />
            <span>Budget: {content.budget_limit}</span>
          </div>
        )}

        {content.exchange_date && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 10px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-status-info-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              color: "var(--mosaic-color-status-info)",
              fontSize: "0.75rem",
              fontWeight: 700,
            }}
          >
            <Calendar size={13} aria-hidden="true" />
            <span>Exchange: {content.exchange_date}</span>
          </div>
        )}

        {content.rules_note && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 10px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              border: "1px solid var(--mosaic-color-border-card)",
              color: "var(--mosaic-color-text-secondary)",
              fontSize: "0.75rem",
              fontWeight: 600,
            }}
          >
            <span>📜 {content.rules_note}</span>
          </div>
        )}
      </div>

      {/* 3. SECRET MATCH REVEAL ZONE (WHEN DRAWN) */}
      {isDrawn && isParticipant && (
        <div style={{ marginBottom: "20px" }}>
          {!isRevealed ? (
            /* MYSTERY SCRATCH / UNSEAL CARD */
            <button
              type="button"
              onClick={handleReveal}
              style={{
                width: "100%",
                background: "var(--mosaic-gradient-brand)",
                borderRadius: "16px",
                padding: "26px 20px",
                textAlign: "center",
                color: "#ffffff",
                cursor: "pointer",
                boxShadow: "var(--mosaic-shadow-md)",
                border: "2px dashed rgba(255, 255, 255, 0.4)",
                transition: "transform 0.2s ease, box-shadow 0.2s ease",
              }}
              title="Click to reveal your secret match!"
            >
              <div
                style={{
                  width: "56px",
                  height: "56px",
                  borderRadius: "50%",
                  background: "var(--mosaic-gradient-warm)",
                  boxShadow: "var(--mosaic-shadow-md)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  margin: "0 auto 12px",
                }}
              >
                <Lock size={26} color="#ffffff" aria-hidden="true" />
              </div>
              <h4 style={{ fontSize: "1.125rem", fontWeight: 800, margin: "0 0 6px", color: "#ffffff" }}>
                🎁 Your Secret Match is Sealed
              </h4>
              <p style={{ fontSize: "0.8125rem", color: "rgba(255, 255, 255, 0.88)", margin: "0 0 12px" }}>
                Tap or click here to scratch and reveal who you are gifting to!
              </p>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "6px 14px",
                  borderRadius: "9999px",
                  backgroundColor: "rgba(255, 255, 255, 0.2)",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                }}
              >
                <Sparkles size={13} aria-hidden="true" />
                <span>Tap to Scratch &amp; Reveal</span>
              </span>
            </button>
          ) : (
            /* REVEALED ASSIGNMENT CARD */
            <div
              style={{
                background: "var(--mosaic-color-status-danger-subtle)",
                border: "2px solid var(--mosaic-color-status-danger)",
                borderRadius: "16px",
                padding: "20px",
                boxShadow: "var(--mosaic-shadow-sm)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "8px" }}>
                <Gift size={20} style={{ color: "var(--mosaic-color-status-danger)" }} aria-hidden="true" />
                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 800,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--mosaic-color-status-danger)",
                  }}
                >
                  Your Secret Assignment
                </span>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <span style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
                  You are gifting to:
                </span>
                <div
                  style={{
                    fontSize: "1.5rem",
                    fontWeight: 900,
                    color: "var(--mosaic-color-text-primary)",
                    marginTop: "2px",
                  }}
                >
                  🎉 {myAssignment?.recipient_name || "Assigned Recipient"}
                </div>
              </div>

              {/* RECIPIENT WISHLIST */}
              <div
                style={{
                  backgroundColor: "var(--mosaic-color-surface-base)",
                  border: "1px solid var(--mosaic-color-border-card)",
                  borderRadius: "12px",
                  padding: "12px 14px",
                  marginBottom: "12px",
                }}
              >
                <span
                  style={{
                    display: "block",
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--mosaic-color-text-muted)",
                    marginBottom: "4px",
                  }}
                >
                  Their Wishlist &amp; Ideas:
                </span>
                <p
                  style={{
                    margin: 0,
                    fontSize: "0.875rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-text-primary)",
                    lineHeight: 1.4,
                  }}
                >
                  {myAssignment?.wishlist
                    ? myAssignment.wishlist
                    : "No specific notes listed — surprise them with something fun!"}
                </p>
              </div>

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                <Lock size={12} aria-hidden="true" />
                <span>
                  🤫 Shhh! Keep it secret. Only you can see this match on your phone.
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. USER SIGNUP & WISHLIST AREA (WHEN OPEN) */}
      {!isDrawn && (
        <div
          style={{
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            border: "1px solid var(--mosaic-color-border-card)",
            borderRadius: "14px",
            padding: "16px",
            marginBottom: "16px",
          }}
        >
          {!isParticipant ? (
            /* USER NOT YET IN DRAW */
            <div>
              <div style={{ marginBottom: "12px" }}>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-primary)",
                    marginBottom: "4px",
                  }}
                >
                  Your Wishlist / Gift Hints (Optional)
                </label>
                <input
                  type="text"
                  value={wishlistInput}
                  onChange={(e) => setWishlistInput(e.target.value)}
                  placeholder="e.g. Dark roast coffee, sci-fi novels, quirky socks..."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-card)",
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                    boxSizing: "border-box",
                  }}
                />
              </div>

              <Button
                variant="primary"
                size="sm"
                onClick={handleJoin}
                disabled={isJoining}
              >
                <Gift size={14} aria-hidden="true" />
                <span>{isJoining ? "Joining..." : "Join Secret Santa"}</span>
              </Button>
            </div>
          ) : (
            /* USER ALREADY JOINED */
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "8px",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <CheckCircle2 size={16} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
                  <span
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-status-success)",
                    }}
                  >
                    You are in the draw!
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleLeave}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--mosaic-color-status-danger)",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Leave exchange
                </button>
              </div>

              {!isEditingWishlist ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                    <strong>Wishlist:</strong> {myParticipant?.wishlist || "No notes yet"}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsEditingWishlist(true)}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--mosaic-color-brand-primary)",
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Edit Wishlist
                  </button>
                </div>
              ) : (
                <div style={{ marginTop: "8px" }}>
                  <input
                    type="text"
                    value={wishlistInput}
                    onChange={(e) => setWishlistInput(e.target.value)}
                    placeholder="Update your wishlist..."
                    style={{
                      width: "100%",
                      padding: "6px 10px",
                      borderRadius: "6px",
                      border: "1px solid var(--mosaic-color-border-card)",
                      backgroundColor: "var(--mosaic-color-surface-base)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                      marginBottom: "6px",
                      boxSizing: "border-box",
                    }}
                  />
                  <div style={{ display: "flex", gap: "6px" }}>
                    <Button variant="primary" size="sm" onClick={handleJoin} disabled={isJoining}>
                      Save
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => setIsEditingWishlist(false)}>
                      Cancel
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 5. PARTICIPANTS ROSTER ACCORDION */}
      <div style={{ borderTop: "1px solid var(--mosaic-color-border-card)", paddingTop: "12px" }}>
        <button
          type="button"
          onClick={() => setShowRoster(!showRoster)}
          style={{
            background: "none",
            border: "none",
            padding: 0,
            width: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            cursor: "pointer",
            color: "var(--mosaic-color-text-secondary)",
            fontSize: "0.75rem",
            fontWeight: 700,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <Users size={14} aria-hidden="true" />
            <span>Participant Pool ({participants.length})</span>
          </div>
          {showRoster ? <ChevronUp size={14} aria-hidden="true" /> : <ChevronDown size={14} aria-hidden="true" />}
        </button>

        {showRoster && (
          <div style={{ marginTop: "10px", display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {participants.map((p) => (
              <span
                key={p.user_id}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 8px",
                  borderRadius: "6px",
                  backgroundColor:
                    p.user_id === currentUserId
                      ? "var(--mosaic-color-status-success-subtle)"
                      : "var(--mosaic-color-surface-subtle)",
                  border:
                    p.user_id === currentUserId
                      ? "1px solid var(--mosaic-color-status-success)"
                      : "1px solid var(--mosaic-color-border-card)",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  color:
                    p.user_id === currentUserId
                      ? "var(--mosaic-color-status-success)"
                      : "var(--mosaic-color-text-primary)",
                }}
              >
                <span>{p.display_name}</span>
                {p.user_id === currentUserId && <span>(You)</span>}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* 6. HOST MANAGEMENT CONTROLS */}
      {isHost && (
        <div
          style={{
            marginTop: "16px",
            paddingTop: "12px",
            borderTop: "1px dashed var(--mosaic-color-border-card)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <span
            style={{
              fontSize: "0.6875rem",
              fontWeight: 700,
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              color: "var(--mosaic-color-text-muted)",
            }}
          >
            Host Controls
          </span>

          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
            {!isDrawn ? (
              <Button
                variant="primary"
                size="sm"
                onClick={handleDraw}
                disabled={isDrawing || participants.length < 2}
                title={participants.length < 2 ? "Need at least 2 participants" : "Randomize pairs"}
              >
                <Shuffle size={13} aria-hidden="true" />
                <span>{isDrawing ? "Drawing..." : "🎲 Draw Names & Match"}</span>
              </Button>
            ) : (
              <>
                {status !== "completed" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleComplete}
                    style={{ color: "var(--mosaic-color-status-success)" }}
                  >
                    <Check size={13} aria-hidden="true" />
                    <span>Finish Exchange</span>
                  </Button>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleReset}
                  style={{ color: "var(--mosaic-color-status-danger)" }}
                >
                  <RotateCcw size={13} aria-hidden="true" />
                  <span>Reset Draw</span>
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
