"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  X,
  Camera,
  RotateCcw,
  Upload,
  Check,
  Sparkles,
  SwitchCamera,
} from "lucide-react";
import { Button } from "../Button";

interface CameraCaptureModalProps {
  onClose: () => void;
  onCapture: (mediaUrl: string, caption: string) => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  onClose,
  onCapture,
}) => {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Start webcam
  const startCamera = async (mode: "user" | "environment" = facingMode) => {
    try {
      setCameraError(null);
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setIsCameraActive(true);
    } catch (err: any) {
      console.warn("Camera access error:", err);
      setCameraError(
        "Camera permission was denied or device has no camera. You can upload an image file instead.",
      );
      setIsCameraActive(false);
    }
  };

  useEffect(() => {
    startCamera();
    return () => {
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleFlipCamera = () => {
    const nextMode = facingMode === "user" ? "environment" : "user";
    setFacingMode(nextMode);
    startCamera(nextMode);
  };

  const handleTakeShutter = () => {
    if (!videoRef.current || !canvasRef.current) return;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // If front camera, mirror horizontally
    if (facingMode === "user") {
      ctx.translate(canvas.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.92);
    setCapturedImage(dataUrl);

    // Stop stream once captured
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      setStream(null);
    }
    setIsCameraActive(false);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setCapturedImage(event.target.result as string);
          if (stream) {
            stream.getTracks().forEach((t) => t.stop());
            setStream(null);
          }
          setIsCameraActive(false);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRetake = () => {
    setCapturedImage(null);
    startCamera();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!capturedImage) return;
    onCapture(capturedImage, caption);
  };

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
    >
      <div
        className="camera-modal-card"
        style={{
          width: "100%",
          maxWidth: "460px",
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
            <Camera
              size={18}
              style={{ color: "var(--mosaic-color-brand-primary)" }}
            />
            <span style={{ fontWeight: 700, fontSize: "0.9375rem" }}>
              Snap an Event Moment
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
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
            height: "360px",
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
                {cameraError || "Camera ready"}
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

          {/* Shutter Button when camera is active */}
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

              {/* Shutter Circle */}
              <button
                type="button"
                onClick={handleTakeShutter}
                style={{
                  width: "68px",
                  height: "68px",
                  borderRadius: "50%",
                  backgroundColor: "#ffffff",
                  border: "4px solid rgba(255, 255, 255, 0.4)",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.4)",
                  cursor: "pointer",
                  transition: "transform 0.1s ease",
                }}
                onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.92)")}
                onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
                aria-label="Take photo"
              />

              <div style={{ width: "40px" }} />
            </div>
          )}

          {/* Hidden Canvas & File Input */}
          <canvas ref={canvasRef} style={{ display: "none" }} />
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,video/*"
            style={{ display: "none" }}
            onChange={handleFileSelect}
          />
        </div>

        {/* Caption & Post Form */}
        <form onSubmit={handleSubmit} style={{ padding: "16px 18px" }}>
          {capturedImage && (
            <div style={{ marginBottom: "14px" }}>
              <input
                type="text"
                placeholder="Write a moment caption... (#trailhead, #sunset)"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 14px",
                  borderRadius: "var(--mosaic-radius-md, 10px)",
                  backgroundColor: "var(--mosaic-color-surface-container)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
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
                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={handleRetake}
                >
                  <RotateCcw size={15} />
                  <span>Retake</span>
                </Button>

                <Button type="submit" variant="primary" size="md">
                  <Sparkles size={16} />
                  <span>Post Story Moment</span>
                </Button>
              </>
            ) : (
              <div
                style={{
                  width: "100%",
                  display: "flex",
                  justifyContent: "space-between",
                }}
              >
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload size={14} />
                  <span>Pick Image File</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={onClose}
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
