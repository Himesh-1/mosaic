"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Header } from "../../../../../components/Header";
import { Button } from "../../../../../components/Button";
import { EventTicketValidator } from "../../../../../components/EventTicketValidator";
import { useAuth } from "../../../../../context/AuthContext";
import { api } from "../../../../../lib/api";

export default function EventTicketValidationPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const eventQuery = useQuery({
    queryKey: ["my-public-event", id],
    queryFn: () => api.getMyPublicEvent(id),
    enabled: Boolean(id && user && !user.is_guest),
  });

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container public-page__main--narrow">
        <Link
          href={`/events/manage/${encodeURIComponent(id)}`}
          className="public-page__back"
        >
          ← Event management
        </Link>
        {!user && (
          <div className="public-event-state">
            Sign in as this Event’s organizer to validate tickets.{" "}
            <Link href="/create?auth=1">Sign in</Link>
          </div>
        )}
        {user?.is_guest && (
          <div className="public-event-state">
            A registered Event organizer account is required.
          </div>
        )}
        {eventQuery.isLoading && user && !user.is_guest && (
          <p role="status">Checking Event access…</p>
        )}
        {eventQuery.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            This Event is unavailable to your account.{" "}
            <Button variant="secondary" onClick={() => eventQuery.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {eventQuery.data && <EventTicketValidator eventId={id} />}
      </main>
    </div>
  );
}
