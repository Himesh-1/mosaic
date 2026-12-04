"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Compass,
  MessageSquare,
  Vote,
  Calendar,
  Wifi,
  Users,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Sparkles,
} from "lucide-react";
import { Button } from "./Button";

interface TourStep {
  title: string;
  badge: string;
  description: string;
  icon: any;
  targetTab?: string;
  highlightText?: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    title: "Welcome to your Space",
    badge: "Step 1 of 6",
    description:
      "A private, temporary shared world for real-world groups. Only invited participants with verified tokens or PINs can access this Space.",
    icon: Sparkles,
    highlightText: "Everything here is shared only with your private circle.",
  },
  {
    title: "Activity & Live Chat",
    badge: "Step 2 of 6",
    description:
      "Stay connected in real time. The Activity overview captures group milestones, while Chat offers fast messaging, emoji reactions, and typing presence.",
    icon: MessageSquare,
    targetTab: "chat",
    highlightText: "Real-time updates arrive instantly over authenticated WebSockets.",
  },
  {
    title: "Polls, Checklists & Decisions",
    badge: "Step 3 of 6",
    description:
      "Coordinate without friction in the Organize tab. Create group votes, keep track of shared packing lists, and record team decisions.",
    icon: Vote,
    targetTab: "organize",
    highlightText: "Poll votes automatically merge even during offline concurrency.",
  },
  {
    title: "Event OS & Scheduling",
    badge: "Step 4 of 6",
    description:
      "Manage trip itineraries, meeting checkpoints, and shared group expenses. Organizers can enable RSVPs for upcoming scheduled stops.",
    icon: Calendar,
    targetTab: "event",
    highlightText: "Keep everyone on schedule with precise timezones and addresses.",
  },
  {
    title: "Fast P2P Share & Offline Resiliency",
    badge: "Step 5 of 6",
    description:
      "Send large files directly browser-to-browser via encrypted WebRTC DataChannels. If your connection drops, Mosaic queues actions locally and syncs upon reconnecting.",
    icon: Wifi,
    highlightText: "Direct peer delivery avoids slow cloud uploads whenever peers are online.",
  },
  {
    title: "Invite Members & Stay in Sync",
    badge: "Step 6 of 6",
    description:
      "Share your private QR code, 6-digit PIN, or invite link to bring in friends. Check connection health or diagnostics anytime from the status pill in the header.",
    icon: Users,
    highlightText: "You're all set! Explore the Space or invite your first companion.",
  },
];

interface SpaceOnboardingTourProps {
  spaceId: string;
  userId?: string;
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab?: (tab: string) => void;
}

export const SpaceOnboardingTour: React.FC<SpaceOnboardingTourProps> = ({
  spaceId,
  userId,
  isOpen,
  onClose,
  onNavigateTab,
}) => {
  const [currentStepIndex, setCurrentStepIndex] = useState(0);

  useEffect(() => {
    if (isOpen) {
      setCurrentStepIndex(0);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const step = TOUR_STEPS[currentStepIndex];
  const Icon = step.icon;
  const isLastStep = currentStepIndex === TOUR_STEPS.length - 1;

  const handleNext = () => {
    if (isLastStep) {
      handleComplete();
    } else {
      const nextIndex = currentStepIndex + 1;
      setCurrentStepIndex(nextIndex);
      const nextStep = TOUR_STEPS[nextIndex];
      if (nextStep.targetTab && onNavigateTab) {
        onNavigateTab(nextStep.targetTab);
      }
    }
  };

  const handlePrev = () => {
    if (currentStepIndex > 0) {
      const prevIndex = currentStepIndex - 1;
      setCurrentStepIndex(prevIndex);
      const prevStep = TOUR_STEPS[prevIndex];
      if (prevStep.targetTab && onNavigateTab) {
        onNavigateTab(prevStep.targetTab);
      }
    }
  };

  const handleComplete = () => {
    try {
      const key = `mosaic_tour_completed_${spaceId}_${userId || "guest"}`;
      localStorage.setItem(key, "true");
    } catch {
      // LocalStorage error handled
    }
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="tour-dialog-title"
      style={{
        position: "fixed",
        bottom: "24px",
        right: "24px",
        zIndex: "var(--mosaic-z-modal)",
        width: "calc(100vw - 48px)",
        maxWidth: "420px",
        backgroundColor: "var(--mosaic-color-surface-base)",
        borderRadius: "var(--mosaic-radius-lg)",
        boxShadow: "var(--mosaic-shadow-lg)",
        border: "1px solid var(--mosaic-color-border-subtle)",
        overflow: "hidden",
        animation: "mosaicFadeIn 0.2s ease-out",
      }}
    >
      {/* Top Banner */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "12px 16px",
          backgroundColor: "var(--mosaic-color-brand-subtle)",
          borderBottom: "1px solid var(--mosaic-color-border-subtle)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "var(--mosaic-color-brand-strong)",
              textTransform: "uppercase",
              letterSpacing: "0.5px",
            }}
          >
            {step.badge}
          </span>
        </div>
        <button
          onClick={handleComplete}
          aria-label="Skip onboarding tour"
          style={{
            background: "none",
            border: "none",
            color: "var(--mosaic-color-text-secondary)",
            cursor: "pointer",
            padding: "2px",
            display: "flex",
            alignItems: "center",
          }}
        >
          <X size={18} />
        </button>
      </div>

      {/* Body Content */}
      <div style={{ padding: "18px 20px" }}>
        <div style={{ display: "flex", alignItems: "flex-start", gap: "14px" }}>
          <div
            style={{
              padding: "10px",
              borderRadius: "var(--mosaic-radius-md)",
              backgroundColor: "var(--mosaic-color-brand-subtle)",
              color: "var(--mosaic-color-brand-primary)",
              flexShrink: 0,
            }}
          >
            <Icon size={24} />
          </div>
          <div>
            <h3
              id="tour-dialog-title"
              style={{
                fontSize: "1.0625rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-primary)",
                marginBottom: "6px",
              }}
            >
              {step.title}
            </h3>
            <p
              style={{
                fontSize: "0.875rem",
                color: "var(--mosaic-color-text-secondary)",
                lineHeight: "1.45",
                margin: "0 0 10px 0",
              }}
            >
              {step.description}
            </p>
            {step.highlightText && (
              <div
                style={{
                  fontSize: "0.8125rem",
                  padding: "6px 10px",
                  borderRadius: "var(--mosaic-radius-sm)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  color: "var(--mosaic-color-brand-strong)",
                  fontWeight: 500,
                }}
              >
                {step.highlightText}
              </div>
            )}
          </div>
        </div>

        {/* Footer Navigation */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: "18px",
            paddingTop: "14px",
            borderTop: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          {/* Step Dots */}
          <div style={{ display: "flex", gap: "5px" }}>
            {TOUR_STEPS.map((_, idx) => (
              <div
                key={idx}
                style={{
                  width: idx === currentStepIndex ? "16px" : "6px",
                  height: "6px",
                  borderRadius: "3px",
                  backgroundColor:
                    idx === currentStepIndex
                      ? "var(--mosaic-color-brand-primary)"
                      : "var(--mosaic-color-border-subtle)",
                  transition: "all 0.2s ease",
                }}
              />
            ))}
          </div>

          <div style={{ display: "flex", gap: "8px" }}>
            {currentStepIndex > 0 && (
              <Button variant="secondary" size="sm" onClick={handlePrev}>
                <ArrowLeft size={14} />
                <span>Back</span>
              </Button>
            )}
            <Button variant="primary" size="sm" onClick={handleNext}>
              <span>{isLastStep ? "Got it" : "Next"}</span>
              {!isLastStep && <ArrowRight size={14} />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};
