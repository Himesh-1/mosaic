"use client";

import React, { FormEvent, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Button } from "./Button";
import { api } from "../lib/api";
import type {
  CreateTicketTypeRequest,
  UpdateTicketTypeRequest,
} from "@mosaic/contracts";
import {
  eventRegistrationOutboxRepo,
  fingerprintEventMutation,
} from "../lib/offline/repositories/event-registration-outbox-repo";

type TicketForm = {
  name: string;
  description: string;
  price: string;
  quantity: string;
  maxPerOrder: string;
  maxPerAttendee: string;
  salesStartsAt: string;
  salesEndsAt: string;
  enabled: boolean;
};

const emptyForm: TicketForm = {
  name: "General Admission",
  description: "",
  price: "0",
  quantity: "50",
  maxPerOrder: "10",
  maxPerAttendee: "10",
  salesStartsAt: "",
  salesEndsAt: "",
  enabled: true,
};

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    minor / 100,
  );

function localDateInput(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

function toMinor(amount: string) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(amount)) return null;
  const [whole, fraction = ""] = amount.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function EventTicketManager({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const { confirm, toast } = useToast();
  const client = useQueryClient();
  const [form, setForm] = useState<TicketForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const types = useQuery({
    queryKey: ["managed-ticket-types", eventId],
    queryFn: () => api.listManagedTicketTypes(eventId),
    enabled: Boolean(user && !user.is_guest && eventId),
  });
  const summary = useQuery({
    queryKey: ["ticketing-summary", eventId],
    queryFn: () => api.getTicketingSummary(eventId),
    enabled: Boolean(user && !user.is_guest && eventId),
  });
  const tickets = useQuery({
    queryKey: ["event-issued-tickets", eventId],
    queryFn: () => api.listEventTickets(eventId, 50, 0),
    enabled: Boolean(user && !user.is_guest && eventId),
  });

  const reset = () => {
    setForm(emptyForm);
    setEditingId(null);
  };

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["managed-ticket-types", eventId] }),
      client.invalidateQueries({ queryKey: ["public-ticket-types", eventId] }),
      client.invalidateQueries({ queryKey: ["ticketing-summary", eventId] }),
      client.invalidateQueries({ queryKey: ["event-issued-tickets", eventId] }),
    ]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!user || user.is_guest) return;
    setError(null);
    setFeedback(null);
    const priceMinor = toMinor(form.price.trim());
    if (priceMinor === null) {
      setError("Enter a price with up to two decimal places.");
      return;
    }
    const payload: CreateTicketTypeRequest = {
      name: form.name.trim(),
      description: form.description.trim() || null,
      price_minor: priceMinor,
      currency: "INR",
      quantity_total: Number(form.quantity),
      max_per_order: Number(form.maxPerOrder),
      max_per_attendee: Number(form.maxPerAttendee),
      sales_starts_at: form.salesStartsAt
        ? new Date(form.salesStartsAt).toISOString()
        : null,
      sales_ends_at: form.salesEndsAt
        ? new Date(form.salesEndsAt).toISOString()
        : null,
      enabled: form.enabled,
    };
    setBusy(true);
    try {
      const fingerprint = await fingerprintEventMutation(payload);
      const action = editingId ? "ticket_type_update" : "ticket_type_create";
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          eventId,
          action,
          `${editingId ?? "new"}:${fingerprint}`,
        );
      if (editingId) {
        const update: UpdateTicketTypeRequest = payload;
        await api.updateTicketType(eventId, editingId, update, mutationId);
      } else {
        await api.createTicketType(eventId, payload, mutationId);
      }
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        /* The server mutation already committed. */
      }
      reset();
      setFeedback(editingId ? "Ticket type updated." : "Ticket type created.");
      await invalidate();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Ticket type could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  };

  const edit = (
    ticketType: NonNullable<typeof types.data>["items"][number],
  ) => {
    setEditingId(ticketType.id);
    setForm({
      name: ticketType.name,
      description: ticketType.description ?? "",
      price: (ticketType.price_minor / 100).toFixed(2),
      quantity: String(ticketType.quantity_total),
      maxPerOrder: String(ticketType.max_per_order),
      maxPerAttendee: String(ticketType.max_per_attendee),
      salesStartsAt: localDateInput(ticketType.sales_starts_at),
      salesEndsAt: localDateInput(ticketType.sales_ends_at),
      enabled: ticketType.enabled,
    });
    document
      .getElementById("ticket-type-form")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const revoke = async (ticketId: string, reference: string) => {
    if (!user) return;
    const ok = await confirm({
      title: "Revoke Free Ticket",
      message: `Are you sure you want to revoke ticket ${reference}? This cannot be undone.`,
      confirmLabel: "Revoke Ticket",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    setFeedback(null);
    try {
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          eventId,
          "ticket_revoke",
          ticketId,
        );
      await api.revokeTicket(eventId, ticketId, mutationId);
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        /* Keep the committed result visible. */
      }
      setFeedback(`Ticket ${reference} revoked.`);
      await invalidate();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Ticket could not be revoked.",
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      className="event-ticket-manager"
      aria-labelledby="event-ticket-manager-title"
    >
      <div className="event-ticket-manager__heading">
        <div>
          <span className="public-event__eyebrow">Ticketing</span>
          <h2 id="event-ticket-manager-title">Tickets and inventory</h2>
          <p>
            Prices are stored in INR paise. Existing orders keep their original
            price and ticket name.
          </p>
        </div>
        <Link href={`/events/manage/${encodeURIComponent(eventId)}/validate`}>
          Open ticket validation
        </Link>
      </div>
      {feedback && (
        <p className="public-event-form__success" role="status">
          {feedback}
        </p>
      )}
      {error && (
        <p className="ticket-picker__error" role="alert">
          {error}
        </p>
      )}
      {summary.data && (
        <div className="ticketing-summary" aria-label="Ticket sales summary">
          <div>
            <strong>{summary.data.orders_completed}</strong>
            <span>completed orders</span>
          </div>
          <div>
            <strong>{formatINR(summary.data.gross_minor)}</strong>
            <span>gross ticket value</span>
          </div>
          <div>
            <strong>
              {summary.data.ticket_types.reduce(
                (sum, item) => sum + item.issued,
                0,
              )}
            </strong>
            <span>issued</span>
          </div>
          <div>
            <strong>
              {summary.data.ticket_types.reduce(
                (sum, item) => sum + item.ticket_type.available_quantity,
                0,
              )}
            </strong>
            <span>remaining</span>
          </div>
        </div>
      )}
      {types.isLoading && <p role="status">Loading ticket types…</p>}
      {types.isError && (
        <p role="alert">
          Ticket types could not be loaded.{" "}
          <Button variant="secondary" size="sm" onClick={() => types.refetch()}>
            Retry
          </Button>
        </p>
      )}
      {types.data?.items.map((item) => (
        <article className="managed-ticket-type" key={item.id}>
          <div>
            <span
              className={`public-event-status public-event-status--${item.sales_status}`}
            >
              {item.sales_status.replace("_", " ")}
            </span>
            <h3>
              {item.name} · {formatINR(item.price_minor)}
            </h3>
            {item.description && <p>{item.description}</p>}
            <small>
              {item.available_quantity} of {item.quantity_total} available · up
              to {item.max_per_attendee} per attendee
            </small>
          </div>
          <Button variant="secondary" size="sm" onClick={() => edit(item)}>
            Edit
          </Button>
        </article>
      ))}
      <form
        id="ticket-type-form"
        className="ticket-type-form"
        onSubmit={submit}
      >
        <h3>{editingId ? "Edit ticket type" : "Create a ticket type"}</h3>
        <label>
          Name
          <input
            required
            minLength={2}
            maxLength={80}
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          Description
          <textarea
            maxLength={500}
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
          />
        </label>
        <div className="ticket-type-form__grid">
          <label>
            Price (INR)
            <input
              required
              inputMode="decimal"
              value={form.price}
              onChange={(e) => setForm({ ...form, price: e.target.value })}
              aria-describedby="ticket-price-note"
            />
            <small id="ticket-price-note">
              Enter 0 for a free ticket. No extra fees are added.
            </small>
          </label>
          <label>
            Total quantity
            <input
              required
              type="number"
              min={0}
              max={1000000}
              value={form.quantity}
              onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            />
          </label>
          <label>
            Max per order
            <input
              required
              type="number"
              min={1}
              max={10}
              value={form.maxPerOrder}
              onChange={(e) =>
                setForm({ ...form, maxPerOrder: e.target.value })
              }
            />
          </label>
          <label>
            Max per attendee
            <input
              required
              type="number"
              min={1}
              max={20}
              value={form.maxPerAttendee}
              onChange={(e) =>
                setForm({ ...form, maxPerAttendee: e.target.value })
              }
            />
          </label>
          <label>
            Sales start
            <input
              type="datetime-local"
              value={form.salesStartsAt}
              onChange={(e) =>
                setForm({ ...form, salesStartsAt: e.target.value })
              }
            />
          </label>
          <label>
            Sales end
            <input
              type="datetime-local"
              value={form.salesEndsAt}
              onChange={(e) =>
                setForm({ ...form, salesEndsAt: e.target.value })
              }
            />
          </label>
        </div>
        <label className="ticket-type-form__toggle">
          <input
            type="checkbox"
            checked={form.enabled}
            onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
          />{" "}
          Ticket sales enabled
        </label>
        <div className="ticket-type-form__actions">
          <Button type="submit" isLoading={busy}>
            {editingId ? "Save ticket type" : "Create ticket type"}
          </Button>
          {editingId && (
            <Button type="button" variant="secondary" onClick={reset}>
              Stop editing
            </Button>
          )}
        </div>
      </form>
      <section
        className="event-issued-tickets"
        aria-labelledby="event-issued-tickets-title"
      >
        <h3 id="event-issued-tickets-title">Issued tickets</h3>
        {tickets.isLoading && <p role="status">Loading issued tickets…</p>}
        {tickets.isError && (
          <p role="alert">
            Issued tickets could not be loaded.{" "}
            <Button
              variant="secondary"
              size="sm"
              onClick={() => tickets.refetch()}
            >
              Retry
            </Button>
          </p>
        )}
        {tickets.data?.items.length === 0 && (
          <p>No tickets have been issued yet.</p>
        )}
        {tickets.data?.items.map((ticket) => (
          <article className="issued-ticket-row" key={ticket.id}>
            <div>
              <strong>{ticket.attendee_name}</strong>
              <span>
                {ticket.ticket_type_name} · {ticket.public_reference}
              </span>
              <small>
                {ticket.status}
                {ticket.validated_at
                  ? ` · validated ${new Date(ticket.validated_at).toLocaleString()}`
                  : ""}
              </small>
            </div>
            {ticket.status === "issued" && (
              <Button
                variant="danger"
                size="sm"
                disabled={busy}
                onClick={() => revoke(ticket.id, ticket.public_reference)}
              >
                Revoke
              </Button>
            )}
          </article>
        ))}
        {tickets.data && tickets.data.total > tickets.data.items.length && (
          <small>
            Showing the latest {tickets.data.items.length} of{" "}
            {tickets.data.total} tickets. Validation history remains available
            on the organizer screen.
          </small>
        )}
      </section>
    </section>
  );
}
