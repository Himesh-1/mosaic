"use client";

import React, { useState } from "react";
import {
  Check,
  CheckCheck,
  Copy,
  CornerUpLeft,
  SmilePlus,
  Trash2,
} from "lucide-react";
import { Avatar } from "../Avatar";
import { ChatMessageItem, QUICK_EMOJIS, formatMessageTime } from "./types";

interface ChatBubbleProps {
  message: ChatMessageItem;
  isOwn: boolean;
  isGrouped: boolean;
  isHighlighted?: boolean;
  searchQuery?: string;
  currentUserId?: string;
  showSenderName?: boolean;
  onReply?: (message: ChatMessageItem) => void;
  onReact?: (messageId: string, emoji: string) => void;
  onDelete?: (messageId: string) => void;
  onJumpToMessage?: (messageId: string) => void;
  renderMedia?: (assetId: string) => React.ReactNode;
}

export function DateSeparatorPill({ label }: { label: string }) {
  return (
    <div className="wa-date-separator">
      <span className="wa-date-pill">
        {label}
      </span>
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
  onReply,
  onReact,
  onDelete,
  onJumpToMessage,
  renderMedia,
}: ChatBubbleProps) {
  const [showEmojiTray, setShowEmojiTray] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!message.body) return;
    try {
      await navigator.clipboard.writeText(message.body);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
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
      className={`wa-msg-row ${isGrouped ? "wa-msg-row--grouped" : ""} ${
        isOwn ? "wa-msg-row--own" : "wa-msg-row--other"
      }`}
    >
      {/* Left Avatar for other participants (only on first message of group) */}
      {!isOwn && (
        <div className="wa-msg-avatar-col">
          {!isGrouped ? (
            <Avatar
              name={message.senderName}
              size="sm"
            />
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
        <div
          className={`wa-action-pill ${
            showEmojiTray ? "wa-action-pill--open" : ""
          } ${isOwn ? "wa-action-pill--own" : "wa-action-pill--other"}`}
        >
          {onReact && (
            <button
              type="button"
              onClick={() => setShowEmojiTray((v) => !v)}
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
          {onDelete && isOwn && (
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

          {/* Quick Emoji Picker Popover */}
          {showEmojiTray && onReact && (
            <div
              className={`wa-emoji-tray ${
                isOwn ? "wa-emoji-tray--own" : "wa-emoji-tray--other"
              }`}
            >
              {QUICK_EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onReact(message.id, emoji);
                    setShowEmojiTray(false);
                  }}
                  className="wa-emoji-btn"
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Message Bubble */}
        <div
          className={`wa-bubble ${bubbleCornersClass} ${
            isOwn ? "wa-bubble--own" : "wa-bubble--other"
          } ${isHighlighted ? "wa-bubble--highlighted" : ""}`}
        >
          {/* Sender Name (only for other participants on first message of group) */}
          {!isOwn && !isGrouped && showSenderName && (
            <div className="wa-bubble-sender">
              {message.senderName}
            </div>
          )}

          {/* Quoted Reply Strip */}
          {message.replyTo && (
            <button
              type="button"
              onClick={() => onJumpToMessage?.(message.replyTo!.id)}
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
          {message.extraContent && <div className="wa-bubble-extra">{message.extraContent}</div>}

          {/* Message Body + Inline Timestamp & Ticks */}
          <div className="wa-bubble-body">
            {renderHighlightedText(message.body, searchQuery)}
            {/* Inline spacer so timestamp sits cleanly at bottom-right */}
            <span className="wa-bubble-meta">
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
                  onClick={() => onReact?.(message.id, emoji)}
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
    </div>
  );
}
