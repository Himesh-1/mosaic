"use client";

import React, { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type {
  OrganizerPublicEventResponse,
  PublicEventFields,
} from "@mosaic/contracts";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import { Button } from "./Button";

interface FormState {
  title: string;
  shortDescription: string;
  description: string;
  category: string;
  tags: string;
  bannerUrl: string;
  startsAt: string;
  endsAt: string;
  timeZone: string;
  venueName: string;
  address: string;
  city: string;
  region: string;
  country: string;
  associatedSpaceId: string;
  visibility: "public" | "private";
  registrationPolicy: "disabled" | "open" | "approval";
}

function localDateTime(value: Date): string {
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function fromEvent(event: OrganizerPublicEventResponse): FormState {
  return {
    title: event.title,
    shortDescription: event.short_description || "",
    description: event.description || "",
    category: event.category || "",
    tags: (event.tags || []).join(", "),
    bannerUrl: event.banner_url || "",
    startsAt: localDateTime(new Date(event.starts_at)),
    endsAt: localDateTime(new Date(event.ends_at)),
    timeZone: event.time_zone,
    venueName: event.venue_name || "",
    address: event.address || "",
    city: event.city || "",
    region: event.region || "",
    country: event.country || "",
    associatedSpaceId: event.associated_space_id || "",
    visibility: event.visibility,
    registrationPolicy: event.registration_policy,
  };
}

function defaultState(): FormState {
  const starts = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  starts.setMinutes(0, 0, 0);
  const ends = new Date(starts.getTime() + 2 * 60 * 60 * 1000);
  return {
    title: "",
    shortDescription: "",
    description: "",
    category: "",
    tags: "",
    bannerUrl: "",
    startsAt: localDateTime(starts),
    endsAt: localDateTime(ends),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    venueName: "",
    address: "",
    city: "",
    region: "",
    country: "",
    associatedSpaceId: "",
    visibility: "public",
    registrationPolicy: "disabled",
  };
}

export function PublicEventForm({
  event,
  isSaving,
  error,
  submitLabel,
  onSubmit,
}: {
  event?: OrganizerPublicEventResponse;
  isSaving: boolean;
  error?: string | null;
  submitLabel: string;
  onSubmit: (payload: PublicEventFields) => Promise<void>;
}) {
  const { user } = useAuth();
  const [form, setForm] = useState<FormState>(() =>
    event ? fromEvent(event) : defaultState(),
  );
  const zoneLabel = useMemo(
    () => form.timeZone.replace(/_/g, " "),
    [form.timeZone],
  );
  const { data: spaces = [], isLoading: spacesLoading } = useQuery({
    queryKey: ["my-spaces"],
    queryFn: api.getMySpaces,
    enabled: Boolean(user && !user.is_guest),
  });
  const hostSpaces = spaces.filter(
    (space) => space.current_role === "host" && space.status === "active",
  );

  const set = (field: keyof FormState, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (eventObject: React.FormEvent<HTMLFormElement>) => {
    eventObject.preventDefault();
    const payload: PublicEventFields = {
      title: form.title.trim(),
      short_description: form.shortDescription.trim() || null,
      description: form.description.trim() || null,
      category: form.category.trim() || null,
      tags: form.tags
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
      banner_url: form.bannerUrl.trim() || null,
      starts_at: new Date(form.startsAt).toISOString(),
      ends_at: new Date(form.endsAt).toISOString(),
      time_zone: form.timeZone,
      venue_name: form.venueName.trim() || null,
      address: form.address.trim() || null,
      city: form.city.trim() || null,
      region: form.region.trim() || null,
      country: form.country.trim() || null,
      associated_space_id: form.associatedSpaceId || null,
      visibility: form.visibility,
      registration_policy: form.registrationPolicy,
    };
    await onSubmit(payload);
  };

  return (
    <form className="public-event-form" onSubmit={submit}>
      {error && (
        <div className="public-event-form__error" role="alert">
          {error}
        </div>
      )}
      <section
        className="public-event-form__section"
        aria-labelledby="event-basics-heading"
      >
        <h2 id="event-basics-heading">Event details</h2>
        <label className="public-event-field">
          <span>Event title</span>
          <input
            required
            minLength={2}
            maxLength={200}
            value={form.title}
            onChange={(e) => set("title", e.target.value)}
          />
        </label>
        <label className="public-event-field">
          <span>Short description</span>
          <input
            maxLength={500}
            value={form.shortDescription}
            onChange={(e) => set("shortDescription", e.target.value)}
          />
        </label>
        <label className="public-event-field">
          <span>Full description</span>
          <textarea
            rows={5}
            maxLength={10000}
            value={form.description}
            onChange={(e) => set("description", e.target.value)}
          />
        </label>
        <div className="public-event-form__row">
          <label className="public-event-field">
            <span>Category</span>
            <input
              maxLength={80}
              value={form.category}
              onChange={(e) => set("category", e.target.value)}
              placeholder="For example, Workshop"
            />
          </label>
          <label className="public-event-field">
            <span>Tags</span>
            <input
              value={form.tags}
              onChange={(e) => set("tags", e.target.value)}
              placeholder="Comma separated, up to 8"
            />
          </label>
        </div>
        <div className="public-event-field">
          <span>Banner image (optional)</span>
          <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
            <input
              type="text"
              style={{ flex: "1 1 240px" }}
              value={form.bannerUrl.startsWith("data:") ? "[Uploaded image ready]" : form.bannerUrl}
              onChange={(e) => set("bannerUrl", e.target.value)}
              placeholder="Paste image URL (https://...) or upload a cover"
            />
            <label className="button button--secondary button--sm" style={{ cursor: "pointer" }}>
              Upload Cover
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                style={{ display: "none" }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const dataUrl = reader.result as string;
                    const img = new window.Image();
                    img.onload = () => {
                      const maxW = 1200;
                      const scale = img.width > maxW ? maxW / img.width : 1;
                      const canvas = document.createElement("canvas");
                      canvas.width = Math.round(img.width * scale);
                      canvas.height = Math.round(img.height * scale);
                      const ctx = canvas.getContext("2d");
                      if (ctx) {
                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                        set("bannerUrl", canvas.toDataURL("image/jpeg", 0.84));
                      } else {
                        set("bannerUrl", dataUrl);
                      }
                    };
                    img.onerror = () => set("bannerUrl", dataUrl);
                    img.src = dataUrl;
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
            {form.bannerUrl && (
              <button
                type="button"
                className="button button--ghost button--sm"
                onClick={() => set("bannerUrl", "")}
              >
                Remove
              </button>
            )}
          </div>
          {form.bannerUrl && (
            <div
              style={{
                marginTop: "8px",
                borderRadius: "12px",
                overflow: "hidden",
                maxHeight: "180px",
                border: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              <img
                src={form.bannerUrl}
                alt="Event banner preview"
                style={{ width: "100%", height: "160px", objectFit: "cover", display: "block" }}
              />
            </div>
          )}
        </div>
      </section>

      <section
        className="public-event-form__section"
        aria-labelledby="event-time-heading"
      >
        <h2 id="event-time-heading">Date and time</h2>
        <p className="public-event-form__hint">
          Times are entered in your device time zone:{" "}
          <strong>{zoneLabel}</strong>.
        </p>
        <div className="public-event-form__row">
          <label className="public-event-field">
            <span>Starts</span>
            <input
              type="datetime-local"
              required
              value={form.startsAt}
              onChange={(e) => set("startsAt", e.target.value)}
            />
          </label>
          <label className="public-event-field">
            <span>Ends</span>
            <input
              type="datetime-local"
              required
              value={form.endsAt}
              onChange={(e) => set("endsAt", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section
        className="public-event-form__section"
        aria-labelledby="event-location-heading"
      >
        <h2 id="event-location-heading">Location</h2>
        <div className="public-event-form__row">
          <label className="public-event-field">
            <span>Venue name</span>
            <input
              maxLength={200}
              value={form.venueName}
              onChange={(e) => set("venueName", e.target.value)}
            />
          </label>
          <label className="public-event-field">
            <span>City</span>
            <input
              maxLength={120}
              value={form.city}
              onChange={(e) => set("city", e.target.value)}
            />
          </label>
        </div>
        <label className="public-event-field">
          <span>Address or location details</span>
          <input
            maxLength={300}
            value={form.address}
            onChange={(e) => set("address", e.target.value)}
          />
        </label>
        <div className="public-event-form__row">
          <label className="public-event-field">
            <span>Region</span>
            <input
              maxLength={120}
              value={form.region}
              onChange={(e) => set("region", e.target.value)}
            />
          </label>
          <label className="public-event-field">
            <span>Country</span>
            <input
              maxLength={120}
              value={form.country}
              onChange={(e) => set("country", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section
        className="public-event-form__section"
        aria-labelledby="event-privacy-heading"
      >
        <h2 id="event-privacy-heading">Visibility and planning</h2>
        <label className="public-event-field">
          <span>Who can discover this Event?</span>
          <select
            value={form.visibility}
            onChange={(e) => set("visibility", e.target.value)}
          >
            <option value="public">
              Public — eligible for Discover when published
            </option>
            <option value="private">Private — only listed for me</option>
          </select>
        </label>
        <label className="public-event-field">
          <span>Registration</span>
          <select
            value={form.registrationPolicy}
            onChange={(e) =>
              set(
                "registrationPolicy",
                e.target.value as FormState["registrationPolicy"],
              )
            }
          >
            <option value="disabled">
              Disabled — visitors cannot register
            </option>
            <option value="open">
              Open — confirm registrations automatically
            </option>
            <option value="approval">
              Organizer approval — review each request
            </option>
          </select>
          <small>
            Registration is free. It closes when the Event starts. No attendee
            email or private Space details are shared with organizers.
          </small>
        </label>
        <label className="public-event-field">
          <span>Optional private planning Space</span>
          <select
            value={form.associatedSpaceId}
            onChange={(e) => set("associatedSpaceId", e.target.value)}
            disabled={spacesLoading}
          >
            <option value="">No associated Space</option>
            {hostSpaces.map((space) => (
              <option key={space.id} value={space.id}>
                {space.title}
              </option>
            ))}
          </select>
          <small>
            Visitors to the public Event never receive access to this Space.
          </small>
        </label>
      </section>
      <div className="public-event-form__actions">
        <Button type="submit" isLoading={isSaving}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
