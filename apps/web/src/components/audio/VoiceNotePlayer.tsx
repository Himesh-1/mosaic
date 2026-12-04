"use client";

import React, { useState, useRef, useEffect } from "react";
import { Play, Pause, Volume2, RotateCcw } from "lucide-react";

interface VoiceNotePlayerProps {
  src: string;
  durationLabel?: string;
  isAuthor?: boolean;
}

export function VoiceNotePlayer({
  src,
  durationLabel = "0:15",
  isAuthor = false,
}: VoiceNotePlayerProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleTimeUpdate = () => {
      setCurrentTime(audio.currentTime);
    };

    const handleLoadedMetadata = () => {
      if (audio.duration && !isNaN(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    const handleEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };

    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("loadedmetadata", handleLoadedMetadata);
    audio.addEventListener("ended", handleEnded);

    return () => {
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("loadedmetadata", handleLoadedMetadata);
      audio.removeEventListener("ended", handleEnded);
    };
  }, []);

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      audio.playbackRate = playbackRate;
      audio.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const audio = audioRef.current;
    if (!audio) return;
    const seekTime = Number(e.target.value);
    audio.currentTime = seekTime;
    setCurrentTime(seekTime);
  };

  const toggleSpeed = () => {
    const audio = audioRef.current;
    const nextRate: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(nextRate);
    if (audio) {
      audio.playbackRate = nextRate;
    }
  };

  const formatSeconds = (sec: number) => {
    if (isNaN(sec) || sec <= 0) return durationLabel;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s < 10 ? "0" : ""}${s}`;
  };

  const progressPct = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: "10px",
        padding: "8px 12px",
        borderRadius: "14px",
        backgroundColor: isAuthor
          ? "rgba(255, 255, 255, 0.18)"
          : "var(--mosaic-color-surface-container, #ede6d8)",
        color: isAuthor ? "#ffffff" : "var(--mosaic-color-text-primary, #1c1917)",
        maxWidth: "280px",
        width: "100%",
        marginTop: "4px",
      }}
    >
      <audio ref={audioRef} src={src} preload="metadata" />

      {/* Play/Pause Button */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={isPlaying ? "Pause voice note" : "Play voice note"}
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "50%",
          backgroundColor: isAuthor
            ? "#ffffff"
            : "var(--mosaic-color-brand-primary, #4f46e5)",
          color: isAuthor ? "#4f46e5" : "#ffffff",
          border: "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          cursor: "pointer",
          flexShrink: 0,
          boxShadow: "0 2px 6px rgba(0,0,0,0.15)",
        }}
      >
        {isPlaying ? <Pause size={16} /> : <Play size={16} style={{ marginLeft: "2px" }} />}
      </button>

      {/* Waveform / Scrub bar */}
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "2px" }}>
        {/* Animated Waveform Bars */}
        <div style={{ display: "flex", alignItems: "center", gap: "2px", height: "18px" }}>
          {[40, 75, 55, 90, 60, 100, 45, 80, 65, 95, 50, 70, 85, 40].map((h, i) => {
            const barPct = (i / 14) * 100;
            const isFilled = progressPct >= barPct;
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: `${h}%`,
                  borderRadius: "2px",
                  backgroundColor: isFilled
                    ? isAuthor
                      ? "#ffffff"
                      : "var(--mosaic-color-brand-primary, #4f46e5)"
                    : isAuthor
                    ? "rgba(255, 255, 255, 0.4)"
                    : "rgba(0, 0, 0, 0.2)",
                  transition: "height 0.1s ease",
                  transform: isPlaying ? `scaleY(${0.8 + Math.random() * 0.4})` : "scaleY(1)",
                }}
              />
            );
          })}
        </div>

        {/* Timeline Text */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: "0.6875rem",
            color: isAuthor ? "rgba(255, 255, 255, 0.8)" : "var(--mosaic-color-text-muted, #78716c)",
          }}
        >
          <span>{formatSeconds(currentTime)}</span>
          <span>{duration > 0 ? formatSeconds(duration) : durationLabel}</span>
        </div>
      </div>

      {/* Speed Rate Toggle */}
      <button
        type="button"
        onClick={toggleSpeed}
        title="Toggle playback speed"
        style={{
          padding: "3px 6px",
          borderRadius: "6px",
          backgroundColor: isAuthor ? "rgba(255, 255, 255, 0.2)" : "rgba(0, 0, 0, 0.08)",
          color: "inherit",
          fontSize: "0.6875rem",
          fontWeight: 700,
          border: "none",
          cursor: "pointer",
          flexShrink: 0,
        }}
      >
        {playbackRate}x
      </button>
    </div>
  );
}
