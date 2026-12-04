"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, Check, Layers3, Plus, Settings2, Zap } from "lucide-react";
import { Header } from "../../components/Header";
import { AuthModal } from "../../components/AuthModal";
import { CreateSpaceModal } from "../../components/CreateSpaceModal";
import { Button } from "../../components/Button";
import { useAuth } from "../../context/AuthContext";

export default function CreatePage() {
  const { user } = useAuth();
  const router = useRouter();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isSpaceOpen, setIsSpaceOpen] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("auth") === "1")
      setIsAuthOpen(true);
  }, []);

  const createSpace = () => {
    if (!user) setIsAuthOpen(true);
    else setIsSpaceOpen(true);
  };
  const createEvent = () => {
    if (!user) setIsAuthOpen(true);
    else if (user.is_guest) setIsAuthOpen(true);
    else router.push("/events/create");
  };

  return (
    <div className="public-page">
      <Header onOpenAuth={() => setIsAuthOpen(true)} />
      <main className="public-page__main container create-page-shell">
        <div className="public-page__heading create-page-heading">
          <span className="public-page__eyebrow">
            <Plus size={15} aria-hidden="true" /> Create
          </span>
          <h1>What would you like to start?</h1>
          <p>
            Pick a private Space for your group, or publish a public Event page
            people can discover and register for.
          </p>
        </div>

        <div className="create-choice-grid">
          <section className="create-choice-card">
            <div className="create-choice-card__top">
              <div className="create-choice-card__icon">
                <Layers3 size={22} aria-hidden="true" />
              </div>
              <span className="create-choice-card__badge">Invite-only</span>
            </div>
            <h2>Create a Space</h2>
            <p>
              A private, temporary hub for trips, hackathons, celebrations, or
              teams to coordinate together.
            </p>
            <ul className="create-choice-card__list">
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Join via QR code, link, or 4-digit PIN</span>
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Live chat, polls, checklists &amp; shared gallery</span>
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Direct browser file transfer &amp; offline queue</span>
              </li>
            </ul>
            <div className="create-choice-card__cta">
              <Button onClick={createSpace} size="md">
                Create a Space
              </Button>
            </div>
          </section>

          <section className="create-choice-card create-choice-card--event">
            <div className="create-choice-card__top">
              <div className="create-choice-card__icon create-choice-card__icon--event">
                <CalendarDays size={22} aria-hidden="true" />
              </div>
              <span className="create-choice-card__badge create-choice-card__badge--event">
                Public catalog
              </span>
            </div>
            <h2>Create a public Event</h2>
            <p>
              Publish a shareable event page with schedule details, venue,
              registration, and entry passes.
            </p>
            <ul className="create-choice-card__list">
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Listed in Mosaic Discover by city &amp; category</span>
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Open or approval-based attendee registration</span>
              </li>
              <li>
                <Check size={14} aria-hidden="true" />
                <span>Signed QR entry passes &amp; door validation</span>
              </li>
            </ul>
            {user?.is_guest && (
              <p className="create-choice-card__hint" role="status">
                Event organizers need a registered account. Sign out, then
                create or sign in to an account.
              </p>
            )}
            <div className="create-choice-card__cta">
              <Button onClick={createEvent} variant="secondary" size="md">
                Create an Event
              </Button>
            </div>
          </section>
        </div>

        <div className="create-page-footer-link">
          <Link className="public-page__secondary-link" href="/drop">
            <Zap size={16} aria-hidden="true" />
            Need to beam a file fast? Open QuickDrop →
          </Link>
          {user && !user.is_guest && (
            <Link className="public-page__secondary-link" href="/events/mine">
              <Settings2 size={16} aria-hidden="true" />
              Manage my Events
            </Link>
          )}
        </div>
      </main>
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      <CreateSpaceModal
        isOpen={isSpaceOpen}
        onClose={() => setIsSpaceOpen(false)}
      />
    </div>
  );
}
