"use client";

import React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Plus } from "lucide-react";
import { Header } from "../../../components/Header";
import { Button } from "../../../components/Button";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";

export default function MyEventsPage() {
  const { user } = useAuth();
  const eventsQuery = useQuery({
    queryKey: ["my-public-events"],
    queryFn: api.listMyPublicEvents,
    enabled: Boolean(user && !user.is_guest),
  });

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container">
        <div className="public-page__heading public-page__heading--row">
          <div>
            <span className="public-page__eyebrow">
              <CalendarDays size={15} /> Organizer
            </span>
            <h1>My Events</h1>
            <p>Manage your drafts and published public Event pages.</p>
          </div>
          <Link href="/events/create" className="discover-hero__organize">
            <Plus size={16} /> Create Event
          </Link>
        </div>
        {!user && (
          <div className="public-event-state">
            Sign in to manage Events.{" "}
            <Link href="/create?auth=1">Sign in or create an account</Link>
          </div>
        )}
        {user?.is_guest && (
          <div className="public-event-state">
            A registered account is required to organize Events.
          </div>
        )}
        {user && !user.is_guest && eventsQuery.isLoading && (
          <div className="public-event-state" role="status">
            Loading your Events…
          </div>
        )}
        {eventsQuery.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            Your Events could not be loaded.{" "}
            <Button variant="secondary" onClick={() => eventsQuery.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {eventsQuery.data?.items.length === 0 && (
          <div className="public-event-state">
            <h2>You have not created an Event yet</h2>
            <p>
              Save a draft, review the details, then publish it to Discover.
            </p>
            <Link href="/events/create">Create an Event</Link>
          </div>
        )}
        {eventsQuery.data && eventsQuery.data.items.length > 0 && (
          <div className="organizer-event-list">
            {eventsQuery.data.items.map((event) => (
              <article className="organizer-event-row" key={event.id}>
                <div>
                  <div className="public-event-card__eyebrow">
                    <span
                      className={`public-event-status public-event-status--${event.publication_status}`}
                    >
                      {event.publication_status}
                    </span>
                    <span
                      className={`public-event-status public-event-status--${event.status}`}
                    >
                      {event.status}
                    </span>
                    {event.visibility === "private" && (
                      <span className="public-event-status">private</span>
                    )}
                  </div>
                  <h2>{event.title}</h2>
                  <p>
                    {event.short_description || "No short description yet."}
                  </p>
                </div>
                <Link
                  href={`/events/manage/${event.id}`}
                  className="organizer-event-row__action"
                >
                  Review and edit
                </Link>
              </article>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
