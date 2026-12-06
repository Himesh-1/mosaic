"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  LogIn,
  LogOut,
  Zap,
  Plus,
  ChevronDown,
  Bell,
  User as UserIcon,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { Avatar } from "./Avatar";
import { Button } from "./Button";
import { MosaicLogo } from "./MosaicLogo";
import { SyncStatusIndicator } from "./SyncStatusIndicator";
import { ThemeToggle } from "./ThemeToggle";
import { GlobalNotificationCenter } from "./GlobalNotificationCenter";

interface HeaderProps {
  onOpenAuth?: () => void;
  onOpenCreateSpace?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onOpenAuth }) => {
  const { user, session, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const handleOpenAuth = onOpenAuth ?? (() => router.push("/create?auth=1"));
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDetailsElement>(null);

  const { data: notifData } = useQuery({
    queryKey: ["global-notifications-badge"],
    queryFn: () => api.listNotifications(undefined, false),
    enabled: Boolean(user),
    staleTime: 15000,
    refetchInterval: 30000,
  });
  const unreadNotifCount = notifData?.unread_count || 0;

  useEffect(() => {
    const closeMenu = (event: Event) => {
      if (
        event.type === "keydown" &&
        (event as KeyboardEvent).key === "Escape"
      ) {
        if (accountMenuRef.current?.open) {
          accountMenuRef.current.open = false;
          accountMenuRef.current.querySelector("summary")?.focus();
        }
      } else if (
        event.type === "pointerdown" &&
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        accountMenuRef.current.open = false;
      }
    };
    document.addEventListener("keydown", closeMenu);
    document.addEventListener("pointerdown", closeMenu);
    return () => {
      document.removeEventListener("keydown", closeMenu);
      document.removeEventListener("pointerdown", closeMenu);
    };
  }, []);

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="site-header">
      <div className="container site-header-content">
        {/* Brand */}
        <Link href="/" className="site-brand-link">
          <MosaicLogo size={32} className="site-brand-logo" />
          <span className="site-brand-wordmark">Mosaic</span>
        </Link>

        <nav className="global-navigation" aria-label="Main navigation">
          <Link
            href="/discover"
            aria-current={pathname.startsWith("/discover") ? "page" : undefined}
          >
            Discover
          </Link>
          <Link
            href="/spaces"
            aria-current={
              pathname === "/spaces" || pathname === "/" ? "page" : undefined
            }
          >
            Spaces
          </Link>
          <Link
            href="/feed"
            aria-current={pathname.startsWith("/feed") ? "page" : undefined}
          >
            Feed
          </Link>
          <Link
            href="/messages"
            aria-current={pathname.startsWith("/messages") ? "page" : undefined}
          >
            Messages
          </Link>
          <Link href="/create" className="global-create-button">
            <Plus size={15} aria-hidden="true" />
            <span>Create</span>
          </Link>
        </nav>

        {/* Right Area: Status & User */}
        <div className="site-header-actions">
          <Link
            href="/drop"
            className="header-icon-btn header-quickdrop-btn"
            aria-label="QuickDrop direct file transfer"
            title="QuickDrop direct file transfer"
          >
            <Zap size={17} aria-hidden="true" />
          </Link>

          <SyncStatusIndicator />
          <ThemeToggle compact />

          {/* Unified Global Notification Bell */}
          {user && (
            <div className="notification-bell-wrapper">
              <button
                type="button"
                className={`header-icon-btn ${isNotificationOpen ? "is-active" : ""}`}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={() => setIsNotificationOpen((prev) => !prev)}
                aria-label="Open notifications"
                title="Notifications"
              >
                <Bell size={18} aria-hidden="true" />
                {unreadNotifCount > 0 && (
                  <span className="notification-badge">
                    {unreadNotifCount > 99 ? "99+" : unreadNotifCount}
                  </span>
                )}
              </button>

              <GlobalNotificationCenter
                isOpen={isNotificationOpen}
                onClose={() => setIsNotificationOpen(false)}
              />
            </div>
          )}

          {user ? (
            <details className="account-menu" ref={accountMenuRef}>
              <summary aria-label="Profile and account menu">
                <Avatar name={user.display_name} size="sm" status="online" />
                <span className="account-menu-name">{user.display_name}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </summary>
              <div className="account-menu-panel">
                <div className="account-menu-identity">
                  <strong>{user.display_name}</strong>
                  {user.username ? (
                    <span className="account-menu-handle">@{user.username}</span>
                  ) : (
                    <Link href="/profile" className="account-menu-handle">
                      Claim your @username
                    </Link>
                  )}
                  {user.email && (
                    <span className="account-menu-email">{user.email}</span>
                  )}
                </div>

                <div className="account-menu-divider" />

                <Link
                  href={user.username ? `/${user.username}` : "/profile"}
                  className="account-menu-link"
                >
                  <UserIcon size={15} aria-hidden="true" />
                  <span>View Profile</span>
                </Link>

                {session?.device_label && (
                  <span className="account-menu-device">
                    Device: {session.device_label}
                  </span>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleLogout}
                  isLoading={isLoggingOut}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={15} aria-hidden="true" />
                  <span>Sign out</span>
                </Button>
              </div>
            </details>
          ) : (
            <Button variant="secondary" size="sm" onClick={handleOpenAuth}>
              <LogIn size={15} aria-hidden="true" />
              <span>Sign in</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};
