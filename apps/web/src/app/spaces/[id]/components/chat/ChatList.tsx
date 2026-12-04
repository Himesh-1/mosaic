"use client";

import React from "react";
import { MessageSquare, Pin, BellRing } from "lucide-react";
import { ArtifactResponse } from "@mosaic/contracts";
import { ChatMessage } from "./ChatMessage";

interface ChatListProps {
  messages: ArtifactResponse[];
  pinnedAnnouncement?: ArtifactResponse | null;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  typingUsers: string[];
  onReply: (message: ArtifactResponse) => void;
  onEdit: (messageId: string, newText: string) => Promise<void>;
  onDelete: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  chatBottomRef: React.RefObject<HTMLDivElement>;
}

export function ChatList({
  messages,
  pinnedAnnouncement,
  currentUserId,
  isHost,
  isCompleted,
  typingUsers,
  onReply,
  onEdit,
  onDelete,
  onToggleReaction,
  chatBottomRef,
}: ChatListProps) {
  const handleJumpToMessage = (messageId: string) => {
    const el = document.getElementById(`msg-${messageId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("highlight-flash");
      setTimeout(() => el.classList.remove("highlight-flash"), 1500);
    }
  };

  const isFlash = Boolean(
    pinnedAnnouncement?.content?.title?.includes("[FLASH]") ||
    pinnedAnnouncement?.content?.title?.startsWith("⚡")
  );

  return (
    <div className="chat-messages-scroll-area">
      {/* Pinned Message / Organizer Announcement Ticker */}
      {pinnedAnnouncement && (
        <div
          role="region"
          aria-label="Pinned Notice"
          style={{
            position: "sticky",
            top: 0,
            zIndex: 10,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "8px 14px",
            marginBottom: "8px",
            backgroundColor: isFlash
              ? "rgba(239, 68, 68, 0.12)"
              : "var(--mosaic-color-surface-base)",
            border: isFlash
              ? "1px solid rgba(239, 68, 68, 0.35)"
              : "1px solid var(--mosaic-color-border-subtle)",
            borderRadius: "var(--mosaic-radius-md)",
            backdropFilter: "blur(10px)",
            boxShadow: "0 2px 10px rgba(0, 0, 0, 0.05)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px", overflow: "hidden" }}>
            {isFlash ? (
              <BellRing size={16} color="#ef4444" style={{ flexShrink: 0 }} />
            ) : (
              <Pin size={15} color="var(--mosaic-color-brand-primary)" style={{ flexShrink: 0 }} />
            )}
            <span
              style={{
                fontSize: "0.8125rem",
                fontWeight: 700,
                color: isFlash ? "#dc2626" : "var(--mosaic-color-brand-primary)",
                whiteSpace: "nowrap",
              }}
            >
              {isFlash ? "⚡ STAGE ALERT:" : "PINNED NOTICE:"}
            </span>
            <span
              style={{
                fontSize: "0.8125rem",
                color: "var(--mosaic-color-text-secondary)",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              {pinnedAnnouncement.content?.title.replace("⚡ [FLASH] ", "")} — {pinnedAnnouncement.content?.body}
            </span>
          </div>
        </div>
      )}

      {messages.length === 0 ? (
        <div className="chat-empty-state">
          <MessageSquare size={36} className="opacity-30 mb-2" />
          <p className="font-medium text-sm">No messages yet</p>
          <p className="text-xs text-muted">Say hello or share a moment with the squad.</p>
        </div>
      ) : (
        <div className="chat-messages-list">
          {messages.map((msg, idx) => {
            const prevMsg = idx > 0 ? messages[idx - 1] : null;
            const isSameAuthor = prevMsg && prevMsg.created_by === msg.created_by;
            const timeDiff = prevMsg
              ? Math.abs(new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime())
              : Infinity;
            // Consecutive if same sender sent within 5 minutes
            const isConsecutive = Boolean(isSameAuthor && timeDiff < 5 * 60 * 1000);

            return (
              <ChatMessage
                key={msg.id}
                message={msg}
                isConsecutive={isConsecutive}
                currentUserId={currentUserId}
                isHost={isHost}
                isCompleted={isCompleted}
                onReply={onReply}
                onEdit={onEdit}
                onDelete={onDelete}
                onToggleReaction={onToggleReaction}
                onJumpToMessage={handleJumpToMessage}
              />
            );
          })}
        </div>
      )}

      {/* Ephemeral Typing Indicator */}
      {typingUsers.length > 0 && (
        <div className="chat-typing-indicator" role="status" aria-live="polite">
          <div className="typing-dots">
            <span />
            <span />
            <span />
          </div>
          <span className="typing-text">
            {typingUsers.length === 1
              ? `${typingUsers[0]} is typing...`
              : `${typingUsers.slice(0, 2).join(", ")}${typingUsers.length > 2 ? " and others" : ""} are typing...`}
          </span>
        </div>
      )}

      <div ref={chatBottomRef} />
    </div>
  );
}
