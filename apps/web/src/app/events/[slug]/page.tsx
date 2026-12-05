"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Check,
  Clock3,
  MapPin,
  Share2,
  UserRound,
} from "lucide-react";
import { Header } from "../../../components/Header";
import { Button } from "../../../components/Button";
import { AuthModal } from "../../../components/AuthModal";
import { useAuth } from "../../../context/AuthContext";
import { useToast } from "../../../context/ToastContext";
import { api } from "../../../lib/api";
import { eventRegistrationOutboxRepo } from "../../../lib/offline/repositories/event-registration-outbox-repo";
import { PublicTicketPicker } from "../../../components/PublicTicketPicker";

function datePart(value: string, timeZone: string): string {
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return value;
    const options: Intl.DateTimeFormatOptions = {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    };
    if (timeZone && timeZone.trim()) {
      try {
        return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone.trim() }).format(d);
      } catch {
        // invalid timezone, fall through
      }
    }
    return new Intl.DateTimeFormat("en-US", options).format(d);
  } catch {
    return value;
  }
}

function timePart(value: string, timeZone: string): string {
  try {
    const d = new Date(value);
    if (isNaN(d.getTime())) return "";
    const options: Intl.DateTimeFormatOptions = {
      hour: "numeric",
      minute: "2-digit",
    };
    if (timeZone && timeZone.trim()) {
      try {
        return new Intl.DateTimeFormat("en-US", { ...options, timeZone: timeZone.trim(), timeZoneName: "short" }).format(d);
      } catch {
        // invalid timezone, fall through
      }
    }
    return new Intl.DateTimeFormat("en-US", { ...options, timeZoneName: "short" }).format(d);
  } catch {
    return "";
  }
}

function eventTimeRange(event: {
  starts_at: string;
  ends_at: string;
  time_zone: string;
}): string {
  const start = timePart(event.starts_at, event.time_zone);
  const startDay = datePart(event.starts_at, event.time_zone);
  const endDay = datePart(event.ends_at, event.time_zone);
  const end = timePart(event.ends_at, event.time_zone);
  return startDay === endDay
    ? `${start} – ${end}`
    : `${start} – ${endDay}, ${end}`;
}

export default function PublicEventDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const { confirm } = useToast();
  const queryClient = useQueryClient();
  const [shareMessage, setShareMessage] = useState("");
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [registrationError, setRegistrationError] = useState<string | null>(
    null,
  );
  const [registrationFeedback, setRegistrationFeedback] = useState<
    string | null
  >(null);
  const [confirmedSpaceId, setConfirmedSpaceId] = useState<string | null>(null);
  const [registrationBusy, setRegistrationBusy] = useState(false);
  const eventQuery = useQuery({
    queryKey: ["public-event", slug],
    queryFn: () => api.getPublicEventBySlug(slug),
    enabled: Boolean(slug),
  });
  const event = eventQuery.data;
  const registrationQuery = useQuery({
    queryKey: ["my-event-registration", event?.id],
    queryFn: () => api.getMyEventRegistration(event!.id),
    enabled: Boolean(event && user && !user.is_guest),
  });
  const registration = registrationQuery.data;
  const ticketsQuery = useQuery({
    queryKey: ["my-event-tickets", event?.id],
    queryFn: () => api.listMyTickets(),
    enabled: Boolean(event && user && !user.is_guest),
  });
  const myTickets = ticketsQuery.data?.items ?? [];
  const eventTicket = myTickets.find(
    (t) => t.event_id === event?.id && (t.status === "issued" || t.status === "used"),
  );
  const associatedSpaceId =
    registration?.associated_space_id ||
    eventTicket?.associated_space_id ||
    null;
  const hasAccessToSpace =
    (registration?.status === "registered" || Boolean(eventTicket)) &&
    Boolean(associatedSpaceId);
  const location = [
    event?.venue_name,
    event?.address,
    event?.city,
    event?.region,
    event?.country,
  ]
    .filter(Boolean)
    .join(", ");

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: event?.title, url });
      else {
        await navigator.clipboard.writeText(url);
        setShareMessage("Event link copied.");
      }
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") return;
      setShareMessage(
        "The link could not be shared. Copy the URL from your browser address bar.",
      );
    }
  };

  const changeRegistration = async (action: "register" | "cancel") => {
    if (!event) return;
    if (!user || user.is_guest) {
      setRegistrationError(
        "Sign in to a registered account before changing your registration.",
      );
      return;
    }
    if (action === "register") {
      const ok = await confirm({
        title: event.registration_policy === "approval" ? "Request Registration" : "Confirm Registration",
        message:
          event.registration_policy === "approval"
            ? `Request a free registration for “${event.title}”? The organizer will review it.`
            : `Confirm your free registration for “${event.title}”?`,
        confirmLabel: event.registration_policy === "approval" ? "Send Request" : "Register",
      });
      if (!ok) return;
    } else {
      const ok = await confirm({
        title: "Cancel Registration",
        message: `Cancel your registration for “${event.title}”?`,
        confirmLabel: "Cancel Registration",
        danger: true,
      });
      if (!ok) return;
    }
    setRegistrationBusy(true);
    setRegistrationError(null);
    setRegistrationFeedback(null);
    try {
      const outboxAction =
        action === "register" ? "register" : "attendee_cancel";
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          event.id,
          outboxAction,
        );
      if (action === "register") {
        const regRes = await api.registerForEvent(event.id, mutationId);
        if (regRes?.status === "registered" && regRes?.associated_space_id) {
          setConfirmedSpaceId(regRes.associated_space_id);
        }
      } else {
        await api.cancelMyEventRegistration(event.id, mutationId);
        setConfirmedSpaceId(null);
      }
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // A committed request stays successful even if local cleanup is unavailable.
      }
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["my-event-registration", event.id],
        }),
        queryClient.invalidateQueries({ queryKey: ["my-event-registrations"] }),
      ]);
      setRegistrationFeedback(
        action === "cancel"
          ? "Your registration is cancelled. The history remains in My Plans."
          : event.registration_policy === "approval"
            ? "Your request was sent to the organizer for review."
            : "You are registered for this Event.",
      );
    } catch (cause) {
      setRegistrationError(
        cause instanceof Error
          ? cause.message
          : "Your registration could not be updated. Try again.",
      );
    } finally {
      setRegistrationBusy(false);
    }
  };

  return (
    <div className="public-page">
      <Header onOpenAuth={() => setIsAuthOpen(true)} />
      <main className="public-page__main container public-page__main--narrow">
        <Link href="/discover" className="public-page__back">
          ← Discover public Events
        </Link>
        {eventQuery.isLoading && (
          <div className="public-event-state" role="status">
            Loading Event…
          </div>
        )}
        {eventQuery.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            <h1>Event unavailable</h1>
            <p>
              We couldn’t load these details. Try again, or browse other public
              Events.
            </p>
            <div className="public-event-state__actions">
              <Button variant="secondary" onClick={() => eventQuery.refetch()}>
                Retry
              </Button>
              <Link href="/discover">Browse public Events</Link>
            </div>
          </div>
        )}
        {event && (
          <article className="public-event-detail">
            {event.banner_url ? (
              <div className="public-event-detail__art public-event-detail__art--image">
                <img
                  src={event.banner_url}
                  alt={event.title}
                  style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                />
              </div>
            ) : (
              <div className="public-event-detail__art" aria-hidden="true">
                <CalendarDays size={34} />
                Public Event
              </div>
            )}
            <div className="public-event-detail__content">
              <div className="public-event-card__eyebrow">
                <span
                  className={`public-event-status public-event-status--${event.status}`}
                >
                  {event.status}
                </span>
                {event.category && <span>{event.category}</span>}
              </div>
              <h1>{event.title}</h1>
              {hasAccessToSpace && associatedSpaceId && (
                <div
                  style={{
                    background: "linear-gradient(135deg, rgba(36, 106, 90, 0.12) 0%, rgba(36, 106, 90, 0.04) 100%)",
                    border: "1.5px solid var(--mosaic-color-brand-primary)",
                    borderRadius: "12px",
                    padding: "16px 20px",
                    marginTop: "16px",
                    marginBottom: "16px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: "12px",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: "1.05rem", color: "var(--mosaic-color-brand-strong)" }}>
                      {registration?.status === "registered" ? "Registration Confirmed" : "Ticket Confirmed"}
                    </div>
                    <div style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
                      Connect with attendees, explore topic channels, and find teammates.
                    </div>
                  </div>
                  <Link
                    href={`/spaces/${encodeURIComponent(associatedSpaceId)}`}
                    className="button button--primary"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      textDecoration: "none",
                      fontWeight: 700,
                      padding: "10px 22px",
                      fontSize: "0.95rem",
                    }}
                  >
                    Enter Event Space →
                  </Link>
                </div>
              )}
              {confirmedSpaceId && (
                <div
                  role="status"
                  style={{
                    background: "var(--mosaic-color-brand-subtle)",
                    border: "2px solid var(--mosaic-color-brand-primary)",
                    borderRadius: "12px",
                    padding: "20px",
                    marginTop: "16px",
                    marginBottom: "16px",
                    textAlign: "center",
                  }}
                >
                  <h3 style={{ margin: "0 0 8px 0", color: "var(--mosaic-color-brand-strong)", fontSize: "1.15rem" }}>
                    🎉 Registration Confirmed!
                  </h3>
                  <p style={{ margin: "0 0 16px 0", color: "var(--mosaic-color-text-secondary)" }}>
                    You are now a registered participant. Jump into the community to meet other attendees and explore channels.
                  </p>
                  <Link
                    href={`/spaces/${encodeURIComponent(confirmedSpaceId)}`}
                    className="button button--primary"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "8px",
                      textDecoration: "none",
                      fontWeight: 700,
                      padding: "10px 24px",
                    }}
                  >
                    Enter Pre-Event Space →
                  </Link>
                </div>
              )}
              {event.short_description && (
                <p className="public-event-detail__lead">
                  {event.short_description}
                </p>
              )}
              <div className="public-event-detail__meta">
                <div>
                  <CalendarDays size={18} />
                  <span>
                    <strong>
                      {datePart(event.starts_at, event.time_zone)}
                    </strong>
                    <small>{eventTimeRange(event)}</small>
                  </span>
                </div>
                <div>
                  <Clock3 size={18} />
                  <span>
                    <strong>Event time zone</strong>
                    <small>{event.time_zone.replace(/_/g, " ")}</small>
                  </span>
                </div>
                {location && (
                  <div>
                    <MapPin size={18} />
                    <span>
                      <strong>Location</strong>
                      <small>{location}</small>
                    </span>
                  </div>
                )}
                <div>
                  <UserRound size={18} />
                  <span>
                    <strong>Organized by</strong>
                    <small>{event.organizer_name}</small>
                  </span>
                </div>
              </div>
              {event.description && (
                <section className="public-event-detail__description">
                  <h2>About this Event</h2>
                  <p>{event.description}</p>
                </section>
              )}
              {event.tags.length > 0 && (
                <div className="public-event-tags" aria-label="Event topics">
                  {event.tags.map((tag) => (
                    <span key={tag}>{tag}</span>
                  ))}
                </div>
              )}
              <PublicTicketPicker eventId={event.id} />
              <section
                className="event-registration-card"
                aria-labelledby="event-registration-title"
              >
                <div>
                  <h2 id="event-registration-title">Registration</h2>
                  <p>
                    {event.registration_policy === "approval"
                      ? "Free registration requests are reviewed by the organizer."
                      : event.registration_policy === "open"
                        ? "Registration is free and confirmed automatically."
                        : "Registration is not available for this Event."}
                  </p>
                  <small>
                    Registering does not join you to a private Space.
                  </small>
                </div>
                {registrationQuery.isLoading && user && !user.is_guest && (
                  <span role="status">Checking your registration…</span>
                )}
                {registrationQuery.isError && (
                  <div className="event-registration-card__error" role="alert">
                    Your registration status could not be checked.{" "}
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => registrationQuery.refetch()}
                    >
                      Retry
                    </Button>
                  </div>
                )}
                {!user && event.registration_open && (
                  <Button onClick={() => setIsAuthOpen(true)}>
                    Sign in to register
                  </Button>
                )}
                {user?.is_guest && event.registration_open && (
                  <Button onClick={() => setIsAuthOpen(true)}>
                    Use a registered account
                  </Button>
                )}
                {user &&
                  !user.is_guest &&
                  !registrationQuery.isLoading &&
                  !registrationQuery.isError &&
                  !registration &&
                  event.registration_open && (
                    <Button
                      onClick={() => changeRegistration("register")}
                      isLoading={registrationBusy}
                    >
                      Register
                    </Button>
                  )}
                {registration && (
                  <div className="event-registration-card__current">
                    <span
                      className={`public-event-status public-event-status--${registration.status}`}
                    >
                      {registration.status === "pending"
                        ? "Pending organizer review"
                        : registration.status}
                    </span>
                    {registration.status === "registered" && associatedSpaceId && (
                      <Link
                        href={`/spaces/${encodeURIComponent(associatedSpaceId)}`}
                        className="button button--primary"
                        style={{
                          textDecoration: "none",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "6px",
                          fontWeight: 600,
                          padding: "6px 14px",
                        }}
                      >
                        Enter Event Space →
                      </Link>
                    )}
                    {(registration.status === "registered" ||
                      registration.status === "pending") && (
                        <Link href="/plans">View in My Plans</Link>
                      )}
                    {(registration.status === "registered" ||
                      registration.status === "pending") &&
                      event.status === "upcoming" && (
                        <Button
                          variant="secondary"
                          onClick={() => changeRegistration("cancel")}
                          isLoading={registrationBusy}
                        >
                          Cancel registration
                        </Button>
                      )}
                    {registration.status === "rejected" && (
                      <span>The organizer declined this request.</span>
                    )}
                    {registration.status === "cancelled" && (
                      <span>
                        This registration is closed and cannot be reopened.
                      </span>
                    )}
                    {event.status === "cancelled" && (
                      <span>The Event was cancelled by its organizer.</span>
                    )}
                  </div>
                )}
                {!registration &&
                  !event.registration_open &&
                  !registrationQuery.isLoading && (
                    <span className="event-registration-card__closed">
                      {event.status === "cancelled"
                        ? "This Event has been cancelled."
                        : event.status === "ongoing" ||
                          event.status === "completed"
                          ? "Registration closed when the Event started."
                          : "Registration is currently closed."}
                    </span>
                  )}
                {registrationError && (
                  <p className="public-event-form__error" role="alert">
                    {registrationError}
                  </p>
                )}
                {registrationFeedback && (
                  <p className="public-event-form__success" role="status">
                    {registrationFeedback}
                  </p>
                )}
              </section>
              <div className="public-event-detail__actions">
                <Button onClick={share}>
                  <Share2 size={16} /> Share Event
                </Button>
                <Link href="/discover">Browse more Events</Link>
              </div>
              {shareMessage && (
                <p className="public-event-form__success" role="status">
                  <Check size={15} />
                  {shareMessage}
                </p>
              )}
            </div>
          </article>
        )}
      </main>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}
