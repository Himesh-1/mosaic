"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  Sparkles,
  Compass,
  Calendar,
  Users,
  Briefcase,
  Plus,
  CheckSquare,
  Vote,
  Megaphone,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Code,
  Mic,
  Activity,
  MessageSquare,
  Image as ImageIcon,
  Award,
  HelpCircle,
  Receipt,
  Coffee,
  Timer,
  Gift,
  Gamepad2,
  Trophy,
  Radio,
  SlidersHorizontal,
  Lock,
} from "lucide-react";
import { api } from "../lib/api";
import { Button } from "./Button";
import { MosaicLogo } from "./MosaicLogo";
import {
  TEMPLATE_REGISTRY,
  MODULE_REGISTRY,
  CORE_CAPABILITIES,
  getDefaultCapabilitiesForTemplate,
  isCoreCapability,
  ModuleCategory,
} from "../lib/templateRegistry";

interface CreateSpaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTemplate?: string;
}

// Icon mapper for dynamic module rendering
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

const TEMPLATE_ICONS: Record<string, any> = {
  wedding: Heart,
  hackathon: Code,
  conference: Mic,
  trip: Compass,
  team: Users,
  gathering: Sparkles,
  custom: Plus,
};

const CATEGORY_LABELS: Record<ModuleCategory, { title: string; color: string }> = {
  core: { title: "Core Baseline", color: "var(--mosaic-color-brand-primary)" },
  stage: { title: "🎪 Stage & Event OS", color: "#0284C7" },
  logistics: { title: "💰 Money & Logistics", color: "#16A34A" },
  celebration: { title: "👑 Wedding & Celebrations", color: "#E11D48" },
  social: { title: "🎮 Social & Entertainment", color: "#9333EA" },
};

export const CreateSpaceModal: React.FC<CreateSpaceModalProps> = ({
  isOpen,
  onClose,
  initialTemplate,
}) => {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [template, setTemplate] = useState("trip");
  const [description, setDescription] = useState("");
  const [coverColor, setCoverColor] = useState("#246A5A");
  const [customSlug, setCustomSlug] = useState("");
  const [entryPin, setEntryPin] = useState("");
  const [eventType, setEventType] = useState("gathering");
  const [showEventSettings, setShowEventSettings] = useState(false);
  const [includeStarterPack, setIncludeStarterPack] = useState(true);
  const [showStarterPreview, setShowStarterPreview] = useState(false);
  const [showModuleSelector, setShowModuleSelector] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Salesforce-style Component Selection Box State
  const [selectedCapabilities, setSelectedCapabilities] = useState<string[]>(() =>
    getDefaultCapabilitiesForTemplate("trip")
  );

  useEffect(() => {
    if (!isOpen) return;
    if (initialTemplate && TEMPLATE_REGISTRY[initialTemplate]) {
      const tmplDef = TEMPLATE_REGISTRY[initialTemplate];
      setTemplate(initialTemplate);
      setCoverColor(tmplDef.color);
      setSelectedCapabilities(getDefaultCapabilitiesForTemplate(initialTemplate));
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, initialTemplate, onClose]);

  if (!isOpen) return null;

  const currentTemplateDef = TEMPLATE_REGISTRY[template] || TEMPLATE_REGISTRY["trip"];
  const currentStarter = currentTemplateDef.starterPack;

  const handleTemplateChange = (tmplId: string) => {
    setTemplate(tmplId);
    const tmplDef = TEMPLATE_REGISTRY[tmplId] || TEMPLATE_REGISTRY["trip"];
    setCoverColor(tmplDef.color);
    // Pre-select recommended capabilities for this template
    setSelectedCapabilities(getDefaultCapabilitiesForTemplate(tmplId));
  };

  const handleToggleCapability = (capId: string) => {
    if (isCoreCapability(capId)) return; // Core capabilities cannot be toggled off
    setSelectedCapabilities((prev) =>
      prev.includes(capId) ? prev.filter((id) => id !== capId) : [...prev, capId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;

    setError(null);
    setIsSubmitting(true);

    try {
      const resolvedSpaceType =
        template === "team"
          ? "team"
          : template === "wedding" || template === "hackathon" || template === "conference"
          ? "event"
          : "personal";

      const resolvedEventType =
        template === "wedding"
          ? "wedding"
          : template === "hackathon"
          ? "hackathon"
          : template === "conference"
          ? "conference"
          : eventType || undefined;

      const space = await api.createSpace({
        title: title.trim(),
        template,
        space_type: resolvedSpaceType,
        description: description.trim() || undefined,
        cover_color: coverColor,
        custom_slug: customSlug.trim().toLowerCase() || undefined,
        entry_pin: entryPin.trim().toUpperCase() || undefined,
        event_type: resolvedEventType,
        enabled_capabilities: selectedCapabilities,
      });

      // If wedding template, automatically seed standard Indian wedding presets
      if (template === "wedding") {
        try {
          await api.seedWeddingPresets(space.id);
        } catch {
          // non-blocking
        }
      }

      // Instantiate starter content if enabled and present
      if (includeStarterPack && currentStarter) {
        try {
          if (currentStarter.checklist) {
            await api.createChecklist(space.id, {
              title: currentStarter.checklist.title,
              items: currentStarter.checklist.items,
              client_mutation_id: `starter-chk-${space.id}`,
            });
          }
          if (currentStarter.poll) {
            await api.createPoll(space.id, {
              question: currentStarter.poll.question,
              options: currentStarter.poll.options,
              allow_multiple: false,
              client_mutation_id: `starter-poll-${space.id}`,
            });
          }
          if (currentStarter.announcement) {
            await api.createAnnouncement(space.id, {
              title: currentStarter.announcement.title,
              body: currentStarter.announcement.body,
              client_mutation_id: `starter-ann-${space.id}`,
            });
          }
        } catch {
          // Non-blocking
        }
      }

      onClose();
      router.push(`/spaces/${space.id}?justCreated=true`);
    } catch (err: any) {
      setError(err.message || "Failed to create Space. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  // Group optional add-ons by category
  const addOnCategories: ModuleCategory[] = ["stage", "logistics", "celebration", "social"];
  const addOnModules = Object.values(MODULE_REGISTRY).filter((m) => !m.isCore);
  const activeAddOnsCount = selectedCapabilities.filter((c) => !isCoreCapability(c)).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-space-modal-title"
      className="modal-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: "var(--mosaic-z-modal)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "var(--mosaic-space-4)",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-container"
        style={{
          width: "100%",
          maxWidth: "560px",
          backgroundColor: "var(--mosaic-color-surface-base)",
          borderRadius: "var(--mosaic-radius-xl)",
          boxShadow: "var(--mosaic-shadow-xl)",
          border: "1px solid var(--mosaic-color-border-subtle)",
          overflow: "hidden",
          maxHeight: "92vh",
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
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <MosaicLogo size={26} />
            <h2
              id="create-space-modal-title"
              style={{ fontSize: "1.125rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}
            >
              Create a Space
            </h2>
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

        {/* Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          style={{
            padding: "20px",
            overflowY: "auto",
            display: "flex",
            flexDirection: "column",
            gap: "18px",
          }}
        >
          {error && (
            <div
              role="alert"
              style={{
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-sm)",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.875rem",
                fontWeight: 500,
              }}
            >
              {error}
            </div>
          )}

          {/* Space Name */}
          <div>
            <label
              htmlFor="space-title"
              style={{
                display: "block",
                fontSize: "0.875rem",
                fontWeight: 600,
                marginBottom: "6px",
                color: "var(--mosaic-color-text-primary)",
              }}
            >
              Space Name
            </label>
            <input
              id="space-title"
              type="text"
              required
              placeholder="e.g. Sierra Trek 2026, Aarav & Diya Wedding, AI HackSprint"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mosaic-field"
              style={{
                fontSize: "0.9375rem",
              }}
            />
          </div>

          {/* Template Selection */}
          <div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "8px" }}>
              <label
                style={{
                  fontSize: "0.875rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-primary)",
                }}
              >
                Choose Template
              </label>
              <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
                Pre-configures layout &amp; modules
              </span>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(95px, 1fr))",
                gap: "8px",
              }}
            >
              {Object.values(TEMPLATE_REGISTRY).map((t) => {
                const Icon = TEMPLATE_ICONS[t.id] || Sparkles;
                const isSelected = template === t.id;
                return (
                  <button
                    type="button"
                    key={t.id}
                    onClick={() => handleTemplateChange(t.id)}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "6px",
                      padding: "10px 6px",
                      borderRadius: "var(--mosaic-radius-md)",
                      border: isSelected
                        ? `2px solid ${t.color}`
                        : "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: isSelected
                        ? "var(--mosaic-color-surface-subtle)"
                        : "var(--mosaic-color-surface-base)",
                      color: isSelected
                        ? t.color
                        : "var(--mosaic-color-text-secondary)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      position: "relative",
                    }}
                  >
                    <Icon size={20} />
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: isSelected ? 700 : 500,
                        textAlign: "center",
                        lineHeight: 1.2,
                      }}
                    >
                      {t.label.split(" ")[0]}
                    </span>
                    {isSelected && (
                      <span
                        style={{
                          position: "absolute",
                          top: "-4px",
                          right: "-4px",
                          width: "8px",
                          height: "8px",
                          borderRadius: "50%",
                          backgroundColor: t.color,
                        }}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                marginTop: "8px",
                padding: "8px 12px",
                borderRadius: "var(--mosaic-radius-sm)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                fontSize: "0.8125rem",
                color: "var(--mosaic-color-text-secondary)",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <span
                style={{
                  padding: "2px 6px",
                  borderRadius: "4px",
                  fontSize: "0.6875rem",
                  fontWeight: 700,
                  backgroundColor: currentTemplateDef.color,
                  color: "#FFFFFF",
                }}
              >
                {currentTemplateDef.tag}
              </span>
              <span>{currentTemplateDef.description}</span>
            </div>
          </div>

          {/* Salesforce-Style Component Selection Box */}
          <div
            style={{
              borderRadius: "var(--mosaic-radius-md)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              padding: "14px",
            }}
          >
            {/* Core Baseline Row */}
            <div style={{ marginBottom: "12px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "6px" }}>
                <Lock size={13} color="var(--mosaic-color-brand-primary)" />
                <span style={{ fontSize: "0.75rem", fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.05em", color: "var(--mosaic-color-brand-primary)" }}>
                  Core Baseline Components (Always Included)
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

            {/* Modular Add-ons Toggle Drawer */}
            <button
              type="button"
              onClick={() => setShowModuleSelector(!showModuleSelector)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
                background: "var(--mosaic-color-surface-base)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                borderRadius: "var(--mosaic-radius-sm)",
                padding: "8px 12px",
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <SlidersHorizontal size={15} color="var(--mosaic-color-brand-primary)" />
                <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
                  Customize Add-on Modules ({activeAddOnsCount} active)
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <span style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-secondary)" }}>
                  {showModuleSelector ? "Collapse" : "Expand selection box"}
                </span>
                {showModuleSelector ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
              </div>
            </button>

            {/* Expandable Module Selection Grid */}
            {showModuleSelector && (
              <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "14px" }}>
                {addOnCategories.map((catKey) => {
                  const catMeta = CATEGORY_LABELS[catKey];
                  const modulesInCat = addOnModules.filter((m) => m.category === catKey);
                  if (modulesInCat.length === 0) return null;

                  return (
                    <div key={catKey}>
                      <div
                        style={{
                          fontSize: "0.6875rem",
                          fontWeight: 700,
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                          color: catMeta.color,
                          marginBottom: "6px",
                        }}
                      >
                        {catMeta.title}
                      </div>

                      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "8px" }}>
                        {modulesInCat.map((mod) => {
                          const isChecked = selectedCapabilities.includes(mod.id);
                          const isRecommended = currentTemplateDef.defaultCapabilities.includes(mod.id);
                          const ModIcon = MODULE_ICONS[mod.iconName] || Sparkles;

                          return (
                            <label
                              key={mod.id}
                              style={{
                                display: "flex",
                                alignItems: "flex-start",
                                gap: "8px",
                                padding: "8px 10px",
                                borderRadius: "var(--mosaic-radius-sm)",
                                backgroundColor: isChecked
                                  ? "var(--mosaic-color-surface-base)"
                                  : "transparent",
                                border: isChecked
                                  ? "1px solid var(--mosaic-color-brand-primary)"
                                  : "1px dashed var(--mosaic-color-border-subtle)",
                                cursor: "pointer",
                                transition: "all 0.15s ease",
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={isChecked}
                                onChange={() => handleToggleCapability(mod.id)}
                                style={{ marginTop: "2px", accentColor: "var(--mosaic-color-brand-primary)" }}
                              />
                              <div style={{ flex: 1, minWidth: 0 }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                                  <ModIcon size={13} color={isChecked ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)"} />
                                  <span style={{ fontSize: "0.75rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
                                    {mod.name}
                                  </span>
                                </div>
                                <p style={{ fontSize: "0.6875rem", color: "var(--mosaic-color-text-secondary)", margin: "2px 0 0", lineHeight: 1.2 }}>
                                  {mod.description}
                                </p>
                                {isRecommended && (
                                  <span style={{ display: "inline-block", fontSize: "0.625rem", color: "var(--mosaic-color-brand-primary)", fontWeight: 700, marginTop: "2px" }}>
                                    ✨ Recommended
                                  </span>
                                )}
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Actionable Starter Pack Preview */}
          {currentStarter && (
            <div
              style={{
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                padding: "12px 14px",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    cursor: "pointer",
                    fontSize: "0.875rem",
                    fontWeight: 600,
                  }}
                >
                  <input
                    type="checkbox"
                    checked={includeStarterPack}
                    onChange={(e) => setIncludeStarterPack(e.target.checked)}
                    style={{ accentColor: "var(--mosaic-color-brand-primary)" }}
                  />
                  <span>Preconfigure Starter Content</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowStarterPreview(!showStarterPreview)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--mosaic-color-text-secondary)",
                    cursor: "pointer",
                    padding: "4px",
                  }}
                  aria-label="Toggle starter preview"
                >
                  {showStarterPreview ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              </div>

              {showStarterPreview && includeStarterPack && (
                <div style={{ marginTop: "10px", display: "flex", flexDirection: "column", gap: "8px", fontSize: "0.8125rem" }}>
                  {currentStarter.checklist && (
                    <div
                      style={{
                        padding: "8px 10px",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        borderRadius: "var(--mosaic-radius-sm)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                      }}
                    >
                      <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
                        <CheckSquare size={14} color="#3167A7" />
                        <span>Checklist: {currentStarter.checklist.title}</span>
                      </div>
                      <div style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.75rem", marginTop: "2px" }}>
                        {currentStarter.checklist.items.join(" • ")}
                      </div>
                    </div>
                  )}

                  {currentStarter.poll && (
                    <div
                      style={{
                        padding: "8px 10px",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        borderRadius: "var(--mosaic-radius-sm)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                      }}
                    >
                      <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
                        <Vote size={14} color="#7667B4" />
                        <span>Poll: {currentStarter.poll.question}</span>
                      </div>
                      <div style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.75rem", marginTop: "2px" }}>
                        Options: {currentStarter.poll.options.join(" | ")}
                      </div>
                    </div>
                  )}

                  {currentStarter.announcement && (
                    <div
                      style={{
                        padding: "8px 10px",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        borderRadius: "var(--mosaic-radius-sm)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                      }}
                    >
                      <div style={{ fontWeight: 600, display: "flex", alignItems: "center", gap: "6px" }}>
                        <Megaphone size={14} color="var(--mosaic-color-brand-primary)" />
                        <span>Announcement: {currentStarter.announcement.title}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Event & Venue Settings (PIN & Custom Link) */}
          <div
            style={{
              borderRadius: "var(--mosaic-radius-md)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              padding: "12px 14px",
            }}
          >
            <button
              type="button"
              onClick={() => setShowEventSettings(!showEventSettings)}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                width: "100%",
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                textAlign: "left",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Sparkles size={16} color="var(--mosaic-color-brand-primary)" />
                <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>
                  Event &amp; Venue Settings (PIN &amp; Vanity URL)
                </span>
              </div>
              {showEventSettings ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>

            {showEventSettings && (
              <div style={{ marginTop: "12px", display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--mosaic-color-text-secondary)",
                        marginBottom: "4px",
                      }}
                    >
                      Custom Link (/e/)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. hackfest26"
                      value={customSlug}
                      onChange={(e) => setCustomSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ""))}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "var(--mosaic-radius-md)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        fontSize: "0.8125rem",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>

                  <div>
                    <label
                      style={{
                        display: "block",
                        fontSize: "0.75rem",
                        fontWeight: 600,
                        color: "var(--mosaic-color-text-secondary)",
                        marginBottom: "4px",
                      }}
                    >
                      6-Letter Entry PIN
                    </label>
                    <input
                      type="text"
                      maxLength={8}
                      placeholder="e.g. FEST26"
                      value={entryPin}
                      onChange={(e) => setEntryPin(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                      style={{
                        width: "100%",
                        padding: "8px 10px",
                        borderRadius: "var(--mosaic-radius-md)",
                        border: "1px solid var(--mosaic-color-border-subtle)",
                        backgroundColor: "var(--mosaic-color-surface-base)",
                        fontSize: "0.8125rem",
                        fontFamily: "var(--mosaic-font-mono)",
                        letterSpacing: "0.05em",
                        boxSizing: "border-box",
                      }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Description (Optional) */}
          <div>
            <label
              htmlFor="space-description"
              style={{
                display: "block",
                fontSize: "0.875rem",
                fontWeight: 600,
                marginBottom: "6px",
                color: "var(--mosaic-color-text-primary)",
              }}
            >
              Description (Optional)
            </label>
            <textarea
              id="space-description"
              rows={2}
              placeholder="What are we doing together?"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              style={{
                width: "100%",
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                backgroundColor: "var(--mosaic-color-surface-base)",
                fontSize: "0.9375rem",
                boxSizing: "border-box",
                resize: "none",
              }}
            />
          </div>

          <div
            style={{
              position: "sticky",
              bottom: 0,
              backgroundColor: "var(--mosaic-color-surface-base)",
              paddingTop: "12px",
              paddingBottom: "4px",
              borderTop: "1px solid var(--mosaic-color-border-subtle)",
              zIndex: 10,
              marginTop: "8px",
            }}
          >
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSubmitting}
              style={{ width: "100%" }}
            >
              Create Space
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
