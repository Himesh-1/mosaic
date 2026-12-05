"use client";

import React, { Suspense, useState, useEffect, useRef, useMemo } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Sparkles,
  Maximize2,
  Minimize2,
  Play,
  Pause,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  QrCode,
  Heart,
  Camera,
  ArrowLeft,
  Tv,
  LayoutGrid,
  Square,
  Columns2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, WeddingFunction, WeddingWish } from "../../../../lib/api";
import { useSpaceRealtime } from "../../../../hooks/useSpaceRealtime";
import { QRCodeDisplay } from "../../../../components/QRCodeDisplay";
import { AssetResponse } from "@mosaic/contracts";
import { useAuth } from "../../../../context/AuthContext";
import { useToast } from "../../../../context/ToastContext";

type WallLayout = "hero" | "duo" | "grid";

function WeddingLivePhotoWallPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const spaceId = params?.id as string;
  const initialFunctionSlug = searchParams.get("f");

  const { user } = useAuth();
  const { showToast } = useToast();

  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [slideIntervalSec, setSlideIntervalSec] = useState<number>(7);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedFunctionId, setSelectedFunctionId] = useState<string>("all");
  const [photographerOnly, setPhotographerOnly] = useState<boolean>(false);
  const [layout, setLayout] = useState<WallLayout>("hero");
  const [showQrCard, setShowQrCard] = useState<boolean>(true);
  const [showControls, setShowControls] = useState<boolean>(true);
  const [newPhotoAlert, setNewPhotoAlert] = useState<{ author: string; caption?: string } | null>(null);

  const controlsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // 1. Fetch Space details
  const { data: space } = useQuery({
    queryKey: ["space", spaceId],
    queryFn: () => api.getSpace(spaceId),
    enabled: !!spaceId,
  });

  // 2. Fetch Wedding Functions
  const { data: functionsData } = useQuery({
    queryKey: ["wedding-functions", spaceId],
    queryFn: () => api.getWeddingFunctions(spaceId),
    enabled: !!spaceId,
  });
  const functions: WeddingFunction[] = functionsData?.functions || [];

  // 3. Fetch Space Assets (wall_only = true)
  const { data: assetsData } = useQuery({
    queryKey: ["space-assets-wall", spaceId],
    queryFn: () => api.listAssets(spaceId),
    enabled: !!spaceId,
    refetchInterval: 6000,
  });
  const allAssets: AssetResponse[] = useMemo(() => assetsData?.assets || [], [assetsData?.assets]);

  // 4. Fetch Guestbook Wishes for Live Ticker
  const { data: wishesData } = useQuery({
    queryKey: ["wedding-wishes", spaceId],
    queryFn: () => api.getWeddingWishes(spaceId),
    enabled: !!spaceId,
    refetchInterval: 10000,
  });
  const wishes: WeddingWish[] = useMemo(() => wishesData?.wishes || [], [wishesData?.wishes]);

  // Realtime WebSocket Subscription
  const { connectionStatus } = useSpaceRealtime({
    spaceId,
    onRawMessageReceived: (msg: any) => {
      if (msg.type === "wedding.photo_uploaded") {
        queryClient.invalidateQueries({ queryKey: ["space-assets-wall", spaceId] });
        setNewPhotoAlert({
          author: msg.author_name || "A Guest",
          caption: msg.caption,
        });
        setTimeout(() => setNewPhotoAlert(null), 5000);
      } else if (msg.type === "wedding.wish_created") {
        queryClient.invalidateQueries({ queryKey: ["wedding-wishes", spaceId] });
      } else if (msg.type === "wedding.memory_moderated") {
        queryClient.invalidateQueries({ queryKey: ["space-assets-wall", spaceId] });
      }
    },
  });

  // Filter approved photos for wall
  const wallPhotos = useMemo(() => {
    return allAssets
      .filter((a) => {
        if (!a.is_approved_for_wall) return false;
        if (!a.mime_type.startsWith("image/") && !a.download_url?.includes("unsplash")) return false;
        if (selectedFunctionId !== "all" && a.function_id !== selectedFunctionId) return false;
        if (photographerOnly && !a.is_photographer) return false;
        return true;
      });
  }, [allAssets, selectedFunctionId, photographerOnly]);

  // Auto slideshow timer
  useEffect(() => {
    if (!isPlaying || wallPhotos.length <= 1) return;

    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % wallPhotos.length);
    }, slideIntervalSec * 1000);

    return () => clearInterval(timer);
  }, [isPlaying, wallPhotos.length, slideIntervalSec]);

  // Keyboard navigation & controls autohide
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") {
        setCurrentIndex((prev) => (prev + 1) % Math.max(1, wallPhotos.length));
      } else if (e.key === "ArrowLeft") {
        setCurrentIndex((prev) => (prev - 1 + wallPhotos.length) % Math.max(1, wallPhotos.length));
      } else if (e.key === "f" || e.key === "F") {
        toggleFullscreen();
      }
    };

    const handleMouseMove = () => {
      setShowControls(true);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
      controlsTimeoutRef.current = setTimeout(() => setShowControls(false), 3500);
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousemove", handleMouseMove);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousemove", handleMouseMove);
      if (controlsTimeoutRef.current) clearTimeout(controlsTimeoutRef.current);
    };
  }, [wallPhotos.length]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handleModerate = async (assetId: string, approve: boolean) => {
    try {
      await api.moderateWeddingMemory(spaceId, assetId, approve);
      queryClient.invalidateQueries({ queryKey: ["space-assets-wall", spaceId] });
      showToast(approve ? "Photo approved on wall" : "Photo hidden from wall", "info");
    } catch {
      showToast("Failed to update photo moderation", "error");
    }
  };

  const currentPhoto = wallPhotos[currentIndex] || null;
  const nextPhoto = wallPhotos[(currentIndex + 1) % Math.max(1, wallPhotos.length)] || null;

  // Selected function details for QR code
  const selectedFunc = functions.find((f) => f.id === selectedFunctionId);
  const qrDropUrl = typeof window !== "undefined"
    ? `${window.location.origin}/spaces/${spaceId}/drop${selectedFunc ? `?f=${selectedFunc.slug}` : ""}`
    : `/spaces/${spaceId}/drop`;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "#0D0A0B",
        color: "#FFFDF9",
        overflow: "hidden",
        userSelect: "none",
        fontFamily: "var(--mosaic-font-sans, system-ui, sans-serif)",
      }}
    >
      {/* 1. Ambient Background Layer */}
      {currentPhoto && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage: `url(${currentPhoto.download_url || currentPhoto.thumbnail_url})`,
            backgroundSize: "cover",
            backgroundPosition: "center",
            filter: "blur(40px) brightness(0.25)",
            transform: "scale(1.1)",
            transition: "background-image 1.2s ease-in-out",
          }}
        />
      )}

      {/* Decorative Royal Corner Flourishes */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "100px",
          background: "linear-gradient(180deg, rgba(13,10,11,0.85) 0%, transparent 100%)",
          zIndex: 10,
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: "140px",
          background: "linear-gradient(0deg, rgba(13,10,11,0.95) 0%, transparent 100%)",
          zIndex: 10,
          pointerEvents: "none",
        }}
      />

      {/* 2. Top Header Ribbon */}
      <header
        style={{
          position: "absolute",
          top: "16px",
          left: "24px",
          right: "24px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          zIndex: 20,
          opacity: showControls ? 1 : 0.2,
          transition: "opacity 0.3s ease",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
          <Link
            href={`/spaces/${spaceId}`}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              padding: "6px 12px",
              borderRadius: "20px",
              backgroundColor: "rgba(255,255,255,0.12)",
              backdropFilter: "blur(8px)",
              color: "#FFFDF9",
              textDecoration: "none",
              fontSize: "0.8125rem",
              fontWeight: 600,
            }}
          >
            <ArrowLeft size={16} />
            <span>Back to Space</span>
          </Link>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Sparkles size={18} color="#FFD700" />
              <h1
                style={{
                  fontSize: "1.25rem",
                  fontWeight: 800,
                  margin: 0,
                  letterSpacing: "0.02em",
                  color: "#FFFFFF",
                  textShadow: "0 2px 10px rgba(0,0,0,0.8)",
                }}
              >
                {space?.title || "Wedding Memories"}
              </h1>
            </div>
            <p style={{ fontSize: "0.75rem", color: "#FFE8A3", margin: "2px 0 0" }}>
              {selectedFunc ? `${selectedFunc.name} Ceremony` : "Live Photo Stream across All Ceremonies"}
            </p>
          </div>
        </div>

        {/* Function Filter Pills */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setSelectedFunctionId("all")}
            style={{
              padding: "6px 14px",
              borderRadius: "16px",
              border: selectedFunctionId === "all" ? "2px solid #D49E3D" : "1px solid rgba(255,255,255,0.15)",
              backgroundColor: selectedFunctionId === "all" ? "rgba(212, 158, 61, 0.3)" : "rgba(0,0,0,0.4)",
              color: selectedFunctionId === "all" ? "#FFD700" : "rgba(255,255,255,0.7)",
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            All ({allAssets.filter((a) => a.is_approved_for_wall).length})
          </button>

          {functions.map((f) => {
            const isSelected = selectedFunctionId === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setSelectedFunctionId(f.id)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "16px",
                  border: isSelected ? "2px solid #D49E3D" : "1px solid rgba(255,255,255,0.15)",
                  backgroundColor: isSelected ? "rgba(212, 158, 61, 0.3)" : "rgba(0,0,0,0.4)",
                  color: isSelected ? "#FFD700" : "rgba(255,255,255,0.7)",
                  fontSize: "0.75rem",
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {f.name}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setPhotographerOnly(!photographerOnly)}
            style={{
              padding: "6px 12px",
              borderRadius: "16px",
              border: photographerOnly ? "2px solid #3B82F6" : "1px solid rgba(255,255,255,0.15)",
              backgroundColor: photographerOnly ? "rgba(59, 130, 246, 0.3)" : "rgba(0,0,0,0.4)",
              color: photographerOnly ? "#60A5FA" : "rgba(255,255,255,0.7)",
              fontSize: "0.75rem",
              fontWeight: 700,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "4px",
            }}
          >
            <Camera size={13} />
            <span>Pro Photos</span>
          </button>

          {/* Fullscreen Button */}
          <button
            type="button"
            onClick={toggleFullscreen}
            style={{
              padding: "8px",
              borderRadius: "50%",
              backgroundColor: "rgba(255,255,255,0.15)",
              border: "none",
              color: "#FFFFFF",
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            title="Toggle Fullscreen (F)"
          >
            {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
          </button>
        </div>
      </header>

      {/* 3. New Live Photo Alert Badge */}
      {newPhotoAlert && (
        <div
          style={{
            position: "absolute",
            top: "80px",
            left: "50%",
            transform: "translateX(-50%)",
            backgroundColor: "rgba(212, 158, 61, 0.95)",
            color: "#1C1718",
            padding: "8px 20px",
            borderRadius: "30px",
            fontWeight: 700,
            fontSize: "0.875rem",
            zIndex: 30,
            display: "flex",
            alignItems: "center",
            gap: "8px",
            boxShadow: "0 6px 25px rgba(212, 158, 61, 0.5)",
            animation: "bounce 0.5s ease",
          }}
        >
          <Sparkles size={18} />
          <span>New moment shared by {newPhotoAlert.author}!</span>
        </div>
      )}

      {/* 4. Main Photo Canvas */}
      <main
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "70px 40px 100px",
        }}
      >
        {wallPhotos.length === 0 ? (
          <div style={{ textAlign: "center", maxWidth: "480px" }}>
            <div
              style={{
                width: "80px",
                height: "80px",
                borderRadius: "50%",
                backgroundColor: "rgba(212, 158, 61, 0.2)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                margin: "0 auto 16px",
                color: "#FFD700",
              }}
            >
              <Camera size={40} />
            </div>
            <h2 style={{ fontSize: "1.5rem", fontWeight: 700, margin: "0 0 8px" }}>
              Waiting for Moments to Arrive
            </h2>
            <p style={{ fontSize: "0.875rem", color: "rgba(255,255,255,0.7)", margin: "0 0 20px" }}>
              Scan the QR code on screen with any phone to drop photos directly to this wall!
            </p>
          </div>
        ) : layout === "hero" ? (
          <div
            style={{
              position: "relative",
              maxWidth: "100%",
              maxHeight: "100%",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {/* The Hero Image */}
            <img
              key={currentPhoto.id}
              src={currentPhoto.download_url || currentPhoto.thumbnail_url || ""}
              alt={currentPhoto.original_name}
              style={{
                maxWidth: "85vw",
                maxHeight: "75vh",
                objectFit: "contain",
                borderRadius: "16px",
                boxShadow: "0 12px 50px rgba(0,0,0,0.85), 0 0 30px rgba(212, 158, 61, 0.2)",
                border: "1px solid rgba(212, 158, 61, 0.3)",
                transition: "opacity 0.6s ease",
              }}
            />

            {/* Attribution Badge */}
            <div
              style={{
                position: "absolute",
                bottom: "16px",
                left: "24px",
                backgroundColor: "rgba(10, 8, 8, 0.8)",
                backdropFilter: "blur(10px)",
                padding: "8px 16px",
                borderRadius: "12px",
                border: "1px solid rgba(212, 158, 61, 0.3)",
                display: "flex",
                alignItems: "center",
                gap: "10px",
              }}
            >
              <div
                style={{
                  width: "10px",
                  height: "10px",
                  borderRadius: "50%",
                  backgroundColor: currentPhoto.is_photographer ? "#3B82F6" : "#22C55E",
                }}
              />
              <div>
                <div style={{ fontSize: "0.875rem", fontWeight: 700, color: "#FFFFFF" }}>
                  {currentPhoto.author_name || currentPhoto.uploader?.display_name || "Wedding Guest"}
                  {currentPhoto.is_photographer && (
                    <span style={{ fontSize: "0.6875rem", color: "#60A5FA", marginLeft: "6px", fontWeight: 600 }}>
                      [Official Photographer]
                    </span>
                  )}
                </div>
                {currentPhoto.caption && (
                  <div style={{ fontSize: "0.75rem", color: "#FFE8A3", marginTop: "2px" }}>
                    {currentPhoto.caption}
                  </div>
                )}
              </div>
            </div>

            {/* Admin Moderation Button */}
            <button
              type="button"
              onClick={() => handleModerate(currentPhoto.id, false)}
              style={{
                position: "absolute",
                top: "16px",
                right: "24px",
                padding: "6px 12px",
                borderRadius: "8px",
                backgroundColor: "rgba(0,0,0,0.6)",
                border: "1px solid rgba(255,255,255,0.2)",
                color: "#FCA5A5",
                fontSize: "0.75rem",
                display: "flex",
                alignItems: "center",
                gap: "6px",
                cursor: "pointer",
                opacity: showControls ? 1 : 0,
                transition: "opacity 0.2s ease",
              }}
              title="Hide this photo from the public wall"
            >
              <EyeOff size={14} />
              <span>Hide from Wall</span>
            </button>
          </div>
        ) : (
          /* Duo 2-Up Side-by-Side Mode */
          <div style={{ display: "flex", gap: "24px", width: "90vw", height: "75vh", alignItems: "center" }}>
            <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
              <img
                src={currentPhoto?.download_url || currentPhoto?.thumbnail_url || ""}
                alt="left"
                style={{
                  maxWidth: "100%",
                  maxHeight: "100%",
                  objectFit: "contain",
                  borderRadius: "14px",
                  boxShadow: "0 10px 40px rgba(0,0,0,0.8)",
                  border: "1px solid rgba(212, 158, 61, 0.3)",
                }}
              />
            </div>
            {nextPhoto && (
              <div style={{ flex: 1, height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
                <img
                  src={nextPhoto.download_url || nextPhoto.thumbnail_url || ""}
                  alt="right"
                  style={{
                    maxWidth: "100%",
                    maxHeight: "100%",
                    objectFit: "contain",
                    borderRadius: "14px",
                    boxShadow: "0 10px 40px rgba(0,0,0,0.8)",
                    border: "1px solid rgba(212, 158, 61, 0.3)",
                  }}
                />
              </div>
            )}
          </div>
        )}
      </main>

      {/* 5. Live Venue QR Code Corner Overlay */}
      {showQrCard && (
        <aside
          style={{
            position: "absolute",
            bottom: "65px",
            right: "24px",
            backgroundColor: "rgba(22, 19, 19, 0.9)",
            backdropFilter: "blur(12px)",
            borderRadius: "16px",
            border: "1px solid rgba(212, 158, 61, 0.4)",
            padding: "14px",
            display: "flex",
            alignItems: "center",
            gap: "14px",
            zIndex: 25,
            boxShadow: "0 8px 30px rgba(0,0,0,0.7)",
          }}
        >
          <div
            style={{
              padding: "6px",
              backgroundColor: "#FFFFFF",
              borderRadius: "8px",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <QRCodeDisplay value={qrDropUrl} size={84} />
          </div>

          <div>
            <div style={{ fontSize: "0.8125rem", fontWeight: 700, color: "#FFE8A3", display: "flex", alignItems: "center", gap: "6px" }}>
              <QrCode size={15} color="#FFD700" />
              <span>Share to this Screen!</span>
            </div>
            <p style={{ fontSize: "0.6875rem", color: "rgba(255,255,255,0.7)", margin: "4px 0 0", maxWidth: "160px" }}>
              Scan with your phone to upload candid photos &amp; video clips live
            </p>
          </div>
        </aside>
      )}

      {/* 6. Slideshow Bottom Controls Bar */}
      <footer
        style={{
          position: "absolute",
          bottom: "16px",
          left: "24px",
          display: "flex",
          alignItems: "center",
          gap: "12px",
          zIndex: 20,
          opacity: showControls ? 1 : 0.2,
          transition: "opacity 0.3s ease",
        }}
      >
        <button
          type="button"
          onClick={() => setCurrentIndex((prev) => (prev - 1 + wallPhotos.length) % Math.max(1, wallPhotos.length))}
          style={{
            padding: "8px",
            borderRadius: "50%",
            backgroundColor: "rgba(255,255,255,0.12)",
            border: "none",
            color: "#FFFFFF",
            cursor: "pointer",
          }}
          title="Previous"
        >
          <ChevronLeft size={18} />
        </button>

        <button
          type="button"
          onClick={() => setIsPlaying(!isPlaying)}
          style={{
            padding: "8px",
            borderRadius: "50%",
            backgroundColor: "rgba(212, 158, 61, 0.3)",
            border: "1px solid rgba(212, 158, 61, 0.5)",
            color: "#FFD700",
            cursor: "pointer",
          }}
          title={isPlaying ? "Pause Slideshow" : "Play Slideshow"}
        >
          {isPlaying ? <Pause size={18} /> : <Play size={18} />}
        </button>

        <button
          type="button"
          onClick={() => setCurrentIndex((prev) => (prev + 1) % Math.max(1, wallPhotos.length))}
          style={{
            padding: "8px",
            borderRadius: "50%",
            backgroundColor: "rgba(255,255,255,0.12)",
            border: "none",
            color: "#FFFFFF",
            cursor: "pointer",
          }}
          title="Next"
        >
          <ChevronRight size={18} />
        </button>

        {/* Layout Switcher */}
        <button
          type="button"
          onClick={() => setLayout(layout === "hero" ? "duo" : "hero")}
          style={{
            padding: "6px 12px",
            borderRadius: "14px",
            backgroundColor: "rgba(255,255,255,0.1)",
            border: "none",
            color: "#FFFFFF",
            fontSize: "0.75rem",
            fontWeight: 600,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: "6px",
          }}
        >
          {layout === "hero" ? <Columns2 size={14} /> : <Square size={14} />}
          <span>{layout === "hero" ? "2-Up View" : "Single Hero"}</span>
        </button>

        {/* Interval Selector */}
        <select
          value={slideIntervalSec}
          onChange={(e) => setSlideIntervalSec(Number(e.target.value))}
          style={{
            padding: "6px 10px",
            borderRadius: "14px",
            backgroundColor: "rgba(0,0,0,0.5)",
            border: "1px solid rgba(255,255,255,0.2)",
            color: "#FFE8A3",
            fontSize: "0.75rem",
            cursor: "pointer",
          }}
        >
          <option value={5}>5 seconds</option>
          <option value={7}>7 seconds</option>
          <option value={10}>10 seconds</option>
          <option value={15}>15 seconds</option>
        </select>

        <span style={{ fontSize: "0.75rem", color: "rgba(255,255,255,0.5)" }}>
          {wallPhotos.length > 0 ? `${currentIndex + 1} of ${wallPhotos.length}` : "0 photos"}
        </span>
      </footer>

      {/* 7. Guestbook Blessing Live Ticker at Bottom */}
      {wishes.length > 0 && (
        <div
          style={{
            position: "absolute",
            bottom: 0,
            left: 0,
            right: 0,
            backgroundColor: "rgba(28, 23, 24, 0.95)",
            borderTop: "1px solid rgba(212, 158, 61, 0.4)",
            padding: "8px 24px",
            zIndex: 15,
            display: "flex",
            alignItems: "center",
            overflow: "hidden",
            whiteSpace: "nowrap",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "6px",
              color: "#FFD700",
              fontWeight: 700,
              fontSize: "0.75rem",
              textTransform: "uppercase",
              letterSpacing: "0.05em",
              marginRight: "20px",
              flexShrink: 0,
            }}
          >
            <Heart size={14} fill="#FFD700" />
            <span>Wedding Wishes:</span>
          </div>

          <div
            style={{
              display: "inline-flex",
              gap: "40px",
              fontSize: "0.8125rem",
              color: "#FFFDF9",
            }}
          >
            {wishes.map((w, idx) => (
              <span key={w.id || idx}>
                <strong style={{ color: "#FFE8A3" }}>{w.author_name}:</strong> &ldquo;{w.message}&rdquo;
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function WeddingLivePhotoWallPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          Loading Photo Wall…
        </div>
      }
    >
      <WeddingLivePhotoWallPageContent />
    </Suspense>
  );
}
