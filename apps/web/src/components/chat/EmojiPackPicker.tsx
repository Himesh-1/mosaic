"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Clock, Search, X } from "lucide-react";
import {
  ALL_EMOJIS,
  EMOJI_CATEGORIES,
  EmojiItem,
  SKIN_TONES,
  SkinToneId,
  applySkinTone,
  getRecentEmojis,
  getSavedSkinTone,
  recordRecentEmoji,
  saveSkinTone,
} from "./emojiData";

interface EmojiPackPickerProps {
  onSelect: (emoji: string) => void;
  onClose?: () => void;
  title?: string;
  compact?: boolean;
}

export function EmojiPackPicker({
  onSelect,
  onClose,
  title = "All Emojis",
  compact = false,
}: EmojiPackPickerProps) {
  const [search, setSearch] = useState("");
  const [activeCategory, setActiveCategory] = useState<string>("smileys");
  const [recentEmojis, setRecentEmojis] = useState<string[]>([]);
  const [skinTone, setSkinTone] = useState<SkinToneId>("default");
  const [showSkinTones, setShowSkinTones] = useState(false);

  useEffect(() => {
    const recents = getRecentEmojis();
    setRecentEmojis(recents);
    if (recents.length > 0) {
      setActiveCategory("recent");
    }
    setSkinTone(getSavedSkinTone());
  }, []);

  useEffect(() => {
    if (!onClose) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [onClose]);

  const currentToneModifier =
    SKIN_TONES.find((t) => t.id === skinTone)?.modifier ?? "";

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const seen = new Set<string>();
    const out: EmojiItem[] = [];
    for (const item of ALL_EMOJIS) {
      if (item.keywords.includes(q) && !seen.has(item.emoji)) {
        seen.add(item.emoji);
        out.push(item);
      }
    }
    return out;
  }, [search]);

  const activeCategoryObj = EMOJI_CATEGORIES.find((c) => c.id === activeCategory);

  const handlePick = (renderedEmoji: string) => {
    const nextRecents = recordRecentEmoji(renderedEmoji);
    setRecentEmojis(nextRecents);
    onSelect(renderedEmoji);
  };

  return (
    <div
      className={`wa-emoji-pack ${compact ? "wa-emoji-pack--compact" : ""}`}
      role="dialog"
      aria-label={title}
      onClick={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* Search + Skin Tone Header */}
      <div className="wa-emoji-pack-header">
        <div className="wa-emoji-pack-search-wrap">
          <Search className="wa-emoji-pack-search-icon" size={14} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search emojis..."
            aria-label="Search emojis"
            className="wa-emoji-pack-search"
            autoFocus
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="wa-emoji-pack-clear"
              aria-label="Clear emoji search"
            >
              <X size={12} />
            </button>
          )}
        </div>

        <div className="wa-emoji-tone-wrap">
          <button
            type="button"
            onClick={() => setShowSkinTones((v) => !v)}
            className="wa-emoji-tone-btn"
            title="Skin tone"
            aria-label="Select skin tone"
          >
            <span
              className="wa-emoji-tone-dot"
              style={{
                backgroundColor:
                  SKIN_TONES.find((t) => t.id === skinTone)?.swatch ?? "#ffcc22",
              }}
            />
          </button>
          {showSkinTones && (
            <div className="wa-emoji-tone-popover" role="listbox" aria-label="Skin tones">
              {SKIN_TONES.map((tone) => (
                <button
                  key={tone.id}
                  type="button"
                  onClick={() => {
                    setSkinTone(tone.id);
                    saveSkinTone(tone.id);
                    setShowSkinTones(false);
                  }}
                  title={tone.label}
                  aria-label={tone.label}
                  className={`wa-emoji-tone-option ${
                    skinTone === tone.id ? "active" : ""
                  }`}
                >
                  <span
                    className="wa-emoji-tone-dot"
                    style={{ backgroundColor: tone.swatch }}
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Category Tabs */}
      {!searchResults && (
        <div className="wa-emoji-pack-tabs" role="tablist" aria-label="Emoji categories">
          {recentEmojis.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={activeCategory === "recent"}
              onClick={() => setActiveCategory("recent")}
              title="Recently Used"
              className={`wa-emoji-pack-tab ${
                activeCategory === "recent" ? "active" : ""
              }`}
            >
              <Clock size={14} />
            </button>
          )}
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={activeCategory === cat.id}
              onClick={() => setActiveCategory(cat.id)}
              title={cat.label}
              className={`wa-emoji-pack-tab ${
                activeCategory === cat.id ? "active" : ""
              }`}
            >
              <span>{cat.icon}</span>
            </button>
          ))}
        </div>
      )}

      {/* Emoji Grid */}
      <div className="wa-emoji-pack-body">
        {searchResults ? (
          <>
            <div className="wa-emoji-pack-cat-label">
              Results ({searchResults.length})
            </div>
            {searchResults.length === 0 ? (
              <div className="wa-emoji-pack-empty">
                No emojis matching &ldquo;{search}&rdquo;
              </div>
            ) : (
              <div className="wa-emoji-pack-grid">
                {searchResults.map((item) => {
                  const char = applySkinTone(item, currentToneModifier);
                  return (
                    <button
                      key={`${item.emoji}-${item.name}`}
                      type="button"
                      onClick={() => handlePick(char)}
                      title={item.name}
                      aria-label={item.name}
                      className="wa-emoji-pack-cell"
                    >
                      {char}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : activeCategory === "recent" ? (
          <>
            <div className="wa-emoji-pack-cat-label">Recently Used</div>
            <div className="wa-emoji-pack-grid">
              {recentEmojis.map((char) => (
                <button
                  key={`recent-${char}`}
                  type="button"
                  onClick={() => handlePick(char)}
                  aria-label={`Emoji ${char}`}
                  className="wa-emoji-pack-cell"
                >
                  {char}
                </button>
              ))}
            </div>
          </>
        ) : (
          activeCategoryObj && (
            <>
              <div className="wa-emoji-pack-cat-label">
                {activeCategoryObj.label}
              </div>
              <div className="wa-emoji-pack-grid">
                {activeCategoryObj.emojis.map((item) => {
                  const char = applySkinTone(item, currentToneModifier);
                  return (
                    <button
                      key={`${activeCategoryObj.id}-${item.emoji}-${item.name}`}
                      type="button"
                      onClick={() => handlePick(char)}
                      title={item.name}
                      aria-label={item.name}
                      className="wa-emoji-pack-cell"
                    >
                      {char}
                    </button>
                  );
                })}
              </div>
            </>
          )
        )}
      </div>
    </div>
  );
}
