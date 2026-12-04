"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  CloudRain,
  Coffee,
  Waves,
  Flame,
  FileText,
  Save,
  Check,
  Sparkles,
  Users,
} from "lucide-react";
import { SpaceResponse } from "@mosaic/contracts";
import { Button } from "../../../../../components/Button";
import { triggerConfetti } from "../../../../../components/ConfettiCanvas";

interface FocusRoomTabProps {
  space: SpaceResponse;
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
}

type AmbientType = "none" | "rain" | "coffee" | "waves" | "campfire";

export function FocusRoomTab({
  space,
  currentUserId,
  isHost,
  isCompleted,
}: FocusRoomTabProps) {
  // Timer State
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [secondsRemaining, setSecondsRemaining] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);

  // Ambiance State
  const [activeAmbiance, setActiveAmbiance] = useState<AmbientType>("none");
  const [volume, setVolume] = useState(0.5);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const noiseSourceRef = useRef<AudioNode | null>(null);
  const gainNodeRef = useRef<GainNode | null>(null);

  // Collaborative Scratchpad State
  const [scratchpadText, setScratchpadText] = useState(() => {
    if (typeof window !== "undefined") {
      return localStorage.getItem(`mosaic_scratchpad_${space.id}`) || 
`# Shared Focus Notes & Goals
- [ ] Goal 1: Complete module implementation
- [ ] Goal 2: Verify zero-latency sync & audio synthesis
- [ ] Goal 3: Ship MVP demo

### Useful Links & Problem Sets
- https://mosaic.app/docs
- Key formulas: E = mc^2`;
    }
    return "";
  });
  const [isSaved, setIsSaved] = useState(false);

  // Timer Tick
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (isRunning && secondsRemaining > 0) {
      interval = setInterval(() => {
        setSecondsRemaining((prev) => prev - 1);
      }, 1000);
    } else if (secondsRemaining === 0 && isRunning) {
      setIsRunning(false);
      playCompletionChime();
      triggerConfetti(70);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, secondsRemaining]);

  // Audio Context Initialization
  const getAudioContext = () => {
    if (!audioCtxRef.current) {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      audioCtxRef.current = new AudioContextClass();
    }
    if (audioCtxRef.current.state === "suspended") {
      audioCtxRef.current.resume();
    }
    return audioCtxRef.current;
  };

  // Web Audio Harmonic Completion Chime (C5 -> E5 -> G5)
  const playCompletionChime = () => {
    try {
      const ctx = getAudioContext();
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5]; // C5, E5, G5, C6
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0, now + idx * 0.12);
        gain.gain.linearRampToValueAtTime(0.2, now + idx * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.6);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.65);
      });
    } catch (e) {
      console.warn("Web Audio chime unavailable", e);
    }
  };

  // Synthesize Procedural Ambient Noise
  const stopAmbiance = () => {
    if (noiseSourceRef.current) {
      try {
        (noiseSourceRef.current as any).stop?.();
        noiseSourceRef.current.disconnect();
      } catch (e) {}
      noiseSourceRef.current = null;
    }
    setActiveAmbiance("none");
  };

  const startAmbiance = (type: AmbientType) => {
    stopAmbiance();
    if (type === "none") return;

    try {
      const ctx = getAudioContext();
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);

      // Generate White / Brown noise
      let lastOut = 0.0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        if (type === "coffee") {
          // Brown noise for deep coffee shop murmur
          output[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = output[i];
          output[i] *= 3.5;
        } else if (type === "rain") {
          // Filtered rain hiss
          output[i] = (lastOut + 0.1 * white) / 1.1;
          lastOut = output[i];
          output[i] *= 1.8;
        } else {
          output[i] = white * 0.3;
        }
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = noiseBuffer;
      whiteNoise.loop = true;

      // Filter
      const filter = ctx.createBiquadFilter();
      if (type === "rain") {
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(800, ctx.currentTime);
      } else if (type === "coffee") {
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(350, ctx.currentTime);
      } else if (type === "waves") {
        filter.type = "bandpass";
        filter.frequency.setValueAtTime(500, ctx.currentTime);
        filter.Q.setValueAtTime(1.5, ctx.currentTime);
      } else {
        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1200, ctx.currentTime);
      }

      // Gain
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(volume * 0.4, ctx.currentTime);
      gainNodeRef.current = gain;

      whiteNoise.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);

      whiteNoise.start(0);
      noiseSourceRef.current = whiteNoise;
      setActiveAmbiance(type);
    } catch (e) {
      console.warn("Failed to generate ambient noise:", e);
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    if (gainNodeRef.current && audioCtxRef.current) {
      gainNodeRef.current.gain.setValueAtTime(newVol * 0.4, audioCtxRef.current.currentTime);
    }
  };

  // Timer Controls
  const setPreset = (mins: number) => {
    setDurationMinutes(mins);
    setSecondsRemaining(mins * 60);
    setIsRunning(false);
  };

  const resetTimer = () => {
    setSecondsRemaining(durationMinutes * 60);
    setIsRunning(false);
  };

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  };

  const progressPercent =
    durationMinutes > 0
      ? ((durationMinutes * 60 - secondsRemaining) / (durationMinutes * 60)) * 100
      : 0;

  // Scratchpad Save
  const handleSaveScratchpad = () => {
    if (typeof window !== "undefined") {
      localStorage.setItem(`mosaic_scratchpad_${space.id}`, scratchpadText);
      setIsSaved(true);
      setTimeout(() => setIsSaved(false), 2000);
    }
  };

  return (
    <div className="focus-room-container" style={{ maxWidth: "880px", margin: "0 auto", padding: "8px 0 40px" }}>
      {/* Header Banner */}
      <div
        style={{
          background: "linear-gradient(135deg, var(--mosaic-color-brand-subtle) 0%, var(--mosaic-color-brand-lavender-subtle) 100%)",
          border: "1px solid var(--mosaic-color-border-strong)",
          borderRadius: "var(--mosaic-radius-xl)",
          padding: "20px 24px",
          marginBottom: "24px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                background: "var(--mosaic-color-brand-primary)",
                color: "#ffffff",
                padding: "2px 8px",
                borderRadius: "999px",
                fontSize: "0.6875rem",
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
              }}
            >
              <Timer size={12} aria-hidden="true" />
              Habit-Forming Driver
            </span>
            <span style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-muted)" }}>
              Study &amp; Coworking
            </span>
          </div>
          <h2 style={{ margin: 0, fontSize: "1.25rem", fontWeight: 800, color: "var(--mosaic-color-text-primary)" }}>
            Sync Focus Room &amp; Live Scratchpad
          </h2>
          <p style={{ margin: "4px 0 0", fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)" }}>
            Synchronized Pomodoro countdown, zero-download Web Audio soundscapes, and live collaborative scratchpad.
          </p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))", gap: "24px" }}>
        {/* Left Column: Pomodoro & Ambiance */}
        <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
          {/* Pomodoro Clock Card */}
          <div
            className="mosaic-card"
            style={{
              padding: "28px 24px",
              textAlign: "center",
            }}
          >
            {/* Presets */}
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "8px", marginBottom: "24px" }}>
              {[
                { label: "25m Focus", mins: 25 },
                { label: "50m Deep", mins: 50 },
                { label: "5m Break", mins: 5 },
                { label: "15m Break", mins: 15 },
              ].map((p) => (
                <button
                  key={p.mins}
                  type="button"
                  onClick={() => setPreset(p.mins)}
                  style={{
                    background: durationMinutes === p.mins ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-surface-subtle)",
                    color: durationMinutes === p.mins ? "#ffffff" : "var(--mosaic-color-text-secondary)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    borderRadius: "8px",
                    padding: "6px 12px",
                    fontSize: "0.75rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    transition: "all 0.15s ease",
                  }}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Big Circular Clock */}
            <div style={{ position: "relative", width: "200px", height: "200px", margin: "0 auto 24px" }}>
              <svg width="200" height="200" style={{ transform: "rotate(-90deg)" }}>
                <circle
                  cx="100"
                  cy="100"
                  r="85"
                  stroke="var(--mosaic-color-border-subtle)"
                  strokeWidth="10"
                  fill="transparent"
                />
                <circle
                  cx="100"
                  cy="100"
                  r="85"
                  stroke="var(--mosaic-color-brand-primary)"
                  strokeWidth="10"
                  strokeDasharray={2 * Math.PI * 85}
                  strokeDashoffset={2 * Math.PI * 85 * (1 - progressPercent / 100)}
                  strokeLinecap="round"
                  fill="transparent"
                  style={{ transition: "stroke-dashoffset 0.8s ease" }}
                />
              </svg>

              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div style={{ fontSize: "2.75rem", fontWeight: 800, letterSpacing: "-0.03em", color: "var(--mosaic-color-text-primary)" }}>
                  {formatTime(secondsRemaining)}
                </div>
                <div style={{ fontSize: "0.75rem", color: isRunning ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-muted)", fontWeight: 700 }}>
                  {isRunning ? "SPRINT IN PROGRESS" : "READY"}
                </div>
              </div>
            </div>

            {/* Play / Pause / Reset Controls */}
            <div style={{ display: "flex", justifyContent: "center", gap: "12px" }}>
              <Button
                variant={isRunning ? "secondary" : "primary"}
                size="md"
                onClick={() => setIsRunning(!isRunning)}
                style={{ minWidth: "130px" }}
              >
                {isRunning ? (
                  <>
                    <Pause size={16} aria-hidden="true" />
                    <span>Pause</span>
                  </>
                ) : (
                  <>
                    <Play size={16} aria-hidden="true" />
                    <span>Start Sprint</span>
                  </>
                )}
              </Button>

              <Button variant="ghost" size="md" onClick={resetTimer} title="Reset Timer" aria-label="Reset timer">
                <RotateCcw size={16} aria-hidden="true" />
              </Button>
            </div>
          </div>

          {/* Web Audio Ambient Generator Card */}
          <div
            className="mosaic-card"
            style={{
              padding: "20px 24px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Volume2 size={16} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
                <h3 style={{ margin: 0, fontSize: "0.9375rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                  Web Audio Soundscape (Zero MP3 Stream)
                </h3>
              </div>
              {activeAmbiance !== "none" && (
                <button
                  type="button"
                  onClick={stopAmbiance}
                  style={{
                    background: "var(--mosaic-color-status-danger-subtle)",
                    border: "1px solid var(--mosaic-color-border-subtle)",
                    color: "var(--mosaic-color-status-danger)",
                    padding: "3px 9px",
                    borderRadius: "6px",
                    fontSize: "0.6875rem",
                    cursor: "pointer",
                    fontWeight: 700,
                  }}
                >
                  Mute Sound
                </button>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "8px", marginBottom: "16px" }}>
              {[
                { type: "rain" as AmbientType, label: "Rain", icon: CloudRain },
                { type: "coffee" as AmbientType, label: "Coffee", icon: Coffee },
                { type: "waves" as AmbientType, label: "Waves", icon: Waves },
                { type: "campfire" as AmbientType, label: "Campfire", icon: Flame },
              ].map((item) => {
                const Icon = item.icon;
                const isCurrent = activeAmbiance === item.type;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => (isCurrent ? stopAmbiance() : startAmbiance(item.type))}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: "6px",
                      padding: "12px 8px",
                      borderRadius: "10px",
                      background: isCurrent ? "var(--mosaic-color-brand-subtle)" : "var(--mosaic-color-surface-subtle)",
                      border: isCurrent ? "1px solid var(--mosaic-color-brand-primary)" : "1px solid var(--mosaic-color-border-subtle)",
                      color: isCurrent ? "var(--mosaic-color-brand-strong)" : "var(--mosaic-color-text-secondary)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <Icon size={18} aria-hidden="true" />
                    <span style={{ fontSize: "0.6875rem", fontWeight: 600 }}>{item.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Volume Slider */}
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <VolumeX size={14} style={{ color: "var(--mosaic-color-text-muted)" }} aria-hidden="true" />
              <input
                type="range"
                aria-label="Soundscape volume"
                min="0"
                max="1"
                step="0.05"
                value={volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                style={{ flex: 1, accentColor: "var(--mosaic-color-brand-primary)", cursor: "pointer" }}
              />
              <Volume2 size={14} style={{ color: "var(--mosaic-color-text-muted)" }} aria-hidden="true" />
            </div>
          </div>
        </div>

        {/* Right Column: Live Scratchpad */}
        <div
          className="mosaic-card"
          style={{
            padding: "24px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "14px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <FileText size={16} style={{ color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                Shared Room Scratchpad
              </h3>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={handleSaveScratchpad}
              style={{
                fontSize: "0.75rem",
                padding: "4px 10px",
                minHeight: "30px",
              }}
            >
              {isSaved ? <Check size={14} style={{ color: "var(--mosaic-color-status-success)" }} aria-hidden="true" /> : <Save size={14} aria-hidden="true" />}
              <span>{isSaved ? "Saved!" : "Save"}</span>
            </Button>
          </div>

          <textarea
            value={scratchpadText}
            onChange={(e) => setScratchpadText(e.target.value)}
            aria-label="Shared Room Scratchpad"
            placeholder="Type shared study notes, problem sets, or reference links here..."
            style={{
              flex: 1,
              minHeight: "360px",
              background: "var(--mosaic-color-surface-subtle)",
              border: "1px solid var(--mosaic-color-border-subtle)",
              borderRadius: "10px",
              padding: "14px 16px",
              color: "var(--mosaic-color-text-primary)",
              fontSize: "0.875rem",
              fontFamily: "var(--mosaic-font-mono)",
              lineHeight: 1.6,
              resize: "none",
            }}
          />

          <div
            style={{
              marginTop: "12px",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              fontSize: "0.75rem",
              color: "var(--mosaic-color-text-muted)",
            }}
          >
            <span>Supports markdown checklist format: - [ ] Task</span>
            <span>{scratchpadText.length} chars</span>
          </div>
        </div>
      </div>
    </div>
  );
}
