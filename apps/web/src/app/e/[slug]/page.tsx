"use client";

import React, { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  Users,
  User,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  ArrowLeft,
  Calendar,
  Ticket,
  Hash,
  Check,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";
import { Button } from "../../../components/Button";
import { Card } from "../../../components/Card";

const ROLE_BADGE_PRESETS: Record<string, string[]> = {
  hackathon: ["Hacker", "Mentor", "Judge", "Sponsor", "Organizer"],
  wedding: ["Guest", "Team Bride", "Team Groom", "Family", "VIP"],
  fest: ["Student", "Participant", "Organizer", "Volunteer", "VIP"],
  concert: ["Fan", "VIP", "Artist", "Crew", "Guest"],
  conference: ["Attendee", "Speaker", "Sponsor", "Organizer", "Press"],
  gathering: ["Member", "Organizer", "Guest", "VIP"],
};

export default function EventVenuePage() {
  const params = useParams();
  const router = useRouter();
  const slug = params?.slug as string;
  const { user, refresh } = useAuth();

  const [displayName, setDisplayName] = useState(user?.display_name || "");
  const [selectedRoleTag, setSelectedRoleTag] = useState<string>("");
  const [customRoleTag, setCustomRoleTag] = useState<string>("");
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 3D Perspective Tilt State
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const [isHovering, setIsHovering] = useState(false);

  const handleCardMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 14;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * -14;
    setTilt({ x, y });
  };

  const handleCardMouseEnter = () => setIsHovering(true);
  const handleCardMouseLeave = () => {
    setIsHovering(false);
    setTilt({ x: 0, y: 0 });
  };

  // 1. Resolve event space via lookup API
  const {
    data: preview,
    isLoading,
    error: previewError,
  } = useQuery({
    queryKey: ["event-lookup", slug],
    queryFn: () => api.lookupSpace(slug),
    enabled: !!slug,
    retry: 1,
  });

  const eventType = preview?.event_type || preview?.space_template || "gathering";
  const roleOptions = ROLE_BADGE_PRESETS[eventType] || ROLE_BADGE_PRESETS.gathering;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const token = preview?.token;
    if (!token) {
      setError("No valid access token found for this event.");
      return;
    }

    if (!user && !displayName.trim()) {
      setError("Please enter your name to enter the event.");
      return;
    }

    setIsJoining(true);
    const finalRoleTag = selectedRoleTag === "custom" ? customRoleTag.trim() : (selectedRoleTag || roleOptions[0]);

    try {
      const space = await api.joinSpace(token, {
        display_name: !user ? displayName.trim() : undefined,
        role_tag: finalRoleTag || undefined,
      });

      await refresh();
      router.push(`/spaces/${space.id}?welcome=event`);
    } catch (err: any) {
      setError(err.message || "Failed to enter event. Please try again.");
    } finally {
      setIsJoining(false);
    }
  };

  if (isLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "var(--mosaic-color-surface-canvas)",
          color: "var(--mosaic-color-text-secondary)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Sparkles
            size={36}
            color="var(--mosaic-color-brand-primary)"
            style={{
              animation: "spin 2s linear infinite",
              marginBottom: "16px",
            }}
          />
          <h2 style={{ fontSize: "1.125rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
            Connecting to Event Venue...
          </h2>
          <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-muted)" }}>
            Loading live portal for #{slug}
          </p>
        </div>
      </div>
    );
  }

  if (previewError || !preview) {
    return (
      <div
        style={{
          minHeight: "100vh",
          backgroundColor: "var(--mosaic-color-surface-canvas)",
          padding: "var(--mosaic-space-8) var(--mosaic-space-4)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Card padding="lg" style={{ maxWidth: "480px", width: "100%", textAlign: "center" }}>
          <div
            style={{
              width: "48px",
              height: "48px",
              borderRadius: "50%",
              backgroundColor: "var(--mosaic-color-status-danger-subtle)",
              color: "var(--mosaic-color-status-danger)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              margin: "0 auto var(--mosaic-space-4) auto",
            }}
          >
            <AlertCircle size={24} />
          </div>
          <h2 style={{ fontSize: "1.25rem", fontWeight: 700, marginBottom: "8px" }}>
            Event Not Found
          </h2>
          <p style={{ color: "var(--mosaic-color-text-secondary)", marginBottom: "var(--mosaic-space-6)" }}>
            No live event matches code or link &ldquo;<strong>{slug}</strong>&rdquo;. Please check the QR code or event PIN.
          </p>
          <Button variant="secondary" onClick={() => router.push("/")}>
            <ArrowLeft size={16} />
            <span>Go to Mosaic Home</span>
          </Button>
        </Card>
      </div>
    );
  }

  const primaryColor = preview.cover_color || "#246A5A";
  const pinDisplay = preview.entry_pin || preview.space_id.slice(0, 8).toUpperCase();

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: "var(--mosaic-color-surface-canvas)",
        padding: "var(--mosaic-space-6) var(--mosaic-space-4)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <div style={{ maxWidth: "520px", width: "100%" }}>
        {/* Top Venue Brand Header */}
        <div style={{ textAlign: "center", marginBottom: "var(--mosaic-space-4)" }}>
          <Link
            href="/"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              textDecoration: "none",
              color: "var(--mosaic-color-text-primary)",
              fontWeight: 800,
              fontSize: "1.125rem",
              letterSpacing: "-0.02em",
            }}
          >
            <span
              style={{
                width: "24px",
                height: "24px",
                borderRadius: "6px",
                background: primaryColor,
                display: "inline-block",
              }}
            />
            <span>Mosaic Events</span>
          </Link>
        </div>

        {/* Main Event Pass Card with 3D Holographic Perspective Tilt */}
        <div
          onMouseMove={handleCardMouseMove}
          onMouseEnter={handleCardMouseEnter}
          onMouseLeave={handleCardMouseLeave}
          style={{
            position: "relative",
            backgroundColor: "var(--mosaic-color-surface-base)",
            borderRadius: "var(--mosaic-radius-xl)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            boxShadow: isHovering
              ? `0 25px 60px -10px rgba(0, 0, 0, 0.2), 0 0 40px ${primaryColor}33`
              : "0 10px 25px -5px rgba(0, 0, 0, 0.05), 0 8px 10px -6px rgba(0, 0, 0, 0.01)",
            transform: `perspective(1000px) rotateX(${tilt.y}deg) rotateY(${tilt.x}deg) scale3d(${
              isHovering ? 1.015 : 1
            }, ${isHovering ? 1.015 : 1}, 1)`,
            transition: isHovering
              ? "transform 0.08s ease-out, box-shadow 0.2s ease"
              : "transform 0.45s ease-out, box-shadow 0.45s ease",
            transformStyle: "preserve-3d",
            overflow: "hidden",
          }}
        >
          {/* Holographic Sheen Layer */}
          {isHovering && (
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                zIndex: 20,
                background: `linear-gradient(${115 + tilt.x * 4}deg, transparent 20%, rgba(255, 255, 255, 0.35) 45%, rgba(236, 72, 153, 0.18) 55%, transparent 80%)`,
                mixBlendMode: "overlay",
              }}
            />
          )}

          {/* Header Banner */}
          <div
            style={{
              padding: "var(--mosaic-space-6)",
              background: `linear-gradient(135deg, ${primaryColor} 0%, #151816 100%)`,
              color: "#ffffff",
              position: "relative",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: "var(--mosaic-space-3)",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(255, 255, 255, 0.2)",
                  backdropFilter: "blur(4px)",
                  fontSize: "0.75rem",
                  fontWeight: 600,
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                }}
              >
                <Ticket size={12} />
                <span>{preview.event_type || preview.space_template}</span>
              </span>

              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "4px 10px",
                  borderRadius: "999px",
                  backgroundColor: "rgba(0, 0, 0, 0.35)",
                  fontSize: "0.75rem",
                  fontFamily: "var(--mosaic-font-mono)",
                  fontWeight: 700,
                  letterSpacing: "0.06em",
                }}
              >
                <Hash size={12} />
                <span>{pinDisplay}</span>
              </span>
            </div>

            <h1
              style={{
                fontSize: "1.5rem",
                fontWeight: 800,
                lineHeight: 1.25,
                margin: "0 0 8px 0",
                color: "#ffffff",
              }}
            >
              {preview.space_title}
            </h1>

            {preview.description && (
              <p
                style={{
                  fontSize: "0.875rem",
                  color: "rgba(255, 255, 255, 0.85)",
                  margin: "0 0 16px 0",
                  lineHeight: 1.45,
                }}
              >
                {preview.description}
              </p>
            )}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "16px",
                fontSize: "0.75rem",
                color: "rgba(255, 255, 255, 0.8)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Users size={14} />
                <span>{preview.member_count} attendees joined</span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <ShieldCheck size={14} />
                <span>Hosted by {preview.host_display_name}</span>
              </div>
            </div>
          </div>

          {/* Form Body */}
          <form onSubmit={handleJoin} style={{ padding: "var(--mosaic-space-6)" }}>
            {error && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-md)",
                  backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                  color: "var(--mosaic-color-status-danger)",
                  fontSize: "0.8125rem",
                  marginBottom: "var(--mosaic-space-4)",
                }}
              >
                <AlertCircle size={16} />
                <span>{error}</span>
              </div>
            )}

            {/* Display Name Input */}
            <div style={{ marginBottom: "var(--mosaic-space-4)" }}>
              <label
                htmlFor="venue-display-name"
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Your Name / Attendee Tag
              </label>
              <div style={{ position: "relative" }}>
                <User
                  size={16}
                  style={{
                    position: "absolute",
                    left: "12px",
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--mosaic-color-text-muted)",
                  }}
                />
                <input
                  id="venue-display-name"
                  type="text"
                  required
                  placeholder="e.g. Alex Rivera"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "10px 12px 10px 36px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-strong)",
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    fontSize: "0.875rem",
                    color: "var(--mosaic-color-text-primary)",
                    outline: "none",
                  }}
                />
              </div>
              <span
                style={{
                  display: "block",
                  marginTop: "4px",
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Visible on the live event wall, chat, and team boards.
              </span>
            </div>

            {/* Attendee Role Badge Selector */}
            <div style={{ marginBottom: "var(--mosaic-space-6)" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "8px",
                }}
              >
                Your Role at this Event
              </label>

              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: "8px",
                  marginBottom: selectedRoleTag === "custom" ? "10px" : "0",
                }}
              >
                {roleOptions.map((role) => {
                  const isSelected = selectedRoleTag === role || (!selectedRoleTag && role === roleOptions[0]);
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setSelectedRoleTag(role)}
                      style={{
                        padding: "6px 14px",
                        borderRadius: "999px",
                        fontSize: "0.8125rem",
                        fontWeight: 600,
                        border: isSelected
                          ? "1.5px solid var(--mosaic-color-brand-primary)"
                          : "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: isSelected
                          ? "var(--mosaic-color-brand-subtle)"
                          : "var(--mosaic-color-surface-subtle)",
                        color: isSelected
                          ? "var(--mosaic-color-brand-strong)"
                          : "var(--mosaic-color-text-secondary)",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: "6px",
                        transition: "all 0.15s ease",
                      }}
                    >
                      {isSelected && <Check size={14} />}
                      <span>{role}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedRoleTag("custom")}
                  style={{
                    padding: "6px 14px",
                    borderRadius: "999px",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    border: selectedRoleTag === "custom"
                      ? "1.5px solid var(--mosaic-color-brand-primary)"
                      : "1px dashed var(--mosaic-color-border-strong)",
                    backgroundColor: selectedRoleTag === "custom"
                      ? "var(--mosaic-color-brand-subtle)"
                      : "transparent",
                    color: selectedRoleTag === "custom"
                      ? "var(--mosaic-color-brand-strong)"
                      : "var(--mosaic-color-text-muted)",
                    cursor: "pointer",
                  }}
                >
                  + Custom Badge
                </button>
              </div>

              {selectedRoleTag === "custom" && (
                <input
                  type="text"
                  placeholder="Enter custom badge (e.g. Lead Dev, Table 4, Media)"
                  value={customRoleTag}
                  onChange={(e) => setCustomRoleTag(e.target.value)}
                  maxLength={30}
                  style={{
                    width: "100%",
                    marginTop: "8px",
                    padding: "8px 12px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-strong)",
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                    outline: "none",
                  }}
                />
              )}
            </div>

            {/* Zero App Install Note */}
            <div
              style={{
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginBottom: "var(--mosaic-space-6)",
              }}
            >
              <Sparkles size={16} color={primaryColor} />
              <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                Zero app install required. Works directly in your phone or laptop browser.
              </span>
            </div>

            {/* Submit Join Button */}
            <Button
              variant="primary"
              size="lg"
              type="submit"
              disabled={isJoining}
              style={{
                width: "100%",
                justifyContent: "center",
                backgroundColor: primaryColor,
                borderColor: primaryColor,
                padding: "12px",
                fontWeight: 700,
                fontSize: "0.9375rem",
              }}
            >
              <span>{isJoining ? "Entering Event..." : "Enter Event Now"}</span>
              <ArrowRight size={18} />
            </Button>

            {/* Official Event Partners & Sponsors */}
            {preview.sponsors && preview.sponsors.length > 0 && (
              <div
                style={{
                  marginTop: "var(--mosaic-space-4)",
                  paddingTop: "var(--mosaic-space-4)",
                  borderTop: "1px solid var(--mosaic-color-border-subtle)",
                  textAlign: "center",
                }}
              >
                <span
                  style={{
                    display: "block",
                    fontSize: "0.6875rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.08em",
                    color: "var(--mosaic-color-text-muted)",
                    marginBottom: "10px",
                  }}
                >
                  Official Event Partners & Sponsors
                </span>
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "10px",
                  }}
                >
                  {preview.sponsors.map((sp: any) => (
                    <a
                      key={sp.id}
                      href={sp.website_url || "#"}
                      target={sp.website_url ? "_blank" : undefined}
                      rel="noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "6px",
                        padding: "4px 10px",
                        borderRadius: "var(--mosaic-radius-sm)",
                        backgroundColor: "var(--mosaic-color-surface-subtle)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--mosaic-color-text-secondary)",
                        textDecoration: "none",
                      }}
                    >
                      {sp.logo_url && (
                        <img
                          src={sp.logo_url}
                          alt={sp.name}
                          style={{ height: "16px", objectFit: "contain" }}
                        />
                      )}
                      <span>{sp.name}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </form>
        </div>

        {/* Footer Links */}
        <div
          style={{
            marginTop: "var(--mosaic-space-4)",
            textAlign: "center",
            fontSize: "0.75rem",
            color: "var(--mosaic-color-text-muted)",
          }}
        >
          <span>Organizing your own hackathon, fest, or wedding? </span>
          <Link
            href="/"
            style={{
              color: "var(--mosaic-color-brand-primary)",
              fontWeight: 600,
              textDecoration: "underline",
            }}
          >
            Create an Event Space
          </Link>
        </div>
      </div>
    </div>
  );
}
