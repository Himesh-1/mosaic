import Link from "next/link";
import { CalendarDays, MapPin, UserRound, Tag } from "lucide-react";
import type { PublicEventResponse } from "@mosaic/contracts";

function formatEventDate(event: PublicEventResponse): string {
  try {
    const start = new Date(event.starts_at);
    if (isNaN(start.getTime())) return event.starts_at || "Date TBD";

    const options: Intl.DateTimeFormatOptions = {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    };

    if (event.time_zone && event.time_zone.trim()) {
      try {
        return new Intl.DateTimeFormat("en-US", {
          ...options,
          timeZone: event.time_zone.trim(),
          timeZoneName: "short",
        }).format(start);
      } catch {
        // Fallback if event.time_zone is not a valid IANA zone name
      }
    }

    return new Intl.DateTimeFormat("en-US", options).format(start);
  } catch {
    return event.starts_at || "Date TBD";
  }
}

export function PublicEventCard({ event }: { event: PublicEventResponse }) {
  if (!event) return null;

  const location = [event.venue_name, event.city, event.region]
    .filter(Boolean)
    .join(" · ");

  const eventSlug = event.slug || event.id || "";
  const statusLabel = event.status || "upcoming";

  return (
    <Link
      className="public-event-card"
      href={`/events/${encodeURIComponent(eventSlug)}`}
    >
      <div className="public-event-card__art" aria-hidden="true">
        <CalendarDays size={24} />
        {event.category && <span>{event.category}</span>}
      </div>
      <div className="public-event-card__body">
        <div className="public-event-card__eyebrow">
          <span
            className={`public-event-status public-event-status--${statusLabel}`}
          >
            {statusLabel}
          </span>
          {event.registration_open && (
            <span
              className="public-event-status public-event-status--open"
              style={{
                backgroundColor: "var(--mosaic-color-status-success-subtle)",
                color: "var(--mosaic-color-status-success)",
                borderColor: "var(--mosaic-color-status-success)",
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
              }}
            >
              <Tag size={11} aria-hidden="true" /> Registration Open
            </span>
          )}
          {event.registration_policy === "approval" && !event.registration_open && (
            <span
              className="public-event-status"
              style={{
                backgroundColor: "var(--mosaic-color-brand-subtle)",
                color: "var(--mosaic-color-brand-strong)",
                borderColor: "var(--mosaic-color-brand-primary)",
              }}
            >
              Request Access
            </span>
          )}
        </div>
        <h2>{event.title}</h2>
        {event.short_description && (
          <p className="public-event-card__description">
            {event.short_description}
          </p>
        )}
        <div className="public-event-card__meta">
          <span>
            <CalendarDays size={15} aria-hidden="true" />
            {formatEventDate(event)}
          </span>
          {location && (
            <span>
              <MapPin size={15} aria-hidden="true" />
              {location}
            </span>
          )}
          <span>
            <UserRound size={15} aria-hidden="true" />
            Organized by {event.organizer_name || "Community Host"}
          </span>
        </div>
      </div>
    </Link>
  );
}
