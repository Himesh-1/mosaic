"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  X,
  Camera,
  RotateCcw,
  Upload,
  Sparkles,
  SwitchCamera,
  Eye,
  Clock,
  Globe,
  Lock,
} from "lucide-react";
import { Button } from "../Button";

export interface CaptureOptions {
  storyKind: "story" | "instant";
  visibility: "public" | "followers" | "space";
  spaceId?: string | null;
  snapMode: "none" | "view_once" | "allow_replay";
}

interface CameraCaptureModalProps {
  onClose: () => void;
  onCapture: (mediaUrl: string, caption: string, options?: CaptureOptions) => void;
  captureContext?: "space" | "story" | "dm_snap";
  spaces?: Array<{ id: string; title: string }>;
  headerTitle?: string;
  submitLabel?: string;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onClose,
  onCapture,
  captureContext = "space",
  spaces = [],
  headerTitle,
  submitLabel,
}) => {
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");

  // Modes
  const [storyKind, setStoryKind] = useState<"story" | "instant">(
    captureContext === "dm_snap" ? "instant" : "story"
  );
  const [visibility, setVisibility] = useState<"public" | "followers" | "space">("followers");
  const [selectedSpaceId, setSelectedSpaceId] = useState<string>("");
  const [snapMode, setSnapMode] = useState<"none" | "view_once" | "allow_replay">(
    captureContext === "dm_snap" ? "view_once" : "none"
  );

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: "user" | "environment" = facingMode) => {
      try {
        setCameraError(null);
        stopStream();
        if (
          typeof navigator === "undefined" ||
          !navigator.mediaDevices ||
          !navigator.mediaDevices.getUserMedia
        ) {
          setCameraError("Camera unavailable in this browser. Pick an image file instead.");
          return;
        }
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        streamRef.current = mediaStream;
        setIsCameraActive(true);
        window.setTimeout(() => {
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
          }
        }, 40);
      } catch {
        setCameraError(
          "Camera permission was denied or no camera was detected. Choose a photo from your device instead."
        );
        setIsCameraActive(false);
      }
    },
    [facingMode, stopStream]
  );

  useEffect(() => {
    void startCamera();
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopStream();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [onClose, stopStream]);

  const handleFlipCamera = () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    void startCamera(nextMode);
  };

  const handleTakeShutter = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
    setCapturedImage(dataUrl);
    stopStream();
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      if (event.target?.result) {
        setCapturedImage(event.target.result as string);
        stopStream();
      }
    };
    reader.readAsDataURL(file);
  };

  const handleRetake = () => {
    setCapturedImage(null);
    void startCamera();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedImage) return;
    stopStream();
    onCapture(capturedImage, caption, {
      storyKind,
      visibility: selectedSpaceId ? "space" : visibility,
      spaceId: selectedSpaceId || null,
      snapMode,
    });
  };

  const resolvedTitle =
    headerTitle ||
    (captureContext === "dm_snap"
      ? "Send a Snap"
      : captureContext === "story"
        ? "Capture Story or Moment"
        : "Snap an Event Moment");

  const resolvedSubmit =
    submitLabel ||
    (captureContext === "dm_snap"
      ? snapMode === "view_once"
        ? "Send View-Once Snap"
        : snapMode === "allow_replay"
          ? "Send Replay Snap"
          : "Send Photo"
      : storyKind === "instant"
        ? "Post Instant Moment"
        : "Share 24h Story");

  return (
    <div
      className="camera-modal-backdrop"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        backgroundColor: "rgba(0, 0, 0, 0.85)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopStream();
          onClose();
        }
      }}
    >
      <div
        className="camera-modal-card"
        style={{
          width: "100%",
          maxWidth: "468px",
          backgroundColor: "var(--mosaic-color-surface-base, #111317)",
          borderRadius: "var(--mosaic-radius-card, 20px)",
          border: "1px solid var(--mosaic-color-border-card, #30363d)",
          boxShadow: "var(--mosaic-shadow-xl)",
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <Camera size={18} style={{ color: "var(--mosaic-color-brand-strong)" }} />
            <span style={{ fontWeight: 700, fontSize: "0.9375rem" }}>{resolvedTitle}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close camera"
            style={{
              background: "transparent",
              border: "none",
              color: "var(--mosaic-color-text-muted)",
              cursor: "pointer",
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Viewfinder / Preview Canvas */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: "330px",
            backgroundColor: "#000000",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}
        >
          {capturedImage ? (
            <img
              src={capturedImage}
              alt="Captured preview"
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
          ) : isCameraActive ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: facingMode === "user" ? "scaleX(-1)" : "none",
                }}
              />
              <button
                type="button"
                onClick={handleFlipCamera}
                style={{
                  position: "absolute",
                  top: "14px",
                  right: "14px",
                  width: "36px",
                  height: "36px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(0,0,0,0.5)",
                  border: "none",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  backdropFilter: "blur(8px)",
                }}
                title="Switch Camera"
              >
                <SwitchCamera size={18} />
              </button>
            </>
          ) : (
            <div
              style={{
                textAlign: "center",
                padding: "24px",
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              <Upload size={36} style={{ margin: "0 auto 12px" }} />
              <p style={{ fontSize: "0.875rem", marginBottom: "16px" }}>
                {cameraError || "Starting camera…"}
              </p>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                Choose Photo from Device
              </Button>
            </div>
          )}

          {isCameraActive && !capturedImage && (
            <div
              style={{
                position: "absolute",
                bottom: "20px",
                left: 0,
                right: 0,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                gap: "24px",
              }}
            >
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  backgroundColor: "rgba(0,0,0,0.5)",
                  border: "none",
                  color: "#ffffff",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                }}
                title="Choose file"
              >
                <Upload size={18} />
              </button>

              <button
                type="button"
                onClick={handleTakeShutter}
                style={{
                  width: "66px",
                  height: "66px",
                  borderRadius: "50%",
                  backgroundColor: "#ffffff",
                  border: "4px solid rgba(255, 255, 255, 0.45)",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
                  cursor: "pointer",
                }}
                aria-label="Take photo"
              />

              <div style={{ width: "40px" }} />
            </div>
          )}

          <canvas ref={canvasRef} style={{ display: "none" }} />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleFileSelect}
          />
        </div>

        {/* Controls & Caption */}
        <form onSubmit={handleSubmit} style={{ padding: "14px 18px 18px" }}>
          {captureContext === "dm_snap" && (
            <div className="snap-mode-row">
              {(
                [
                  { id: "view_once", label: "View Once", icon: Eye },
                  { id: "allow_replay", label: "Allow Replay", icon: RotateCcw },
                  { id: "none", label: "Keep in Chat", icon: Clock },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSnapMode(m.id)}
                    className={`snap-mode-pill ${snapMode === m.id ? "is-active" : ""}`}
                  >
                    <Icon size={13} />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {captureContext === "story" && (
            <div className="snap-story-options">
              <div className="snap-mode-row">
                <button
                  type="button"
                  onClick={() => setStoryKind("story")}
                  className={`snap-mode-pill ${storyKind === "story" ? "is-active" : ""}`}
                >
                  <Clock size={13} />
                  <span>24h Story</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStoryKind("instant")}
                  className={`snap-mode-pill ${storyKind === "instant" ? "is-active" : ""}`}
                >
                  <Sparkles size={13} />
                  <span>Instant Moment</span>
                </button>
              </div>

              <div className="snap-audience-row">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSpaceId("");
                    setVisibility("followers");
                  }}
                  className={`snap-mode-pill ${!selectedSpaceId && visibility === "followers" ? "is-active" : ""}`}
                >
                  <Lock size={12} />
                  <span>Followers</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSpaceId("");
                    setVisibility("public");
                  }}
                  className={`snap-mode-pill ${!selectedSpaceId && visibility === "public" ? "is-active" : ""}`}
                >
                  <Globe size={12} />
                  <span>Public</span>
                </button>
                {spaces.length > 0 && (
                  <select
                    aria-label="Share to Space"
                    value={selectedSpaceId}
                    onChange={(e) => {
                      setSelectedSpaceId(e.target.value);
                      if (e.target.value) setVisibility("space");
                    }}
                    className={`snap-space-select ${selectedSpaceId ? "is-active" : ""}`}
                  >
                    <option value="">Post to a Space…</option>
                    {spaces.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.title}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          )}

          {capturedImage && (
            <div style={{ marginBottom: "14px" }}>
              <input
                type="text"
                placeholder={
                  captureContext === "dm_snap"
                    ? "Optional quick note on your Snap…"
                    : "Write a moment caption…"
                }
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-md, 10px)",
                  backgroundColor: "var(--mosaic-color-surface-subtle)",
                  border: "1px solid var(--mosaic-color-border-card)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  outline: "none",
                }}
              />
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "10px",
            }}
          >
            {capturedImage ? (
              <>
                <Button type="button" variant="ghost" size="md" onClick={handleRetake}>
                  <RotateCcw size={15} />
                  <span>Retake</span>
                </Button>
                <Button type="submit" variant="primary" size="md">
                  <Sparkles size={16} />
                  <span>{resolvedSubmit}</span>
                </Button>
              </>
            ) : (
              <div style={{ width: "100%", display: "flex", justifyContent: "space-between" }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>Pick Photo</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    stopStream();
                    onClose();
                  }}
                >
                  Cancel
                </Button>
              </div>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
