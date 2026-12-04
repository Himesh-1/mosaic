"use client";

import React, { useState, useEffect } from "react";
import {
  Compass,
  Navigation,
  MapPin,
  RefreshCw,
  AlertCircle,
  ShieldCheck,
  Check,
  X,
  Sparkles,
} from "lucide-react";
import { useToast } from "../../context/ToastContext";

interface Coordinates {
  latitude: number;
  longitude: number;
}

interface RendezvousPoint {
  id: string;
  name: string;
  coords: Coordinates;
  setBy: string;
  timestamp: string;
}

interface RendezvousRadarProps {
  spaceId: string;
  spaceTitle?: string;
  isHost?: boolean;
}

// Calculate great-circle distance in meters (Haversine formula)
function calculateDistanceMeters(c1: Coordinates, c2: Coordinates): number {
  const R = 6371e3; // Earth radius in meters
  const lat1 = (c1.latitude * Math.PI) / 180;
  const lat2 = (c2.latitude * Math.PI) / 180;
  const dLat = ((c2.latitude - c1.latitude) * Math.PI) / 180;
  const dLon = ((c2.longitude - c1.longitude) * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return Math.round(R * c);
}

// Calculate initial bearing in degrees from c1 to c2 (0° = North, 90° = East)
function calculateBearingDegrees(c1: Coordinates, c2: Coordinates): number {
  const lat1 = (c1.latitude * Math.PI) / 180;
  const lat2 = (c2.latitude * Math.PI) / 180;
  const dLon = ((c2.longitude - c1.longitude) * Math.PI) / 180;

  const y = Math.sin(dLon) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLon);

  const brng = (Math.atan2(y, x) * 180) / Math.PI;
  return (brng + 360) % 360;
}

// Get cardinal direction name
function getCardinalDirection(degrees: number): string {
  const dirs = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"];
  const index = Math.round(degrees / 45) % 8;
  return dirs[index];
}

export function RendezvousRadar({
  spaceId,
  spaceTitle = "Gathering",
  isHost = false,
}: RendezvousRadarProps) {
  const { toast } = useToast();
  const storageKey = `mosaic_radar_pin_${spaceId}`;

  const [currentCoords, setCurrentCoords] = useState<Coordinates | null>(null);
  const [deviceHeading, setDeviceHeading] = useState<number>(0);
  const [isLocating, setIsLocating] = useState<boolean>(false);
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const [targetPin, setTargetPin] = useState<RendezvousPoint | null>(() => {
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(storageKey);
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return null;
  });

  const [pinNameInput, setPinNameInput] = useState("Festival Meetup Spot");
  const [isSettingPin, setIsSettingPin] = useState(false);

  // Watch GPS Position
  useEffect(() => {
    if (typeof window === "undefined" || !navigator.geolocation) {
      setPermissionError("Geolocation is not supported by your browser.");
      return;
    }

    setIsLocating(true);
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setCurrentCoords({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
        setIsLocating(false);
        setPermissionError(null);
      },
      (err) => {
        setIsLocating(false);
        setPermissionError("GPS access is unavailable or denied. Allow location to use Radar.");
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 10000,
      }
    );

    // Watch Device Orientation (Compass)
    const handleOrientation = (e: DeviceOrientationEvent) => {
      // webkitCompassHeading is available on iOS Safari
      if ((e as any).webkitCompassHeading !== undefined) {
        setDeviceHeading((e as any).webkitCompassHeading);
      } else if (e.alpha !== null) {
        // Standard Android deviceorientation
        setDeviceHeading(360 - e.alpha);
      }
    };

    window.addEventListener("deviceorientation", handleOrientation);

    return () => {
      navigator.geolocation.clearWatch(watchId);
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, []);

  const handleDropCurrentPin = () => {
    if (!currentCoords) {
      toast.error("Waiting for GPS lock before dropping pin...");
      return;
    }

    const newPin: RendezvousPoint = {
      id: `pin-${Date.now()}`,
      name: pinNameInput.trim() || "Rendezvous Point",
      coords: currentCoords,
      setBy: isHost ? "Host" : "Member",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setTargetPin(newPin);
    try {
      localStorage.setItem(storageKey, JSON.stringify(newPin));
    } catch {}
    setIsSettingPin(false);
    toast.success(`Dropped Rendezvous Pin: "${newPin.name}"!`);
  };

  // Computations
  let distanceMeters: number | null = null;
  let relativeBearing: number = 0;
  let cardinalText: string = "Acquiring...";

  if (currentCoords && targetPin) {
    distanceMeters = calculateDistanceMeters(currentCoords, targetPin.coords);
    const trueBearing = calculateBearingDegrees(currentCoords, targetPin.coords);
    cardinalText = getCardinalDirection(trueBearing);
    // Needle angle relative to where the phone is currently pointing
    relativeBearing = (trueBearing - deviceHeading + 360) % 360;
  }

  return (
    <div
      className="mosaic-card"
      style={{
        padding: "16px",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "16px", flexWrap: "wrap", gap: "8px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <div
            style={{
              padding: "6px",
              borderRadius: "8px",
              backgroundColor: "var(--mosaic-color-status-success-subtle)",
              color: "var(--mosaic-color-status-success)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Compass size={18} aria-hidden="true" />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
              Rendezvous Radar Compass
            </h3>
            <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)" }}>
              Private peer-to-peer compass pointing to your group meeting spot
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsSettingPin(!isSettingPin)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "5px 10px",
            borderRadius: "6px",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            color: "var(--mosaic-color-text-primary)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            fontSize: "0.75rem",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          <MapPin size={13} aria-hidden="true" />
          <span>{targetPin ? "Change Pin" : "Set Pin"}</span>
        </button>
      </div>

      {permissionError && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            padding: "10px 12px",
            borderRadius: "8px",
            backgroundColor: "var(--mosaic-color-status-danger-subtle)",
            color: "var(--mosaic-color-status-danger)",
            fontSize: "0.8125rem",
            marginBottom: "14px",
          }}
        >
          <AlertCircle size={16} aria-hidden="true" />
          <span>{permissionError}</span>
        </div>
      )}

      {/* Set Pin Form */}
      {isSettingPin && (
        <div
          style={{
            padding: "12px",
            borderRadius: "10px",
            backgroundColor: "var(--mosaic-color-surface-subtle)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            marginBottom: "14px",
            display: "flex",
            flexDirection: "column",
            gap: "8px",
          }}
        >
          <label style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
            Name this rendezvous point:
          </label>
          <input
            type="text"
            value={pinNameInput}
            onChange={(e) => setPinNameInput(e.target.value)}
            placeholder="e.g. Campsite #14, Main Stage Sound Booth"
            style={{
              padding: "8px 10px",
              borderRadius: "6px",
              border: "1px solid var(--mosaic-color-border-subtle)",
              backgroundColor: "var(--mosaic-color-surface-base)",
              color: "var(--mosaic-color-text-primary)",
              fontSize: "0.875rem",
            }}
          />
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "6px", marginTop: "4px" }}>
            <button
              type="button"
              onClick={() => setIsSettingPin(false)}
              style={{
                padding: "6px 10px",
                borderRadius: "6px",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "transparent",
                color: "var(--mosaic-color-text-secondary)",
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleDropCurrentPin}
              disabled={!currentCoords}
              style={{
                padding: "6px 12px",
                borderRadius: "6px",
                backgroundColor: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                border: "none",
                fontSize: "0.75rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Pin My Current Location
            </button>
          </div>
        </div>
      )}

      {/* Main Radar Compass Display */}
      {targetPin ? (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            padding: "16px 0",
          }}
        >
          {/* Compass Dial Outer Ring */}
          <div
            style={{
              position: "relative",
              width: "180px",
              height: "180px",
              borderRadius: "50%",
              backgroundColor: "var(--mosaic-color-surface-subtle)",
              border: "4px solid var(--mosaic-color-border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "inset 0 2px 8px rgba(0,0,0,0.06)",
              marginBottom: "16px",
            }}
          >
            {/* North Mark */}
            <span
              style={{
                position: "absolute",
                top: "6px",
                fontSize: "0.75rem",
                fontWeight: 800,
                color: "var(--mosaic-color-status-danger)",
              }}
            >
              N
            </span>
            <span
              style={{
                position: "absolute",
                right: "8px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              E
            </span>
            <span
              style={{
                position: "absolute",
                bottom: "6px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              S
            </span>
            <span
              style={{
                position: "absolute",
                left: "8px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                color: "var(--mosaic-color-text-muted)",
              }}
            >
              W
            </span>

            {/* Rotating Arrow Needle */}
            <div
              style={{
                width: "44px",
                height: "44px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                transform: `rotate(${relativeBearing}deg)`,
                transition: "transform 0.15s ease-out",
              }}
            >
              <Navigation
                size={38}
                color="var(--mosaic-color-brand-primary)"
                style={{ filter: "drop-shadow(0 2px 4px var(--mosaic-color-brand-focus))" }}
              />
            </div>
          </div>

          {/* Distance & Heading Counter */}
          <div style={{ textAlign: "center" }}>
            <div
              style={{
                fontSize: "1.75rem",
                fontWeight: 800,
                color: "var(--mosaic-color-text-primary)",
                letterSpacing: "-0.02em",
              }}
            >
              {distanceMeters !== null
                ? distanceMeters < 1000
                  ? `${distanceMeters}m away`
                  : `${(distanceMeters / 1000).toFixed(1)}km away`
                : "Calculating..."}
            </div>
            <div style={{ fontSize: "0.875rem", fontWeight: 600, color: "var(--mosaic-color-brand-strong)", marginTop: "2px" }}>
              Heading: {cardinalText}
            </div>
            <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)", marginTop: "4px" }}>
              Target: <b>{targetPin.name}</b> (set by {targetPin.setBy} at {targetPin.timestamp})
            </div>
          </div>
        </div>
      ) : (
        <div
          style={{
            textAlign: "center",
            padding: "24px 16px",
            color: "var(--mosaic-color-text-muted)",
            fontSize: "0.875rem",
          }}
        >
          No meeting point set for this Space yet.
          <br />
          Tap <b>&quot;Set Pin&quot;</b> to drop your current GPS location as the group rendezvous beacon!
        </div>
      )}

      {/* Privacy Guarantee Footer */}
      <div
        style={{
          marginTop: "12px",
          paddingTop: "10px",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
          display: "flex",
          alignItems: "center",
          gap: "6px",
          fontSize: "0.6875rem",
          color: "var(--mosaic-color-text-muted)",
        }}
      >
        <ShieldCheck size={14} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" />
        <span>100% Private: Calculations occur strictly in your browser. No map tracking or third-party SDKs.</span>
      </div>
    </div>
  );
}
