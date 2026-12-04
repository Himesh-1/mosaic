"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Plus,
  Image as ImageIcon,
  Zap,
  Vote,
  CheckSquare,
  MessageSquare,
  Share2,
  X,
  Compass,
} from "lucide-react";
import { Button } from "../../../../components/Button";

interface CommunalShareDockProps {
  onOpenUpload: () => void;
  onOpenDirectTransfer: () => void;
  onOpenPollModal: () => void;
  onOpenChecklistModal: () => void;
  onNavigateTab: (tab: string) => void;
  onOpenInvite: () => void;
  isCompleted: boolean;
}

export function CommunalShareDock({
  onOpenUpload,
  onOpenDirectTransfer,
  onOpenPollModal,
  onOpenChecklistModal,
  onNavigateTab,
  onOpenInvite,
  isCompleted,
}: CommunalShareDockProps) {
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  if (isCompleted) return null;

  const handleAction = (callback: () => void) => {
    setIsPaletteOpen(false);
    callback();
  };

  return (
    <div className="communal-share-dock-card">
      <div className="share-dock-main-row">
        <div
          className="share-dock-input-trigger"
          onClick={() => setIsPaletteOpen(!isPaletteOpen)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              setIsPaletteOpen(!isPaletteOpen);
            }
          }}
          role="button"
          tabIndex={0}
          aria-expanded={isPaletteOpen}
          aria-label="Share something with the group"
        >
          <div className="share-dock-avatar-placeholder">
            <Sparkles size={16} />
          </div>
          <span className="share-dock-placeholder-text">
            Share a photo, poll, or file…
          </span>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => setIsPaletteOpen(!isPaletteOpen)}
          className="share-dock-primary-btn"
        >
          <Plus size={16} />
          <span>Share</span>
        </Button>
      </div>

      {/* Quick Action Chips Row */}
      <div className="share-dock-chips-row">
        <button
          type="button"
          className="share-dock-chip"
          onClick={() => onOpenUpload()}
          title="Upload media to space gallery"
        >
          <ImageIcon size={14} className="chip-icon icon-coral" />
          <span>Photo / Video</span>
        </button>

        <button
          type="button"
          className="share-dock-chip"
          onClick={() => onOpenDirectTransfer()}
          title="Instant browser-to-browser WebRTC transfer"
        >
          <Zap size={14} className="chip-icon icon-green" />
          <span>Fast P2P Drop</span>
        </button>

        <button
          type="button"
          className="share-dock-chip"
          onClick={() => onOpenPollModal()}
          title="Create a group vote"
        >
          <Vote size={14} className="chip-icon icon-purple" />
          <span>New Poll</span>
        </button>

        <button
          type="button"
          className="share-dock-chip"
          onClick={() => onOpenChecklistModal()}
          title="Add a group task checklist"
        >
          <CheckSquare size={14} className="chip-icon icon-blue" />
          <span>Task Checklist</span>
        </button>

        <button
          type="button"
          className="share-dock-chip hide-on-mobile"
          onClick={() => onNavigateTab("chat")}
          title="Jump to Chat"
        >
          <MessageSquare size={14} className="chip-icon icon-indigo" />
          <span>Message Squad</span>
        </button>
      </div>

      {/* Expanded Share Palette Popover */}
      {isPaletteOpen && (
        <div className="share-palette-popover" role="dialog" aria-label="Share Palette">
          <div className="share-palette-header">
            <span>What would you like to share?</span>
            <button
              type="button"
              className="share-palette-close"
              onClick={() => setIsPaletteOpen(false)}
              aria-label="Close share menu"
            >
              <X size={14} />
            </button>
          </div>

          <div className="share-palette-grid">
            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(onOpenUpload)}
            >
              <div className="palette-item-icon bg-coral">
                <ImageIcon size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Upload Photo or Video</span>
                <span className="palette-item-desc">Save memories to the shared Space Gallery</span>
              </div>
            </button>

            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(onOpenDirectTransfer)}
            >
              <div className="palette-item-icon bg-green">
                <Zap size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Fast P2P Direct Drop</span>
                <span className="palette-item-desc">Direct WebRTC file transfer with verified integrity</span>
              </div>
            </button>

            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(onOpenPollModal)}
            >
              <div className="palette-item-icon bg-purple">
                <Vote size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Create Group Poll</span>
                <span className="palette-item-desc">Take a quick decision vote with your squad</span>
              </div>
            </button>

            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(onOpenChecklistModal)}
            >
              <div className="palette-item-icon bg-blue">
                <CheckSquare size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Add Shared Checklist</span>
                <span className="palette-item-desc">Track to-dos and responsibilities collaboratively</span>
              </div>
            </button>

            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(() => onNavigateTab("chat"))}
            >
              <div className="palette-item-icon bg-indigo">
                <MessageSquare size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Jump to Chat</span>
                <span className="palette-item-desc">Live messages, replies, and reactions</span>
              </div>
            </button>

            <button
              type="button"
              className="share-palette-item"
              onClick={() => handleAction(onOpenInvite)}
            >
              <div className="palette-item-icon bg-sun">
                <Share2 size={18} />
              </div>
              <div className="palette-item-text">
                <span className="palette-item-title">Invite New Squad Members</span>
                <span className="palette-item-desc">QR code and private share links</span>
              </div>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
