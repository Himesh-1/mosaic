"use client";

import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  Calendar,
  Clock,
  Compass,
  MapPin,
  DollarSign,
  ShieldAlert,
  Sparkles,
  Plus,
  CheckCircle2,
  Navigation,
  AlertTriangle,
  RefreshCw,
  UserCheck,
  Split,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  ArtifactResponse,
  CheckInResponse,
  EventOverviewResponse,
  ScheduleItemResponse,
  ItineraryStopResponse,
  ExpenseSummaryResponse,
  MeetingPointResponse,
  LocationSessionResponse,
  EmergencyPlanResponse,
  EventRecapResponse,
  MemberProfile,
  SpaceResponse,
} from "@mosaic/contracts";
import { api } from "../../../../lib/api";
import { Button } from "../../../../components/Button";

export type EventOSSection =
  "overview" | "schedule" | "itinerary" | "expenses" | "places" | "resilience";

export const EVENT_OS_SECTIONS: EventOSSection[] = [
  "overview",
  "schedule",
  "itinerary",
  "expenses",
  "places",
  "resilience",
];

interface EventOSTabProps {
  space: SpaceResponse;
  members: MemberProfile[];
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  isActive: boolean;
  activeSection: EventOSSection;
  onSelectSection: (section: EventOSSection) => void;
  onNavigateTab: (tab: string) => void;
  announcements: ArtifactResponse[];
  announcementsLoading: boolean;
  announcementsUnavailable: boolean;
  onRetryAnnouncements: () => void;
}

export function EventOSTab({
  space,
  members,
  currentUserId,
  isHost,
  isCompleted,
  isActive,
  activeSection,
  onSelectSection,
  onNavigateTab,
  announcements,
  announcementsLoading,
  announcementsUnavailable,
  onRetryAnnouncements,
}: EventOSTabProps) {
  const activeSubTab = activeSection;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sectionErrors, setSectionErrors] = useState<
    Partial<Record<EventOSSection, string>>
  >({});
  const [actionFeedback, setActionFeedback] = useState<{
    tone: "success" | "error";
    message: string;
  } | null>(null);

  // Data states
  const [overview, setOverview] = useState<EventOverviewResponse | null>(null);
  const [scheduleItems, setScheduleItems] = useState<ScheduleItemResponse[]>(
    [],
  );
  const [itineraryStops, setItineraryStops] = useState<ItineraryStopResponse[]>(
    [],
  );
  const [expenseSummary, setExpenseSummary] =
    useState<ExpenseSummaryResponse | null>(null);
  const [meetingPoints, setMeetingPoints] = useState<MeetingPointResponse[]>(
    [],
  );
  const [activeLocationShares, setActiveLocationShares] = useState<
    LocationSessionResponse[]
  >([]);
  const [checkIns, setCheckIns] = useState<CheckInResponse[]>([]);
  const [emergencyPlan, setEmergencyPlan] =
    useState<EmergencyPlanResponse | null>(null);
  const [recap, setRecap] = useState<EventRecapResponse | null>(null);

  // Form states
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(
    null,
  );
  const scheduleTitleInputRef = useRef<HTMLInputElement>(null);
  const scheduleFormTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [schedTitle, setSchedTitle] = useState("");
  const [schedDescription, setSchedDescription] = useState("");
  const [schedStart, setSchedStart] = useState("");
  const [schedEnd, setSchedEnd] = useState("");
  const [schedVenue, setSchedVenue] = useState("");
  const [schedVenueAddress, setSchedVenueAddress] = useState("");
  const [schedRsvpEnabled, setSchedRsvpEnabled] = useState(false);

  const [showItineraryModal, setShowItineraryModal] = useState(false);
  const itineraryTitleInputRef = useRef<HTMLInputElement>(null);
  const itineraryFormTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [itinTitle, setItinTitle] = useState("");
  const [itinDest, setItinDest] = useState("");
  const [itinDay, setItinDay] = useState(1);
  const [itinMode, setItinMode] = useState("car");

  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expDesc, setExpDesc] = useState("");
  const [expAmountDollars, setExpAmountDollars] = useState("");
  const [expCategory, setExpCategory] = useState("food");

  const [showMeetingModal, setShowMeetingModal] = useState(false);
  const [mpName, setMpName] = useState("");
  const [mpAddress, setMpAddress] = useState("");
  const [mpInstructions, setMpInstructions] = useState("");

  const [locationConsent, setLocationConsent] = useState(false);
  const [isSharingLocation, setIsSharingLocation] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const hasLoadedRef = useRef(false);

  const reportAction = (tone: "success" | "error", message: string) =>
    setActionFeedback({ tone, message });
  const localDateTime = (value: string) => {
    const date = new Date(value);
    const offsetDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60_000,
    );
    return offsetDate.toISOString().slice(0, 16);
  };

  const loadData = useCallback(async () => {
    const isFirstLoad = !hasLoadedRef.current;
    if (isFirstLoad) setLoading(true);
    else setRefreshing(true);
    setSectionErrors({});
    try {
      const [ov, sched, itin, exp, mp, loc, checkInsResult, em, rc] =
        await Promise.allSettled([
          api.getEventOverview(space.id),
          api.listScheduleItems(space.id),
          api.listItineraryStops(space.id),
          api.getExpenseSummary(space.id),
          api.listMeetingPoints(space.id),
          api.listActiveLocationSessions(space.id),
          api.listCheckIns(space.id),
          api.getEmergencyPlan(space.id),
          api.getEventRecap(space.id),
        ]);

      const nextErrors: Partial<Record<EventOSSection, string>> = {};
      const markError = (section: EventOSSection) => {
        nextErrors[section] =
          "Some information in this section could not be loaded.";
      };

      if (ov.status === "fulfilled") setOverview(ov.value);
      else markError("overview");
      if (sched.status === "fulfilled") setScheduleItems(sched.value);
      else {
        markError("schedule");
        markError("overview");
      }
      if (itin.status === "fulfilled") setItineraryStops(itin.value);
      else markError("itinerary");
      if (exp.status === "fulfilled") setExpenseSummary(exp.value);
      else {
        markError("expenses");
        markError("overview");
      }
      if (mp.status === "fulfilled") setMeetingPoints(mp.value);
      else {
        markError("places");
        markError("overview");
      }
      if (loc.status === "fulfilled") {
        setActiveLocationShares(loc.value);
        setIsSharingLocation(
          Boolean(
            currentUserId &&
            loc.value.some(
              (session) => session.user_id === currentUserId && session.active,
            ),
          ),
        );
      } else {
        markError("places");
        markError("overview");
      }
      if (checkInsResult.status === "fulfilled")
        setCheckIns(checkInsResult.value);
      else markError("places");
      if (em.status === "fulfilled") setEmergencyPlan(em.value);
      else markError("resilience");
      if (rc.status === "fulfilled") setRecap(rc.value);
      else markError("resilience");
      setSectionErrors(nextErrors);
    } catch {
      setSectionErrors(
        Object.fromEntries(
          EVENT_OS_SECTIONS.map((section) => [
            section,
            "Event information could not be loaded.",
          ]),
        ) as Partial<Record<EventOSSection, string>>,
      );
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    }
  }, [space.id, currentUserId]);

  useEffect(() => {
    if (!isActive || activeSubTab !== "places") setLocationConsent(false);
  }, [isActive, activeSubTab]);

  useEffect(() => {
    if (!isCompleted) return;
    setShowScheduleModal(false);
    setShowItineraryModal(false);
    setShowExpenseModal(false);
    setShowMeetingModal(false);
    setLocationConsent(false);
  }, [isCompleted]);

  useEffect(() => {
    if (showScheduleModal) {
      scheduleTitleInputRef.current?.focus();
      return;
    }
    scheduleFormTriggerRef.current?.focus();
    scheduleFormTriggerRef.current = null;
  }, [showScheduleModal]);

  useEffect(() => {
    if (showItineraryModal) {
      itineraryTitleInputRef.current?.focus();
      return;
    }
    itineraryFormTriggerRef.current?.focus();
    itineraryFormTriggerRef.current = null;
  }, [showItineraryModal]);

  useEffect(() => {
    if (isActive) void loadData();
  }, [isActive, loadData]);

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle || !schedStart || !schedEnd) return;
    if (new Date(schedEnd).getTime() <= new Date(schedStart).getTime()) {
      reportAction("error", "End time must be after the start time.");
      return;
    }
    try {
      setActionLoading(true);
      const payload = {
        title: schedTitle,
        description: editingScheduleId
          ? schedDescription
          : schedDescription || undefined,
        start_time: new Date(schedStart).toISOString(),
        end_time: new Date(schedEnd).toISOString(),
        venue_name: editingScheduleId ? schedVenue : schedVenue || undefined,
        venue_address: editingScheduleId
          ? schedVenueAddress
          : schedVenueAddress || undefined,
        rsvp_enabled: schedRsvpEnabled,
      };
      const item = editingScheduleId
        ? await api.updateScheduleItem(space.id, editingScheduleId, payload)
        : await api.createScheduleItem(space.id, payload);
      setScheduleItems((prev) =>
        [...prev.filter((existing) => existing.id !== item.id), item].sort(
          (a, b) => a.start_time.localeCompare(b.start_time),
        ),
      );
      setShowScheduleModal(false);
      setEditingScheduleId(null);
      setSchedTitle("");
      setSchedDescription("");
      setSchedStart("");
      setSchedEnd("");
      setSchedVenue("");
      setSchedVenueAddress("");
      setSchedRsvpEnabled(false);
      reportAction(
        "success",
        editingScheduleId
          ? "Schedule activity updated."
          : "Schedule activity added.",
      );
    } catch {
      reportAction(
        "error",
        "Could not save the schedule activity. Review the details and try again.",
      );
    } finally {
      setActionLoading(false);
    }
  };

  const startEditingSchedule = (
    item: ScheduleItemResponse,
    trigger: HTMLButtonElement,
  ) => {
    scheduleFormTriggerRef.current = trigger;
    setEditingScheduleId(item.id);
    setSchedTitle(item.title);
    setSchedDescription(item.description || "");
    setSchedStart(localDateTime(item.start_time));
    setSchedEnd(localDateTime(item.end_time));
    setSchedVenue(item.venue_name || "");
    setSchedVenueAddress(item.venue_address || "");
    setSchedRsvpEnabled(Boolean(item.rsvp_enabled));
    setActionFeedback(null);
    setShowScheduleModal(true);
  };

  const startNewSchedule = (event: React.MouseEvent<HTMLButtonElement>) => {
    scheduleFormTriggerRef.current = event.currentTarget;
    setEditingScheduleId(null);
    setSchedTitle("");
    setSchedDescription("");
    setSchedStart("");
    setSchedEnd("");
    setSchedVenue("");
    setSchedVenueAddress("");
    setSchedRsvpEnabled(false);
    setActionFeedback(null);
    setShowScheduleModal(true);
  };

  const startNewItinerary = (event: React.MouseEvent<HTMLButtonElement>) => {
    itineraryFormTriggerRef.current = event.currentTarget;
    setShowItineraryModal(true);
  };

  const handleRsvp = async (
    itemId: string,
    status: "going" | "maybe" | "not_going",
  ) => {
    try {
      setActionLoading(true);
      const updated = await api.rsvpScheduleItem(space.id, itemId, status);
      setScheduleItems((prev) =>
        prev.map((it) => (it.id === itemId ? updated : it)),
      );
      reportAction("success", "Your RSVP has been updated.");
    } catch {
      reportAction("error", "Could not update your RSVP. Try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateItinerary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itinTitle || !itinDest) return;
    try {
      setActionLoading(true);
      const stop = await api.createItineraryStop(space.id, {
        title: itinTitle,
        destination: itinDest,
        day_number: itinDay,
        transport_mode: itinMode,
      });
      setItineraryStops((prev) =>
        [...prev, stop].sort(
          (a, b) =>
            a.day_number - b.day_number || a.order_index - b.order_index,
        ),
      );
      setShowItineraryModal(false);
      setItinTitle("");
      setItinDest("");
      reportAction("success", "Itinerary stop added.");
    } catch {
      reportAction("error", "Could not add the itinerary stop. Try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    const dollars = parseFloat(expAmountDollars);
    if (!expDesc || isNaN(dollars) || dollars <= 0 || !currentUserId) return;
    const amountMinor = Math.round(dollars * 100);

    try {
      setActionLoading(true);
      const participants = expenseSummary?.balances.map((b) => b.user_id) || [
        currentUserId,
      ];
      await api.createExpense(space.id, {
        description: expDesc,
        amount_minor: amountMinor,
        currency: "USD",
        payer_id: currentUserId,
        split_method: "equal",
        participants: participants.length > 0 ? participants : [currentUserId],
        category: expCategory,
      });
      const summary = await api.getExpenseSummary(space.id);
      setExpenseSummary(summary);
      setShowExpenseModal(false);
      setExpDesc("");
      setExpAmountDollars("");
      reportAction("success", "Expense recorded and balances refreshed.");
    } catch {
      reportAction("error", "Could not record the expense. Try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCreateMeetingPoint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mpName) return;
    try {
      setActionLoading(true);
      const mp = await api.createMeetingPoint(space.id, {
        name: mpName,
        address: mpAddress || undefined,
        instructions: mpInstructions || undefined,
      });
      setMeetingPoints((prev) => [...prev, mp]);
      setShowMeetingModal(false);
      setMpName("");
      setMpAddress("");
      setMpInstructions("");
      reportAction("success", "Meeting point added.");
    } catch {
      reportAction("error", "Could not add the meeting point. Try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleCheckIn = async (meetingPointId: string) => {
    try {
      setActionLoading(true);
      const checkIn = await api.createCheckIn(space.id, {
        meeting_point_id: meetingPointId,
        note: "Manual check-in from browser",
      });
      setCheckIns((previous) => [
        checkIn,
        ...previous.filter((entry) => entry.id !== checkIn.id),
      ]);
      reportAction("success", "You are checked in at this meeting point.");
    } catch {
      reportAction("error", "Could not check in. Try again.");
    } finally {
      setActionLoading(false);
    }
  };

  const handleToggleLocationSharing = async () => {
    if (isSharingLocation) {
      try {
        setActionLoading(true);
        const stoppedSession = await api.stopLocationSharing(space.id);
        setIsSharingLocation(false);
        setLocationConsent(false);
        setActiveLocationShares((active) =>
          active.filter((session) => session.id !== stoppedSession.id),
        );
        reportAction("success", "Location sharing stopped.");
      } catch {
        reportAction("error", "Could not stop location sharing. Try again.");
      } finally {
        setActionLoading(false);
      }
    } else {
      if (!locationConsent) {
        reportAction(
          "error",
          "Review and accept the location-sharing consent before starting.",
        );
        return;
      }
      try {
        setActionLoading(true);
        const session = await api.startLocationSharing(space.id, {
          consent_given: true,
          duration_minutes: 120,
        });
        setIsSharingLocation(true);
        setLocationConsent(false);
        setActiveLocationShares((active) => [
          session,
          ...active.filter((entry) => entry.id !== session.id),
        ]);
        reportAction(
          "success",
          "Location sharing started and will expire after two hours.",
        );
      } catch {
        reportAction("error", "Could not start location sharing. Try again.");
      } finally {
        setActionLoading(false);
      }
    }
  };

  const formatMoney = (minor: number, currency = "USD") => {
    return (minor / 100).toLocaleString("en-US", {
      style: "currency",
      currency,
    });
  };
  const formatEventTime = (value?: string | null) =>
    value
      ? new Date(value).toLocaleString([], {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : null;
  const formatScheduleTime = (value: string, timezone: string) => {
    const date = new Date(value);
    try {
      return new Intl.DateTimeFormat([], {
        hour: "numeric",
        minute: "2-digit",
        timeZone: timezone,
      }).format(date);
    } catch {
      return date.toLocaleTimeString([], {
        hour: "numeric",
        minute: "2-digit",
      });
    }
  };
  const formatScheduleDate = (value: string, timezone: string) => {
    const date = new Date(value);
    try {
      return new Intl.DateTimeFormat([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
        timeZone: timezone,
      }).format(date);
    } catch {
      return date.toLocaleDateString([], {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    }
  };
  const formatScheduleZone = (value: string, timezone: string) => {
    try {
      return new Intl.DateTimeFormat([], {
        timeZone: timezone,
        timeZoneName: "short",
      })
        .formatToParts(new Date(value))
        .find((part) => part.type === "timeZoneName")?.value;
    } catch {
      return timezone;
    }
  };
  const formatScheduleStatus = (status: string) =>
    (status || "scheduled")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (letter) => letter.toUpperCase());
  const formatItineraryTime = (value: string) =>
    new Date(value).toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  const latestAnnouncement = [...announcements].sort(
    (left, right) =>
      new Date(right.created_at).getTime() -
      new Date(left.created_at).getTime(),
  )[0];
  const announcementTitle = latestAnnouncement
    ? (typeof latestAnnouncement.content.title === "string" &&
        latestAnnouncement.content.title) ||
      "Event update"
    : "";
  const announcementBody = latestAnnouncement
    ? [
        latestAnnouncement.content.body,
        latestAnnouncement.content.message,
        latestAnnouncement.content.text,
      ].find(
        (value): value is string =>
          typeof value === "string" && Boolean(value.trim()),
      )
    : null;
  const upcomingScheduleItems = scheduleItems.filter(
    (item) => new Date(item.start_time).getTime() >= Date.now(),
  );
  const nextScheduleItem =
    overview?.next_schedule_item || upcomingScheduleItems[0] || null;
  const milestoneItems = upcomingScheduleItems.length
    ? upcomingScheduleItems
    : nextScheduleItem
      ? [nextScheduleItem]
      : [];
  const itineraryDays = itineraryStops.reduce<
    Array<{ dayNumber: number; stops: ItineraryStopResponse[] }>
  >((days, stop) => {
    const currentDay = days[days.length - 1];
    if (currentDay?.dayNumber === stop.day_number) {
      currentDay.stops.push(stop);
    } else {
      days.push({ dayNumber: stop.day_number, stops: [stop] });
    }
    return days;
  }, []);
  const scheduleDays = scheduleItems.reduce<
    Array<{ key: string; label: string; items: ScheduleItemResponse[] }>
  >((days, item) => {
    const timezone = item.timezone || "UTC";
    const label = formatScheduleDate(item.start_time, timezone);
    const key = `${timezone}:${label}`;
    const currentDay = days[days.length - 1];
    if (currentDay?.key === key) currentDay.items.push(item);
    else days.push({ key, label, items: [item] });
    return days;
  }, []);

  const sectionTabs: Array<{
    id: EventOSSection;
    label: string;
    icon: typeof Calendar;
  }> = [
    { id: "overview", label: "Overview & updates", icon: Calendar },
    {
      id: "schedule",
      label: scheduleItems.length
        ? `Schedule (${scheduleItems.length})`
        : "Schedule",
      icon: Clock,
    },
    {
      id: "itinerary",
      label: itineraryStops.length
        ? `Itinerary (${itineraryStops.length})`
        : "Itinerary",
      icon: Compass,
    },
    { id: "expenses", label: "Expenses & money", icon: DollarSign },
    { id: "places", label: "Places & attendance", icon: MapPin },
    { id: "resilience", label: "Safety & emergency", icon: ShieldAlert },
  ];

  return (
    <div className="event-os-container">
      {/* Subnavigation Bar */}
      <nav className="event-os-subnav" aria-label="Event sections">
        {sectionTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectSection(tab.id)}
              className={`event-os-tab-btn ${isActive ? "is-active" : ""}`}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={15} aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </nav>

      <label className="event-os-mobile-section-picker">
        <span className="sr-only">Event OS section</span>
        <select
          value={activeSubTab}
          onChange={(event) =>
            onSelectSection(event.target.value as EventOSSection)
          }
          aria-label="Event OS section"
        >
          {sectionTabs.map((tab) => (
            <option key={tab.id} value={tab.id}>
              {tab.label}
            </option>
          ))}
        </select>
      </label>

      {isCompleted && (
        <p className="event-readonly-notice" role="status">
          This Space is complete. Event information is available in read-only
          mode.
        </p>
      )}
      {actionFeedback && (
        <p
          className={`event-action-feedback is-${actionFeedback.tone}`}
          role={actionFeedback.tone === "error" ? "alert" : "status"}
        >
          {actionFeedback.message}
        </p>
      )}
      {refreshing && (
        <p className="event-refresh-status" role="status">
          Refreshing Event OS information…
        </p>
      )}
      {loading && (
        <div className="event-loading-inline" role="status" aria-live="polite">
          <RefreshCw
            className="event-empty-icon animate-spin"
            size={20}
            aria-hidden="true"
          />
          <span>Loading event information…</span>
        </div>
      )}
      {!loading && sectionErrors[activeSubTab] && (
        <div className="event-load-error" role="alert">
          <AlertTriangle size={17} aria-hidden="true" />
          <span>{sectionErrors[activeSubTab]}</span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void loadData()}
            disabled={refreshing}
          >
            Retry
          </Button>
        </div>
      )}

      {/* 1. Overview Tab */}
      {!loading && activeSubTab === "overview" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          <div className="event-os-metric-grid">
            <div className="event-os-card">
              <div className="event-card-header">
                <span className="event-card-label">Event overview</span>
                <h3 className="event-card-title">
                  <Sparkles
                    size={18}
                    style={{ color: "var(--mosaic-color-brand-primary)" }}
                  />
                  <span style={{ textTransform: "capitalize" }}>
                    {space.title}
                  </span>
                </h3>
                <p className="event-card-desc">
                  {space.description ||
                    `${space.template || "Gathering"} · ${space.status}`}
                </p>
                {(formatEventTime(overview?.starts_at || space.starts_at) ||
                  formatEventTime(overview?.ends_at || space.ends_at)) && (
                  <p className="event-card-desc event-date-range">
                    {formatEventTime(overview?.starts_at || space.starts_at) ||
                      "Date not set"}
                    {formatEventTime(overview?.ends_at || space.ends_at) &&
                      ` – ${formatEventTime(overview?.ends_at || space.ends_at)}`}
                  </p>
                )}
              </div>
              <div className="event-card-footer">
                <span>
                  Coordinating {overview?.member_count ?? "—"} participant
                  {overview?.member_count !== 1 ? "s" : ""}
                </span>
                <span className="event-badge event-badge-brand">
                  {space.status}
                </span>
              </div>
            </div>

            <div className="event-os-card">
              <div className="event-card-header">
                <span className="event-card-label">Next Activity</span>
                <h3 className="event-card-title">
                  {nextScheduleItem?.title ||
                    (overview || !sectionErrors.overview
                      ? "No upcoming activities"
                      : "Schedule information unavailable")}
                </h3>
                <p className="event-card-desc">
                  {nextScheduleItem?.venue_name
                    ? `Venue: ${nextScheduleItem.venue_name}`
                    : "Add schedule milestones to align all participants."}
                </p>
                {nextScheduleItem?.rsvp_enabled && (
                  <p className="event-card-desc">
                    {nextScheduleItem.rsvp_summary?.going ?? 0} going ·{" "}
                    {nextScheduleItem.rsvp_summary?.maybe ?? 0} maybe ·{" "}
                    {nextScheduleItem.rsvp_summary?.not_going ?? 0} not going
                  </p>
                )}
              </div>
              <div className="event-card-footer">
                {nextScheduleItem ? (
                  <span
                    style={{
                      color: "var(--mosaic-color-brand-primary)",
                      fontWeight: 700,
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                    }}
                  >
                    <Clock size={12} />
                    {formatEventTime(nextScheduleItem.start_time)}
                  </span>
                ) : (
                  <span>Timeline idle</span>
                )}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onSelectSection("schedule")}
                >
                  Manage
                </Button>
              </div>
            </div>

            <div className="event-os-card">
              <div className="event-card-header">
                <span className="event-card-label">Planning & money</span>
                <div className="event-badge-row" style={{ marginTop: "6px" }}>
                  <span className="event-badge event-badge-warning">
                    {overview?.pending_tasks_count ?? "—"} open tasks ·{" "}
                    {overview?.pending_decisions_count ?? "—"} decisions
                  </span>
                  <span className="event-badge event-badge-brand">
                    <Split size={12} />
                    {expenseSummary
                      ? formatMoney(
                          expenseSummary.total_expenses_minor,
                          expenseSummary.currency,
                        )
                      : sectionErrors.expenses
                        ? "Expense summary unavailable"
                        : "Loading expenses"}
                  </span>
                </div>
                <p className="event-card-desc" style={{ marginTop: "8px" }}>
                  {overview?.completed_tasks_count ?? "—"} planning tasks
                  completed. Unfinished items link to the existing Space
                  organizer.
                </p>
              </div>
              <div className="event-card-footer">
                <span>
                  {overview?.meeting_points_count ?? meetingPoints.length}{" "}
                  meeting point
                  {(overview?.meeting_points_count ?? meetingPoints.length) ===
                  1
                    ? ""
                    : "s"}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigateTab("organize")}
                >
                  Review planning
                </Button>
              </div>
            </div>
          </div>

          <div className="event-overview-context-grid">
            <section className="event-os-card event-overview-context-card">
              <div>
                <span className="event-card-label">Latest update</span>
                {announcementsLoading ? (
                  <p className="event-card-desc">Loading updates…</p>
                ) : announcementsUnavailable ? (
                  <div className="event-announcement-error" role="status">
                    <p className="event-card-desc">
                      Updates could not be loaded.
                    </p>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={onRetryAnnouncements}
                    >
                      Retry updates
                    </Button>
                  </div>
                ) : latestAnnouncement ? (
                  <>
                    <h3 className="event-context-title">{announcementTitle}</h3>
                    {announcementBody && (
                      <p className="event-card-desc">{announcementBody}</p>
                    )}
                    <p className="event-card-desc">
                      Posted {formatEventTime(latestAnnouncement.created_at)}
                    </p>
                  </>
                ) : (
                  <p className="event-card-desc">
                    No announcements have been shared yet.
                  </p>
                )}
              </div>
              {latestAnnouncement && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => onNavigateTab("home")}
                >
                  Open Space activity
                </Button>
              )}
            </section>
            <section className="event-os-card event-overview-context-card">
              <div>
                <span className="event-card-label">Coordinate in person</span>
                <h3 className="event-context-title">
                  {meetingPoints[0]?.name ||
                    (sectionErrors.places
                      ? "Meeting-point details unavailable"
                      : "No meeting point yet")}
                </h3>
                <p className="event-card-desc">
                  {meetingPoints[0]
                    ? [meetingPoints[0].address, meetingPoints[0].instructions]
                        .filter(Boolean)
                        .join(" · ") ||
                      "Meeting point details are available in Places & attendance."
                    : sectionErrors.places
                      ? "Retry the Places section to load meeting information."
                      : "Set a shared place for the group to meet and check in."}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSelectSection("places")}
              >
                Places & attendance
              </Button>
            </section>
          </div>

          {/* Quick Schedule Milestones Section */}
          <div className="event-os-card" style={{ padding: "24px" }}>
            <div className="event-section-header">
              <div>
                <h3 className="event-section-title">
                  <Clock
                    size={18}
                    style={{ color: "var(--mosaic-color-brand-primary)" }}
                  />
                  Upcoming Milestones
                </h3>
                <p className="event-section-subtitle">
                  Key timeline items for this group event.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSelectSection("schedule")}
              >
                View All ({scheduleItems.length || milestoneItems.length})
              </Button>
            </div>

            {milestoneItems.length === 0 && !sectionErrors.schedule ? (
              <div className="event-empty-box" style={{ marginTop: "12px" }}>
                <Clock size={28} className="event-empty-icon" />
                <h4 className="event-empty-title">
                  No upcoming schedule items
                </h4>
                <p className="event-empty-desc">
                  Create an activity so participants know where to be and when.
                  Earlier items remain in the full schedule.
                </p>
              </div>
            ) : milestoneItems.length > 0 ? (
              <div
                className="event-timeline-list"
                style={{ marginTop: "12px" }}
              >
                {milestoneItems.slice(0, 4).map((item) => (
                  <div key={item.id} className="event-timeline-item">
                    <div className="event-timeline-left">
                      <div className="event-indicator-bar" />
                      <div className="event-timeline-content">
                        <span className="event-timeline-title">
                          {item.title}
                        </span>
                        {item.venue_name && (
                          <span className="event-timeline-venue">
                            <MapPin size={11} />
                            {[item.venue_name, item.venue_address]
                              .filter(Boolean)
                              .join(" · ")}
                          </span>
                        )}
                        {item.description && (
                          <span className="event-timeline-venue">
                            {item.description}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="event-timeline-time">
                      <div>
                        {new Date(item.start_time).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </div>
                      <div className="event-timeline-date">
                        {new Date(item.start_time).toLocaleDateString([], {
                          month: "short",
                          day: "numeric",
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 2. Schedule Tab */}
      {!loading && activeSubTab === "schedule" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="event-section-header">
            <div>
              <h3 className="event-section-title">Schedule</h3>
              <p className="event-section-subtitle">
                A chronological plan for what the group is doing and when.
              </p>
            </div>
            {!isCompleted && (
              <Button variant="primary" size="sm" onClick={startNewSchedule}>
                <Plus size={15} />
                <span>Add Activity</span>
              </Button>
            )}
          </div>

          <div
            className="event-context-links"
            aria-label="Related event planning"
          >
            <span>Planning links</span>
            <button type="button" onClick={() => onSelectSection("itinerary")}>
              View itinerary
            </button>
            <button type="button" onClick={() => onSelectSection("places")}>
              Find meeting points
            </button>
          </div>

          {showScheduleModal && !isCompleted && (
            <form
              onSubmit={handleCreateSchedule}
              className="event-form-box"
              aria-labelledby="schedule-form-heading"
            >
              <h4 id="schedule-form-heading" className="event-form-heading">
                {editingScheduleId
                  ? "Edit schedule activity"
                  : "Create schedule activity"}
              </h4>
              <div className="event-form-grid">
                <div className="event-field-group">
                  <label className="event-field-label" htmlFor="schedule-title">
                    Activity title{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="schedule-title"
                    ref={scheduleTitleInputRef}
                    type="text"
                    placeholder="e.g. Morning Briefing, Sunset Hike"
                    value={schedTitle}
                    onChange={(e) => setSchedTitle(e.target.value)}
                    className="event-text-input"
                    required
                    maxLength={200}
                  />
                </div>
                <div className="event-field-group event-form-grid-full">
                  <label
                    className="event-field-label"
                    htmlFor="schedule-description"
                  >
                    Description (Optional)
                  </label>
                  <textarea
                    id="schedule-description"
                    placeholder="Add context or instructions for participants"
                    value={schedDescription}
                    onChange={(e) => setSchedDescription(e.target.value)}
                    className="event-text-input event-textarea"
                    maxLength={2000}
                  />
                </div>
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="schedule-venue-name"
                  >
                    Venue / Meeting Point (Optional)
                  </label>
                  <input
                    id="schedule-venue-name"
                    type="text"
                    placeholder="e.g. Camp Base, Hotel Lobby"
                    value={schedVenue}
                    onChange={(e) => setSchedVenue(e.target.value)}
                    className="event-text-input"
                  />
                </div>
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="schedule-venue-address"
                  >
                    Venue address (Optional)
                  </label>
                  <input
                    id="schedule-venue-address"
                    type="text"
                    placeholder="Street, landmark, or directions"
                    value={schedVenueAddress}
                    onChange={(e) => setSchedVenueAddress(e.target.value)}
                    className="event-text-input"
                    maxLength={500}
                  />
                </div>
                <div className="event-field-group">
                  <label className="event-field-label" htmlFor="schedule-start">
                    Start time{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="schedule-start"
                    type="datetime-local"
                    value={schedStart}
                    onChange={(e) => setSchedStart(e.target.value)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label className="event-field-label" htmlFor="schedule-end">
                    End time{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="schedule-end"
                    type="datetime-local"
                    value={schedEnd}
                    min={schedStart || undefined}
                    onChange={(e) => setSchedEnd(e.target.value)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div
                  className="event-field-group"
                  style={{
                    gridColumn: "1 / -1",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    marginTop: "4px",
                  }}
                >
                  <input
                    type="checkbox"
                    id="sched-rsvp-check"
                    checked={schedRsvpEnabled}
                    onChange={(e) => setSchedRsvpEnabled(e.target.checked)}
                    style={{ cursor: "pointer", width: "16px", height: "16px" }}
                  />
                  <label
                    htmlFor="sched-rsvp-check"
                    style={{
                      fontSize: "0.8125rem",
                      cursor: "pointer",
                      fontWeight: 600,
                      color: "var(--mosaic-color-text-primary)",
                    }}
                  >
                    Enable RSVP attendance tracking (Going / Maybe / Not Going)
                  </label>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "8px",
                  marginTop: "6px",
                }}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  disabled={actionLoading}
                >
                  {editingScheduleId ? "Save Changes" : "Save Activity"}
                </Button>
              </div>
            </form>
          )}

          {scheduleItems.length === 0 && !sectionErrors.schedule ? (
            <div className="event-empty-box">
              <Clock size={32} className="event-empty-icon" />
              <h4 className="event-empty-title">No scheduled activities yet</h4>
              <p className="event-empty-desc">
                Click &quot;Add Activity&quot; above to build your event
                timeline.
              </p>
            </div>
          ) : scheduleItems.length > 0 ? (
            <div className="event-schedule-days" aria-label="Schedule by day">
              {scheduleDays.map((day) => (
                <section key={day.key} className="event-schedule-day">
                  <h4 className="event-schedule-day-heading">{day.label}</h4>
                  <div className="event-timeline-list">
                    {day.items.map((item) => {
                      const timezone = item.timezone || "UTC";
                      const organizerName = members.find(
                        (member) => member.user_id === item.organizer_id,
                      )?.display_name;
                      const isCompletedActivity = item.status === "completed";
                      return (
                        <article
                          key={item.id}
                          className="event-timeline-item event-os-schedule-item"
                        >
                          <div className="event-timeline-left">
                            {isCompletedActivity ? (
                              <CheckCircle2
                                className="event-os-schedule-icon is-completed"
                                size={18}
                                aria-hidden="true"
                              />
                            ) : (
                              <Clock
                                className="event-os-schedule-icon"
                                size={18}
                                aria-hidden="true"
                              />
                            )}
                            <div className="event-timeline-content event-os-schedule-content">
                              <div className="event-os-schedule-title-row">
                                <h5 className="event-timeline-title">
                                  {item.title}
                                </h5>
                                <span
                                  className={`event-schedule-status ${isCompletedActivity ? "is-completed" : ""}`}
                                >
                                  {formatScheduleStatus(item.status)}
                                </span>
                              </div>
                              {item.venue_name && (
                                <span className="event-timeline-venue">
                                  <MapPin size={13} aria-hidden="true" />
                                  {[item.venue_name, item.venue_address]
                                    .filter(Boolean)
                                    .join(" · ")}
                                </span>
                              )}
                              {item.description && (
                                <p className="event-os-schedule-description">
                                  {item.description}
                                </p>
                              )}
                              {organizerName && (
                                <span className="event-os-schedule-organizer">
                                  Organized by {organizerName}
                                </span>
                              )}
                              {item.rsvp_enabled && (
                                <div className="event-rsvp-row">
                                  <span className="event-rsvp-summary">
                                    {item.rsvp_summary?.going || 0} going ·{" "}
                                    {item.rsvp_summary?.maybe || 0} maybe ·{" "}
                                    {item.rsvp_summary?.not_going || 0} not
                                    going
                                  </span>
                                  {!isCompleted && (
                                    <div
                                      className="event-rsvp-controls"
                                      role="group"
                                      aria-label={`RSVP for ${item.title}`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRsvp(item.id, "going")
                                        }
                                        className={`event-rsvp-option is-going ${item.my_rsvp === "going" ? "is-selected" : ""}`}
                                        aria-pressed={item.my_rsvp === "going"}
                                        disabled={actionLoading}
                                      >
                                        Going
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRsvp(item.id, "maybe")
                                        }
                                        className={`event-rsvp-option is-maybe ${item.my_rsvp === "maybe" ? "is-selected" : ""}`}
                                        aria-pressed={item.my_rsvp === "maybe"}
                                        disabled={actionLoading}
                                      >
                                        Maybe
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRsvp(item.id, "not_going")
                                        }
                                        className={`event-rsvp-option is-not-going ${item.my_rsvp === "not_going" ? "is-selected" : ""}`}
                                        aria-pressed={
                                          item.my_rsvp === "not_going"
                                        }
                                        disabled={actionLoading}
                                      >
                                        Not going
                                      </button>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                          <div className="event-timeline-actions event-os-schedule-actions">
                            <div className="event-os-schedule-time">
                              <div className="event-os-schedule-time-range">
                                <time dateTime={item.start_time}>
                                  {formatScheduleTime(
                                    item.start_time,
                                    timezone,
                                  )}
                                </time>
                                <span aria-hidden="true">–</span>
                                <time dateTime={item.end_time}>
                                  {formatScheduleTime(item.end_time, timezone)}
                                </time>
                              </div>
                              <span className="event-os-schedule-timezone">
                                {formatScheduleZone(
                                  item.start_time,
                                  timezone,
                                ) || timezone}
                              </span>
                            </div>
                            {!isCompleted && (
                              <Button
                                variant="ghost"
                                size="sm"
                                type="button"
                                onClick={(event) =>
                                  startEditingSchedule(
                                    item,
                                    event.currentTarget,
                                  )
                                }
                              >
                                Edit
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* 3. Trip Itinerary Tab */}
      {!loading && activeSubTab === "itinerary" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="event-section-header">
            <div>
              <h3 className="event-section-title">Itinerary</h3>
              <p className="event-section-subtitle">
                Stops are grouped by day with their timing and directions.
              </p>
            </div>
            {!isCompleted && (
              <Button variant="primary" size="sm" onClick={startNewItinerary}>
                <Plus size={15} />
                <span>Add Stop</span>
              </Button>
            )}
          </div>

          {showItineraryModal && !isCompleted && (
            <form
              onSubmit={handleCreateItinerary}
              className="event-form-box"
              aria-labelledby="itinerary-form-heading"
            >
              <h4 id="itinerary-form-heading" className="event-form-heading">
                Add itinerary stop
              </h4>
              <div className="event-form-grid">
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="itinerary-title"
                  >
                    Stop title{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="itinerary-title"
                    ref={itineraryTitleInputRef}
                    type="text"
                    placeholder="e.g. Pangong Tso Arrival"
                    value={itinTitle}
                    onChange={(e) => setItinTitle(e.target.value)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="itinerary-destination"
                  >
                    Destination / address{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="itinerary-destination"
                    type="text"
                    placeholder="e.g. Pangong Lake, Ladakh"
                    value={itinDest}
                    onChange={(e) => setItinDest(e.target.value)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label className="event-field-label" htmlFor="itinerary-day">
                    Day number{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="itinerary-day"
                    type="number"
                    min="1"
                    value={itinDay}
                    onChange={(e) => setItinDay(parseInt(e.target.value) || 1)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label className="event-field-label">Transport Mode</label>
                  <select
                    value={itinMode}
                    onChange={(e) => setItinMode(e.target.value)}
                    className="event-select-input"
                  >
                    <option value="flight">Flight</option>
                    <option value="train">Train</option>
                    <option value="car">Drive / Car</option>
                    <option value="bus">Bus</option>
                    <option value="walk">Walking</option>
                  </select>
                </div>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "8px",
                  marginTop: "6px",
                }}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setShowItineraryModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  disabled={actionLoading}
                >
                  Save Stop
                </Button>
              </div>
            </form>
          )}

          {itineraryStops.length === 0 && !sectionErrors.itinerary ? (
            <div className="event-empty-box">
              <Compass size={32} className="event-empty-icon" />
              <h4 className="event-empty-title">No itinerary stops planned</h4>
              <p className="event-empty-desc">
                Break down your trip into day-wise destinations, stops, and
                transport legs.
              </p>
            </div>
          ) : itineraryStops.length > 0 ? (
            <div className="event-itinerary-days">
              {itineraryDays.map((day) => (
                <section
                  key={day.dayNumber}
                  className="event-itinerary-day"
                  aria-labelledby={`itinerary-day-${day.dayNumber}`}
                >
                  <div className="event-itinerary-day-heading">
                    <h4 id={`itinerary-day-${day.dayNumber}`}>
                      Day {day.dayNumber}
                    </h4>
                    <span>
                      {day.stops.length}{" "}
                      {day.stops.length === 1 ? "stop" : "stops"}
                    </span>
                  </div>
                  <ol
                    className="event-itinerary-stops"
                    aria-label={`Stops for day ${day.dayNumber}`}
                  >
                    {day.stops.map((stop, index) => (
                      <li key={stop.id} className="event-itinerary-stop">
                        <span
                          className="event-itinerary-stop-number"
                          aria-hidden="true"
                        >
                          {index + 1}
                        </span>
                        <div className="event-itinerary-stop-content">
                          <h5 className="event-itinerary-stop-title">
                            {stop.title}
                          </h5>
                          <div className="event-itinerary-stop-details">
                            {stop.arrival_time && (
                              <span>
                                <Clock size={13} aria-hidden="true" />
                                <time dateTime={stop.arrival_time}>
                                  Arrive{" "}
                                  {formatItineraryTime(stop.arrival_time)}
                                </time>
                              </span>
                            )}
                            {stop.departure_time && (
                              <span>
                                <Clock size={13} aria-hidden="true" />
                                <time dateTime={stop.departure_time}>
                                  Leave{" "}
                                  {formatItineraryTime(stop.departure_time)}
                                </time>
                              </span>
                            )}
                            <span>
                              <MapPin size={13} aria-hidden="true" />
                              {stop.destination}
                            </span>
                            {stop.transport_mode && (
                              <span className="event-itinerary-transport">
                                {formatScheduleStatus(stop.transport_mode)}
                              </span>
                            )}
                          </div>
                          {stop.address &&
                            stop.address !== stop.destination && (
                              <p className="event-itinerary-address">
                                {stop.address}
                              </p>
                            )}
                          {stop.notes && (
                            <p className="event-itinerary-notes">
                              {stop.notes}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          ) : null}
        </div>
      )}

      {/* 4. Shared Expenses Tab */}
      {!loading && activeSubTab === "expenses" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div className="event-section-header">
            <div>
              <h3 className="event-section-title">Shared expenses</h3>
              <p className="event-section-subtitle">
                Group costs, who paid, and suggested transfers for this Space.
              </p>
            </div>
            <div className="event-header-actions">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigateTab("bills")}
              >
                Open Bill splitting
              </Button>
              {!isCompleted && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setShowExpenseModal(true)}
                >
                  <Plus size={15} />
                  <span>Add Expense</span>
                </Button>
              )}
            </div>
          </div>

          {showExpenseModal && !isCompleted && (
            <form onSubmit={handleCreateExpense} className="event-form-box">
              <span className="event-form-heading">Add a shared expense</span>
              <div className="event-form-grid">
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="expense-description"
                  >
                    Description{" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="expense-description"
                    type="text"
                    placeholder="e.g. Camp Gas, Group Lunch"
                    value={expDesc}
                    onChange={(e) => setExpDesc(e.target.value)}
                    autoFocus
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label className="event-field-label" htmlFor="expense-amount">
                    Amount (USD){" "}
                    <span className="event-required-marker">Required</span>
                  </label>
                  <input
                    id="expense-amount"
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="0.00"
                    value={expAmountDollars}
                    onChange={(e) => setExpAmountDollars(e.target.value)}
                    className="event-text-input"
                    required
                  />
                </div>
                <div className="event-field-group">
                  <label
                    className="event-field-label"
                    htmlFor="expense-category"
                  >
                    Category{" "}
                    <span className="event-required-marker">Optional</span>
                  </label>
                  <select
                    id="expense-category"
                    value={expCategory}
                    onChange={(e) => setExpCategory(e.target.value)}
                    className="event-select-input"
                  >
                    <option value="food">Food & Drinks</option>
                    <option value="transport">Transportation</option>
                    <option value="lodging">Lodging & Camp</option>
                    <option value="activities">Activities & Tickets</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
              <p
                style={{
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                  margin: 0,
                }}
              >
                The expense uses the existing equal split. Balances refresh
                after saving.
              </p>
              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "8px",
                  marginTop: "6px",
                }}
              >
                <Button
                  variant="secondary"
                  size="sm"
                  type="button"
                  onClick={() => setShowExpenseModal(false)}
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  type="submit"
                  disabled={actionLoading}
                >
                  Save Expense
                </Button>
              </div>
            </form>
          )}

          {expenseSummary && (
            <section className="event-os-card event-expense-list-card">
              <div className="event-section-header">
                <div>
                  <h3 className="event-section-title">Recorded expenses</h3>
                  <p className="event-section-subtitle">
                    Amounts use the currency recorded with each expense.
                  </p>
                </div>
                <span className="event-badge event-badge-brand">
                  {expenseSummary.expenses.length} expense
                  {expenseSummary.expenses.length === 1 ? "" : "s"}
                </span>
              </div>
              {expenseSummary.expenses.length === 0 ? (
                <p className="event-card-desc">
                  No shared expenses have been recorded yet.
                </p>
              ) : (
                <ul className="event-expense-list">
                  {expenseSummary.expenses.slice(0, 5).map((expense) => (
                    <li key={expense.id}>
                      <span>
                        <strong>{expense.description}</strong>
                        <small className="event-expense-metadata">
                          {expense.category} · Paid by {expense.payer_name} ·{" "}
                          <time dateTime={expense.created_at}>
                            {formatEventTime(expense.created_at)}
                          </time>
                        </small>
                        <small className="event-expense-participants">
                          {expense.participants.length > 0
                            ? `Shared with ${
                                expense.participants
                                  .map(
                                    (participantId) =>
                                      members.find(
                                        (member) =>
                                          member.user_id === participantId,
                                      )?.display_name,
                                  )
                                  .filter((name): name is string =>
                                    Boolean(name),
                                  )
                                  .join(", ") ||
                                `${expense.participants.length} members`
                              }`
                            : "No participants listed"}
                        </small>
                        {expense.notes && (
                          <small className="event-expense-notes">
                            Note: {expense.notes}
                          </small>
                        )}
                      </span>
                      <strong>
                        {formatMoney(expense.amount_minor, expense.currency)}
                      </strong>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {expenseSummary && (
            <div className="event-split-grid">
              <div className="event-os-card">
                <div className="event-card-header">
                  <span className="event-card-label">Member balances</span>
                  <h4
                    style={{
                      fontSize: "1rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-primary)",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <Split
                      size={16}
                      style={{ color: "var(--mosaic-color-brand-primary)" }}
                    />
                    Total:{" "}
                    {formatMoney(
                      expenseSummary.total_expenses_minor,
                      expenseSummary.currency,
                    )}
                  </h4>
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <p className="event-balance-explainer">
                    Positive means the group owes this member. Negative means
                    this member owes the group.
                  </p>
                  {expenseSummary.balances.map((b) => (
                    <div key={b.user_id} className="event-balance-row">
                      <span className="event-balance-name">{b.user_name}</span>
                      <div className="event-balance-amounts">
                        <span
                          style={{
                            fontSize: "0.75rem",
                            color: "var(--mosaic-color-text-muted)",
                          }}
                        >
                          Paid{" "}
                          {formatMoney(
                            b.total_paid_minor,
                            expenseSummary.currency,
                          )}
                        </span>
                        <span
                          className={
                            b.net_balance_minor >= 0
                              ? "event-amount-positive"
                              : "event-amount-negative"
                          }
                        >
                          {b.net_balance_minor >= 0 ? "+" : ""}
                          {formatMoney(
                            b.net_balance_minor,
                            expenseSummary.currency,
                          )}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="event-os-card">
                <div className="event-card-header">
                  <span className="event-card-label">
                    Suggested settlements
                  </span>
                  <h4
                    style={{
                      fontSize: "1rem",
                      fontWeight: 700,
                      color: "var(--mosaic-color-text-primary)",
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                    }}
                  >
                    <CheckCircle2 size={16} aria-hidden="true" />
                    Who pays whom
                  </h4>
                </div>
                {expenseSummary.suggested_settlements.length === 0 ? (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "20px",
                      color: "var(--mosaic-color-text-muted)",
                      fontSize: "0.8125rem",
                    }}
                  >
                    All group balances are settled!
                  </div>
                ) : (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    {expenseSummary.suggested_settlements.map((s, idx) => (
                      <div key={idx} className="event-settlement-item">
                        <div>
                          <strong>{s.from_user_name}</strong>
                          <span
                            style={{
                              color: "var(--mosaic-color-text-muted)",
                              margin: "0 6px",
                            }}
                          >
                            pays
                          </span>
                          <strong>{s.to_user_name}</strong>
                        </div>
                        <span className="event-settlement-amount">
                          {formatMoney(s.amount_minor, expenseSummary.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
          {!expenseSummary && !sectionErrors.expenses && !loading && (
            <div className="event-empty-box">
              <DollarSign size={30} className="event-empty-icon" />
              <h4 className="event-empty-title">
                No expense summary available
              </h4>
              <p className="event-empty-desc">
                Record a shared expense to see balances and settlements here.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 5. Places & WalkTogether Tab */}
      {!loading && activeSubTab === "places" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Temporary, consent-based location session */}
          <div className="walktogether-hero-card">
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div
                style={{ display: "flex", alignItems: "center", gap: "8px" }}
              >
                <Navigation
                  size={20}
                  style={{ color: "var(--mosaic-color-brand-primary)" }}
                />
                <h3
                  style={{
                    fontSize: "1rem",
                    fontWeight: 700,
                    color: "var(--mosaic-color-text-primary)",
                    margin: 0,
                  }}
                >
                  Temporary location sharing
                </h3>
              </div>
              <span
                className={`event-badge ${isSharingLocation ? "event-badge-success" : "event-badge-muted"}`}
              >
                {isSharingLocation
                  ? "Your session is active"
                  : "Your session is inactive"}
              </span>
            </div>

            <p className="walktogether-privacy-disclaimer">
              <strong>Consent required:</strong> Starting creates a two-hour
              opt-in location session visible to Space members. This control
              does not request GPS access or send coordinates from this browser.
              You can stop an active session at any time.
            </p>

            {!isSharingLocation && (
              <label className="walktogether-consent-checkbox">
                <input
                  type="checkbox"
                  checked={locationConsent}
                  onChange={(e) => setLocationConsent(e.target.checked)}
                />
                <span>
                  I consent to make my location-sharing session status visible
                  to members of this Space for up to two hours.
                </span>
              </label>
            )}

            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                marginTop: "4px",
              }}
            >
              <Button
                variant={isSharingLocation ? "danger" : "primary"}
                size="sm"
                onClick={handleToggleLocationSharing}
                disabled={actionLoading || (isCompleted && !isSharingLocation)}
              >
                {isSharingLocation ? (
                  <>
                    <EyeOff size={15} />
                    <span>Stop location session</span>
                  </>
                ) : (
                  <>
                    <Eye size={15} />
                    <span>Start location session</span>
                  </>
                )}
              </Button>
            </div>

            {activeLocationShares.length > 0 && (
              <div
                style={{
                  paddingTop: "12px",
                  borderTop: "1px solid var(--mosaic-color-border-subtle)",
                }}
              >
                <span className="event-card-label">
                  Active location sessions
                </span>
                <div className="event-badge-row" style={{ marginTop: "6px" }}>
                  {activeLocationShares.map((s) => (
                    <span key={s.id} className="event-badge event-badge-brand">
                      <span
                        style={{
                          width: "6px",
                          height: "6px",
                          borderRadius: "50%",
                          background: "var(--mosaic-color-status-success)",
                        }}
                      />
                      {s.user_name}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Meeting Points */}
          <div
            style={{ display: "flex", flexDirection: "column", gap: "14px" }}
          >
            <div className="event-section-header">
              <div>
                <h3 className="event-section-title">
                  Meeting Points & Rally Spots
                </h3>
                <p className="event-section-subtitle">
                  Shared designated physical locations with manual participant
                  check-ins.
                </p>
              </div>
              {!isCompleted && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowMeetingModal(true)}
                >
                  <Plus size={15} />
                  <span>Add Place</span>
                </Button>
              )}
            </div>

            {showMeetingModal && !isCompleted && (
              <form
                onSubmit={handleCreateMeetingPoint}
                className="event-form-box"
              >
                <span className="event-form-heading">Create Meeting Point</span>
                <div className="event-form-grid">
                  <div className="event-field-group">
                    <label
                      className="event-field-label"
                      htmlFor="meeting-point-name"
                    >
                      Place name{" "}
                      <span className="event-required-marker">Required</span>
                    </label>
                    <input
                      id="meeting-point-name"
                      type="text"
                      placeholder="e.g. North Gate Entrance, Tent 4"
                      value={mpName}
                      onChange={(e) => setMpName(e.target.value)}
                      className="event-text-input"
                      required
                    />
                  </div>
                  <div className="event-field-group">
                    <label className="event-field-label">
                      Address / Landmark
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Mile 14, Main Highway"
                      value={mpAddress}
                      onChange={(e) => setMpAddress(e.target.value)}
                      className="event-text-input"
                    />
                  </div>
                </div>
                <div className="event-field-group">
                  <label className="event-field-label">Instructions</label>
                  <input
                    type="text"
                    placeholder="e.g. Wait near the solar charging station"
                    value={mpInstructions}
                    onChange={(e) => setMpInstructions(e.target.value)}
                    className="event-text-input"
                  />
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "8px",
                    marginTop: "6px",
                  }}
                >
                  <Button
                    variant="secondary"
                    size="sm"
                    type="button"
                    onClick={() => setShowMeetingModal(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={actionLoading}
                  >
                    Save Place
                  </Button>
                </div>
              </form>
            )}

            {meetingPoints.length === 0 && !sectionErrors.places ? (
              <div className="event-empty-box">
                <MapPin size={32} className="event-empty-icon" />
                <h4 className="event-empty-title">
                  No meeting points designated
                </h4>
                <p className="event-empty-desc">
                  Create designated meeting places so group members can regroup
                  and check in.
                </p>
              </div>
            ) : meetingPoints.length > 0 ? (
              <div className="event-os-metric-grid">
                {meetingPoints.map((mp) => (
                  <div key={mp.id} className="event-os-card">
                    <div className="event-card-header">
                      <span className="event-card-label">Rally Point</span>
                      <h4 className="event-card-title">
                        <MapPin
                          size={16}
                          style={{ color: "var(--mosaic-color-brand-primary)" }}
                        />
                        {mp.name}
                      </h4>
                      {mp.address && (
                        <p className="event-card-desc">{mp.address}</p>
                      )}
                      {mp.instructions && (
                        <p
                          style={{
                            fontSize: "0.75rem",
                            fontStyle: "italic",
                            color: "var(--mosaic-color-text-muted)",
                            marginTop: "4px",
                          }}
                        >
                          &ldquo;{mp.instructions}&rdquo;
                        </p>
                      )}
                      <div className="event-checkin-summary">
                        <strong>
                          {
                            checkIns.filter(
                              (entry) => entry.meeting_point_id === mp.id,
                            ).length
                          }
                        </strong>{" "}
                        check-in
                        {checkIns.filter(
                          (entry) => entry.meeting_point_id === mp.id,
                        ).length === 1
                          ? ""
                          : "s"}
                      </div>
                    </div>
                    <div className="event-card-footer">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCheckIn(mp.id)}
                        disabled={actionLoading || isCompleted}
                      >
                        <UserCheck size={14} />
                        <span>Check In Here</span>
                      </Button>
                      {checkIns.filter(
                        (entry) => entry.meeting_point_id === mp.id,
                      ).length > 0 && (
                        <ul
                          className="event-checkin-list"
                          aria-label={`Recent check-ins at ${mp.name}`}
                        >
                          {checkIns
                            .filter((entry) => entry.meeting_point_id === mp.id)
                            .slice(0, 3)
                            .map((entry) => (
                              <li key={entry.id}>
                                {entry.user_name} ·{" "}
                                {formatEventTime(entry.checked_in_at)}
                              </li>
                            ))}
                        </ul>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* 6. Resilience & Recap Tab */}
      {!loading && activeSubTab === "resilience" && (
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Emergency Plan Snapshot */}
          <div className="event-os-card" style={{ padding: "24px" }}>
            <div className="event-section-header">
              <div>
                <h3 className="event-section-title">
                  <ShieldAlert
                    size={18}
                    style={{ color: "var(--mosaic-color-accent-sun)" }}
                  />
                  Emergency Resilience Plan
                </h3>
                <p className="event-section-subtitle">
                  Critical contacts, rally points, and instructions for offline
                  or low-connectivity coordination.
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onSelectSection("places")}
              >
                Places & check-ins ({checkIns.length})
              </Button>
            </div>

            {emergencyPlan && (
              <div className="event-split-grid" style={{ marginTop: "14px" }}>
                <div>
                  <span
                    className="event-card-label"
                    style={{ display: "block", marginBottom: "8px" }}
                  >
                    Essential Contacts
                  </span>
                  <div className="emergency-contacts-list">
                    {emergencyPlan?.essential_contacts.map((c) => (
                      <div key={c.user_id} className="emergency-contact-pill">
                        <div>
                          <strong>{c.name}</strong>
                          <span
                            className="event-badge event-badge-brand"
                            style={{
                              marginLeft: "8px",
                              textTransform: "capitalize",
                            }}
                          >
                            {c.role}
                          </span>
                        </div>
                        <span
                          style={{
                            fontFamily: "var(--mosaic-font-mono)",
                            fontSize: "0.75rem",
                            color: "var(--mosaic-color-text-muted)",
                          }}
                        >
                          {c.contact_info || "In-app"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <span
                    className="event-card-label"
                    style={{ display: "block", marginBottom: "8px" }}
                  >
                    Designated Rally Points
                  </span>
                  <div className="emergency-contacts-list">
                    {emergencyPlan?.primary_meeting_points.length === 0 ? (
                      <p
                        style={{
                          fontSize: "0.8125rem",
                          color: "var(--mosaic-color-text-muted)",
                        }}
                      >
                        No primary rally points designated.
                      </p>
                    ) : (
                      emergencyPlan?.primary_meeting_points.map((p) => (
                        <div key={p.id} className="emergency-contact-pill">
                          <div>
                            <strong>{p.name}</strong>
                            {p.address && (
                              <div
                                style={{
                                  fontSize: "0.75rem",
                                  color: "var(--mosaic-color-text-muted)",
                                }}
                              >
                                {p.address}
                              </div>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
            {emergencyPlan?.emergency_notes.length ? (
              <div className="event-emergency-notes">
                <strong>Emergency information</strong>
                <ul>
                  {emergencyPlan.emergency_notes.map((note, index) => (
                    <li key={`${index}-${note}`}>{note}</li>
                  ))}
                </ul>
              </div>
            ) : (
              emergencyPlan && (
                <p className="event-card-desc">
                  No additional emergency instructions are recorded.
                </p>
              )
            )}
          </div>

          {/* Post-Event Memory Recap */}
          {recap && (
            <div
              className="event-os-card"
              style={{
                padding: "24px",
                background:
                  "linear-gradient(135deg, rgba(255, 255, 255, 0.95), rgba(242, 243, 255, 0.9))",
              }}
            >
              <div className="event-section-header">
                <div>
                  <h3 className="event-section-title">
                    <Sparkles
                      size={18}
                      style={{ color: "var(--mosaic-color-brand-primary)" }}
                    />
                    Event Memory & Recap
                  </h3>
                  <p className="event-section-subtitle">
                    Comprehensive post-event summary of group activities and
                    memories.
                  </p>
                </div>
              </div>

              <div
                className="event-recap-stats-grid"
                style={{ marginTop: "14px" }}
              >
                <div className="event-stat-box">
                  <div className="event-stat-number">
                    {recap.total_schedule_items}
                  </div>
                  <div className="event-stat-caption">Activities</div>
                </div>
                <div className="event-stat-box">
                  <div
                    className="event-stat-number"
                    style={{ color: "var(--mosaic-color-status-success)" }}
                  >
                    {recap.completed_tasks.length}
                  </div>
                  <div className="event-stat-caption">Tasks Completed</div>
                </div>
                <div className="event-stat-box">
                  <div
                    className="event-stat-number"
                    style={{ color: "var(--mosaic-color-brand-secondary)" }}
                  >
                    {recap.recorded_decisions.length}
                  </div>
                  <div className="event-stat-caption">Decisions</div>
                </div>
                <div className="event-stat-box">
                  <div
                    className="event-stat-number"
                    style={{ color: "var(--mosaic-color-brand-primary)" }}
                  >
                    {formatMoney(recap.total_expenses_minor)}
                  </div>
                  <div className="event-stat-caption">Shared Expenses</div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
