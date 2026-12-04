"use client";

import React, { useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CheckCheck,
  MessageSquare,
  Vote,
  Share2,
  Megaphone,
  CheckCircle,
  X,
} from "lucide-react";
import { api } from "../../../../lib/api";
import { NotificationResponse } from "@mosaic/contracts";
import { useWebPush } from "../../../../hooks/useWebPush";

interface NotificationCenterProps {
  spaceId: string;
  onClose: () => void;
}

export function NotificationCenter({ spaceId, onClose }: NotificationCenterProps) {
  const queryClient = useQueryClient();
  const dropdownRef = useRef<HTMLDivElement>(null);
  const { isSupported, permission, requestPermission } = useWebPush();

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        onClose();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [onClose]);

  const { data, isLoading } = useQuery({
    queryKey: ["space-notifications", spaceId],
    queryFn: () => api.listNotifications(spaceId),
    staleTime: 30000,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-notifications", spaceId] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(spaceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-notifications", spaceId] });
    },
  });

  const getIconForType = (type: string) => {
    switch (type) {
      case "mention":
      case "reply":
        return <MessageSquare size={16} className="text-primary" />;
      case "poll_created":
        return <Vote size={16} className="text-accent" />;
      case "direct_transfer":
        return <Share2 size={16} className="text-info" />;
      case "announcement":
        return <Megaphone size={16} className="text-warning" />;
      case "decision":
        return <CheckCircle size={16} className="text-success" />;
      default:
        return <Bell size={16} />;
    }
  };

  const notifications = data?.notifications || [];
  const unreadCount = data?.unread_count || 0;

  return (
    <div className="notification-dropdown-panel" ref={dropdownRef}>
      <div className="notification-panel-header">
        <div className="flex items-center gap-2">
          <Bell size={16} />
          <h3 className="font-semibold text-sm">Notifications</h3>
          {unreadCount > 0 && (
            <span className="unread-pill">{unreadCount}</span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              className="mark-all-btn"
              onClick={() => markAllReadMutation.mutate()}
              title="Mark all as read"
            >
              <CheckCheck size={14} />
              <span>Mark read</span>
            </button>
          )}
          <button
            type="button"
            className="icon-close-btn"
            onClick={onClose}
            aria-label="Close notifications"
          >
            <X size={16} />
          </button>
        </div>
      </div>

      {isSupported && permission !== "granted" && (
        <div
          style={{
            padding: "8px 12px",
            backgroundColor: "rgba(99, 102, 241, 0.08)",
            borderBottom: "1px solid rgba(99, 102, 241, 0.2)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            fontSize: "0.75rem",
          }}
        >
          <span style={{ color: "var(--mosaic-text-muted)" }}>
            {permission === "denied"
              ? "Push notifications blocked in browser"
              : "Get instant alerts for squad mentions"}
          </span>
          {permission === "default" && (
            <button
              type="button"
              onClick={requestPermission}
              style={{
                background: "var(--mosaic-color-brand-primary)",
                color: "#fff",
                border: "none",
                borderRadius: "4px",
                padding: "3px 8px",
                fontSize: "0.7rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Enable
            </button>
          )}
        </div>
      )}

      <div className="notification-list-body">
        {isLoading ? (
          <div className="notification-loading-state">
            <div className="skeleton-line" />
            <div className="skeleton-line short" />
          </div>
        ) : notifications.length === 0 ? (
          <div className="notification-empty-state">
            <Bell size={24} className="opacity-40" />
            <p className="text-xs text-muted">No notifications yet.</p>
          </div>
        ) : (
          notifications.map((notif: NotificationResponse) => (
            <div
              key={notif.id}
              className={`notification-item ${notif.is_read ? "read" : "unread"}`}
              onClick={() => {
                if (!notif.is_read) {
                  markReadMutation.mutate(notif.id);
                }
              }}
            >
              <div className="notification-item-icon">
                {getIconForType(notif.type)}
              </div>
              <div className="notification-item-content">
                <div className="notification-item-title">{notif.title}</div>
                <div className="notification-item-body">{notif.body}</div>
                <div className="notification-item-time">
                  {new Date(notif.created_at).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </div>
              </div>
              {!notif.is_read && <span className="notification-unread-dot" />}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
