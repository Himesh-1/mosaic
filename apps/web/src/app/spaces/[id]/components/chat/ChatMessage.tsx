"use client";

import React, { useEffect, useState } from "react";
import {
  Smile,
  Reply,
  Edit2,
  Trash2,
  Check,
  CheckCheck,
  X,
  Clock,
  ExternalLink,
} from "lucide-react";
import { ArtifactResponse } from "@mosaic/contracts";
import { Avatar } from "../../../../../components/Avatar";
import { VoiceNotePlayer } from "../../../../../components/audio/VoiceNotePlayer";

const AVAILABLE_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🎉", "🔥", "🚀"];

interface ChatMessageProps {
  message: ArtifactResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  isConsecutive?: boolean;
  onReply: (message: ArtifactResponse) => void;
  onEdit: (messageId: string, newText: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onJumpToMessage?: (messageId: string) => void;
}

export function ChatMessage({
  message,
  currentUserId,
  isHost,
  isCompleted,
  isConsecutive = false,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
  onJumpToMessage,
}: ChatMessageProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(message.content?.text || "");
  const [showPicker, setShowPicker] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [formattedTime, setFormattedTime] = useState("");

  useEffect(() => {
    setFormattedTime(
      new Date(message.created_at).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      }),
    );
  }, [message.created_at]);

  const isAuthor = currentUserId === message.created_by;
  const isDeleted = Boolean(message.content?.is_deleted);
  const isEdited = Boolean(message.content?.is_edited);
  const isOptimistic = Boolean(message.content?.is_optimistic);
  const replyTo = message.content?.reply_to;
  const reactions: Record<string, string[]> = message.content?.reactions || {};

  const handleSaveEdit = async () => {
    if (!editText.trim()) return;
    try {
      setIsSavingEdit(true);
      await onEdit(message.id, editText.trim());
      setIsEditing(false);
    } catch {
      // Error handled by parent
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Rich text renderer: code blocks, inline code, @mentions, voice notes, and links
  const renderMessageContent = (text: string) => {
    if (!text) return null;

    // Check for voice note format: 🎙️ [Voice Note 12s](data:audio/...)
    const voiceMatch = text.match(/^🎙️ \[Voice Note (\d+s)\]\((.+)\)$/);
    if (voiceMatch) {
      return (
        <VoiceNotePlayer
          src={voiceMatch[2]}
          durationLabel={voiceMatch[1]}
          isAuthor={isAuthor}
        />
      );
    }

    // Check for multi-line code blocks ```code```
    if (text.startsWith("```") && text.endsWith("```")) {
      const code = text.slice(3, -3).trim();
      return (
        <pre
          style={{
            margin: "4px 0",
            padding: "10px 12px",
            borderRadius: "8px",
            backgroundColor: isAuthor ? "rgba(0, 0, 0, 0.25)" : "rgba(15, 23, 42, 0.08)",
            fontFamily: "var(--mosaic-font-mono, monospace)",
            fontSize: "0.8125rem",
            overflowX: "auto",
            lineHeight: 1.4,
          }}
        >
          <code>{code}</code>
        </pre>
      );
    }

    // Split by URLs, @mentions, and inline code `code`
    const parts = text.split(/((?:https?:\/\/[^\s]+)|(?:@[a-zA-Z0-9_-]+)|(?:`[^`]+`))/g);
    return parts.map((part, index) => {
      if (part.startsWith("@")) {
        return (
          <span key={index} className="chat-mention-tag">
            {part}
          </span>
        );
      }
      if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
        return (
          <code
            key={index}
            style={{
              padding: "2px 5px",
              borderRadius: "4px",
              backgroundColor: isAuthor ? "rgba(0,0,0,0.2)" : "rgba(0,0,0,0.06)",
              fontFamily: "var(--mosaic-font-mono, monospace)",
              fontSize: "0.8125rem",
            }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.match(/^https?:\/\//i)) {
        return (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            style={{
              color: isAuthor ? "#ffffff" : "var(--mosaic-color-brand-primary)",
              textDecoration: "underline",
              wordBreak: "break-all",
            }}
          >
            {part}
          </a>
        );
      }
      return part;
    });
  };

  return (
    <div
      id={`msg-${message.id}`}
      className={`chat-message-row ${isAuthor ? "is-mine" : "is-theirs"} ${
        isConsecutive ? "is-consecutive" : ""
      }`}
      style={{
        marginTop: isConsecutive ? "2px" : "10px",
      }}
    >
      {/* Avatar column: shown only on first message of a consecutive burst */}
      {!isConsecutive ? (
        <Avatar name={message.creator.display_name} size="sm" />
      ) : (
        <div style={{ width: 32, flexShrink: 0 }} />
      )}

      <div className="chat-bubble-container">
        {/* Author Header (omitted if consecutive) */}
        {!isConsecutive && (
          <div className="chat-bubble-header">
            <span className="chat-author-name">{message.creator.display_name}</span>
            <time
              className="chat-timestamp"
              dateTime={message.created_at}
              aria-label={`Sent at ${formattedTime || "local time"}`}
            >
              {formattedTime}
            </time>
          </div>
        )}

        {/* Reply Quote Banner */}
        {replyTo && (
          <button
            type="button"
            className="chat-reply-quote"
            onClick={() => onJumpToMessage && onJumpToMessage(replyTo.id)}
            title="Jump to original message"
            aria-label={`Jump to original message from ${replyTo.author_name}: ${replyTo.text}`}
          >
            <span className="reply-quote-author">{replyTo.author_name}: </span>
            <span className="reply-quote-text">{replyTo.text}</span>
          </button>
        )}

        {/* Message Content or Inline Edit Input */}
        {isEditing ? (
          <div className="chat-edit-container">
            <input
              type="text"
              className="chat-edit-input"
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSaveEdit();
                if (e.key === "Escape") setIsEditing(false);
              }}
            />
            <div className="chat-edit-actions">
              <button
                type="button"
                className="icon-action-btn success"
                onClick={handleSaveEdit}
                disabled={isSavingEdit}
                title="Save"
                aria-label="Save message edit"
              >
                <Check size={14} />
              </button>
              <button
                type="button"
                className="icon-action-btn"
                onClick={() => setIsEditing(false)}
                title="Cancel"
                aria-label="Cancel message edit"
              >
                <X size={14} />
              </button>
            </div>
          </div>
        ) : (
          <div className={`chat-bubble-body ${isDeleted ? "deleted-text" : ""}`}>
            {isDeleted ? (
              <em>This message was deleted</em>
            ) : (
              <>
                {renderMessageContent(message.content?.text || "")}
                {isEdited && <span className="chat-edited-badge">(edited)</span>}
              </>
            )}
          </div>
        )}

        {/* Message Status Footer: Timestamp + Delivery Ticks */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            gap: "4px",
            marginTop: "3px",
            fontSize: "0.6875rem",
            color: isAuthor ? "rgba(255, 255, 255, 0.7)" : "var(--mosaic-color-text-muted)",
          }}
        >
          {isConsecutive && (
            <time
              dateTime={message.created_at}
              aria-label={`Sent at ${formattedTime || "local time"}`}
            >
              {formattedTime}
            </time>
          )}

          {/* Delivery Checkmarks for author */}
          {isAuthor && (
            <span
              title={isOptimistic ? "Queued in outbox" : "Delivered & Confirmed"}
              aria-label={isOptimistic ? "Queued in outbox" : "Delivered and confirmed"}
            >
              {isOptimistic ? (
                <Clock size={11} style={{ opacity: 0.8 }} />
              ) : (
                <CheckCheck size={13} style={{ opacity: 0.9 }} />
              )}
            </span>
          )}
        </div>

        {/* Reactions Bar */}
        {!isDeleted && Object.keys(reactions).length > 0 && (
          <div className="chat-reactions-row">
            {Object.entries(reactions).map(([emoji, userIds]) => {
              if (!userIds || userIds.length === 0) return null;
              const hasReacted = currentUserId ? userIds.includes(currentUserId) : false;
              return (
                <button
                  key={emoji}
                  type="button"
                  className={`reaction-pill ${hasReacted ? "active" : ""}`}
                  onClick={() => !isCompleted && onToggleReaction(message.id, emoji)}
                  title={`${userIds.length} reaction${userIds.length > 1 ? "s" : ""}`}
                  aria-label={`${emoji} reaction, ${userIds.length} ${userIds.length === 1 ? "person" : "people"}`}
                  aria-pressed={hasReacted}
                  disabled={isCompleted}
                >
                  <span className="reaction-emoji">{emoji}</span>
                  <span className="reaction-count">{userIds.length}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Message Actions Menu (hover or mobile) */}
        {!isCompleted && !isDeleted && !isEditing && (
          <div className="chat-actions-menu">
            {/* Reaction picker trigger */}
            <div className="reaction-picker-wrapper">
              <button
                type="button"
                className="chat-action-btn"
                onClick={() => setShowPicker(!showPicker)}
                title="Add reaction"
                aria-label="Add reaction"
                aria-expanded={showPicker}
              >
                <Smile size={14} />
              </button>
              {showPicker && (
                <div className="reaction-picker-popover">
                  {AVAILABLE_REACTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      aria-label={`React with ${emoji}`}
                      className="picker-emoji-btn"
                      onClick={() => {
                        onToggleReaction(message.id, emoji);
                        setShowPicker(false);
                      }}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Reply action */}
            <button
              type="button"
              className="chat-action-btn"
              onClick={() => onReply(message)}
              title="Reply"
              aria-label="Reply to message"
            >
              <Reply size={14} />
            </button>

            {/* Edit action for Author */}
            {isAuthor && (
              <button
                type="button"
                className="chat-action-btn"
                onClick={() => {
                  setEditText(message.content?.text || "");
                  setIsEditing(true);
                }}
                title="Edit message"
                aria-label="Edit message"
              >
                <Edit2 size={14} />
              </button>
            )}

            {/* Delete action for Author or Host */}
            {(isAuthor || isHost) && (
              <button
                type="button"
                className="chat-action-btn danger"
                onClick={() => onDelete(message.id)}
                title="Delete message"
                aria-label="Delete message"
              >
                <Trash2 size={14} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
