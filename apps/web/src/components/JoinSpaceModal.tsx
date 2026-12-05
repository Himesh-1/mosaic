"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  X,
  QrCode,
  ArrowRight,
  Sparkles,
  AlertCircle,
  Camera,
  Upload,
  Link2,
  Loader2,
  StopCircle,
} from "lucide-react";
import { api } from "../lib/api";
import { Button } from "./Button";

interface JoinSpaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialCode?: string;
}

type ModalTab = "code" | "scan";

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<DetectedBarcode[]>;
}

type BarcodeDetectorConstructor = new (options?: {
  formats?: string[];
}) => BarcodeDetectorLike;

function getBarcodeDetectorCtor(): BarcodeDetectorConstructor | null {
  if (typeof window === "undefined") return null;
  const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
    .BarcodeDetector;
  return typeof ctor === "function" ? ctor : null;
}

function extractJoinTarget(rawInput: string):
  | { kind: "join_token"; value: string }
  | { kind: "event_slug"; value: string }
  | { kind: "code_or_token"; value: string }
  | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  const joinMatch = trimmed.match(/\/join\/([^/?#\s]+)/i);
  if (joinMatch?.[1]) {
    return { kind: "join_token", value: decodeURIComponent(joinMatch[1]) };
  }

  const eventMatch = trimmed.match(/\/e\/([^/?#\s]+)/i);
  if (eventMatch?.[1]) {
    return { kind: "event_slug", value: decodeURIComponent(eventMatch[1]) };
  }

  const code = trimmed.replace(/^#/, "").trim();
  if (code.length < 2) return null;
  return { kind: "code_or_token", value: code };
}

export function JoinSpaceModal({
  isOpen,
  onClose,
  initialCode = "",
}: JoinSpaceModalProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ModalTab>("code");
  const [inputVal, setInputVal] = useState(initialCode);
  const [isResolving, setIsResolving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // QR Scanner state
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  useEffect(() => {
    if (isOpen) {
      setInputVal(initialCode);
      setError(null);
      setScanStatus(null);
      setActiveTab("code");
    } else {
      stopCamera();
    }
  }, [isOpen, initialCode, stopCamera]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopCamera();
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const resolveAndRoute = useCallback(
    async (rawValue: string) => {
      const target = extractJoinTarget(rawValue);
      if (!target) {
        setError("Enter a valid invite link, #PIN code, Space slug, or token.");
        return;
      }

      setError(null);
      setIsResolving(true);

      try {
        if (target.kind === "join_token") {
          const preview = await api.previewInvite(target.value);
          if (!preview.is_valid) {
            setError(
              preview.status_reason === "expired"
                ? "This invite link has expired. Ask the host for a fresh one."
                : preview.status_reason === "revoked"
                  ? "This invite link was revoked by the host."
                  : preview.status_reason === "max_uses_reached"
                    ? "This invite link has reached its member limit."
                    : "This invite link is no longer active."
            );
            return;
          }
          stopCamera();
          onClose();
          router.push(`/join/${encodeURIComponent(target.value)}`);
          return;
        }

        if (target.kind === "event_slug") {
          await api.lookupSpace(target.value);
          stopCamera();
          onClose();
          router.push(`/e/${encodeURIComponent(target.value)}`);
          return;
        }

        // Try Space PIN / slug / short ID first; if not found, try raw invite token.
        try {
          await api.lookupSpace(target.value);
          stopCamera();
          onClose();
          router.push(`/e/${encodeURIComponent(target.value)}`);
          return;
        } catch (lookupErr: any) {
          if (target.value.length >= 16) {
            try {
              const preview = await api.previewInvite(target.value);
              if (!preview.is_valid) {
                setError("This invite token is expired, revoked, or full.");
                return;
              }
              stopCamera();
              onClose();
              router.push(`/join/${encodeURIComponent(target.value)}`);
              return;
            } catch {
              // Fall through to lookupErr message
            }
          }
          setError(
            lookupErr?.message ||
              `No Space or invite found for "${target.value}". Check the PIN or ask the host for a link.`
          );
        }
      } catch (err: any) {
        setError(err?.message || "Unable to verify that invite right now.");
      } finally {
        setIsResolving(false);
      }
    },
    [onClose, router, stopCamera]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void resolveAndRoute(inputVal);
  };

  const startCameraScan = async () => {
    setError(null);
    setScanStatus(null);

    const Detector = getBarcodeDetectorCtor();
    if (!Detector) {
      setError(
        "In-browser QR camera scanning is not supported on this browser. Point your phone camera app at the QR code or paste the link / #PIN in the Code tab."
      );
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setError("Camera access is unavailable in this browser context.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setScanStatus("Point your camera at a Mosaic Space QR code…");

      // Attach stream after state commits
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      }, 60);

      const detector = new Detector({ formats: ["qr_code"] });
      scanTimerRef.current = window.setInterval(async () => {
        const video = videoRef.current;
        if (!video || video.readyState < 2) return;
        try {
          const codes = await detector.detect(video);
          const first = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
          if (first?.rawValue) {
            stopCamera();
            setInputVal(first.rawValue);
            setScanStatus("QR code detected! Checking invite…");
            void resolveAndRoute(first.rawValue);
          }
        } catch {
          // Ignore individual frame decode misses
        }
      }, 240);
    } catch {
      stopCamera();
      setError(
        "Could not access the camera. Allow camera permission or upload a QR image below."
      );
    }
  };

  const handleQrFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setScanStatus(null);

    const Detector = getBarcodeDetectorCtor();
    if (!Detector) {
      setError(
        "QR image decoding isn't supported in this browser. Paste the invite link or #PIN in the Enter Code / Link tab."
      );
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const detector = new Detector({ formats: ["qr_code"] });
      const codes = await detector.detect(bitmap);
      bitmap.close?.();

      const first = codes.find((c) => c.rawValue && c.rawValue.trim().length > 0);
      if (!first?.rawValue) {
        setError("No QR code was detected in that image.");
        return;
      }

      setInputVal(first.rawValue);
      setScanStatus("QR code read! Opening Space…");
      await resolveAndRoute(first.rawValue);
    } catch {
      setError("Could not read that QR image. Try pasting the invite link instead.");
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="modal-backdrop"
      onClick={() => {
        stopCamera();
        onClose();
      }}
    >
      <div
        className="modal-container join-space-modal"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: "480px" }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="join-space-modal-title"
      >
        <div className="modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-brand-subtle)",
                color: "var(--mosaic-color-brand-strong)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <QrCode size={20} />
            </div>
            <div>
              <h2
                id="join-space-modal-title"
                className="modal-title"
                style={{ margin: 0, fontSize: "1.125rem" }}
              >
                Join a Space
              </h2>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.75rem",
                  color: "var(--mosaic-color-text-muted)",
                }}
              >
                Scan QR code or enter invite link, #PIN, or code
              </p>
            </div>
          </div>
          <button
            className="modal-close-button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="join-modal-tabs" role="tablist" aria-label="Join method">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "code"}
            className={`join-modal-tab ${activeTab === "code" ? "is-active" : ""}`}
            onClick={() => {
              stopCamera();
              setError(null);
              setActiveTab("code");
            }}
          >
            <Link2 size={15} aria-hidden="true" />
            <span>Link or #PIN</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "scan"}
            className={`join-modal-tab ${activeTab === "scan" ? "is-active" : ""}`}
            onClick={() => {
              setError(null);
              setActiveTab("scan");
            }}
          >
            <Camera size={15} aria-hidden="true" />
            <span>Scan QR</span>
          </button>
        </div>

        <div style={{ padding: "18px 20px 20px" }}>
          {error && (
            <div
              role="alert"
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: "8px",
                padding: "10px 14px",
                borderRadius: "var(--mosaic-radius-md)",
                backgroundColor: "var(--mosaic-color-status-danger-subtle)",
                color: "var(--mosaic-color-status-danger)",
                fontSize: "0.8125rem",
                lineHeight: 1.4,
                marginBottom: "16px",
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>{error}</span>
            </div>
          )}

          {activeTab === "code" ? (
            <form onSubmit={handleSubmit}>
              <div style={{ marginBottom: "16px" }}>
                <label
                  htmlFor="invite-input"
                  style={{
                    display: "block",
                    fontSize: "0.8125rem",
                    fontWeight: 600,
                    color: "var(--mosaic-color-text-secondary)",
                    marginBottom: "6px",
                  }}
                >
                  Invite Link, #PIN, or Space Code
                </label>
                <input
                  id="invite-input"
                  type="text"
                  autoFocus
                  placeholder="e.g. https://.../join/..., #FEST26, or trek-2026"
                  value={inputVal}
                  onChange={(e) => {
                    setInputVal(e.target.value);
                    if (error) setError(null);
                  }}
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    borderRadius: "var(--mosaic-radius-md)",
                    border: "1px solid var(--mosaic-color-border-strong)",
                    backgroundColor: "var(--mosaic-color-surface-base)",
                    fontSize: "0.875rem",
                    fontFamily: "var(--mosaic-font-sans)",
                    color: "var(--mosaic-color-text-primary)",
                    outline: "none",
                  }}
                />
                <span
                  style={{
                    display: "block",
                    marginTop: "6px",
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-text-muted)",
                  }}
                >
                  Works with full invite links, QR links, event #PINs, or 8-char Space codes.
                </span>
              </div>

              <div
                style={{
                  padding: "12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  marginBottom: "20px",
                }}
              >
                <Sparkles size={18} color="var(--mosaic-color-brand-strong)" style={{ flexShrink: 0 }} />
                <span
                  style={{
                    fontSize: "0.75rem",
                    color: "var(--mosaic-color-text-secondary)",
                    lineHeight: 1.4,
                  }}
                >
                  Spaces are private and invite-bound. Only people in the Space can see its chat and photos.
                </span>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "flex-end",
                  gap: "10px",
                }}
              >
                <Button variant="secondary" size="md" type="button" onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="primary" size="md" type="submit" disabled={isResolving}>
                  {isResolving ? (
                    <>
                      <Loader2 size={16} style={{ animation: "spin 1s linear infinite" }} />
                      <span>Checking…</span>
                    </>
                  ) : (
                    <>
                      <span>Continue to Space</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </Button>
              </div>
            </form>
          ) : (
            <div className="join-qr-panel">
              {isCameraActive ? (
                <div className="join-qr-viewport">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="join-qr-video"
                  />
                  <div className="join-qr-frame" aria-hidden="true" />
                </div>
              ) : (
                <div className="join-qr-placeholder">
                  <QrCode size={40} />
                  <p>
                    Scan a friend&apos;s Mosaic QR code with your camera or upload a QR screenshot.
                  </p>
                </div>
              )}

              {scanStatus && (
                <p className="join-qr-status">{scanStatus}</p>
              )}

              <div className="join-qr-actions">
                {isCameraActive ? (
                  <Button
                    variant="secondary"
                    size="md"
                    type="button"
                    onClick={stopCamera}
                  >
                    <StopCircle size={16} />
                    <span>Stop Camera</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="md"
                    type="button"
                    onClick={startCameraScan}
                    disabled={isResolving}
                  >
                    <Camera size={16} />
                    <span>Open Camera</span>
                  </Button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleQrFileSelect}
                  style={{ display: "none" }}
                />
                <Button
                  variant="secondary"
                  size="md"
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isResolving}
                >
                  <Upload size={16} />
                  <span>Upload QR Image</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
