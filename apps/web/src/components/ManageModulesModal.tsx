"use client";

import React, { useState } from "react";
import {
  X,
  Sparkles,
  Lock,
  Check,
  Search,
  Activity,
  MessageSquare,
  Image as ImageIcon,
  Vote,
  Users,
  Calendar,
  HelpCircle,
  Award,
  Receipt,
  Coffee,
  Timer,
  Heart,
  Gift,
  Gamepad2,
  Trophy,
  Radio,
  SlidersHorizontal,
} from "lucide-react";
import { api } from "../lib/api";
import { useToast } from "../context/ToastContext";
import {
  MODULE_REGISTRY,
  CORE_CAPABILITIES,
  TEMPLATE_REGISTRY,
  isCoreCapability,
  ModuleCategory,
} from "../lib/templateRegistry";

interface ManageModulesModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  currentCapabilities: string[];
  template?: string;
  onCapabilitiesUpdated: (newCaps: string[]) => void;
}

const MODULE_ICONS: Record<string, any> = {
  Activity,
  MessageSquare,
  ImageIcon,
  Vote,
  Users,
  CalendarDays: Calendar,
  HelpCircle,
  Award,
  Sparkles,
  Receipt,
  Coffee,
  Timer,
  Heart,
  Gift,
  Gamepad2,
  Trophy,
  Radio,
};

const CATEGORY_LABELS: Record<ModuleCategory, { title: string; color: string }> = {
  core: { title: "Core Foundation", color: "var(--mosaic-color-brand-primary)" },
  stage: { title: "🎪 Stage & Event OS", color: "#0284C7" },
  logistics: { title: "💰 Money & Logistics", color: "#16A34A" },
  celebration: { title: "👑 Wedding & Celebrations", color: "#E11D48" },
  social: { title: "🎮 Social & Entertainment", color: "#9333EA" },
};

export const ManageModulesModal: React.FC<ManageModulesModalProps> = ({
  isOpen,
  onClose,
  spaceId,
  currentCapabilities,
  template = "gathering",
  onCapabilitiesUpdated,
}) => {
  const { showToast } = useToast();
  const [capabilities, setCapabilities] = useState<string[]>(currentCapabilities);
  const [searchQuery, setSearchQuery] = useState("");
  const [updatingModuleId, setUpdatingModuleId] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentTemplateDef = TEMPLATE_REGISTRY[template];
  const addOnCategories: ModuleCategory[] = ["stage", "logistics", "celebration", "social"];
  const addOnModules = Object.values(MODULE_REGISTRY).filter((m) => !m.isCore);

  const filteredModules = addOnModules.filter((m) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q);
  });

  const handleToggle = async (moduleId: string) => {
    if (isCoreCapability(moduleId)) return;

    const isCurrentlyActive = capabilities.includes(moduleId);
    const updatedCaps = isCurrentlyActive
      ? capabilities.filter((id) => id !== moduleId)
      : [...capabilities, moduleId];

    // Optimistic UI update
    setCapabilities(updatedCaps);
    onCapabilitiesUpdated(updatedCaps);
    setUpdatingModuleId(moduleId);

    try {
      await api.updateSpace(spaceId, {
        enabled_capabilities: updatedCaps,
      });
      showToast(
        isCurrentlyActive
          ? `Removed ${MODULE_REGISTRY[moduleId]?.name || "module"} from Space`
          : `Added ${MODULE_REGISTRY[moduleId]?.name || "module"} to Space!`,
        "success"
      );
    } catch (err: any) {
      // Rollback on error
      setCapabilities(capabilities);
      onCapabilitiesUpdated(capabilities);
      showToast(err.message || "Failed to update Space modules", "error");
    } finally {
      setUpdatingModuleId(null);
    }
  };

  const activeCount = capabilities.filter((c) => !isCoreCapability(c)).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-modules-modal-title"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: "rgba(28, 30, 27, 0.55)",
        backdropFilter: "blur(6px)",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: "580px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-lg)",
          boxShadow: "var(--mosaic-shadow-xl)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          overflow: "hidden",
          maxHeight: "90vh",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "16px 20px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <SlidersHorizontal size={20} color="var(--mosaic-color-brand-primary)" />
            <div>
              <h2
                id="manage-modules-modal-title"
                style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0 }}
              >
                Customize Space Components
              </h2>
              <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
                {activeCount} optional add-on{activeCount === 1 ? "" : "s"} active
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            style={{
              padding: "4px",
              borderRadius: "var(--mosaic-radius-sm)",
              color: "var(--mosaic-color-text-secondary)",
              background: "none",
              border: "none",
              cursor: "pointer",
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div style={{ padding: "12px 20px", borderBottom: "1px solid var(--mosaic-color-border-subtle)" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              borderRadius: "var(--mosaic-radius-md)",
              padding: "8px 12px",
              border: "1px solid var(--mosaic-color-border-subtle)",
            }}
          >
            <Search size={16} color="var(--mosaic-color-text-secondary)" />
            <input
              type="text"
              placeholder="Search components (e.g. Q&A, Split Bills, Guestbook, Expo)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: "100%",
                background: "transparent",
                border: "none",
                outline: "none",
                fontSize: "0.875rem",
                color: "var(--mosaic-color-text-primary)",
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                style={{ background: "none", border: "none", cursor: "pointer", color: "var(--mosaic-color-text-secondary)" }}
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {/* Body */}
        <div
          style={{
            padding: "20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "18px",
          }}
        >
          {/* Core Baseline Row */}
          {!searchQuery && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
                <Lock size={13} color="var(--mosaic-color-brand-primary)" />
                <span
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "var(--mosaic-color-brand-primary)",
                  }}
                >
                  Core Baseline Components (Always Active)
                </span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                {CORE_CAPABILITIES.map((capId) => {
                  const mod = MODULE_REGISTRY[capId];
                  return (
                    <span
                      key={capId}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        padding: "3px 8px",
                        borderRadius: "12px",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--mosaic-color-text-primary)",
                      }}
                    >
                      <Check size={12} color="var(--mosaic-color-brand-primary)" />
                      {mod?.name || capId}
                    </span>
                  );
                })}
              </div>
            </div>
          )}

          {/* Categorized Add-ons */}
          {addOnCategories.map((catKey) => {
            const catMeta = CATEGORY_LABELS[catKey];
            const modulesInCat = filteredModules.filter((m) => m.category === catKey);
            if (modulesInCat.length === 0) return null;

            return (
              <div key={catKey}>
                <div
                  style={{
                    fontSize: "0.75rem",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: catMeta.color,
                    marginBottom: "8px",
                  }}
                >
                  {catMeta.title}
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  {modulesInCat.map((mod) => {
                    const isChecked = capabilities.includes(mod.id);
                    const isRecommended = currentTemplateDef?.defaultCapabilities.includes(mod.id);
                    const ModIcon = MODULE_ICONS[mod.iconName] || Sparkles;
                    const isUpdating = updatingModuleId === mod.id;

                    return (
                      <div
                        key={mod.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "10px 14px",
                          borderRadius: "var(--mosaic-radius-md)",
                          backgroundColor: isChecked
                            ? "var(--mosaic-color-surface-base)"
                            : "var(--mosaic-color-surface-subtle)",
                          border: isChecked
                            ? "1px solid var(--mosaic-color-brand-primary)"
                            : "1px solid var(--mosaic-color-border-subtle)",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "flex-start", gap: "10px", flex: 1, minWidth: 0, paddingRight: "12px" }}>
                          <div
                            style={{
                              padding: "6px",
                              borderRadius: "8px",
                              backgroundColor: isChecked ? "var(--mosaic-color-brand-subtle)" : "var(--mosaic-color-surface-base)",
                              color: isChecked ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              marginTop: "2px",
                            }}
                          >
                            <ModIcon size={16} />
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
                              <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
                                {mod.name}
                              </span>
                              {mod.badge && (
                                <span
                                  style={{
                                    fontSize: "0.625rem",
                                    padding: "1px 6px",
                                    borderRadius: "10px",
                                    backgroundColor: "var(--mosaic-color-surface-container)",
                                    color: "var(--mosaic-color-text-secondary)",
                                    fontWeight: 700,
                                  }}
                                >
                                  {mod.badge}
                                </span>
                              )}
                              {isRecommended && (
                                <span
                                  style={{
                                    fontSize: "0.625rem",
                                    padding: "1px 6px",
                                    borderRadius: "10px",
                                    backgroundColor: "var(--mosaic-color-brand-subtle)",
                                    color: "var(--mosaic-color-brand-strong)",
                                    fontWeight: 700,
                                  }}
                                >
                                  Recommended
                                </span>
                              )}
                            </div>
                            <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: "2px 0 0", lineHeight: 1.3 }}>
                              {mod.description}
                            </p>
                          </div>
                        </div>

                        {/* Switch Toggle */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isChecked}
                          disabled={isUpdating}
                          onClick={() => handleToggle(mod.id)}
                          style={{
                            width: "44px",
                            height: "24px",
                            borderRadius: "12px",
                            backgroundColor: isChecked ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-border-strong)",
                            border: "none",
                            cursor: isUpdating ? "wait" : "pointer",
                            position: "relative",
                            transition: "background-color 0.2s ease",
                            padding: "2px",
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              display: "block",
                              width: "20px",
                              height: "20px",
                              borderRadius: "50%",
                              backgroundColor: "#FFFFFF",
                              boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
                              transform: isChecked ? "translateX(20px)" : "translateX(0)",
                              transition: "transform 0.2s ease",
                            }}
                          />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: "12px 20px",
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
          }}
        >
          <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
            Changes apply instantly to the Space navigation.
          </span>
          <button
            type="button"
            onClick={onClose}
            style={{
              padding: "6px 16px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-brand-primary)",
              color: "#FFFFFF",
              border: "none",
              fontSize: "0.8125rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
