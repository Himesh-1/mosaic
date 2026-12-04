"use client";

import React, { useState, useEffect } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Printer,
  QrCode,
  Sparkles,
  Heart,
  Tv,
  X,
  Copy,
  Check,
  ExternalLink,
  Grid2X2,
  FileText,
} from "lucide-react";
import { WeddingFunction } from "../../lib/api";
import { Button } from "../Button";

interface PrintableWeddingQRModalProps {
  isOpen: boolean;
  onClose: () => void;
  spaceId: string;
  spaceTitle?: string;
  functions?: WeddingFunction[];
}

type QRFormat = "table_tent" | "welcome_poster" | "photo_wall" | "guestbook";

export function PrintableWeddingQRModal({
  isOpen,
  onClose,
  spaceId,
  spaceTitle = "Wedding Celebration",
  functions = [],
}: PrintableWeddingQRModalProps) {
  const [selectedFormat, setSelectedFormat] = useState<QRFormat>("table_tent");
  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("all");
  const [multiPageLayout, setMultiPageLayout] = useState<boolean>(false);
  const [familyNote, setFamilyNote] = useState<string>("With Love & Blessings");
  const [copied, setCopied] = useState<boolean>(false);
  const [origin, setOrigin] = useState<string>("");

  useEffect(() => {
    if (typeof window !== "undefined") {
      setOrigin(window.location.origin);
    }
  }, []);

  if (!isOpen) return null;

  // Resolve target URL based on format and selected function
  const selectedFunction = functions.find((f) => f.id === selectedFunctionId);

  let targetRelativePath = `/spaces/${spaceId}/drop`;
  let formatTitle = "Table Cards";
  let formatSubtitle = "Place on dining & cocktail tables for instant guest photo uploads";

  if (selectedFormat === "table_tent") {
    if (selectedFunctionId !== "all" && selectedFunction) {
      targetRelativePath = `/spaces/${spaceId}/drop?f=${selectedFunction.id}`;
      formatSubtitle = `Configured specifically for ${selectedFunction.name}`;
    }
  } else if (selectedFormat === "welcome_poster") {
    targetRelativePath = `/spaces/${spaceId}/drop`;
    formatTitle = "Welcome Poster";
    formatSubtitle = "Place at entrance gate, welcome desk, or photo booth easel";
  } else if (selectedFormat === "photo_wall") {
    targetRelativePath = `/spaces/${spaceId}/wall`;
    formatTitle = "Live Wall Kiosk";
    formatSubtitle = "Place near DJ stage, projector, or display screen";
  } else if (selectedFormat === "guestbook") {
    targetRelativePath = `/spaces/${spaceId}?tab=guestbook`;
    formatTitle = "Guestbook Card";
    formatSubtitle = "Place at memory table for heartfelt wishes and blessings";
  }

  const fullTargetUrl = origin ? `${origin}${targetRelativePath}` : targetRelativePath;

  const handleCopyLink = () => {
    navigator.clipboard.writeText(fullTargetUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  const renderCardContent = (cardKey: string, cardFunction?: WeddingFunction) => {
    const ceremonyName = cardFunction ? cardFunction.name : selectedFunction?.name || "All Ceremonies";
    const ceremonyUrl = cardFunction
      ? `${origin}/spaces/${spaceId}/drop?f=${cardFunction.id}`
      : fullTargetUrl;

    return (
      <div
        key={cardKey}
        className="wedding-qr-printable-card"
        style={{
          width: "100%",
          maxWidth: multiPageLayout ? "340px" : "420px",
          margin: "0 auto",
          padding: "24px 20px",
          background: "#FFFDF9",
          color: "#2C1218",
          borderRadius: "16px",
          border: "2px solid #D4AF37",
          boxShadow: "0 8px 30px rgba(212, 175, 55, 0.2)",
          textAlign: "center",
          position: "relative",
          pageBreakInside: "avoid",
          fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        }}
      >
        {/* Ornate Gold Border Inner Frame */}
        <div
          style={{
            border: "1px dashed #D4AF37",
            borderRadius: "12px",
            padding: "20px 14px",
            background: "linear-gradient(180deg, #FFFFFF 0%, #FFFDF7 100%)",
          }}
        >
          {/* Header Icon / Motif */}
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "6px", marginBottom: "8px" }}>
            <Sparkles size={16} color="#B8860B" />
            <span style={{ fontSize: "0.75rem", fontWeight: 700, letterSpacing: "1.5px", textTransform: "uppercase", color: "#B8860B" }}>
              {selectedFormat === "photo_wall" ? "Live Venue Display" : selectedFormat === "guestbook" ? "Wedding Guestbook" : "Wedding Memories"}
            </span>
            <Sparkles size={16} color="#B8860B" />
          </div>

          <h3
            style={{
              fontSize: "1.35rem",
              fontWeight: 800,
              color: "#6B1D2F",
              margin: "0 0 4px",
              lineHeight: 1.25,
            }}
          >
            {selectedFormat === "table_tent" && "Capture & Share Our Magic"}
            {selectedFormat === "welcome_poster" && "Welcome to Our Celebration"}
            {selectedFormat === "photo_wall" && "Watch the Live Photo Wall"}
            {selectedFormat === "guestbook" && "Leave a Blessing for the Couple"}
          </h3>

          <p
            style={{
              fontSize: "0.875rem",
              fontWeight: 600,
              color: "#8C4A5A",
              margin: "0 0 16px",
            }}
          >
            {spaceTitle}
            {selectedFormat === "table_tent" && (
              <span style={{ display: "block", fontSize: "0.8rem", color: "#B8860B", marginTop: "2px" }}>
                ✨ {ceremonyName}
              </span>
            )}
          </p>

          {/* Centered QR Code */}
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "14px",
              background: "#FFFFFF",
              borderRadius: "14px",
              border: "1.5px solid #E6D5B8",
              boxShadow: "0 4px 14px rgba(0,0,0,0.06)",
              marginBottom: "16px",
            }}
          >
            <QRCodeSVG
              value={ceremonyUrl}
              size={multiPageLayout ? 140 : 170}
              level="H"
              fgColor="#3D0C18"
              bgColor="#FFFFFF"
            />
          </div>

          {/* 3 Step Instructions */}
          <div
            style={{
              backgroundColor: "rgba(212, 175, 55, 0.08)",
              borderRadius: "10px",
              padding: "10px 14px",
              marginBottom: "14px",
              fontSize: "0.78rem",
              lineHeight: 1.45,
              color: "#4A1A24",
              textAlign: "left",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <span style={{ fontWeight: 800, color: "#6B1D2F" }}>1.</span>
              <span>Open your phone&apos;s camera</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
              <span style={{ fontWeight: 800, color: "#6B1D2F" }}>2.</span>
              <span>Point at this QR code</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontWeight: 800, color: "#6B1D2F" }}>3.</span>
              <span>
                {selectedFormat === "guestbook"
                  ? "Write your warm wishes & blessings"
                  : selectedFormat === "photo_wall"
                  ? "View live moments appearing in real-time"
                  : "Upload photos & videos to our shared album"}
              </span>
            </div>
          </div>

          {/* Reassurance Footer */}
          <p
            style={{
              fontSize: "0.72rem",
              fontWeight: 500,
              color: "#8C4A5A",
              margin: "0 0 6px",
            }}
          >
            ⚡ No app download or account required • Instant & private
          </p>

          <p
            style={{
              fontSize: "0.75rem",
              fontWeight: 700,
              color: "#B8860B",
              fontStyle: "italic",
              margin: 0,
            }}
          >
            {familyNote}
          </p>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Print CSS Stylesheet */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #wedding-print-area, #wedding-print-area * {
            visibility: visible !important;
          }
          #wedding-print-area {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 10mm !important;
            background: #FFFFFF !important;
          }
          .no-print {
            display: none !important;
          }
        }
      `}</style>

      <div
        className="modal-overlay"
        style={{
          position: "fixed",
          inset: 0,
          backgroundColor: "rgba(0, 0, 0, 0.75)",
          backdropFilter: "blur(6px)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          zIndex: 1000,
          padding: "16px",
        }}
        onClick={onClose}
      >
        <div
          className="modal-content"
          style={{
            backgroundColor: "#1A090D",
            color: "#FFFDF9",
            borderRadius: "20px",
            border: "1px solid rgba(212, 175, 55, 0.35)",
            boxShadow: "0 20px 50px rgba(0, 0, 0, 0.8)",
            width: "100%",
            maxWidth: "880px",
            maxHeight: "92vh",
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div
            style={{
              padding: "18px 24px",
              borderBottom: "1px solid rgba(212, 175, 55, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              background: "linear-gradient(90deg, #2A0E15 0%, #1A090D 100%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <div
                style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "10px",
                  backgroundColor: "rgba(212, 175, 55, 0.15)",
                  border: "1px solid #D4AF37",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Printer size={18} color="#D4AF37" />
              </div>
              <div>
                <h2 style={{ fontSize: "1.15rem", fontWeight: 700, margin: 0, color: "#FFFDF9" }}>
                  Printable Wedding QR Station & Cards
                </h2>
                <p style={{ fontSize: "0.75rem", color: "#D4AF37", margin: "2px 0 0" }}>
                  Physical signage for dining tables, entrance easels, & reception stations
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              style={{
                background: "transparent",
                border: "none",
                color: "#E0CEB5",
                cursor: "pointer",
                padding: "6px",
                borderRadius: "8px",
              }}
            >
              <X size={20} />
            </button>
          </div>

          {/* Modal Body: Split Controls & Live Preview */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "320px 1fr",
              overflowY: "auto",
              flex: 1,
            }}
          >
            {/* Left Column: Customization Controls */}
            <div
              style={{
                padding: "20px",
                borderRight: "1px solid rgba(212, 175, 55, 0.2)",
                backgroundColor: "#220C12",
                display: "flex",
                flexDirection: "column",
                gap: "18px",
              }}
            >
              {/* 1. Format Switcher */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#D4AF37", display: "block", marginBottom: "8px" }}>
                  Card & Station Type
                </label>
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {[
                    { id: "table_tent", label: "Table Cards (Dining / Cocktail)", icon: QrCode },
                    { id: "welcome_poster", label: "Entrance Easel / Poster", icon: FileText },
                    { id: "photo_wall", label: "Live Photo Wall Kiosk", icon: Tv },
                    { id: "guestbook", label: "Guestbook Blessings Card", icon: Heart },
                  ].map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => setSelectedFormat(fmt.id as QRFormat)}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "8px 12px",
                        borderRadius: "10px",
                        border: selectedFormat === fmt.id ? "1.5px solid #D4AF37" : "1px solid rgba(212, 175, 55, 0.15)",
                        backgroundColor: selectedFormat === fmt.id ? "rgba(212, 175, 55, 0.18)" : "rgba(255, 255, 255, 0.03)",
                        color: selectedFormat === fmt.id ? "#FFFDF9" : "#CDB5A0",
                        fontSize: "0.8rem",
                        fontWeight: selectedFormat === fmt.id ? 700 : 500,
                        textAlign: "left",
                        cursor: "pointer",
                      }}
                    >
                      <fmt.icon size={15} color={selectedFormat === fmt.id ? "#D4AF37" : "#CDB5A0"} />
                      <span>{fmt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2. Ceremony Picker (For Table Tent Cards) */}
              {selectedFormat === "table_tent" && functions.length > 0 && (
                <div>
                  <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#D4AF37", display: "block", marginBottom: "6px" }}>
                    Select Ceremony
                  </label>
                  <select
                    value={selectedFunctionId}
                    onChange={(e) => setSelectedFunctionId(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "8px 10px",
                      borderRadius: "8px",
                      backgroundColor: "#140508",
                      border: "1px solid rgba(212, 175, 55, 0.3)",
                      color: "#FFFDF9",
                      fontSize: "0.8125rem",
                    }}
                  >
                    <option value="all">All Ceremonies (General Wedding Drop)</option>
                    {functions.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.slug})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 3. Multi-Sheet Batch Layout Toggle */}
              {selectedFormat === "table_tent" && functions.length > 1 && (
                <div>
                  <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#D4AF37", display: "block", marginBottom: "6px" }}>
                    Print Grid Layout
                  </label>
                  <button
                    type="button"
                    onClick={() => setMultiPageLayout(!multiPageLayout)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      backgroundColor: multiPageLayout ? "rgba(212, 175, 55, 0.2)" : "rgba(255, 255, 255, 0.05)",
                      border: "1px solid rgba(212, 175, 55, 0.3)",
                      color: "#FFFDF9",
                      fontSize: "0.8rem",
                      cursor: "pointer",
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <Grid2X2 size={15} color="#D4AF37" />
                      <span>Print All Ceremonies Sheet</span>
                    </span>
                    <span style={{ fontSize: "0.75rem", color: "#D4AF37", fontWeight: 700 }}>
                      {multiPageLayout ? "ON" : "OFF"}
                    </span>
                  </button>
                  <p style={{ fontSize: "0.72rem", color: "#CDB5A0", margin: "4px 0 0" }}>
                    Automatically generates cards for Haldi, Mehendi, Sangeet, Phere, & Reception on one sheet.
                  </p>
                </div>
              )}

              {/* 4. Family / Greeting Custom Note */}
              <div>
                <label style={{ fontSize: "0.8rem", fontWeight: 700, color: "#D4AF37", display: "block", marginBottom: "6px" }}>
                  Footer Greeting Note
                </label>
                <input
                  type="text"
                  value={familyNote}
                  onChange={(e) => setFamilyNote(e.target.value)}
                  placeholder="e.g. With Love, Sharma & Verma Families"
                  style={{
                    width: "100%",
                    padding: "8px 10px",
                    borderRadius: "8px",
                    backgroundColor: "#140508",
                    border: "1px solid rgba(212, 175, 55, 0.3)",
                    color: "#FFFDF9",
                    fontSize: "0.8125rem",
                  }}
                />
              </div>

              {/* Quick Action: Copy Link */}
              <div style={{ marginTop: "auto" }}>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleCopyLink}
                  style={{ width: "100%", display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
                >
                  {copied ? <Check size={14} color="#10B981" /> : <Copy size={14} />}
                  <span>{copied ? "Link Copied!" : "Copy Digital Invite Link"}</span>
                </Button>
              </div>
            </div>

            {/* Right Column: Print Preview Stage */}
            <div
              style={{
                padding: "24px",
                backgroundColor: "#16070B",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "flex-start",
                overflowY: "auto",
              }}
            >
              <div style={{ width: "100%", maxWidth: "500px", marginBottom: "16px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ fontSize: "0.8rem", color: "#E0CEB5" }}>
                  Live Preview: <strong>{formatTitle}</strong>
                </span>
                <span style={{ fontSize: "0.72rem", color: "#D4AF37" }}>
                  High-Res Vector SVG
                </span>
              </div>

              {/* The Printable Area for window.print() */}
              <div
                id="wedding-print-area"
                style={{
                  width: "100%",
                  display: "flex",
                  flexDirection: multiPageLayout ? "row" : "column",
                  flexWrap: "wrap",
                  gap: "20px",
                  justifyContent: "center",
                  alignItems: "center",
                }}
              >
                {multiPageLayout && selectedFormat === "table_tent" && functions.length > 0 ? (
                  functions.map((f) => renderCardContent(`card-${f.id}`, f))
                ) : (
                  renderCardContent("card-main")
                )}
              </div>
            </div>
          </div>

          {/* Modal Footer */}
          <div
            style={{
              padding: "14px 24px",
              borderTop: "1px solid rgba(212, 175, 55, 0.2)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              backgroundColor: "#200B11",
            }}
          >
            <span style={{ fontSize: "0.78rem", color: "#CDB5A0" }}>
              💡 Tip: Print on ivory or gold cardstock paper for royal luxury feel.
            </span>

            <div style={{ display: "flex", gap: "10px" }}>
              <Button variant="secondary" size="sm" onClick={onClose}>
                Close
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handlePrint}
                style={{
                  backgroundColor: "#D4AF37",
                  color: "#1A090D",
                  fontWeight: 700,
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                <Printer size={16} />
                <span>Print Physical Cards</span>
              </Button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
