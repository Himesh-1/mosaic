"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Ticket as TicketIcon } from "lucide-react";
import type {
  CreateTicketOrderRequest,
  TicketOrderResponse,
} from "@mosaic/contracts";
import { AuthModal } from "./AuthModal";
import { Button } from "./Button";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import {
  eventRegistrationOutboxRepo,
  fingerprintEventMutation,
} from "../lib/offline/repositories/event-registration-outbox-repo";

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(minor / 100);

export function PublicTicketPicker({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<TicketOrderResponse | null>(null);
  const typesQuery = useQuery({
    queryKey: ["public-ticket-types", eventId],
    queryFn: () => api.listPublicTicketTypes(eventId),
    enabled: Boolean(eventId),
  });
  const ticketTypes = typesQuery.data?.items ?? [];
  const selected = ticketTypes.filter((item) => (quantities[item.id] ?? 0) > 0);
  const selectedCount = selected.reduce(
    (sum, item) => sum + (quantities[item.id] ?? 0),
    0,
  );
  const totalMinor = useMemo(
    () =>
      selected.reduce(
        (sum, item) => sum + item.price_minor * (quantities[item.id] ?? 0),
        0,
      ),
    [quantities, selected],
  );
  const hasPaidTicket = selected.some((item) => item.price_minor > 0);
  const paidCheckoutUnavailable =
    hasPaidTicket && !selected.every((item) => item.payment_available);

  const updateQuantity = (
    ticketTypeId: string,
    value: number,
    maximum: number,
  ) => {
    setOrder(null);
    setQuantities((current) => ({
      ...current,
      [ticketTypeId]: Math.max(0, Math.min(maximum, Math.floor(value) || 0)),
    }));
  };

  const claimTickets = async () => {
    setError(null);
    if (!user || user.is_guest) {
      setIsAuthOpen(true);
      return;
    }
    if (!selected.length || selectedCount > 10) return;
    const payload: CreateTicketOrderRequest = {
      items: selected.map((item) => ({
        ticket_type_id: item.id,
        quantity: quantities[item.id] ?? 0,
      })),
    };
    setIsSubmitting(true);
    try {
      const fingerprint = await fingerprintEventMutation(payload);
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          eventId,
          "ticket_checkout",
          fingerprint,
        );
      const result = await api.createTicketOrder(eventId, payload, mutationId);
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        // The order is durable; a leftover retry key is harmless and replay-safe.
      }
      setOrder(result);
      setQuantities({});
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["public-ticket-types", eventId],
        }),
        queryClient.invalidateQueries({ queryKey: ["my-event-tickets"] }),
        queryClient.invalidateQueries({ queryKey: ["my-event-orders"] }),
      ]);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Your order could not be completed. Try again.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="ticket-picker" aria-labelledby="ticket-picker-title">
      <div className="ticket-picker__heading">
        <span className="public-event__eyebrow">
          <TicketIcon size={15} /> Tickets
        </span>
        <h2 id="ticket-picker-title">Choose your tickets</h2>
        <p>
          Ticket orders are saved to your account and grant you access to the
          Event Space.
        </p>
      </div>
      {typesQuery.isLoading && <p role="status">Loading ticket types…</p>}
      {typesQuery.isError && (
        <div className="public-event-state--error" role="alert">
          Ticket types could not be loaded.{" "}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => typesQuery.refetch()}
          >
            Retry
          </Button>
        </div>
      )}
      {!typesQuery.isLoading &&
        !typesQuery.isError &&
        ticketTypes.length === 0 && (
          <p className="ticket-picker__empty">
            Tickets are not available for this Event yet.
          </p>
        )}
      {ticketTypes.map((item) => {
        const available = item.sales_status === "on_sale";
        const quantity = quantities[item.id] ?? 0;
        return (
          <article className="ticket-option" key={item.id}>
            <div className="ticket-option__details">
              <h3>{item.name}</h3>
              {item.description && <p>{item.description}</p>}
              <strong>
                {item.price_minor === 0 ? "Free" : formatINR(item.price_minor)}
              </strong>
              <small>
                {item.sales_status === "on_sale"
                  ? `${item.available_quantity} available`
                  : item.sales_status === "upcoming"
                    ? "Sales start soon"
                    : item.sales_status === "sold_out"
                      ? "Sold out"
                      : "Sales closed"}
              </small>
            </div>
            {available && (
              <label className="ticket-option__quantity">
                <span>Quantity</span>
                <input
                  type="number"
                  min={0}
                  max={Math.min(
                    item.available_quantity,
                    item.max_per_order,
                    item.max_per_attendee,
                    10,
                  )}
                  value={quantity}
                  onChange={(event) =>
                    updateQuantity(
                      item.id,
                      Number(event.target.value),
                      Math.min(
                        item.available_quantity,
                        item.max_per_order,
                        item.max_per_attendee,
                        10,
                      ),
                    )
                  }
                  aria-label={`${item.name} quantity`}
                />
              </label>
            )}
          </article>
        );
      })}
      {selected.length > 0 && !order && (
        <div className="ticket-picker__summary">
          <h3>Order summary</h3>
          {selected.map((item) => (
            <p key={item.id}>
              {item.name} × {quantities[item.id]}{" "}
              <span>{formatINR(item.price_minor * quantities[item.id])}</span>
            </p>
          ))}
          <strong className="ticket-picker__total">
            Total <span>{formatINR(totalMinor)}</span>
          </strong>
          {totalMinor === 0 && (
            <small>
              No payment is due. Your free ticket will be issued immediately.
            </small>
          )}
          {paidCheckoutUnavailable && (
            <div className="ticket-picker__notice" role="status">
              Paid checkout is not enabled yet. Mosaic has not selected a
              payment provider; no charge will be attempted.
            </div>
          )}
          {selectedCount > 10 && (
            <div role="alert">Choose no more than 10 tickets in one order.</div>
          )}
          <Button
            onClick={claimTickets}
            isLoading={isSubmitting}
            disabled={
              isSubmitting ||
              selectedCount === 0 ||
              selectedCount > 10 ||
              paidCheckoutUnavailable
            }
          >
            {totalMinor === 0 ? "Get free tickets" : "Continue to checkout"}
          </Button>
        </div>
      )}
      {error && (
        <p className="ticket-picker__error" role="alert">
          {error}
        </p>
      )}
      {order && (
        <div className="ticket-picker__success" role="status">
          <h3>Your tickets are ready</h3>
          <p>
            Order {order.public_reference} · {order.tickets.length} ticket
            {order.tickets.length === 1 ? "" : "s"}
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "12px", alignItems: "center" }}>
            {order.associated_space_id && (
              <Link
                href={`/spaces/${encodeURIComponent(order.associated_space_id)}`}
                className="button button--primary"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  textDecoration: "none",
                  fontWeight: 600,
                  padding: "8px 16px",
                }}
              >
                Registration Confirmed! Enter Pre-Event Space →
              </Link>
            )}
            {order.tickets[0] && (
              <Link href={`/tickets/${encodeURIComponent(order.tickets[0].id)}`}>
                Open your ticket
              </Link>
            )}
            <Link href="/plans">View My Plans</Link>
          </div>
        </div>
      )}
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
    </section>
  );
}
