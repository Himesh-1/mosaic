"use client";

import React, { useState, useRef, useEffect } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useTheme, ResolvedTheme } from "../context/ThemeContext";

interface ThemeToggleProps {
  compact?: boolean;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({ compact = false }) => {
  const { theme, resolvedTheme, isSystem, setTheme, availableThemes } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const currentThemeMeta = availableThemes.find((t) => t.id === resolvedTheme);

  const getThemeIcon = (id: ResolvedTheme) => {
    if (id === "paper") return <Sun size={14} aria-hidden="true" />;
    return <Moon size={14} aria-hidden="true" />;
  };

  return (
    <div ref={containerRef} className="theme-toggle-root">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        aria-label={`Appearance: ${isSystem ? "Auto" : currentThemeMeta?.label || theme}. Change theme.`}
        title="Appearance"
        className={`theme-toggle-trigger ${compact ? "is-compact" : ""} ${isOpen ? "is-open" : ""}`}
      >
        <span
          className="theme-toggle-swatch"
          style={{
            backgroundColor: currentThemeMeta?.previewBg || "#f7f6f2",
            borderColor: currentThemeMeta?.previewBorder || "var(--mosaic-color-border-strong)",
          }}
          aria-hidden="true"
        >
          <span
            className="theme-toggle-swatch-dot"
            style={{
              backgroundColor: currentThemeMeta?.previewAccent || "#4f46e5",
            }}
          />
        </span>

        {!compact && (
          <span className="theme-toggle-label">
            {isSystem ? "Auto" : currentThemeMeta?.label}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Appearance options"
          className="theme-toggle-popover"
        >
          <div className="theme-toggle-popover-header">
            <span className="theme-toggle-popover-title">Appearance</span>
            <button
              type="button"
              role="menuitemradio"
              aria-checked={isSystem}
              onClick={() => {
                setTheme("system");
                setIsOpen(false);
              }}
              className={`theme-auto-pill ${isSystem ? "is-selected" : ""}`}
              title="Match your device light or dark mode"
            >
              <Monitor size={12} aria-hidden="true" />
              <span>Auto</span>
            </button>
          </div>

          <div className="theme-toggle-list">
            {availableThemes.map((t) => {
              const isSelected = !isSystem && theme === t.id;
              return (
                <button
                  key={t.id}
                  role="menuitemradio"
                  aria-checked={isSelected}
                  type="button"
                  onClick={() => {
                    setTheme(t.id);
                    setIsOpen(false);
                  }}
                  className={`theme-option-row ${isSelected ? "is-selected" : ""}`}
                >
                  <div className="theme-option-left">
                    <div
                      className="theme-option-swatch"
                      style={{
                        backgroundColor: t.previewBg,
                        borderColor: t.previewBorder,
                      }}
                    >
                      <div
                        className="theme-option-swatch-card"
                        style={{ backgroundColor: t.previewCard }}
                      >
                        <span
                          className="theme-option-swatch-accent"
                          style={{ backgroundColor: t.previewAccent }}
                        />
                      </div>
                    </div>

                    <div className="theme-option-text">
                      <div className="theme-option-name">
                        {getThemeIcon(t.id)}
                        <span>{t.label}</span>
                      </div>
                      <span className="theme-option-desc">{t.description}</span>
                    </div>
                  </div>

                  {isSelected && (
                    <Check
                      size={16}
                      className="theme-option-check"
                      aria-hidden="true"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
