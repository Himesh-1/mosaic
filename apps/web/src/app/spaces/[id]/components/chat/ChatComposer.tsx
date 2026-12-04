"use client";

import React, { useState, useRef } from "react";
import {
  Send,
  X,
  AtSign,
  Smile,
  Paperclip,
  Vote,
  Megaphone,
  Image as ImageIcon,
  Terminal,
  Gift,
  Mic,
} from "lucide-react";
import { ArtifactResponse, MemberProfile } from "@mosaic/contracts";
import { Button } from "../../../../../components/Button";
import { useVoiceRecorder } from "../../../../../hooks/useVoiceRecorder";

const QUICK_EMOJIS = ["👍", "❤️", "🔥", "🎉", "🚀", "👏", "😂", "⚡", "💯", "👀"];

interface ChatComposerProps {
  replyingTo: ArtifactResponse | null;
  onCancelReply: () => void;
  onSendMessage: (text: string, replyToId?: string, mentions?: string[]) => Promise<void>;
  members: MemberProfile[];
  onStartTyping: () => void;
  onStopTyping: () => void;
  isSending: boolean;
  disabled: boolean;
  onOpenUpload?: () => void;
  onOpenPollModal?: () => void;
  onOpenAnnouncement?: () => void;
  onOpenSecretSanta?: () => void;
}

export function ChatComposer({
  replyingTo,
  onCancelReply,
  onSendMessage,
  members,
  onStartTyping,
  onStopTyping,
  isSending,
  disabled,
  onOpenUpload,
  onOpenPollModal,
  onOpenAnnouncement,
  onOpenSecretSanta,
}: ChatComposerProps) {
  const [text, setText] = useState("");
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState<number>(-1);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const typingTimerRef = useRef<NodeJS.Timeout | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { isRecording, recordingTime, startRecording, stopRecording, cancelRecording } =
    useVoiceRecorder();

  const handleSendVoice = async () => {
    const res = await stopRecording();
    if (!res || !res.dataUrl) return;
    const voiceMsg = `🎙️ [Voice Note ${res.durationSeconds}s](${res.dataUrl})`;
    await onSendMessage(voiceMsg, replyingTo?.id);
  };

  const resizeComposer = () => {
    const composer = inputRef.current;
    if (!composer) return;
    composer.style.height = "auto";
    composer.style.height = `${Math.min(composer.scrollHeight, 128)}px`;
  };

  // Detect slash command mode
  const isSlashCommand = text.startsWith("/") && !text.includes(" ");
  const slashQuery = isSlashCommand ? text.slice(1).toLowerCase() : "";

  const slashCommands = [
    {
      cmd: "/poll",
      title: "Create Audience Poll",
      desc: "Launch a live vote or group decision",
      icon: Vote,
      action: () => {
        setText("");
        if (onOpenPollModal) onOpenPollModal();
      },
    },
    {
      cmd: "/santa",
      title: "Secret Santa & Mystery Pairing",
      desc: "Launch a gift exchange or secret drawing",
      icon: Gift,
      action: () => {
        setText("");
        if (onOpenSecretSanta) onOpenSecretSanta();
      },
    },
    {
      cmd: "/alert",
      title: "Broadcast Flash Announcement",
      desc: "Send audible chime + stage takeover",
      icon: Megaphone,
      action: () => {
        setText("");
        if (onOpenAnnouncement) onOpenAnnouncement();
      },
    },
    {
      cmd: "/photo",
      title: "Share Media to Gallery",
      desc: "Upload original photos or files",
      icon: ImageIcon,
      action: () => {
        setText("");
        if (onOpenUpload) onOpenUpload();
      },
    },
  ].filter((c) => c.cmd.includes(slashQuery));

  // Handle typing debounce
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setText(val);
    resizeComposer();

    // Typing heartbeat emit
    onStartTyping();
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      onStopTyping();
    }, 2500);

    // Check for @mention trigger
    const cursorPos = e.target.selectionStart || val.length;
    const textBeforeCursor = val.slice(0, cursorPos);
    const match = textBeforeCursor.match(/@([a-zA-Z0-9_]*)$/);
    if (match) {
      setMentionQuery(match[1].toLowerCase());
      setMentionIndex(match.index || 0);
    } else {
      setMentionQuery(null);
    }
  };

  const handleSelectMention = (member: MemberProfile) => {
    if (mentionIndex >= 0) {
      const before = text.slice(0, mentionIndex);
      const after = text.slice(mentionIndex + (mentionQuery?.length || 0) + 1);
      const newText = `${before}@${member.display_name} ${after}`;
      setText(newText);
      requestAnimationFrame(resizeComposer);
      setMentionQuery(null);
      inputRef.current?.focus();
    }
  };

  const handleInsertEmoji = (emoji: string) => {
    setText((prev) => prev + emoji);
    requestAnimationFrame(resizeComposer);
    setShowEmojiPicker(false);
    inputRef.current?.focus();
  };

  const filteredMembers =
    mentionQuery !== null
      ? members.filter((m) => m.display_name.toLowerCase().includes(mentionQuery))
      : [];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      if (e.nativeEvent.isComposing) return;
      e.preventDefault();
      handleSend();
    }
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!text.trim() || isSending || disabled) return;

    // Check if user submitted a slash command
    if (text.trim() === "/poll" && onOpenPollModal) {
      setText("");
      if (inputRef.current) inputRef.current.style.height = "";
      onOpenPollModal();
      return;
    }
    if (text.trim() === "/alert" && onOpenAnnouncement) {
      setText("");
      if (inputRef.current) inputRef.current.style.height = "";
      onOpenAnnouncement();
      return;
    }
    if (text.trim() === "/photo" && onOpenUpload) {
      setText("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      onOpenUpload();
      return;
    }
    if (text.trim() === "/santa" && onOpenSecretSanta) {
      setText("");
      if (inputRef.current) inputRef.current.style.height = "auto";
      onOpenSecretSanta();
      return;
    }

    // Detect mentioned member user IDs
    const mentions: string[] = [];
    members.forEach((m) => {
      if (text.includes(`@${m.display_name}`)) {
        mentions.push(m.user_id);
      }
    });

    try {
      const textToSend = text.trim();
      setText("");
      if (inputRef.current) inputRef.current.style.height = "";
      setMentionQuery(null);
      setShowEmojiPicker(false);
      onStopTyping();
      await onSendMessage(textToSend, replyingTo?.id, mentions.length > 0 ? mentions : undefined);
    } catch {
      // Error handled by parent
    }
  };

  return (
    <div className="chat-composer-container">
      {/* Reply Banner */}
      {replyingTo && (
        <div className="composer-reply-banner">
          <div className="reply-banner-info">
            <span className="replying-label">Replying to {replyingTo.creator?.display_name}:</span>
            <span className="replying-snippet">{replyingTo.content?.text?.slice(0, 60)}</span>
          </div>
          <button
            type="button"
            className="icon-close-btn"
            onClick={onCancelReply}
            aria-label="Cancel reply"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Slash Command Palette Autocomplete (Discord/Slack style) */}
      {isSlashCommand && slashCommands.length > 0 && (
        <div className="mention-autocomplete-dropdown" style={{ width: "320px" }}>
          <div className="mention-dropdown-header">
            <Terminal size={12} />
            <span>Slash Commands</span>
          </div>
          {slashCommands.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.cmd}
                type="button"
                className="mention-dropdown-item"
                onClick={item.action}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Icon size={16} color="var(--mosaic-color-brand-primary)" />
                  <div>
                    <span className="mention-item-name">{item.cmd}</span>
                    <span style={{ display: "block", fontSize: "0.6875rem", color: "var(--mosaic-color-text-secondary)" }}>
                      {item.desc}
                    </span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Mention Autocomplete Dropdown */}
      {mentionQuery !== null && filteredMembers.length > 0 && (
        <div className="mention-autocomplete-dropdown">
          <div className="mention-dropdown-header">
            <AtSign size={12} />
            <span>Mention Member</span>
          </div>
          {filteredMembers.slice(0, 5).map((m) => (
            <button
              key={m.user_id}
              type="button"
              className="mention-dropdown-item"
              onClick={() => handleSelectMention(m)}
            >
              <span className="mention-item-name">{m.display_name}</span>
              <span className="mention-item-role">({m.role})</span>
            </button>
          ))}
        </div>
      )}

      {/* Quick Emoji Picker Strip Popover */}
      {showEmojiPicker && (
        <div
          className="chat-emoji-picker"
          style={{
            position: "absolute",
            bottom: "calc(100% + 6px)",
            left: "14px",
            backgroundColor: "var(--mosaic-color-surface-base)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            borderRadius: "var(--mosaic-radius-md)",
            boxShadow: "var(--mosaic-shadow-lg)",
            padding: "6px 8px",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            zIndex: 30,
            animation: "fadeIn 0.15s ease",
          }}
        >
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => handleInsertEmoji(emoji)}
              aria-label={`Insert ${emoji} emoji`}
              style={{
                fontSize: "1.25rem",
                background: "transparent",
                border: "none",
                cursor: "pointer",
                padding: "4px",
                borderRadius: "4px",
                lineHeight: 1,
                transition: "transform 0.1s ease",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.transform = "scale(1.2)")}
              onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Input Row */}
      <form onSubmit={handleSend} className="chat-composer-form">
        {/* Direct Attachment Button */}
        {onOpenUpload && (
          <button
            type="button"
            onClick={onOpenUpload}
            disabled={disabled || isSending}
            title="Attach photo or media"
            aria-label="Attach photo or media"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--mosaic-color-text-secondary)",
              cursor: "pointer",
              padding: "6px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: "50%",
            }}
          >
            <Paperclip size={18} />
          </button>
        )}

        {/* Quick Emoji Picker Button */}
        <button
          type="button"
          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
          disabled={disabled || isSending}
          title="Add Emoji"
          aria-label="Add emoji"
          aria-expanded={showEmojiPicker}
          style={{
            background: "transparent",
            border: "none",
            color: showEmojiPicker ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
            cursor: "pointer",
            padding: "6px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "50%",
          }}
        >
          <Smile size={18} />
        </button>

        {isRecording ? (
          <div
            style={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "4px 8px",
              backgroundColor: "rgba(239, 68, 68, 0.08)",
              borderRadius: "8px",
              border: "1px solid rgba(239, 68, 68, 0.25)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <span
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  backgroundColor: "#ef4444",
                  animation: "pulse 1s infinite",
                  display: "inline-block",
                }}
              />
              <span style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#ef4444" }}>
                Recording Voice Note ({recordingTime}s)
              </span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <button
                type="button"
                onClick={cancelRecording}
                title="Discard recording"
                aria-label="Discard recording"
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--mosaic-color-text-secondary)",
                  cursor: "pointer",
                  padding: "4px",
                }}
              >
                <X size={16} />
              </button>
              <button
                type="button"
                onClick={handleSendVoice}
                title="Send voice note"
                aria-label="Send voice note"
                style={{
                  width: "30px",
                  height: "30px",
                  borderRadius: "50%",
                  backgroundColor: "var(--mosaic-color-brand-primary, #4f46e5)",
                  color: "#ffffff",
                  border: "none",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
              >
                <Send size={14} />
              </button>
            </div>
          </div>
        ) : (
          <>
            <textarea
              ref={inputRef}
              rows={1}
              className="chat-composer-input"
              aria-label="Write a message"
              aria-describedby="chat-composer-hint"
              title="Use / for commands or @ to mention a member."
              placeholder={
                disabled
                  ? "Space is completed (read-only)"
                  : "Write a message"
              }
              value={text}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              disabled={disabled || isSending}
            />

            <span id="chat-composer-hint" className="chat-composer-hint">
              Use / for commands or @ to mention a member.
            </span>

            {text.trim() ? (
              <Button
                variant="primary"
                size="md"
                type="submit"
                disabled={disabled || isSending}
                title="Send message"
                aria-label={isSending ? "Sending message" : "Send message"}
              >
                <Send size={16} />
              </Button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                disabled={disabled || isSending}
                title="Record voice note"
                aria-label="Record voice note"
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  backgroundColor: "var(--mosaic-color-surface-container, #ede6d8)",
                  color: "var(--mosaic-color-brand-primary, #4f46e5)",
                  border: "1px solid var(--mosaic-color-border-subtle, #e6ded1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  flexShrink: 0,
                  transition: "all 0.15s ease",
                }}
              >
                <Mic size={18} />
              </button>
            )}
          </>
        )}
      </form>
    </div>
  );
}
