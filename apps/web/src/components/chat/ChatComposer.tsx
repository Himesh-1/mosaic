"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  Trash2,
  X,
  CornerUpLeft,
} from "lucide-react";
import { useVoiceRecorder, VoiceRecordingResult } from "../../hooks/useVoiceRecorder";
import { EmojiPackPicker } from "./EmojiPackPicker";
import { ChatQuotedMessage } from "./types";

interface ChatComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSend: () => void;
  disabled?: boolean;
  isSending?: boolean;
  placeholder?: string;
  replyingTo?: ChatQuotedMessage | null;
  onCancelReply?: () => void;
  typingNames?: string[];
  attachments?: string[];
  onRemoveAttachment?: (index: number) => void;
  onAttachClick?: () => void;
  onVoiceNoteRecorded?: (result: VoiceRecordingResult) => void;
  extraToolbar?: React.ReactNode;
}

export function ChatComposer({
  value,
  onChange,
  onSend,
  disabled = false,
  isSending = false,
  placeholder = "Type a message...",
  replyingTo,
  onCancelReply,
  typingNames = [],
  attachments = [],
  onRemoveAttachment,
  onAttachClick,
  onVoiceNoteRecorded,
  extraToolbar,
}: ChatComposerProps) {
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const emojiWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!showEmojiPicker) return;
    const handleOutside = (e: PointerEvent) => {
      if (emojiWrapRef.current && !emojiWrapRef.current.contains(e.target as Node)) {
        setShowEmojiPicker(false);
      }
    };
    document.addEventListener("pointerdown", handleOutside);
    return () => document.removeEventListener("pointerdown", handleOutside);
  }, [showEmojiPicker]);

  const insertEmojiAtCursor = (emoji: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${emoji}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const next = value.slice(0, start) + emoji + value.slice(end);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + emoji.length;
      el.setSelectionRange(pos, pos);
    });
  };
  const {
    isRecording,
    recordingTime,
    error: voiceError,
    startRecording,
    stopRecording,
    cancelRecording,
  } = useVoiceRecorder();

  // Auto-grow textarea up to ~120px
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [value]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!disabled && !isSending && (value.trim() || attachments.length > 0)) {
        onSend();
      }
    }
  };

  const handleStopVoice = async () => {
    const res = await stopRecording();
    if (res && onVoiceNoteRecorded) {
      onVoiceNoteRecorded(res);
    }
  };

  const formatDuration = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const typingLabel =
    typingNames.length === 1
      ? `${typingNames[0]} is typing...`
      : typingNames.length === 2
      ? `${typingNames[0]} and ${typingNames[1]} are typing...`
      : typingNames.length > 2
      ? `${typingNames[0]} and ${typingNames.length - 1} others are typing...`
      : null;

  const canSend =
    !disabled && !isSending && (value.trim().length > 0 || attachments.length > 0);

  return (
    <div className="wa-composer">
      {/* Typing Indicator */}
      {typingLabel && (
        <div className="wa-typing-indicator">
          <span className="wa-typing-dots">
            <span className="wa-typing-dot wa-typing-dot--1" />
            <span className="wa-typing-dot wa-typing-dot--2" />
            <span className="wa-typing-dot wa-typing-dot--3" />
          </span>
          <span className="wa-typing-label">{typingLabel}</span>
        </div>
      )}

      {/* Quoted Reply Preview */}
      {replyingTo && (
        <div className="wa-reply-preview">
          <div className="wa-reply-preview-body">
            <div className="wa-reply-preview-header">
              <CornerUpLeft className="wa-reply-preview-icon" />
              <span className="wa-reply-preview-sender">Replying to {replyingTo.senderName}</span>
            </div>
            <p className="wa-reply-preview-text">{replyingTo.body}</p>
          </div>
          {onCancelReply && (
            <button
              type="button"
              onClick={onCancelReply}
              className="wa-reply-preview-close"
              aria-label="Cancel reply"
            >
              <X size={16} />
            </button>
          )}
        </div>
      )}

      {/* Attachment Preview Strip */}
      {attachments.length > 0 && (
        <div className="wa-attachment-strip">
          {attachments.map((att, idx) => (
            <div
              key={`${att}-${idx}`}
              className="wa-attachment-chip"
            >
              <span className="wa-attachment-name">
                {att.startsWith("data:image")
                  ? "Photo ready"
                  : att.startsWith("data:audio")
                  ? "Voice clip"
                  : att}
              </span>
              {onRemoveAttachment && (
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(idx)}
                  className="wa-attachment-remove"
                  aria-label="Remove attachment"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {voiceError && (
        <p className="wa-voice-error">{voiceError}</p>
      )}

      {/* Main Composer Row */}
      {isRecording ? (
        <div className="wa-recording-bar">
          <div className="wa-recording-status">
            <span className="wa-recording-dot" />
            <span className="wa-recording-time">
              Recording {formatDuration(recordingTime)}
            </span>
          </div>
          <div className="wa-recording-actions">
            <button
              type="button"
              onClick={cancelRecording}
              className="wa-recording-discard"
              aria-label="Discard voice note"
              title="Discard"
            >
              <Trash2 size={16} />
            </button>
            <button
              type="button"
              onClick={handleStopVoice}
              className="wa-recording-send"
              aria-label="Send voice note"
            >
              <Square size={14} fill="currentColor" />
              <span>Send</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="wa-composer-row">
          {/* Emoji Picker Button */}
          <div className="wa-composer-emoji-wrap" ref={emojiWrapRef}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setShowEmojiPicker((v) => !v)}
              className={`wa-composer-icon-btn ${showEmojiPicker ? "active" : ""}`}
              aria-label="Insert emoji"
              aria-expanded={showEmojiPicker}
              title="Emoji pack"
            >
              <Smile size={20} />
            </button>
            {showEmojiPicker && (
              <div className="wa-composer-emoji-popover">
                <EmojiPackPicker
                  title="Insert emoji"
                  onSelect={(emoji) => insertEmojiAtCursor(emoji)}
                  onClose={() => setShowEmojiPicker(false)}
                />
              </div>
            )}
          </div>

          {/* Attachment Button */}
          {onAttachClick && (
            <button
              type="button"
              disabled={disabled}
              onClick={onAttachClick}
              className="wa-composer-icon-btn"
              aria-label="Attach file or media"
              title="Attach"
            >
              <Paperclip size={20} />
            </button>
          )}

          {extraToolbar}

          {/* Auto-growing Textarea */}
          <div className="wa-composer-input-wrap">
            <textarea
              ref={textareaRef}
              rows={1}
              value={value}
              onChange={(e) => onChange(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={disabled}
              placeholder={placeholder}
              className="wa-composer-textarea"
            />
          </div>

          {/* Voice Note or Send Button */}
          {!canSend && onVoiceNoteRecorded ? (
            <button
              type="button"
              disabled={disabled}
              onClick={startRecording}
              className="wa-composer-mic-btn"
              aria-label="Record voice note"
              title="Record voice note"
            >
              <Mic size={16} />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canSend}
              onClick={onSend}
              className="wa-composer-send-btn"
              aria-label="Send message"
              title="Send"
            >
              <Send size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
