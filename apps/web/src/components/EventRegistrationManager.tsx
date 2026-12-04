"use client";

import React, { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "./Button";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { eventRegistrationOutboxRepo } from "../lib/offline/repositories/event-registration-outbox-repo";

const PAGE_SIZE = 20;

function dateLabel(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function EventRegistrationManager({
  eventId,
  registrationPolicy,
}: {
  eventId: string;
  registrationPolicy: "disabled" | "open" | "approval";
}) {
  const { user } = useAuth();
  const { confirm, toast } = useToast();
  const queryClient = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ["event-registrations", eventId, offset],
    queryFn: () => api.listEventRegistrations(eventId, PAGE_SIZE, offset),
    enabled: Boolean(eventId),
  });

  const act = async (
    registrationId: string,
    action: "approve" | "reject" | "cancel",
  ) => {
    if (action === "cancel") {
      const ok = await confirm({
        title: "Cancel Registration",
        message: "Are you sure you want to cancel this attendee's registration? This cannot be undone.",
        confirmLabel: "Cancel Registration",
        danger: true,
      });
      if (!ok) return;
    }
    if (!user || user.is_guest) {
      setError(
        "Sign in to a registered account before managing registrations.",
      );
      return;
    }
    const key = `${registrationId}:${action}`;
    setBusyId(key);
    setError(null);
    setFeedback(null);
    try {
      const outboxAction = action === "cancel" ? "organizer_cancel" : action;
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          eventId,
          outboxAction,
          registrationId,
        );
      await api.updateEventRegistration(
        eventId,
        registrationId,
        action,
        mutationId,
      );
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // A committed action stays successful even if local cleanup is unavailable.
      }
      await queryClient.invalidateQueries({
        queryKey: ["event-registrations", eventId],
      });
      setFeedback(
        action === "approve"
          ? "Registration approved."
          : action === "reject"
            ? "Registration declined."
            : "Registration cancelled.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The registration could not be updated.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const data = query.data;
  return (
    <section
      id="event-registrations"
      className="event-registration-manager"
      aria-labelledby="registration-manager-title"
    >
      <div className="event-registration-manager__heading">
        <div>
          <h2 id="registration-manager-title">Registrations</h2>
          <p>
            {registrationPolicy === "approval"
              ? "Review requests and manage attendee registrations."
              : "Manage attendee registrations for this Event."}
          </p>
        </div>
        {data && <strong>{data.total} total</strong>}
      </div>
      {data && (
        <div
          className="event-registration-counts"
          aria-label="Registration totals"
        >
          <span>{data.counts.registered} confirmed</span>
          <span>{data.counts.pending} pending</span>
          <span>{data.counts.rejected} declined</span>
          <span>{data.counts.cancelled} cancelled</span>
        </div>
      )}
      {query.isLoading && (
        <p className="public-event-state" role="status">
          Loading registrations…
        </p>
      )}
      {query.isError && (
        <div
          className="public-event-state public-event-state--error"
          role="alert"
        >
          Attendee registrations could not be loaded.{" "}
          <Button variant="secondary" onClick={() => query.refetch()}>
            Retry
          </Button>
        </div>
      )}
      {error && (
        <p className="public-event-form__error" role="alert">
          {error}
        </p>
      )}
      {feedback && (
        <p className="public-event-form__success" role="status">
          {feedback}
        </p>
      )}
      {data && data.items.length === 0 && (
        <p className="public-event-state">No registrations on this page yet.</p>
      )}
      {data && data.items.length > 0 && (
        <ul className="event-registration-list">
          {data.items.map((registration) => {
            const pending = registration.status === "pending";
            return (
              <li
                key={registration.id}
                className="event-registration-list__item"
              >
                <div>
                  <strong>{registration.attendee_name}</strong>
                  <span>{dateLabel(registration.created_at)}</span>
                </div>
                <span
                  className={`public-event-status public-event-status--${registration.status}`}
                >
                  {registration.status}
                </span>
                <div className="event-registration-list__actions">
                  {pending && (
                    <>
                      <Button
                        size="sm"
                        disabled={busyId === `${registration.id}:approve`}
                        onClick={() => act(registration.id, "approve")}
                      >
                        Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={busyId === `${registration.id}:reject`}
                        onClick={() => act(registration.id, "reject")}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                  {(pending || registration.status === "registered") && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busyId === `${registration.id}:cancel`}
                      onClick={() => act(registration.id, "cancel")}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {data && data.total > PAGE_SIZE && (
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
            {offset + 1}–{Math.min(offset + PAGE_SIZE, data.total)} of{" "}
            {data.total}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={offset + PAGE_SIZE >= data.total}
            onClick={() => setOffset(offset + PAGE_SIZE)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
