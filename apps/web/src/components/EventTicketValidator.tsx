"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Keyboard } from "lucide-react";
import type { TicketValidationResponse } from "@mosaic/contracts";
import { Button } from "./Button";
import { useAuth } from "../context/AuthContext";
import { api } from "../lib/api";
import {
  eventRegistrationOutboxRepo,
  fingerprintEventMutation,
} from "../lib/offline/repositories/event-registration-outbox-repo";

type DetectedBarcode = { rawValue: string };
type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<DetectedBarcode[]>;
};
type BarcodeDetectorConstructor = new (options: {
  formats: string[];
}) => BarcodeDetectorLike;

const outcomeCopy: Record<TicketValidationResponse["outcome"], string> = {
  accepted: "Valid ticket — entry recorded.",
  already_used: "This ticket has already been used.",
  revoked: "This ticket has been cancelled or revoked.",
  wrong_event: "This ticket is for a different Event.",
  invalid_token: "This ticket code is invalid.",
  event_cancelled: "This Event was cancelled, so the ticket cannot be used.",
};

export function EventTicketValidator({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const [credential, setCredential] = useState("");
  const [result, setResult] = useState<TicketValidationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [scanning, setScanning] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(false);
  const eventQuery = useQuery({
    queryKey: ["my-public-event", eventId],
    queryFn: () => api.getMyPublicEvent(eventId),
    enabled: Boolean(user && !user.is_guest && eventId),
  });

  const stopCamera = () => {
    activeRef.current = false;
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  };

  useEffect(
    () => () => {
      activeRef.current = false;
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const validate = async (rawCredential = credential) => {
    const trimmed = rawCredential.trim();
    setError(null);
    setResult(null);
    if (!user || user.is_guest) {
      setError(
        "A registered organizer account is required to validate tickets.",
      );
      return;
    }
    if (!trimmed) {
      setError("Scan a ticket QR code or enter its ticket code.");
      return;
    }
    setBusy(true);
    try {
      const fingerprint = await fingerprintEventMutation({
        credential: trimmed,
      });
      const { operationKey, mutationId } =
        await eventRegistrationOutboxRepo.getOrCreateMutationId(
          user.id,
          eventId,
          "ticket_validate",
          fingerprint,
        );
      const validation = await api.validateTicket(
        eventId,
        { credential: trimmed },
        mutationId,
      );
      try {
        await eventRegistrationOutboxRepo.remove(operationKey);
      } catch {
        /* The server result is committed. */
      }
      setResult(validation);
      setCredential("");
      await client.invalidateQueries({
        queryKey: ["event-issued-tickets", eventId],
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Ticket validation failed. Try again.",
      );
    } finally {
      setBusy(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(
        "Camera access is unavailable in this browser. Enter the ticket code below.",
      );
      return;
    }
    const Detector = (
      window as Window & { BarcodeDetector?: BarcodeDetectorConstructor }
    ).BarcodeDetector;
    if (!Detector) {
      setCameraError(
        "QR scanning is not supported in this browser. Enter the ticket code below.",
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (!videoRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      const detector = new Detector({ formats: ["qr_code"] });
      activeRef.current = true;
      setScanning(true);
      const scan = async () => {
        if (!activeRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          const found = codes.find((code) => code.rawValue.startsWith("mzt1_"));
          if (found) {
            setCredential(found.rawValue);
            stopCamera();
            await validate(found.rawValue);
            return;
          }
        } catch {
          setCameraError(
            "The camera could not read this code. You can enter it manually.",
          );
          stopCamera();
          return;
        }
        if (activeRef.current) timerRef.current = window.setTimeout(scan, 450);
      };
      timerRef.current = window.setTimeout(scan, 250);
    } catch (cause) {
      stopCamera();
      setCameraError(
        cause instanceof Error && cause.name === "NotAllowedError"
          ? "Camera permission was denied. Enter the ticket code manually or allow camera access in your browser."
          : "The camera could not be started. Enter the ticket code manually.",
      );
    }
  };

  return (
    <section
      className="ticket-validator"
      aria-labelledby="ticket-validator-title"
    >
      <h1 id="ticket-validator-title">Validate tickets</h1>
      <p>
        {eventQuery.data?.title ?? "Check a ticket for this Event"}. Scanning
        records entry immediately.
      </p>
      <div className="ticket-validator__camera-actions">
        {!scanning ? (
          <Button variant="secondary" onClick={startCamera}>
            <Camera size={16} /> Use camera
          </Button>
        ) : (
          <Button variant="secondary" onClick={stopCamera}>
            Stop camera
          </Button>
        )}
        <a href="#ticket-manual-entry">
          <Keyboard size={15} /> Enter code manually
        </a>
      </div>
      {scanning && (
        <video
          ref={videoRef}
          className="ticket-validator__video"
          playsInline
          muted
          aria-label="Camera view for QR ticket scanning"
        />
      )}
      {cameraError && (
        <p className="ticket-validator__notice" role="status">
          {cameraError}
        </p>
      )}
      <form
        id="ticket-manual-entry"
        className="ticket-validator__form"
        onSubmit={(event) => {
          event.preventDefault();
          void validate();
        }}
      >
        <label htmlFor="ticket-credential">Ticket code</label>
        <input
          id="ticket-credential"
          autoComplete="off"
          spellCheck={false}
          value={credential}
          onChange={(event) => setCredential(event.target.value)}
          placeholder="Paste or type the code from the attendee’s ticket"
          required
        />
        <Button type="submit" isLoading={busy} disabled={busy}>
          Validate and record entry
        </Button>
      </form>
      {error && (
        <p className="ticket-picker__error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <div
          className={`ticket-validation-result ticket-validation-result--${result.outcome}`}
          role="status"
          aria-live="polite"
        >
          <h2>{outcomeCopy[result.outcome]}</h2>
          {result.ticket_type_name && (
            <p>
              {result.ticket_type_name}
              {result.attendee_name ? ` · ${result.attendee_name}` : ""}
            </p>
          )}
          {result.ticket_reference && (
            <small>Ticket {result.ticket_reference}</small>
          )}
        </div>
      )}
    </section>
  );
}
