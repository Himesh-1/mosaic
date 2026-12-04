"use client";

import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  CheckSquare,
  Copy,
  CornerUpLeft,
  Download,
  ExternalLink,
  Forward,
  Info,
  Pin,
  PinOff,
  Plus,
  Share2,
  Star,
  Trash2,
} from "lucide-react";
import { EmojiPackPicker } from "./EmojiPackPicker";
import { QUICK_REACTION_EMOJIS, recordRecentEmoji } from "./emojiData";
import { ChatMessageItem } from "./types";

export interface MessageContextMenuProps {
  message: ChatMessageItem;
  anchor: { x: number; y: number };
  currentUserId?: string;
  canDelete?: boolean;
  isStarred?: boolean;
  isPinned?: boolean;
  onClose: () => void;
  onReact?: (messageId: string, emoji: string) => void;
  onInfo?: (message: ChatMessageItem) => void;
  onReply?: (message: ChatMessageItem) => void;
  onCopy?: (message: ChatMessageItem) => void;
  onForward?: (message: ChatMessageItem) => void;
  onPin?: (message: ChatMessageItem) => void;
  onStar?: (message: ChatMessageItem) => void;
  onSelect?: (message: ChatMessageItem) => void;
  onSaveAs?: (message: ChatMessageItem) => void;
  onShare?: (message: ChatMessageItem) => void;
  onOpenWith?: (message: ChatMessageItem) => void;
  onDelete?: (messageId: string) => void;
}

export function extractFirstUrl(text?: string): string | null {
  if (!text) return null;
  const match = text.match(/https?:\/\/[^\s)]+/i);
  return match ? match[0] : null;
}

export function MessageContextMenu({
  message,
  anchor,
  currentUserId,
  canDelete = false,
  isStarred = false,
  isPinned = false,
  onClose,
  onReact,
  onInfo,
  onReply,
  onCopy,
  onForward,
  onPin,
  onStar,
  onSelect,
  onSaveAs,
  onShare,
  onOpenWith,
  onDelete,
}: MessageContextMenuProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [showFullEmojiPack, setShowFullEmojiPack] = useState(false);
  const [coords, setCoords] = useState<{ left: number; top: number }>({
    left: anchor.x,
    top: anchor.y,
  });

  // Clamp floating menu inside viewport bounds
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pad = 12;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let left = anchor.x - rect.width / 2;
    let top = anchor.y - 48;

    if (left + rect.width > vw - pad) {
      left = vw - rect.width - pad;
    }
    if (left < pad) {
      left = pad;
    }
    if (top + rect.height > vh - pad) {
      top = vh - rect.height - pad;
    }
    if (top < pad) {
      top = pad;
    }

    setCoords({ left, top });
  }, [anchor.x, anchor.y, showFullEmojiPack]);

  // Close on outside click, Escape, or scroll
  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    const handleResize = () => onClose();

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
    };
  }, [onClose]);

  const firstUrl = message.primaryUrl || extractFirstUrl(message.body);
  const hasDownloadable =
    Boolean(message.primaryUrl) ||
    Boolean(message.mediaAssetIds && message.mediaAssetIds.length > 0) ||
    Boolean(message.body?.match(/^🎙️ \[Voice Note \d+s\]\((.+)\)$/));
  const hasCopyable = Boolean(message.body?.trim() || firstUrl);

  const userReactions = message.reactions || {};

  if (typeof document === "undefined") return null;

  return createPortal(
    <div
      className="wa-ctx-backdrop"
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        ref={containerRef}
        className="wa-ctx-root"
        style={{ left: `${coords.left}px`, top: `${coords.top}px` }}
        role="menu"
        aria-label="Message actions"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Floating Reaction Bar */}
        {onReact && (
          <div className="wa-ctx-react-bar" role="group" aria-label="Quick reactions">
            {QUICK_REACTION_EMOJIS.map((emoji) => {
              const reacted = currentUserId
                ? Boolean(userReactions[emoji]?.includes(currentUserId))
                : false;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    recordRecentEmoji(emoji);
                    onReact(message.id, emoji);
                    onClose();
                  }}
                  className={`wa-ctx-react-btn ${reacted ? "active" : ""}`}
                  aria-label={`React with ${emoji}`}
                  aria-pressed={reacted}
                >
                  {emoji}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setShowFullEmojiPack((v) => !v)}
              className={`wa-ctx-react-plus ${showFullEmojiPack ? "active" : ""}`}
              aria-label="All emojis"
              title="More emojis"
            >
              <Plus size={16} />
            </button>
          </div>
        )}

        {/* Either Full Emoji Pack Picker OR Context Menu Action List */}
        {showFullEmojiPack && onReact ? (
          <div className="wa-ctx-emoji-wrap">
            <EmojiPackPicker
              compact
              title="React with any emoji"
              onSelect={(emoji) => {
                onReact(message.id, emoji);
                onClose();
              }}
              onClose={() => setShowFullEmojiPack(false)}
            />
          </div>
        ) : (
          <div className="wa-ctx-menu">
            {onInfo && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onInfo(message);
                  onClose();
                }}
              >
                <Info size={16} className="wa-ctx-icon" />
                <span>Message info</span>
              </button>
            )}

            {onReply && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onReply(message);
                  onClose();
                }}
              >
                <CornerUpLeft size={16} className="wa-ctx-icon" />
                <span>Reply</span>
              </button>
            )}

            {onCopy && hasCopyable && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onCopy(message);
                  onClose();
                }}
              >
                <Copy size={16} className="wa-ctx-icon" />
                <span>Copy</span>
              </button>
            )}

            {onForward && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onForward(message);
                  onClose();
                }}
              >
                <Forward size={16} className="wa-ctx-icon" />
                <span>Forward</span>
              </button>
            )}

            {onPin && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onPin(message);
                  onClose();
                }}
              >
                {isPinned ? (
                  <PinOff size={16} className="wa-ctx-icon" />
                ) : (
                  <Pin size={16} className="wa-ctx-icon" />
                )}
                <span>{isPinned ? "Unpin" : "Pin"}</span>
              </button>
            )}

            {onStar && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onStar(message);
                  onClose();
                }}
              >
                <Star
                  size={16}
                  className="wa-ctx-icon"
                  fill={isStarred ? "currentColor" : "none"}
                />
                <span>{isStarred ? "Unstar" : "Star"}</span>
              </button>
            )}

            <div className="wa-ctx-divider" role="separator" />

            {onSelect && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onSelect(message);
                  onClose();
                }}
              >
                <CheckSquare size={16} className="wa-ctx-icon" />
                <span>Select</span>
              </button>
            )}

            {onSaveAs && hasDownloadable && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onSaveAs(message);
                  onClose();
                }}
              >
                <Download size={16} className="wa-ctx-icon" />
                <span>Save as</span>
              </button>
            )}

            {onShare && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onShare(message);
                  onClose();
                }}
              >
                <Share2 size={16} className="wa-ctx-icon" />
                <span>Share</span>
              </button>
            )}

            {onOpenWith && firstUrl && (
              <button
                type="button"
                role="menuitem"
                className="wa-ctx-item"
                onClick={() => {
                  onOpenWith(message);
                  onClose();
                }}
              >
                <ExternalLink size={16} className="wa-ctx-icon" />
                <span>Open with</span>
              </button>
            )}

            {onDelete && canDelete && (
              <>
                <div className="wa-ctx-divider" role="separator" />
                <button
                  type="button"
                  role="menuitem"
                  className="wa-ctx-item wa-ctx-item--danger"
                  onClick={() => {
                    onDelete(message.id);
                    onClose();
                  }}
                >
                  <Trash2 size={16} className="wa-ctx-icon" />
                  <span>Delete</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
