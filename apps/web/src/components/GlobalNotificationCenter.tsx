"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  MessageSquare,
  Users,
  UserPlus,
  Megaphone,
  Vote,
  Share2,
  CheckCircle,
  ExternalLink,
  Mail,
  Sparkles,
} from "lucide-react";
import { api } from "../lib/api";
import { NotificationResponse } from "@mosaic/contracts";
import { Avatar } from "./Avatar";

interface GlobalNotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  anchorRef?: React.RefObject<HTMLElement>;
}

type NotificationCategory = "all" | "messages" | "social" | "spaces";

export function GlobalNotificationCenter({
  isOpen,
  onClose,
}: GlobalNotificationCenterProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const [activeCategory, setActiveCategory] = useState<NotificationCategory>("all");

  // Close on outside click
  useEffect(() => {
    if (!isOpen) return;
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest(".notification-bell-wrapper")) {
        return;
      }
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen, onClose]);

  // Query global notifications (all spaces, DMs, follows)
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["global-notifications"],
    queryFn: () => api.listNotifications(undefined, false),
    staleTime: 15000,
    refetchInterval: 30000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["global-notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(undefined),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["global-notifications"] });
    },
  });

  if (!isOpen) return null;

  const notifications = data?.notifications || [];
  const unreadCount = data?.unread_count || 0;

  // Filter by category
  const filteredNotifications = notifications.filter((n) => {
    if (activeCategory === "all") return true;
    if (activeCategory === "messages") {
      return ["mention", "reply", "direct_message"].includes(n.type);
    }
    if (activeCategory === "social") {
      return ["follow", "follow_request", "follow_accepted"].includes(n.type);
    }
    if (activeCategory === "spaces") {
      return ["announcement", "decision", "poll_created", "invite", "direct_transfer"].includes(n.type);
    }
    return true;
  });

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case "direct_message":
      case "mention":
      case "reply":
        return <MessageSquare size={14} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />;
      case "follow":
      case "follow_request":
      case "follow_accepted":
        return <UserPlus size={14} style={{ color: "var(--mosaic-color-accent-coral)" }} aria-hidden="true" />;
      case "announcement":
        return <Megaphone size={14} style={{ color: "var(--mosaic-color-status-warning)" }} aria-hidden="true" />;
      case "poll_created":
        return <Vote size={14} style={{ color: "var(--mosaic-color-brand-secondary)" }} aria-hidden="true" />;
      case "decision":
        return <CheckCircle size={14} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />;
      case "direct_transfer":
        return <Share2 size={14} style={{ color: "var(--mosaic-color-status-info)" }} aria-hidden="true" />;
      default:
        return <Bell size={14} style={{ color: "var(--mosaic-color-text-muted)" }} aria-hidden="true" />;
    }
  };

  const handleNotificationClick = (n: NotificationResponse) => {
    if (!n.is_read) {
      markReadMutation.mutate(n.id);
    }
    onClose();

    // Route appropriately
    if (n.type === "direct_message") {
      router.push(`/messages?id=${n.reference_id || ""}`);
    } else if (n.space_id) {
      router.push(`/spaces/${n.space_id}`);
    } else if (n.type.startsWith("follow") && n.actor?.display_name) {
      router.push(`/profile`);
    } else {
      router.push("/feed");
    }
  };

  const formatRelativeTime = (isoString: string) => {
    const diffMs = Date.now() - new Date(isoString).getTime();
    const diffSec = Math.floor(diffMs / 1000);
    if (diffSec < 60) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDays = Math.floor(diffHr / 24);
    return `${diffDays}d ago`;
  };

  return (
    <div
      className="notification-dropdown-panel"
      ref={dropdownRef}
      style={{
        position: "absolute",
        right: "0",
        top: "calc(100% + 10px)",
        width: "min(390px, calc(100vw - 24px))",
        maxHeight: "520px",
        display: "flex",
        flexDirection: "column",
        backgroundColor: "var(--mosaic-color-surface-base)",
        borderRadius: "16px",
        border: "1px solid var(--mosaic-color-border-strong)",
        boxShadow: "var(--mosaic-shadow-xl)",
        zIndex: 1000,
        overflow: "hidden",
      }}
    >
      {/* Panel Header */}
      <div
        className="notification-panel-header"
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "14px 16px",
          borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-subtle)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <Bell size={16} aria-hidden="true" />
          <h3 style={{ fontSize: "0.9375rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}>Notifications</h3>
          {unreadCount > 0 && (
            <span
              style={{
                background: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                fontSize: "0.6875rem",
                fontWeight: 700,
                padding: "1px 7px",
                borderRadius: "10px",
              }}
            >
              {unreadCount}
            </span>
          )}
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllReadMutation.mutate()}
            style={{
              background: "transparent",
              border: "none",
              color: "var(--mosaic-color-brand-primary)",
              fontSize: "0.75rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
              padding: "4px 8px",
              borderRadius: "6px",
            }}
            title="Mark all notifications as read"
          >
            <CheckCheck size={14} aria-hidden="true" />
            <span>Mark read</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div
        style={{
          display: "flex",
          borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-subtle)",
          padding: "6px 10px",
          gap: "4px",
          overflowX: "auto",
        }}
      >
        {[
          { id: "all", label: "All" },
          { id: "messages", label: "Messages & DMs" },
          { id: "social", label: "Social" },
          { id: "spaces", label: "Spaces" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveCategory(tab.id as NotificationCategory)}
            style={{
              background: activeCategory === tab.id ? "var(--mosaic-color-brand-subtle)" : "transparent",
              border: "none",
              color: activeCategory === tab.id ? "var(--mosaic-color-brand-strong)" : "var(--mosaic-color-text-secondary)",
              padding: "5px 10px",
              borderRadius: "8px",
              fontSize: "0.75rem",
              fontWeight: activeCategory === tab.id ? 700 : 500,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notification Items List */}
      <div
        style={{
          overflowY: "auto",
          maxHeight: "380px",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {isLoading ? (
          <div style={{ padding: "24px", textAlign: "center", color: "var(--mosaic-color-text-secondary)", fontSize: "0.8125rem" }}>
            Loading updates...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div style={{ padding: "36px 20px", textAlign: "center", color: "var(--mosaic-color-text-secondary)" }}>
            <Sparkles size={24} style={{ margin: "0 auto 8px", opacity: 0.4 }} aria-hidden="true" />
            <p style={{ fontSize: "0.875rem", fontWeight: 600, margin: "0 0 4px", color: "var(--mosaic-color-text-primary)" }}>You&apos;re all caught up!</p>
            <p style={{ fontSize: "0.75rem", margin: 0, opacity: 0.8 }}>
              Mentions, follow alerts, and announcements will appear here.
            </p>
          </div>
        ) : (
          filteredNotifications.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => handleNotificationClick(n)}
              style={{
                display: "flex",
                width: "100%",
                textAlign: "left",
                alignItems: "flex-start",
                gap: "12px",
                padding: "12px 16px",
                border: "none",
                borderBottom: "1px solid var(--mosaic-color-border-subtle)",
                backgroundColor: n.is_read ? "transparent" : "var(--mosaic-color-brand-subtle)",
                cursor: "pointer",
                transition: "background-color 0.15s ease",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = "var(--mosaic-color-surface-hover)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = n.is_read ? "transparent" : "var(--mosaic-color-brand-subtle)";
              }}
            >
              {/* Avatar or Icon */}
              <div style={{ position: "relative", flexShrink: 0 }}>
                <Avatar
                  name={n.actor?.display_name || "Mosaic"}
                  size="sm"
                />
                <div
                  style={{
                    position: "absolute",
                    bottom: "-2px",
                    right: "-2px",
                    background: "var(--mosaic-color-surface-base)",
                    borderRadius: "50%",
                    padding: "2px",
                    display: "flex",
                  }}
                >
                  {getNotificationIcon(n.type)}
                </div>
              </div>

              {/* Content */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: "6px" }}>
                  <h4
                    style={{
                      fontSize: "0.8125rem",
                      fontWeight: n.is_read ? 600 : 700,
                      color: "var(--mosaic-color-text-primary)",
                      margin: 0,
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {n.title}
                  </h4>
                  <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-secondary)", flexShrink: 0 }}>
                    {formatRelativeTime(n.created_at)}
                  </span>
                </div>

                <p
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-text-secondary)",
                    margin: "2px 0 0",
                    lineHeight: 1.35,
                    display: "-webkit-box",
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: "vertical",
                    overflow: "hidden",
                  }}
                >
                  {n.body}
                </p>
              </div>

              {/* Unread Dot */}
              {!n.is_read && (
                <div
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "50%",
                    backgroundColor: "var(--mosaic-color-brand-primary)",
                    flexShrink: 0,
                    alignSelf: "center",
                  }}
                />
              )}
            </button>
          ))
        )}
      </div>

      {/* Footer link to view full feed or settings */}
      <div
        style={{
          padding: "10px 16px",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-subtle)",
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: "0.75rem",
        }}
      >
        <span style={{ color: "var(--mosaic-color-text-secondary)" }}>
          {notifications.length} total alert{notifications.length === 1 ? "" : "s"}
        </span>
        <button
          type="button"
          onClick={() => {
            onClose();
            router.push("/feed");
          }}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--mosaic-color-brand-primary)",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "4px",
          }}
        >
          <span>Social Feed</span>
          <ExternalLink size={12} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
