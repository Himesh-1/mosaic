"use client";

import React, { useState } from "react";
import {
  Radio,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  X,
  Smartphone,
  Cpu,
} from "lucide-react";
import { useToast } from "../../context/ToastContext";

interface NfcPairingModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceTitle: string;
  inviteUrl: string;
  isHost?: boolean;
}

export function NfcPairingModal({
  isOpen,
  onClose,
  spaceTitle,
  inviteUrl,
  isHost = false,
}: NfcPairingModalProps) {
  const { toast } = useToast();
  const [status, setStatus] = useState<"idle" | "reading" | "writing" | "success" | "unsupported">(() => {
    if (typeof window !== "undefined" && !("NDEFReader" in window)) {
      return "unsupported";
    }
    return "idle";
  });
  const [message, setMessage] = useState<string>("");

  if (!isOpen) return null;

  const handleWriteNfc = async () => {
    if (!("NDEFReader" in window)) {
      setStatus("unsupported");
      return;
    }

    try {
      setStatus("writing");
      setMessage("Hold your phone near an NFC tag or sticker to program it...");

      const ndef = new (window as any).NDEFReader();
      await ndef.write({
        records: [
          {
            recordType: "url",
            data: inviteUrl,
          },
          {
            recordType: "text",
            data: `Join ${spaceTitle} on Mosaic`,
          },
        ],
      });

      setStatus("success");
      setMessage(`Successfully programmed tag for "${spaceTitle}"!`);
      toast.success("NFC tag written successfully!");
    } catch (err: any) {
      console.error("[NFC Write Error]:", err);
      setStatus("idle");
      toast.error(err.message || "Failed to write NFC tag.");
    }
  };

  const handleReadNfc = async () => {
    if (!("NDEFReader" in window)) {
      setStatus("unsupported");
      return;
    }

    try {
      setStatus("reading");
      setMessage("Hold your phone near a Mosaic NFC tag to join...");

      const ndef = new (window as any).NDEFReader();
      await ndef.scan();

      ndef.onreading = (event: any) => {
        for (const record of event.message.records) {
          if (record.recordType === "url") {
            const textDecoder = new TextDecoder();
            const targetUrl = textDecoder.decode(record.data);
            setStatus("success");
            setMessage("NFC Tag Scanned! Redirecting to Space...");
            toast.success("Tag scanned! Redirecting...");
            setTimeout(() => {
              window.location.href = targetUrl;
            }, 1000);
            return;
          }
        }
      };
    } catch (err: any) {
      console.error("[NFC Read Error]:", err);
      setStatus("idle");
      toast.error(err.message || "NFC scanning was cancelled or failed.");
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 10000,
        backgroundColor: "rgba(0, 0, 0, 0.65)",
        backdropFilter: "blur(6px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "16px",
      }}
    >
      <div
        className="mosaic-modal-panel"
        style={{
          maxWidth: "420px",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {/* Big NFC Icon */}
        <div
          style={{
            width: "68px",
            height: "68px",
            borderRadius: "50%",
            backgroundColor: "var(--mosaic-color-brand-subtle)",
            color: "var(--mosaic-color-brand-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px auto",
          }}
        >
          <Cpu size={32} aria-hidden="true" />
        </div>

        <h3 style={{ margin: "0 0 6px 0", fontSize: "1.25rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
          NFC Tap-to-Join
        </h3>
        <p style={{ margin: "0 0 20px 0", fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", lineHeight: 1.4 }}>
          Tap physical NFC tags (stickers, festival wristbands, or table plaques) to join or share this Space instantly.
        </p>

        {status === "unsupported" ? (
          <div
            style={{
              padding: "14px",
              borderRadius: "10px",
              backgroundColor: "var(--mosaic-color-status-warning-subtle)",
              border: "1px solid var(--mosaic-color-status-warning)",
              color: "var(--mosaic-color-status-warning)",
              fontSize: "0.8125rem",
              lineHeight: 1.4,
              textAlign: "left",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, marginBottom: "4px" }}>
              <AlertCircle size={16} aria-hidden="true" />
              <span>WebNFC Not Available</span>
            </div>
            WebNFC is supported on Chrome for Android. On other devices or iOS, invite guests using the Space QR Code or direct link.
          </div>
        ) : status === "writing" || status === "reading" ? (
          <div style={{ padding: "20px 0" }}>
            <div
              style={{
                width: "48px",
                height: "48px",
                borderRadius: "50%",
                border: "3px solid var(--mosaic-color-brand-primary)",
                borderTopColor: "transparent",
                animation: "spin 1s linear infinite",
                margin: "0 auto 12px auto",
              }}
            />
            <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--mosaic-color-text-primary)" }}>{message}</div>
          </div>
        ) : status === "success" ? (
          <div style={{ padding: "16px 0" }}>
            <CheckCircle2 size={40} style={{ color: "var(--mosaic-color-status-success)", margin: "0 auto 8px auto" }} aria-hidden="true" />
            <div style={{ fontSize: "0.9375rem", fontWeight: 700, color: "var(--mosaic-color-status-success)" }}>{message}</div>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
            <button
              type="button"
              onClick={handleReadNfc}
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: "10px",
                backgroundColor: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                border: "none",
                fontSize: "0.875rem",
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
              }}
            >
              <Smartphone size={16} aria-hidden="true" />
              <span>Tap Phone to Scan NFC Tag</span>
            </button>

            {isHost && (
              <button
                type="button"
                onClick={handleWriteNfc}
                style={{
                  width: "100%",
                  padding: "10px",
                  borderRadius: "10px",
                  backgroundColor: "transparent",
                  color: "var(--mosaic-color-text-primary)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: "6px",
                }}
              >
                <Cpu size={15} aria-hidden="true" />
                <span>Program Blank Tag with Invite Link</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
