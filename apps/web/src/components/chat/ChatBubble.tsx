"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  MoreVertical,
  Pin,
  Plus,
  SmilePlus,
  Star,
  Trash2,
} from "lucide-react";
import { Avatar } from "../Avatar";
import { EmojiPackPicker } from "./EmojiPackPicker";
import { MessageContextMenu } from "./MessageContextMenu";
import { QUICK_REACTION_EMOJIS, recordRecentEmoji } from "./emojiData";
import { ChatMessageItem, formatMessageTime } from "./types";

interface ChatBubbleProps {
  message: ChatMessageItem;
  isOwn: boolean;
  isGrouped: boolean;
  isHighlighted?: boolean;
  searchQuery?: string;
  currentUserId?: string;
  showSenderName?: boolean;
  canDelete?: boolean;
  isStarred?: boolean;
  isPinned?: boolean;
  selectionMode?: boolean;
  isSelected?: boolean;
  onToggleSelect?: (messageId: string) => void;
  onReply?: (message: ChatMessageItem) => void;
  onReact?: (messageId: string, emoji: string) => void;
  onDelete?: (messageId: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  onInfo?: (message: ChatMessageItem) => void;
  onCopy?: (message: ChatMessageItem) => void;
  onForward?: (message: ChatMessageItem) => void;
  onPin?: (message: ChatMessageItem) => void;
  onStar?: (message: ChatMessageItem) => void;
  onEnterSelectMode?: (message: ChatMessageItem) => void;
  onSaveAs?: (message: ChatMessageItem) => void;
  onShare?: (message: ChatMessageItem) => void;
  onOpenWith?: (message: ChatMessageItem) => void;
  renderMedia?: (assetId: string) => React.ReactNode;
}

export function DateSeparatorPill({ label }: { label: string }) {
  return (
    <div className="wa-date-separator">
      <span className="wa-date-pill">{label}</span>
    </div>
  );
}

function renderHighlightedText(text: string, query?: string) {
  if (!query || !query.trim()) return text;
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, i) =>
    regex.test(part) ? (
      <mark key={i} className="wa-highlight-mark">
        {part}
      </mark>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

export function ChatBubble({
  message,
  isOwn,
  isGrouped,
  isHighlighted = false,
  searchQuery,
  currentUserId,
  showSenderName = true,
  canDelete,
  isStarred = false,
  isPinned = false,
  selectionMode = false,
  isSelected = false,
  onToggleSelect,
  onReply,
  onReact,
  onDelete,
  onJumpToMessage,
  onInfo,
  onCopy,
  onForward,
  onPin,
  onStar,
  onEnterSelectMode,
  onSaveAs,
  onShare,
  onOpenWith,
  renderMedia,
}: ChatBubbleProps) {
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [showFullHoverEmojiPack, setShowFullHoverEmojiPack] = useState(false);
  const [copied, setCopied] = useState(false);
  const [contextAnchor, setContextAnchor] = useState<{ x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const actionPillRef = useRef<HTMLDivElement>(null);

  // Close hover emoji tray / full picker when clicking anywhere outside or pressing Escape
  useEffect(() => {
    if (!showEmojiTray && !showFullHoverEmojiPack) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (actionPillRef.current && !actionPillRef.current.contains(e.target as Node)) {
        setShowEmojiTray(false);
        setShowFullHoverEmojiPack(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setShowEmojiTray(false);
        setShowFullHoverEmojiPack(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [showEmojiTray, showFullHoverEmojiPack]);

  const allowDelete = canDelete !== undefined ? canDelete : isOwn;

  const handleCopy = async () => {
    if (onCopy) {
      onCopy(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
      return;
    }
    if (!message.body) return;
    try {
      await navigator.clipboard.writeText(message.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (selectionMode) return;
    const selectedText = typeof window !== "undefined" ? window.getSelection()?.toString() : "";
    if (selectedText && selectedText.length > 0) return;
    e.preventDefault();
    setShowEmojiTray(false);
    setShowFullHoverEmojiPack(false);
    setContextAnchor({ x: e.clientX, y: e.clientY });
  };

  const clearLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (selectionMode || e.touches.length !== 1) return;
    const touch = e.touches[0];
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    clearLongPress();
    longPressTimerRef.current = setTimeout(() => {
      setContextAnchor({ x: touch.clientX, y: touch.clientY });
    }, 450);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current || e.touches.length !== 1) return;
    const touch = e.touches[0];
    const dx = Math.abs(touch.clientX - touchStartRef.current.x);
    const dy = Math.abs(touch.clientY - touchStartRef.current.y);
    if (dx > 10 || dy > 10) {
      clearLongPress();
    }
  };

  const openMenuFromButton = () => {
    const rect = bubbleRef.current?.getBoundingClientRect();
    if (rect) {
      setContextAnchor({
        x: Math.min(rect.left + rect.width / 2, window.innerWidth - 20),
        y: Math.max(rect.top + 16, 60),
      });
    } else {
      setContextAnchor({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
    }
  };

  const reactionEntries = Object.entries(message.reactions || {}).filter(
    ([, users]) => users && users.length > 0
  );

  // Corner rounding for WhatsApp-style grouping
  const bubbleCornersClass = isOwn
    ? isGrouped
      ? "wa-bubble--own-grouped"
      : "wa-bubble--own-first"
    : isGrouped
    ? "wa-bubble--other-grouped"
    : "wa-bubble--other-first";

  return (
    <div
      id={`msg-${message.id}`}
      onClick={() => {
        if (selectionMode && onToggleSelect) {
          onToggleSelect(message.id);
        }
      }}
      className={`wa-msg-row ${isGrouped ? "wa-msg-row--grouped" : ""} ${
        isOwn ? "wa-msg-row--own" : "wa-msg-row--other"
      } ${selectionMode ? "wa-msg-row--selectable" : ""} ${
        isSelected ? "wa-msg-row--selected" : ""
      }`}
    >
      {/* Multi-select Checkbox */}
      {selectionMode && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(message.id);
          }}
          className={`wa-select-checkbox ${isSelected ? "checked" : ""}`}
          aria-label={isSelected ? "Deselect message" : "Select message"}
          aria-pressed={isSelected}
        >
          {isSelected && <Check size={12} />}
        </button>
      )}

      {/* Left Avatar for other participants (only on first message of group) */}
      {!isOwn && (
        <div className="wa-msg-avatar-col">
          {!isGrouped ? (
            <Avatar name={message.senderName} size="sm" />
          ) : (
            <span className="wa-msg-avatar-spacer" aria-hidden="true" />
          )}
        </div>
      )}

      {/* Bubble + Floating Action Bar */}
      <div
        className={`wa-msg-col ${isOwn ? "wa-msg-col--own" : "wa-msg-col--other"}`}
      >
        {/* Floating Hover/Focus Action Pill */}
        {!selectionMode && (
          <div
            ref={actionPillRef}
            className={`wa-action-pill ${
              showEmojiTray || showFullHoverEmojiPack ? "wa-action-pill--open" : ""
            } ${isOwn ? "wa-action-pill--own" : "wa-action-pill--other"}`}
          >
            {onReact && (
              <button
                type="button"
                onClick={() => {
                  setShowEmojiTray((v) => !v);
                  setShowFullHoverEmojiPack(false);
                }}
                className="wa-action-btn"
                title="React"
                aria-label="React with emoji"
              >
                <SmilePlus className="wa-action-icon" />
              </button>
            )}
            {onReply && (
              <button
                type="button"
                onClick={() => {
                  setShowEmojiTray(false);
                  onReply(message);
                }}
                className="wa-action-btn"
                title="Reply"
                aria-label="Reply to message"
              >
                <CornerUpLeft className="wa-action-icon" />
              </button>
            )}
            {message.body && (
              <button
                type="button"
                onClick={handleCopy}
                className="wa-action-btn"
                title={copied ? "Copied!" : "Copy text"}
                aria-label="Copy message"
              >
                <Copy className="wa-action-icon" />
              </button>
            )}
            {onDelete && allowDelete && (
              <button
                type="button"
                onClick={() => onDelete(message.id)}
                className="wa-action-btn wa-action-btn--danger"
                title="Delete"
                aria-label="Delete message"
              >
                <Trash2 className="wa-action-icon" />
              </button>
            )}
            <button
              type="button"
              onClick={openMenuFromButton}
              className="wa-action-btn"
              title="More options"
              aria-label="More message actions"
            >
              <MoreVertical className="wa-action-icon" />
            </button>

            {/* Quick Emoji Picker Popover */}
            {showEmojiTray && onReact && (
              <div
                className={`wa-emoji-tray ${
                  isOwn ? "wa-emoji-tray--own" : "wa-emoji-tray--other"
                }`}
              >
                {QUICK_REACTION_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      recordRecentEmoji(emoji);
                      onReact(message.id, emoji);
                      setShowEmojiTray(false);
                    }}
                    className="wa-emoji-btn"
                  >
                    {emoji}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setShowEmojiTray(false);
                    setShowFullHoverEmojiPack(true);
                  }}
                  className="wa-emoji-btn wa-emoji-btn--plus"
                  title="All emojis"
                  aria-label="Open full emoji pack"
                >
                  <Plus size={13} />
                </button>
              </div>
            )}

            {showFullHoverEmojiPack && onReact && (
              <div
                className={`wa-hover-emoji-pack ${
                  isOwn ? "wa-emoji-tray--own" : "wa-emoji-tray--other"
                }`}
              >
                <EmojiPackPicker
                  compact
                  title="React with any emoji"
                  onSelect={(emoji) => {
                    onReact(message.id, emoji);
                    setShowFullHoverEmojiPack(false);
                  }}
                  onClose={() => setShowFullHoverEmojiPack(false)}
                />
              </div>
            )}
          </div>
        )}

        {/* Message Bubble */}
        <div
          ref={bubbleRef}
          onContextMenu={handleContextMenu}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={clearLongPress}
          onTouchCancel={clearLongPress}
          className={`wa-bubble ${bubbleCornersClass} ${
            isOwn ? "wa-bubble--own" : "wa-bubble--other"
          } ${isHighlighted ? "wa-bubble--highlighted" : ""} ${
            contextAnchor ? "wa-bubble--menu-open" : ""
          }`}
        >
          {/* Sender Name (only for other participants on first message of group) */}
          {!isOwn && !isGrouped && showSenderName && (
            <div className="wa-bubble-sender">{message.senderName}</div>
          )}

          {/* Quoted Reply Strip */}
          {message.replyTo && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onJumpToMessage?.(message.replyTo!.id);
              }}
              className={`wa-reply-quote ${
                isOwn ? "wa-reply-quote--own" : "wa-reply-quote--other"
              }`}
            >
              <div className="wa-reply-quote-sender">
                {message.replyTo.senderName}
              </div>
              <div className="wa-reply-quote-body">{message.replyTo.body}</div>
            </button>
          )}

          {/* Media / Attachments */}
          {message.mediaAssetIds && message.mediaAssetIds.length > 0 && renderMedia && (
            <div className="wa-bubble-media">
              {message.mediaAssetIds.map((assetId) => (
                <React.Fragment key={assetId}>{renderMedia(assetId)}</React.Fragment>
              ))}
            </div>
          )}

          {/* Extra Content (e.g. Shared Post / Event cards) */}
          {message.extraContent && (
            <div className="wa-bubble-extra">{message.extraContent}</div>
          )}

          {/* Message Body + Inline Timestamp, Star/Pin Badges & Ticks */}
          <div className="wa-bubble-body">
            {renderHighlightedText(message.body, searchQuery)}
            <span className="wa-bubble-meta">
              {isPinned && (
                <Pin
                  size={10}
                  className={isOwn ? "wa-bubble-flag--own" : "wa-bubble-flag--other"}
                  aria-label="Pinned"
                />
              )}
              {isStarred && (
                <Star
                  size={10}
                  fill="currentColor"
                  className={isOwn ? "wa-bubble-flag--own" : "wa-bubble-flag--other"}
                  aria-label="Starred"
                />
              )}
              <span
                className={`wa-bubble-time ${
                  isOwn ? "wa-bubble-time--own" : "wa-bubble-time--other"
                }`}
              >
                {formatMessageTime(message.createdAt)}
              </span>
              {isOwn && (
                <span className="wa-bubble-ticks" aria-label={message.status || "sent"}>
                  {message.status === "read" ? (
                    <CheckCheck className="wa-tick-icon wa-tick-icon--read" />
                  ) : message.status === "delivered" ? (
                    <CheckCheck className="wa-tick-icon wa-tick-icon--sent" />
                  ) : (
                    <Check className="wa-tick-icon wa-tick-icon--sent" />
                  )}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* Reaction Pills */}
        {reactionEntries.length > 0 && (
          <div
            className={`wa-reactions ${
              isOwn ? "wa-reactions--own" : "wa-reactions--other"
            }`}
          >
            {reactionEntries.map(([emoji, userIds]) => {
              const hasReacted = currentUserId
                ? userIds.includes(currentUserId)
                : false;
              return (
                <button
                  key={emoji}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReact?.(message.id, emoji);
                  }}
                  className={`wa-reaction-pill ${
                    hasReacted ? "wa-reaction-pill--active" : ""
                  }`}
                >
                  <span>{emoji}</span>
                  <span>{userIds.length}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right-Click / Long-Press WhatsApp-Style Context Menu */}
      {contextAnchor && (
        <MessageContextMenu
          message={message}
          anchor={contextAnchor}
          currentUserId={currentUserId}
          canDelete={allowDelete}
          isStarred={isStarred}
          isPinned={isPinned}
          onClose={() => setContextAnchor(null)}
          onReact={onReact}
          onInfo={onInfo}
          onReply={onReply}
          onCopy={handleCopy}
          onForward={onForward}
          onPin={onPin}
          onStar={onStar}
          onSelect={onEnterSelectMode}
          onSaveAs={onSaveAs}
          onShare={onShare}
          onOpenWith={onOpenWith}
          onDelete={onDelete}
        />
      )}
    </div>
  );
}
