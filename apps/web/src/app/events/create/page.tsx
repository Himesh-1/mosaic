"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus } from "lucide-react";
import type {
  CreatePublicEventRequest,
  PublicEventFields,
} from "@mosaic/contracts";
import { Header } from "../../../components/Header";
import { PublicEventForm } from "../../../components/PublicEventForm";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";
import {
  eventRegistrationOutboxRepo,
  fingerprintEventMutation,
} from "../../../lib/offline/repositories/event-registration-outbox-repo";

export default function CreatePublicEventPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (payload: PublicEventFields) => {
    setError(null);
    if (!user || user.is_guest) {
      setError("A registered account is required to organize public Events.");
      return;
    }
    setIsSaving(true);
    try {
      const fingerprint = await fingerprintEventMutation(payload);
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          "new",
          "event_create",
          fingerprint,
        );
      const event = await api.createPublicEvent(
        payload as CreatePublicEventRequest,
        mutationId,
      );
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // The draft was saved even if local outbox cleanup is unavailable.
      }
      router.push(`/events/manage/${event.id}`);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The draft could not be saved. Try again.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container public-page__main--narrow">
        <Link href="/create" className="public-page__back">
          ← Create options
        </Link>
        <div className="public-page__heading">
          <span className="public-page__eyebrow">
            <CalendarPlus size={15} /> Organizer
          </span>
          <h1>Create a public Event</h1>
          <p>
            Save a private draft first, then review and publish it when you are
            ready.
          </p>
        </div>
        {!user && (
          <div className="public-event-state">
            Sign in to create and manage an Event.{" "}
            <Link href="/create?auth=1">Sign in or create an account</Link>
          </div>
        )}
        {user?.is_guest && (
          <div className="public-event-state">
            Event organizers need a registered account. Use the account menu to
            sign out, then sign in or register.{" "}
            <Link href="/create">Account options</Link>
          </div>
        )}
        {user && !user.is_guest && (
          <PublicEventForm
            isSaving={isSaving}
            error={error}
            submitLabel="Save draft"
            onSubmit={create}
          />
        )}
      </main>
    </div>
  );
}
