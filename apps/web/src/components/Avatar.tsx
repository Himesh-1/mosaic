"use client";

import React from "react";

interface AvatarProps {
  name: string;
  size?: "sm" | "md" | "lg";
  status?: "online" | "away" | "offline";
}

function getToneIndex(name: string): number {
  const input = (name || "").trim().toLowerCase();
  if (!input) return 0;
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash % 6;
}

export const Avatar: React.FC<AvatarProps> = ({
  name,
  size = "md",
  status,
}) => {
  const getInitials = (n: string) => {
    const cleaned = n
      .replace(/\([^)]*\)/g, " ")
      .replace(/[^a-zA-Z0-9\s]/g, " ")
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    }
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    return n.trim().slice(0, 2).toUpperCase() || "?";
  };

  const getDimension = () => {
    switch (size) {
      case "sm":
        return 32;
      case "md":
        return 40;
      case "lg":
        return 52;
    }
  };

  const dim = getDimension();
  const initials = getInitials(name) || "?";
  const toneIndex = getToneIndex(name);
  const accessibleStatus = status ? `, ${status}` : "";

  return (
    <div
      className={`mosaic-avatar mosaic-avatar--${size} mosaic-avatar--tone-${toneIndex}`}
      style={{ width: dim, height: dim }}
      role="img"
      aria-label={`${name || "Unknown person"}${accessibleStatus}`}
    >
      {initials}
      {status && (
        <span
          className={`mosaic-avatar__status mosaic-avatar__status--${status}`}
          aria-hidden="true"
        />
      )}
    </div>
  );
};
