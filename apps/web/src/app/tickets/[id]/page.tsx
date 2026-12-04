"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { QRCodeSVG } from "qrcode.react";
import { CalendarDays, MapPin, Ticket as TicketIcon } from "lucide-react";
import { Header } from "../../../components/Header";
import { Button } from "../../../components/Button";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";

export default function TicketDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const query = useQuery({
    queryKey: ["my-event-ticket", id],
    queryFn: () => api.getMyTicket(id),
    enabled: Boolean(id && user && !user.is_guest),
  });
  const ticket = query.data;
  const date =
    ticket &&
    new Intl.DateTimeFormat(undefined, {
      dateStyle: "full",
      timeStyle: "short",
      timeZone: ticket.time_zone,
    }).format(new Date(ticket.starts_at));

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container public-page__main--narrow">
        <Link href="/plans" className="public-page__back">
          ← My Plans
        </Link>
        {authLoading && (
          <p className="public-event-state" role="status">
            Checking your account…
          </p>
        )}
        {!authLoading && !user && (
          <div className="public-event-state">
            Sign in to view your tickets.{" "}
            <Link href="/create?auth=1">Sign in</Link>
          </div>
        )}
        {user?.is_guest && (
          <div className="public-event-state">
            Tickets are linked to a registered account.{" "}
            <Link href="/create?auth=1">Sign in or create an account</Link>
          </div>
        )}
        {query.isLoading && user && !user.is_guest && (
          <p className="public-event-state" role="status">
            Loading ticket…
          </p>
        )}
        {query.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            This ticket could not be loaded for your account.{" "}
            <Button variant="secondary" onClick={() => query.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {ticket && (
          <article className="ticket-detail-card">
            <div className="ticket-detail-card__header">
              <span
                className={`public-event-status public-event-status--${ticket.status}`}
              >
                {ticket.event_status === "cancelled"
                  ? "Event cancelled"
                  : ticket.status}
              </span>
              <span>{ticket.public_reference}</span>
            </div>
            <span className="public-event__eyebrow">
              <TicketIcon size={15} /> {ticket.ticket_type_name}
            </span>
            <h1>{ticket.event_title}</h1>
            <div className="ticket-detail-card__event-meta">
              <p>
                <CalendarDays size={17} /> {date} · {ticket.time_zone}
              </p>
              {(ticket.venue_name || ticket.city) && (
                <p>
                  <MapPin size={17} />{" "}
                  {[ticket.venue_name, ticket.city].filter(Boolean).join(", ")}
                </p>
              )}
            </div>
            {ticket.status === "issued" &&
            ticket.event_status !== "cancelled" &&
            ticket.credential ? (
              <div className="ticket-qr-card">
                <QRCodeSVG
                  value={ticket.credential}
                  size={240}
                  level="M"
                  includeMargin
                  aria-label={`Entry QR code for ${ticket.event_title}`}
                />
                <strong>Show this code at the Event entrance</strong>
                <p>Ticket code</p>
                <code>{ticket.credential}</code>
              </div>
            ) : (
              <div className="ticket-detail-card__notice" role="status">
                {ticket.event_status === "cancelled"
                  ? "This Event has been cancelled. Contact the organizer for next steps."
                  : ticket.status === "used"
                    ? "Entry for this ticket has already been recorded."
                    : "This ticket has been revoked and cannot be used for entry."}
              </div>
            )}
            {ticket.validated_at && (
              <p className="ticket-detail-card__validated">
                Validated {new Date(ticket.validated_at).toLocaleString()}
              </p>
            )}
            <div className="ticket-detail-card__links">
              <Link href={`/orders/${encodeURIComponent(ticket.order_id)}`}>
                Order {ticket.order_reference}
              </Link>
              <Link href={`/events/${encodeURIComponent(ticket.event_slug)}`}>
                View Event
              </Link>
            </div>
            <p className="ticket-detail-card__instructions">
              Keep this ticket on your device. The QR code contains a signed
              entry credential and no attendee contact details.
            </p>
          </article>
        )}
      </main>
    </div>
  );
}
