"use client";

import React from "react";
import { ArrowDown } from "lucide-react";

interface ScrollToBottomButtonProps {
  visible: boolean;
  unreadCount?: number;
  onClick: () => void;
}

export function ScrollToBottomButton({
  visible,
  unreadCount = 0,
  onClick,
}: ScrollToBottomButtonProps) {
  if (!visible) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Scroll to latest messages"
      className="absolute bottom-4 right-4 z-20 flex items-center justify-center w-10 h-10 rounded-full bg-surface border border-border shadow-lg text-ink hover:bg-surface-2 transition-all animate-in fade-in zoom-in-95 duration-150"
    >
      <ArrowDown className="w-4 h-4" />
      {unreadCount > 0 && (
        <span className="absolute -top-2 -right-1 min-w-[20px] h-5 px-1.5 rounded-full bg-accent text-white text-[10px] font-bold flex items-center justify-center shadow">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </button>
  );
}
