"use client";

import React from "react";
import { Search, X } from "lucide-react";

interface ChatSearchBarProps {
  value: string;
  onChange: (value: string) => void;
  onClose: () => void;
  matchCount?: number;
  placeholder?: string;
}

export function ChatSearchBar({
  value,
  onChange,
  onClose,
  matchCount,
  placeholder = "Search messages...",
}: ChatSearchBarProps) {
  return (
    <div className="wa-search-bar">
      <Search className="wa-search-icon" />
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        autoFocus
        className="wa-search-input"
      />
      {value.trim() && typeof matchCount === "number" && (
        <span className="wa-search-count">
          {matchCount} {matchCount === 1 ? "match" : "matches"}
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          onChange("");
          onClose();
        }}
        className="wa-search-close"
        aria-label="Close search"
      >
        <X className="wa-action-icon" />
      </button>
    </div>
  );
}
