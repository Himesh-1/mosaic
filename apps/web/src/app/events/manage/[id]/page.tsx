"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays } from "lucide-react";
import type { PublicEventFields } from "@mosaic/contracts";
import { Header } from "../../../../components/Header";
import { PublicEventForm } from "../../../../components/PublicEventForm";
import { Button } from "../../../../components/Button";
import { useAuth } from "../../../../context/AuthContext";
import { useToast } from "../../../../context/ToastContext";
import { api } from "../../../../lib/api";
import { EventRegistrationManager } from "../../../../components/EventRegistrationManager";
import { EventTicketManager } from "../../../../components/EventTicketManager";
import {
  eventRegistrationOutboxRepo,
  fingerprintEventMutation,
} from "../../../../lib/offline/repositories/event-registration-outbox-repo";

export default function ManagePublicEventPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { confirm } = useToast();
  const queryClient = useQueryClient();
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const eventQuery = useQuery({
    queryKey: ["my-public-event", id],
    queryFn: () => api.getMyPublicEvent(id),
    enabled: Boolean(id && user && !user.is_guest),
  });
  const event = eventQuery.data;

  const save = async (payload: PublicEventFields) => {
    setError(null);
    setFeedback(null);
    if (!user || user.is_guest) return;
    setIsSaving(true);
    try {
      const fingerprint = await fingerprintEventMutation(payload);
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          id,
          "event_update",
          fingerprint,
        );
      await api.updatePublicEvent(id, payload, mutationId);
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // The update was saved even if local outbox cleanup is unavailable.
      }
      await queryClient.invalidateQueries({
        queryKey: ["my-public-event", id],
      });
      await queryClient.invalidateQueries({ queryKey: ["my-public-events"] });
      setFeedback("Event details saved.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Event details could not be saved. Try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const changeState = async (action: "publish" | "unpublish" | "cancel") => {
    if (!event) return;
    if (action === "cancel") {
      const ok = await confirm({
        title: "Cancel Event",
        message: `Cancel “${event.title}”? Visitors will see that it is cancelled.`,
        confirmLabel: "Cancel Event",
        danger: true,
      });
      if (!ok) return;
    }
    setError(null);
    setFeedback(null);
    if (!user || user.is_guest) return;
    try {
      const outboxAction = `event_${action}` as
        "event_publish" | "event_unpublish" | "event_cancel";
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          id,
          outboxAction,
        );
      if (action === "publish") await api.publishPublicEvent(id, mutationId);
      if (action === "unpublish")
        await api.unpublishPublicEvent(id, mutationId);
      if (action === "cancel") await api.cancelPublicEvent(id, mutationId);
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // The Event state changed even if local outbox cleanup is unavailable.
      }
      await queryClient.invalidateQueries({
        queryKey: ["my-public-event", id],
      });
      await queryClient.invalidateQueries({ queryKey: ["my-public-events"] });
      await queryClient.invalidateQueries({ queryKey: ["public-events"] });
      setFeedback(
        action === "publish"
          ? "Event published."
          : action === "unpublish"
            ? "Event unpublished and removed from Discover."
            : "Event cancelled.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The Event could not be updated. Try again.",
      );
    }
  };

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container public-page__main--narrow">
        <Link href="/events/mine" className="public-page__back">
          ← My Events
        </Link>
        {!user && (
          <div className="public-event-state">
            Sign in to manage this Event.{" "}
            <Link href="/create?auth=1">Sign in</Link>
          </div>
        )}
        {user?.is_guest && (
          <div className="public-event-state">
            A registered account is required to organize Events.
          </div>
        )}
        {eventQuery.isLoading && user && !user.is_guest && (
          <div className="public-event-state" role="status">
            Loading Event…
          </div>
        )}
        {eventQuery.isError && (
          <div
            className="public-event-state public-event-state--error"
            role="alert"
          >
            This Event could not be opened. It may no longer be available to
            your account.{" "}
            <Button variant="secondary" onClick={() => eventQuery.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {event && (
          <>
            <div className="public-page__heading">
              <span className="public-page__eyebrow">
                <CalendarDays size={15} /> Event organizer
              </span>
              <h1>Review and edit</h1>
              <p>
                Edits to a published Event update its public details
                immediately. Publishing makes it discoverable and never
                publishes a linked Space.
              </p>
            </div>
            {feedback && (
              <div className="public-event-form__success" role="status">
                {feedback}
              </div>
            )}
            <div className="manage-event-status">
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
              {event.publication_status === "published" &&
                event.visibility === "public" && (
                  <Link
                    href={`/events/${event.slug}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open public page <ArrowUpRight size={14} />
                  </Link>
                )}
              <Link href="#event-registrations">Review registrations</Link>
              <Link href="#event-ticket-manager-title">Manage tickets</Link>
            </div>
            <PublicEventForm
              event={event}
              isSaving={isSaving}
              error={error}
              submitLabel="Save changes"
              onSubmit={save}
            />
            <EventRegistrationManager
              eventId={id}
              registrationPolicy={event.registration_policy}
            />
            <EventTicketManager eventId={id} />
            <section
              className="manage-event-actions"
              aria-label="Event publishing actions"
            >
              {event.publication_status === "published" ? (
                <Button
                  variant="secondary"
                  onClick={() => changeState("unpublish")}
                >
                  Unpublish
                </Button>
              ) : (
                <Button
                  onClick={() => changeState("publish")}
                  disabled={event.lifecycle_status === "cancelled"}
                >
                  Publish Event
                </Button>
              )}
              {event.lifecycle_status !== "cancelled" && (
                <Button variant="danger" onClick={() => changeState("cancel")}>
                  Cancel Event
                </Button>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
