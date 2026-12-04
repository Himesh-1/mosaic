"use client";

import React from "react";
import { Copy, Forward, Pin, Star, Trash2, X } from "lucide-react";
import { ChatMessageItem } from "./types";

interface PinnedMessageBarProps {
  message?: ChatMessageItem;
  onJump: (id: string) => void;
  onUnpin: () => void;
}

export function PinnedMessageBar({
  message,
  onJump,
  onUnpin,
}: PinnedMessageBarProps) {
  if (!message) return null;
  return (
    <div className="wa-pinned-banner">
      <button
        type="button"
        onClick={() => onJump(message.id)}
        className="wa-pinned-banner-main"
      >
        <Pin size={14} className="wa-pinned-banner-icon" />
        <div className="wa-pinned-banner-text">
          <span className="wa-pinned-banner-sender">{message.senderName}</span>
          <span className="wa-pinned-banner-body">
            {message.body || "Pinned attachment"}
          </span>
        </div>
      </button>
      <button
        type="button"
        onClick={onUnpin}
        className="wa-pinned-banner-close"
        aria-label="Unpin message"
        title="Unpin"
      >
        <X size={14} />
      </button>
    </div>
  );
}

interface ChatSelectionBarProps {
  selectedCount: number;
  canDeleteAny: boolean;
  onCopy: () => void;
  onStar: () => void;
  onForward: () => void;
  onDelete?: () => void;
  onCancel: () => void;
}

export function ChatSelectionBar({
  selectedCount,
  canDeleteAny,
  onCopy,
  onStar,
  onForward,
  onDelete,
  onCancel,
}: ChatSelectionBarProps) {
  return (
    <div className="wa-selection-bar" role="toolbar" aria-label="Selected messages actions">
      <div className="wa-selection-bar-left">
        <button
          type="button"
          onClick={onCancel}
          className="wa-selection-bar-close"
          aria-label="Exit selection mode"
        >
          <X size={16} />
        </button>
        <span className="wa-selection-bar-count">
          {selectedCount} selected
        </span>
      </div>
      <div className="wa-selection-bar-actions">
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onCopy}
          className="wa-selection-bar-btn"
          title="Copy selected"
          aria-label="Copy selected messages"
        >
          <Copy size={16} />
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onStar}
          className="wa-selection-bar-btn"
          title="Star selected"
          aria-label="Star selected messages"
        >
          <Star size={16} />
        </button>
        <button
          type="button"
          disabled={selectedCount === 0}
          onClick={onForward}
          className="wa-selection-bar-btn"
          title="Forward selected"
          aria-label="Forward selected messages"
        >
          <Forward size={16} />
        </button>
        {onDelete && canDeleteAny && (
          <button
            type="button"
            disabled={selectedCount === 0}
            onClick={onDelete}
            className="wa-selection-bar-btn wa-selection-bar-btn--danger"
            title="Delete selected"
            aria-label="Delete selected messages"
          >
            <Trash2 size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
