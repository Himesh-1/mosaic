"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, MapPin } from "lucide-react";
import { Header } from "../../components/Header";
import { AuthModal } from "../../components/AuthModal";
import { Button } from "../../components/Button";
import { useAuth } from "../../context/AuthContext";
import { api } from "../../lib/api";
import type { MyRegistrationItem } from "@mosaic/contracts";

const PAGE_SIZE = 20;

function groupFor(
  item: MyRegistrationItem,
): "Upcoming" | "Pending" | "Past" | "Cancelled" {
  if (item.event.status === "cancelled") return "Cancelled";
  if (item.registration.status === "pending") return "Pending";
  if (
    item.registration.status === "cancelled" ||
    item.registration.status === "rejected"
  )
    return "Cancelled";
  if (item.event.status === "completed") return "Past";
  return "Upcoming";
}

function eventDate(item: MyRegistrationItem) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: item.event.time_zone,
  }).format(new Date(item.event.starts_at));
}

export default function MyPlansPage() {
  const { user, isLoading: authLoading } = useAuth();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [offset, setOffset] = useState(0);
  const query = useQuery({
    queryKey: ["my-event-registrations", offset],
    queryFn: () => api.listMyEventRegistrations(PAGE_SIZE, offset),
    enabled: Boolean(user && !user.is_guest),
  });
  const ticketsQuery = useQuery({
    queryKey: ["my-event-tickets"],
    queryFn: () => api.listMyTickets(PAGE_SIZE, 0),
    enabled: Boolean(user && !user.is_guest),
  });
  const ordersQuery = useQuery({
    queryKey: ["my-event-orders"],
    queryFn: () => api.listMyOrders(PAGE_SIZE, 0),
    enabled: Boolean(user && !user.is_guest),
  });
  const items = query.data?.items ?? [];
  const groups = ["Upcoming", "Pending", "Past", "Cancelled"] as const;
  const location = (item: MyRegistrationItem) =>
    [item.event.venue_name, item.event.city, item.event.region]
      .filter(Boolean)
      .join(", ");

  return (
    <div className="public-page">
      <Header onOpenAuth={() => setIsAuthOpen(true)} />
      <main className="public-page__main container">
        <div className="public-page__heading">
          <span className="public-page__eyebrow">
            <CalendarDays size={15} /> Your Events
          </span>
          <h1>My Plans</h1>
          <p>
            Events you have registered for, with your current registration
            status.
          </p>
        </div>

        {authLoading && (
          <div className="public-event-state" role="status">
            Checking your account…
          </div>
        )}
        {!authLoading && !user && (
          <section className="plans-empty-state">
            <h2>Sign in to see your plans</h2>
            <p>Your registrations are private to your account.</p>
            <Button onClick={() => setIsAuthOpen(true)}>
              Sign in or create account
            </Button>
          </section>
        )}
        {!authLoading && user?.is_guest && (
          <section className="plans-empty-state">
            <h2>A registered account is required</h2>
            <p>
              Event registrations are saved to your account. Sign in or create
              an account to manage them.
            </p>
            <Button onClick={() => setIsAuthOpen(true)}>
              Sign in or create account
            </Button>
          </section>
        )}

        {user && !user.is_guest && query.isLoading && (
          <div className="public-event-state" role="status">
            Loading your plans…
          </div>
        )}
        {user && !user.is_guest && query.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            Your plans could not be loaded.{" "}
            <Button variant="secondary" onClick={() => query.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {user &&
          !user.is_guest &&
          query.data?.total === 0 &&
          ticketsQuery.isSuccess &&
          ordersQuery.isSuccess &&
          ticketsQuery.data.total === 0 &&
          ordersQuery.data.total === 0 && (
            <section className="plans-empty-state">
              <h2>You have no Event plans or tickets yet</h2>
              <p>Find something happening nearby and add it to your plans.</p>
              <Link href="/discover" className="global-create-button">
                Explore Discover
              </Link>
            </section>
          )}

        {user && !user.is_guest && query.data && query.data.total > 0 && (
          <div className="plans-groups">
            {groups.map((group) => {
              const groupItems = items.filter(
                (item) => groupFor(item) === group,
              );
              return (
                <section
                  key={group}
                  className="plans-group"
                  aria-labelledby={`plans-${group.toLowerCase()}`}
                >
                  <h2 id={`plans-${group.toLowerCase()}`}>{group}</h2>
                  {groupItems.length === 0 ? (
                    <p className="plans-group__empty">
                      No {group.toLowerCase()} plans on this page.
                    </p>
                  ) : (
                    <div className="plans-list">
                      {groupItems.map((item) => {
                        const eventCancelled =
                          item.event.status === "cancelled";
                        const status = eventCancelled
                          ? "Event cancelled"
                          : item.registration.status;
                        return (
                          <article
                            className="plans-card"
                            key={item.registration.id}
                          >
                            <div className="plans-card__main">
                              <span
                                className={`public-event-status public-event-status--${eventCancelled ? "cancelled" : item.registration.status}`}
                              >
                                {status}
                              </span>
                              <h3>
                                <Link
                                  href={`/events/${encodeURIComponent(item.event.slug)}`}
                                >
                                  {item.event.title}
                                </Link>
                              </h3>
                              <p>
                                <CalendarDays size={15} /> {eventDate(item)}
                              </p>
                              {location(item) && (
                                <p>
                                  <MapPin size={15} /> {location(item)}
                                </p>
                              )}
                              <p>Organized by {item.event.organizer_name}</p>
                            </div>
                            <Link
                              className="plans-card__link"
                              href={`/events/${encodeURIComponent(item.event.slug)}`}
                            >
                              View Event
                            </Link>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              );
            })}
            {query.data.total > PAGE_SIZE && (
              <div className="event-registration-pagination">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <span>
                  {offset + 1}–{Math.min(offset + PAGE_SIZE, query.data.total)}{" "}
                  of {query.data.total}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={offset + PAGE_SIZE >= query.data.total}
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            )}
          </div>
        )}
        {user && !user.is_guest && (
          <section
            className="plans-ticket-section"
            aria-labelledby="plans-tickets-title"
          >
            <div className="plans-ticket-section__heading">
              <div>
                <span className="public-event__eyebrow">Admission</span>
                <h2 id="plans-tickets-title">Tickets</h2>
              </div>
              {ticketsQuery.data && (
                <span>{ticketsQuery.data.total} total</span>
              )}
            </div>
            {ticketsQuery.isLoading && (
              <p role="status">Loading your tickets…</p>
            )}
            {ticketsQuery.isError && (
              <div className="public-event-state--error" role="alert">
                Tickets could not be loaded.{" "}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ticketsQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            )}
            {ticketsQuery.data?.total === 0 && (
              <p>You do not have any tickets yet.</p>
            )}
            {ticketsQuery.data?.items.map((ticket) => (
              <article className="plans-ticket-card" key={ticket.id}>
                <div>
                  <span
                    className={`public-event-status public-event-status--${ticket.event_status === "cancelled" ? "cancelled" : ticket.status}`}
                  >
                    {ticket.event_status === "cancelled"
                      ? "Event cancelled"
                      : ticket.status}
                  </span>
                  <h3>{ticket.event_title}</h3>
                  <p>
                    {ticket.ticket_type_name} · {ticket.public_reference}
                  </p>
                  <small>
                    {new Intl.DateTimeFormat(undefined, {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: ticket.time_zone,
                    }).format(new Date(ticket.starts_at))}
                  </small>
                </div>
                <div className="plans-ticket-card__actions">
                  <Link href={`/tickets/${encodeURIComponent(ticket.id)}`}>
                    {ticket.status === "issued"
                      ? "Open ticket"
                      : "Ticket details"}
                  </Link>
                  <Link href={`/orders/${encodeURIComponent(ticket.order_id)}`}>
                    Order {ticket.order_reference}
                  </Link>
                </div>
              </article>
            ))}
          </section>
        )}
        {user && !user.is_guest && (
          <section
            className="plans-orders-section"
            aria-labelledby="plans-orders-title"
          >
            <div className="plans-ticket-section__heading">
              <div>
                <span className="public-event__eyebrow">Purchases</span>
                <h2 id="plans-orders-title">Orders</h2>
              </div>
              {ordersQuery.data && <span>{ordersQuery.data.total} total</span>}
            </div>
            {ordersQuery.isLoading && <p role="status">Loading your orders…</p>}
            {ordersQuery.isError && (
              <div className="public-event-state--error" role="alert">
                Orders could not be loaded.{" "}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => ordersQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            )}
            {ordersQuery.data?.items.map((order) => (
              <article className="plans-ticket-card" key={order.id}>
                <div>
                  <span
                    className={`public-event-status public-event-status--${order.status}`}
                  >
                    {order.status.replaceAll("_", " ")}
                  </span>
                  <h3>{order.event_title}</h3>
                  <p>
                    {order.public_reference} ·{" "}
                    {order.items
                      .map((item) => `${item.ticket_name} × ${item.quantity}`)
                      .join(", ")}
                  </p>
                  <small>
                    {new Intl.NumberFormat("en-IN", {
                      style: "currency",
                      currency: order.currency,
                    }).format(order.total_minor / 100)}
                    {order.payment_status
                      ? ` · payment ${order.payment_status}`
                      : " · no payment required"}
                  </small>
                </div>
                <Link href={`/orders/${encodeURIComponent(order.id)}`}>
                  Order details
                </Link>
              </article>
            ))}
          </section>
        )}
      </main>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </div>
  );
}
