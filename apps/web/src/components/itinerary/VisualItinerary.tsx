"use client";

import React, { useState, useEffect } from "react";
import {
  CalendarDays,
  Clock,
  MapPin,
  Plus,
  Download,
  Calendar,
  ExternalLink,
  Trash2,
  Sparkles,
  X,
  Compass,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import {
  CalendarEventItem,
  downloadIcsFile,
  getGoogleCalendarUrl,
} from "../../lib/calendarExport";

export interface ItineraryItem {
  id: string;
  dayNumber: number;
  timeLabel: string;
  title: string;
  location?: string;
  description?: string;
  startTimeIso: string;
}

const DEFAULT_SCHEDULE: ItineraryItem[] = [
  {
    id: "itin-1",
    dayNumber: 1,
    timeLabel: "10:00 AM",
    title: "Trailhead Meetup & Gear Check",
    location: "Glacier Point Parking",
    description: "Meet by the ranger station. Bring extra water bottles.",
    startTimeIso: new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "itin-2",
    dayNumber: 1,
    timeLabel: "1:30 PM",
    title: "Picnic Lunch at Cathedral Falls",
    location: "Cathedral Rocks Viewpoint",
    description: "Group lunch & photo session.",
    startTimeIso: new Date(Date.now() + 5 * 60 * 60 * 1000).toISOString(),
  },
  {
    id: "itin-3",
    dayNumber: 1,
    timeLabel: "7:00 PM",
    title: "Campfire Dinner & Stargazing",
    location: "Campsite #14",
    description: "Cookout dinner, trivia games, and hot chocolate.",
    startTimeIso: new Date(Date.now() + 10 * 60 * 60 * 1000).toISOString(),
  },
];

interface VisualItineraryProps {
  spaceId: string;
  spaceTitle: string;
  isHost?: boolean;
}

export function VisualItinerary({
  spaceId,
  spaceTitle,
  isHost = false,
}: VisualItineraryProps) {
  const { toast, confirm } = useToast();
  const storageKey = `mosaic_itinerary_${spaceId}`;

  const [stops, setStops] = useState<ItineraryItem[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return DEFAULT_SCHEDULE;
  });

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newTimeLabel, setNewTimeLabel] = useState("");
  const [newDayNumber, setNewDayNumber] = useState(1);
  const [newLocation, setNewLocation] = useState("");
  const [newDesc, setNewDesc] = useState("");

  // Persist stops
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(stops));
    } catch {}
  }, [stops, storageKey]);

  const handleExportAllIcs = () => {
    if (stops.length === 0) {
      toast.info("No schedule stops to export.");
      return;
    }
    const calendarItems: CalendarEventItem[] = stops.map((s) => ({
      id: s.id,
      title: `${s.title} (${s.timeLabel})`,
      description: s.description,
      location: s.location,
      startTime: s.startTimeIso,
    }));
    downloadIcsFile(spaceTitle, calendarItems);
    toast.success("Downloaded .ics calendar file!");
  };

  const handleAddStop = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newStop: ItineraryItem = {
      id: `itin-${Date.now()}`,
      dayNumber: Number(newDayNumber) || 1,
      timeLabel: newTimeLabel.trim() || "TBD",
      title: newTitle.trim(),
      location: newLocation.trim() || undefined,
      description: newDesc.trim() || undefined,
      startTimeIso: new Date().toISOString(),
    };

    setStops((prev) => [...prev, newStop].sort((a, b) => a.dayNumber - b.dayNumber));
    setNewTitle("");
    setNewTimeLabel("");
    setNewLocation("");
    setNewDesc("");
    setIsAddModalOpen(false);
    toast.success(`Added "${newStop.title}" to schedule!`);
  };

  const handleDeleteStop = async (id: string, title: string) => {
    const ok = await confirm({
      title: "Remove Stop",
      message: `Are you sure you want to remove "${title}" from the itinerary?`,
      confirmLabel: "Remove",
      danger: true,
    });
    if (ok) {
      setStops((prev) => prev.filter((s) => s.id !== id));
      toast.success(`Removed "${title}".`);
    }
  };

  return (
    <div
      className="mosaic-card"
      style={{
        padding: "16px",
      }}
    >
      {/* Header Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "14px",
          flexWrap: "wrap",
          gap: "8px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              padding: "6px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-status-success-subtle)",
              color: "var(--mosaic-color-status-success)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Compass size={18} aria-hidden="true" />
          </div>
          <div>
            <h3
              style={{
                margin: 0,
                fontSize: "1rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
              }}
            >
              Visual Itinerary &amp; Schedule
            </h3>
            <span
              style={{
                fontSize: "0.75rem",
                color: "var(--mosaic-color-text-secondary)",
              }}
            >
              Coordinate meetups with 1-click Apple &amp; Google calendar sync
            </span>
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={handleExportAllIcs}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 10px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              color: "var(--mosaic-color-text-primary)",
              fontSize: "0.75rem",
              fontWeight: 600,
              border: "1px solid var(--mosaic-color-border-subtle)",
              cursor: "pointer",
            }}
            title="Download .ics calendar"
          >
            <Download size={13} aria-hidden="true" />
            <span>Sync to Calendar (.ics)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 12px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-brand-primary)",
              color: "#ffffff",
              fontSize: "0.8125rem",
              fontWeight: 600,
              border: "none",
              cursor: "pointer",
            }}
          >
            <Plus size={14} aria-hidden="true" />
            <span>Add Event</span>
          </button>
        </div>
      </div>

      {/* Timeline Stops */}
      <div style={{ position: "relative", paddingLeft: "20px", display: "flex", flexDirection: "column", gap: "12px" }}>
        {/* Left vertical timeline line */}
        <div
          style={{
            position: "absolute",
            left: "6px",
            top: "8px",
            bottom: "8px",
            width: "2px",
            backgroundColor: "var(--mosaic-color-border-subtle)",
          }}
        />

        {stops.map((stop) => {
          const googleUrl = getGoogleCalendarUrl({
            id: stop.id,
            title: stop.title,
            description: stop.description,
            location: stop.location,
            startTime: stop.startTimeIso,
          });

          return (
            <div
              key={stop.id}
              style={{
                position: "relative",
                display: "flex",
                flexDirection: "column",
                gap: "4px",
                padding: "10px 14px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-surface-subtle)",
                border: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              {/* Timeline Dot */}
              <div
                style={{
                  position: "absolute",
                  left: "-20px",
                  top: "14px",
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  backgroundColor: "var(--mosaic-color-status-success)",
                  border: "2px solid var(--mosaic-color-surface-base)",
                  boxShadow: "0 0 0 2px var(--mosaic-color-status-success-subtle)",
                }}
              />

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "6px" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <span
                    style={{
                      fontSize: "0.6875rem",
                      fontWeight: 800,
                      padding: "2px 6px",
                      borderRadius: "4px",
                      backgroundColor: "var(--mosaic-color-brand-subtle)",
                      color: "var(--mosaic-color-brand-strong)",
                      textTransform: "uppercase",
                    }}
                  >
                    Day {stop.dayNumber}
                  </span>
                  <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-secondary)" }}>
                    <Clock size={12} style={{ display: "inline", marginRight: "4px" }} aria-hidden="true" />
                    {stop.timeLabel}
                  </span>
                </div>

                <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <a
                    href={googleUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      fontSize: "0.6875rem",
                      color: "var(--mosaic-color-brand-strong)",
                      fontWeight: 600,
                    }}
                    title="Add this stop to Google Calendar"
                  >
                    <Calendar size={12} aria-hidden="true" />
                    <span>Google Cal</span>
                  </a>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => handleDeleteStop(stop.id, stop.title)}
                      aria-label={`Remove ${stop.title}`}
                      className="mosaic-clear-icon-btn"
                    >
                      <Trash2 size={13} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                {stop.title}
              </div>

              {stop.location && (
                <div style={{ display: "flex", alignItems: "center", gap: "4px", fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                  <MapPin size={12} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
                  <span>{stop.location}</span>
                </div>
              )}

              {stop.description && (
                <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", lineHeight: 1.4, marginTop: "2px" }}>
                  {stop.description}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Stop Modal */}
      {isAddModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="itinerary-add-title"
          className="mosaic-modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsAddModalOpen(false);
          }}
        >
          <div
            className="mosaic-modal-panel"
            style={{
              maxWidth: "420px",
              padding: "20px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 id="itinerary-add-title" style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>Add Itinerary Event</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsAddModalOpen(false)}
                className="mosaic-clear-icon-btn"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleAddStop} style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  Event / Stop Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Group Dinner, Sunset Viewpoint, Kayaking"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.875rem",
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Day Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={newDayNumber}
                    onChange={(e) => setNewDayNumber(Math.max(1, parseInt(e.target.value) || 1))}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                    Time (e.g. 7:30 PM)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 2:00 PM"
                    value={newTimeLabel}
                    onChange={(e) => setNewTimeLabel(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      backgroundColor: "var(--mosaic-color-surface-subtle)",
                      color: "var(--mosaic-color-text-primary)",
                      fontSize: "0.8125rem",
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  Location / Meeting Spot
                </label>
                <input
                  type="text"
                  placeholder="e.g. Marina Pier #3 or Coordinates"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.75rem", fontWeight: 600, marginBottom: "4px" }}>
                  Notes / Details (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Bring your swimming suit and sunglasses"
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    backgroundColor: "var(--mosaic-color-surface-subtle)",
                    color: "var(--mosaic-color-text-primary)",
                    fontSize: "0.8125rem",
                    resize: "none",
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "8px" }}>
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    background: "transparent",
                    color: "var(--mosaic-color-text-secondary)",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    backgroundColor: "var(--mosaic-color-brand-primary, #4f46e5)",
                    color: "#ffffff",
                    border: "none",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    cursor: "pointer",
                  }}
                >
                  Add Stop
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
