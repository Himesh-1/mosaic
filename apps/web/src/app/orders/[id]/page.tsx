"use client";

import React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Header } from "../../../components/Header";
import { Button } from "../../../components/Button";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
    minor / 100,
  );

export default function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading: authLoading } = useAuth();
  const query = useQuery({
    queryKey: ["my-event-order", id],
    queryFn: () => api.getMyOrder(id),
    enabled: Boolean(id && user && !user.is_guest),
  });
  const order = query.data;

  return (
    <div className="public-page">
      <Header />
      <main className="public-page__main container public-page__main--narrow">
        <Link href="/plans" className="public-page__back">
          ← My Plans
        </Link>
        {authLoading && <p role="status">Checking your account…</p>}
        {!authLoading && !user && (
          <p>
            Sign in to view your orders.{" "}
            <Link href="/create?auth=1">Sign in</Link>
          </p>
        )}
        {user?.is_guest && (
          <p>A registered account is required to view orders.</p>
        )}
        {query.isLoading && user && !user.is_guest && (
          <p role="status">Loading order…</p>
        )}
        {query.isError && (
          <div role="alert">
            This order could not be loaded for your account.{" "}
            <Button variant="secondary" onClick={() => query.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {order && (
          <article className="order-detail-card">
            <span className="public-event__eyebrow">Event order</span>
            <h1>{order.event_title}</h1>
            <p>
              Order reference <strong>{order.public_reference}</strong>
            </p>
            <p>
              Status <strong>{order.status}</strong>
              {order.payment_status && ` · Payment ${order.payment_status}`}
            </p>
            <div className="order-detail-card__items">
              {order.items.map((item) => (
                <div key={item.ticket_type_id}>
                  <span>
                    {item.ticket_name} × {item.quantity}
                  </span>
                  <span>{formatINR(item.line_total_minor)}</span>
                </div>
              ))}
            </div>
            <div className="order-detail-card__total">
              <span>Total paid</span>
              <strong>{formatINR(order.total_minor)}</strong>
            </div>
            {order.payment_status == null && order.total_minor === 0 && (
              <p>No payment was required for this free ticket order.</p>
            )}
            <h2>Tickets</h2>
            {order.tickets.length === 0 ? (
              <p>No tickets have been issued for this order.</p>
            ) : (
              <ul>
                {order.tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <Link href={`/tickets/${encodeURIComponent(ticket.id)}`}>
                      {ticket.ticket_type_name} · {ticket.public_reference} ·{" "}
                      {ticket.status}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </article>
        )}
      </main>
    </div>
  );
}
