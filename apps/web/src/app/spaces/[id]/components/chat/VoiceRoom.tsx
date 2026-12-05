"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  Mic,
  MicOff,
  Headphones,
  PhoneOff,
  PhoneCall,
  Volume2,
  VolumeX,
  Radio,
  Users,
  ShieldCheck,
  Sparkles,
  Signal,
} from "lucide-react";
import { ChannelResponse, MemberProfile } from "@mosaic/contracts";
import { Avatar } from "../../../../../components/Avatar";
import { Button } from "../../../../../components/Button";
import { useToast } from "../../../../../context/ToastContext";
import { useSpaceRealtime } from "../../../../../hooks/useSpaceRealtime";

interface VoiceRoomProps {
  spaceId: string;
  channel: ChannelResponse;
  currentUser?: { id: string; display_name: string; avatar_asset_id?: string | null };
  members: MemberProfile[];
  isHost?: boolean;
}

interface VoiceParticipant {
  user_id: string;
  display_name: string;
  avatar_asset_id?: string | null;
  role_tag?: string | null;
  role?: string;
  is_muted: boolean;
  is_deafened: boolean;
  is_speaking: boolean;
  joined_at: number;
}

export function VoiceRoom({
  spaceId,
  channel,
  currentUser,
  members,
  isHost = false,
}: VoiceRoomProps) {
  const { showToast } = useToast();
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isDeafened, setIsDeafened] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [participants, setParticipants] = useState<Map<string, VoiceParticipant>>(new Map());
  const [connectedSeconds, setConnectedSeconds] = useState<number>(0);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  const localStreamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animFrameRef = useRef<number | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const remoteAudiosRef = useRef<Map<string, HTMLAudioElement>>(new Map());
  const isConnectedRef = useRef(false);
  const isDeafenedRef = useRef(false);

  useEffect(() => {
    isConnectedRef.current = isConnected;
  }, [isConnected]);

  useEffect(() => {
    isDeafenedRef.current = isDeafened;
    remoteAudiosRef.current.forEach((audio) => {
      audio.muted = isDeafened;
    });
  }, [isDeafened]);

  const cleanupPeer = (peerUserId: string) => {
    const pc = peerConnectionsRef.current.get(peerUserId);
    if (pc) {
      pc.close();
      peerConnectionsRef.current.delete(peerUserId);
    }
    const audio = remoteAudiosRef.current.get(peerUserId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      remoteAudiosRef.current.delete(peerUserId);
    }
  };

  const cleanupAllPeers = () => {
    Array.from(peerConnectionsRef.current.keys()).forEach(cleanupPeer);
  };

  const createPeerConnection = (peerUserId: string, initiator: boolean): RTCPeerConnection => {
    cleanupPeer(peerUserId);

    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ],
    });
    peerConnectionsRef.current.set(peerUserId, pc);

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        send({
          type: "voice.signal",
          space_id: spaceId,
          channel_id: channel.id,
          target_user_id: peerUserId,
          signal: { type: "candidate", candidate: event.candidate },
        });
      }
    };

    pc.ontrack = (event) => {
      const [remoteStream] = event.streams;
      if (!remoteStream) return;
      let audio = remoteAudiosRef.current.get(peerUserId);
      if (!audio) {
        audio = new Audio();
        audio.autoplay = true;
        remoteAudiosRef.current.set(peerUserId, audio);
      }
      audio.srcObject = remoteStream;
      audio.muted = isDeafenedRef.current;
      audio.play().catch(() => {
        // Autoplay may be blocked until user gesture; ignore silently
      });
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed" || pc.connectionState === "closed") {
        cleanupPeer(peerUserId);
      }
    };

    if (initiator) {
      pc.createOffer()
        .then((offer) => pc.setLocalDescription(offer).then(() => offer))
        .then((offer) => {
          send({
            type: "voice.signal",
            space_id: spaceId,
            channel_id: channel.id,
            target_user_id: peerUserId,
            signal: { type: "offer", sdp: offer },
          });
        })
        .catch(() => {
          cleanupPeer(peerUserId);
        });
    }

    return pc;
  };

  // Realtime space connection for voice events
  const { sendWebSocketMessage: send } = useSpaceRealtime({
    spaceId,
    onRawMessageReceived: (msg: any) => {
      if (msg.channel_id && msg.channel_id !== channel.id) return;

      if (msg.type === "voice.user_joined") {
        const memberInfo = members.find((m) => m.user_id === msg.user_id);
        setParticipants((prev) => {
          const next = new Map(prev);
          next.set(msg.user_id, {
            user_id: msg.user_id,
            display_name: msg.display_name,
            avatar_asset_id: msg.avatar_asset_id,
            role_tag: memberInfo?.role_tag || null,
            role: memberInfo?.role || "member",
            is_muted: msg.is_muted ?? false,
            is_deafened: msg.is_deafened ?? false,
            is_speaking: false,
            joined_at: Date.now(),
          });
          return next;
        });

        if (isConnectedRef.current && currentUser && msg.user_id !== currentUser.id) {
          createPeerConnection(msg.user_id, true);
        }
      } else if (msg.type === "voice.user_left") {
        cleanupPeer(msg.user_id);
        setParticipants((prev) => {
          const next = new Map(prev);
          next.delete(msg.user_id);
          return next;
        });
      } else if (msg.type === "voice.state_changed") {
        setParticipants((prev) => {
          const next = new Map(prev);
          const existing = next.get(msg.user_id);
          if (existing) {
            next.set(msg.user_id, {
              ...existing,
              is_muted: msg.is_muted ?? existing.is_muted,
              is_deafened: msg.is_deafened ?? existing.is_deafened,
              is_speaking: msg.is_speaking ?? existing.is_speaking,
            });
          }
          return next;
        });
      } else if (msg.type === "voice.signal" && isConnectedRef.current && msg.sender_user_id && msg.signal) {
        const senderId: string = msg.sender_user_id;
        const signal = msg.signal;
        if (signal.type === "offer" && signal.sdp) {
          const pc = createPeerConnection(senderId, false);
          pc.setRemoteDescription(new RTCSessionDescription(signal.sdp))
            .then(() => pc.createAnswer())
            .then((answer) => pc.setLocalDescription(answer).then(() => answer))
            .then((answer) => {
              send({
                type: "voice.signal",
                space_id: spaceId,
                channel_id: channel.id,
                target_user_id: senderId,
                signal: { type: "answer", sdp: answer },
              });
            })
            .catch(() => {
              cleanupPeer(senderId);
            });
        } else if (signal.type === "answer" && signal.sdp) {
          const pc = peerConnectionsRef.current.get(senderId);
          if (pc) {
            pc.setRemoteDescription(new RTCSessionDescription(signal.sdp)).catch(() => {});
          }
        } else if (signal.type === "candidate" && signal.candidate) {
          const pc = peerConnectionsRef.current.get(senderId);
          if (pc) {
            pc.addIceCandidate(new RTCIceCandidate(signal.candidate)).catch(() => {});
          }
        }
      }
    },
  });

  // Timer for call duration
  useEffect(() => {
    if (isConnected) {
      setConnectedSeconds(0);
      timerRef.current = setInterval(() => {
        setConnectedSeconds((sec) => sec + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isConnected]);

  // Audio level analyser loop
  const startAudioAnalyser = (stream: MediaStream) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      audioContextRef.current = ctx;
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 64;
      analyserRef.current = analyser;

      const source = ctx.createMediaStreamSource(stream);
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      let speakingDebounce = false;

      const checkVolume = () => {
        if (!analyserRef.current || !stream.active) return;
        analyserRef.current.getByteFrequencyData(dataArray);

        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const avg = sum / bufferLength;
        const normalized = Math.min(100, Math.round((avg / 128) * 100));
        setAudioLevel(normalized);

        const currentlySpeaking = normalized > 18 && !isMuted;
        if (currentlySpeaking !== speakingDebounce) {
          speakingDebounce = currentlySpeaking;
          setIsSpeaking(currentlySpeaking);
          if (currentUser) {
            send({
              type: "voice.state",
              space_id: spaceId,
              channel_id: channel.id,
              is_muted: isMuted,
              is_deafened: isDeafened,
              is_speaking: currentlySpeaking,
            });
          }
        }

        animFrameRef.current = requestAnimationFrame(checkVolume);
      };

      animFrameRef.current = requestAnimationFrame(checkVolume);
    } catch (err) {
      console.warn("Audio analyser unavailable:", err);
    }
  };

  const stopAudioAnalyser = () => {
    if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
    if (audioContextRef.current) {
      try {
        audioContextRef.current.close();
      } catch {}
      audioContextRef.current = null;
    }
    setAudioLevel(0);
    setIsSpeaking(false);
  };

  // Join Voice Channel
  const handleJoinVoice = async () => {
    if (!currentUser) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      localStreamRef.current = stream;
      setIsConnected(true);
      setIsMuted(false);
      setIsDeafened(false);

      startAudioAnalyser(stream);

      // Add self to local participants map
      const myMember = members.find((m) => m.user_id === currentUser.id);
      setParticipants((prev) => {
        const next = new Map(prev);
        next.set(currentUser.id, {
          user_id: currentUser.id,
          display_name: currentUser.display_name,
          avatar_asset_id: currentUser.avatar_asset_id,
          role_tag: myMember?.role_tag || (isHost ? "Host" : null),
          role: myMember?.role || (isHost ? "host" : "member"),
          is_muted: false,
          is_deafened: false,
          is_speaking: false,
          joined_at: Date.now(),
        });
        return next;
      });

      // Broadcast join event over WebSocket
      send({
        type: "voice.join",
        space_id: spaceId,
        channel_id: channel.id,
        is_muted: false,
        is_deafened: false,
      });

      showToast(`Connected to #${channel.name}`, "success");
    } catch (err: any) {
      showToast(err?.message || "Could not access microphone", "error");
    }
  };

  // Leave Voice Channel
  const handleLeaveVoice = () => {
    stopAudioAnalyser();
    cleanupAllPeers();

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
    }

    if (currentUser) {
      send({
        type: "voice.leave",
        space_id: spaceId,
        channel_id: channel.id,
      });

      setParticipants((prev) => {
        const next = new Map(prev);
        next.delete(currentUser.id);
        return next;
      });
    }

    setIsConnected(false);
    showToast(`Disconnected from #${channel.name}`, "info");
  };

  // Toggle Mute
  const handleToggleMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !isMuted;
    localStreamRef.current.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);

    if (currentUser) {
      setParticipants((prev) => {
        const next = new Map(prev);
        const me = next.get(currentUser.id);
        if (me) next.set(currentUser.id, { ...me, is_muted: nextMuted, is_speaking: false });
        return next;
      });

      send({
        type: "voice.state",
        space_id: spaceId,
        channel_id: channel.id,
        is_muted: nextMuted,
        is_deafened: isDeafened,
        is_speaking: false,
      });
    }
  };

  // Toggle Deafen
  const handleToggleDeafen = () => {
    const nextDeafened = !isDeafened;
    setIsDeafened(nextDeafened);

    if (nextDeafened && !isMuted) {
      handleToggleMute();
    }

    if (currentUser) {
      setParticipants((prev) => {
        const next = new Map(prev);
        const me = next.get(currentUser.id);
        if (me) next.set(currentUser.id, { ...me, is_deafened: nextDeafened });
        return next;
      });

      send({
        type: "voice.state",
        space_id: spaceId,
        channel_id: channel.id,
        is_muted: isMuted,
        is_deafened: nextDeafened,
        is_speaking: false,
      });
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopAudioAnalyser();
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins < 10 ? "0" : ""}${mins}:${s < 10 ? "0" : ""}${s}`;
  };

  const participantList = Array.from(participants.values());

  return (
    <div
      className="voice-room-stage"
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        background: "var(--mosaic-color-surface-sunken)",
        position: "relative",
        overflow: "hidden",
      }}
    >
      {/* Top Voice Header */}
      <div
        style={{
          padding: "16px 20px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-base)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div
            style={{
              width: "36px",
              height: "36px",
              borderRadius: "10px",
              backgroundColor: isConnected ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-surface-subtle)",
              border: isConnected ? "1px solid var(--mosaic-color-status-success)" : "1px solid var(--mosaic-color-border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Radio size={18} style={{ color: isConnected ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-muted)" }} aria-hidden="true" />
          </div>

          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <h3 style={{ fontSize: "1rem", fontWeight: 700, margin: 0, color: "var(--mosaic-color-text-primary)" }}>
                #{channel.name}
              </h3>
              <span
                style={{
                  fontSize: "0.7rem",
                  padding: "2px 8px",
                  borderRadius: "var(--mosaic-radius-full)",
                  background: isConnected ? "var(--mosaic-color-status-success-subtle)" : "var(--mosaic-color-surface-subtle)",
                  color: isConnected ? "var(--mosaic-color-status-success)" : "var(--mosaic-color-text-secondary)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  fontWeight: 700,
                }}
              >
                {isConnected ? "LIVE" : "VOICE ROOM"}
              </span>
            </div>
            <p style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-secondary)", margin: "2px 0 0" }}>
              {isConnected
                ? `Connected • ${formatTimer(connectedSeconds)} • WebRTC low-latency audio mesh`
                : channel.topic || "Drop-in voice room for team coordination & casual audio"}
            </p>
          </div>
        </div>

        {/* Participant Count */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px", color: "var(--mosaic-color-text-secondary)", fontSize: "0.8rem", fontWeight: 600 }}>
          <Users size={15} aria-hidden="true" />
          <span>{participantList.length} in room</span>
        </div>
      </div>

      {/* Main Participant Grid / Stage */}
      <div
        style={{
          flex: 1,
          padding: "24px",
          overflowY: "auto",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
          gap: "16px",
          alignContent: "flex-start",
        }}
      >
        {participantList.length === 0 ? (
          <div
            style={{
              gridColumn: "1 / -1",
              textAlign: "center",
              padding: "56px 20px",
              color: "var(--mosaic-color-text-secondary)",
            }}
          >
            <Radio size={40} style={{ margin: "0 auto 12px", opacity: 0.4, color: "var(--mosaic-color-brand-primary)" }} aria-hidden="true" />
            <h4 style={{ fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)", margin: "0 0 6px" }}>
              The voice room is quiet
            </h4>
            <p style={{ fontSize: "0.8125rem", margin: "0 0 16px" }}>
              Click &quot;Join Voice Room&quot; below to start speaking with everyone in #{channel.name}.
            </p>
            {!isConnected && (
              <Button
                variant="primary"
                size="md"
                onClick={handleJoinVoice}
                style={{
                  backgroundColor: "var(--mosaic-color-action-success)",
                  borderColor: "var(--mosaic-color-action-success)",
                  color: "#ffffff",
                  fontWeight: 700,
                }}
              >
                <PhoneCall size={16} aria-hidden="true" />
                <span>Join Voice Room</span>
              </Button>
            )}
          </div>
        ) : (
          participantList.map((p) => {
            const isMe = currentUser?.id === p.user_id;

            return (
              <div
                key={p.user_id}
                className="mosaic-card"
                style={{
                  border: p.is_speaking
                    ? "2px solid var(--mosaic-color-status-success)"
                    : "1px solid var(--mosaic-color-border-card)",
                  boxShadow: p.is_speaking
                    ? "0 0 20px var(--mosaic-color-status-success-subtle)"
                    : "var(--mosaic-shadow-sm)",
                  padding: "20px 16px",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  position: "relative",
                  transition: "all 0.2s ease",
                }}
              >
                {/* Avatar with Glow Ring */}
                <div
                  style={{
                    position: "relative",
                    marginBottom: "12px",
                  }}
                >
                  <Avatar name={p.display_name} size="lg" />

                  {/* Status Indicator Badges */}
                  <div
                    style={{
                      position: "absolute",
                      bottom: "-4px",
                      right: "-4px",
                      display: "flex",
                      gap: "3px",
                    }}
                  >
                    {p.is_muted && (
                      <div
                        style={{
                          background: "var(--mosaic-color-action-danger)",
                          borderRadius: "50%",
                          padding: "3px",
                          display: "flex",
                        }}
                        title="Microphone muted"
                      >
                        <MicOff size={11} color="#ffffff" aria-hidden="true" />
                      </div>
                    )}
                    {p.is_deafened && (
                      <div
                        style={{
                          background: "var(--mosaic-color-action-danger)",
                          borderRadius: "50%",
                          padding: "3px",
                          display: "flex",
                        }}
                        title="Deafened"
                      >
                        <VolumeX size={11} color="#ffffff" aria-hidden="true" />
                      </div>
                    )}
                  </div>
                </div>

                {/* Name & Self Tag */}
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px" }}>
                  <span style={{ fontSize: "0.875rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                    {p.display_name}
                  </span>
                  {isMe && (
                    <span
                      style={{
                        fontSize: "0.65rem",
                        padding: "1px 5px",
                        borderRadius: "4px",
                        background: "var(--mosaic-color-status-info-subtle)",
                        color: "var(--mosaic-color-status-info)",
                        fontWeight: 700,
                      }}
                    >
                      YOU
                    </span>
                  )}
                </div>

                {/* Role / Tag */}
                {p.role_tag ? (
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 600,
                      background: "var(--mosaic-color-brand-subtle)",
                      color: "var(--mosaic-color-brand-strong)",
                      border: "1px solid var(--mosaic-color-border-subtle)",
                      padding: "1px 6px",
                      borderRadius: "6px",
                    }}
                  >
                    {p.role_tag}
                  </span>
                ) : p.role === "host" ? (
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 600,
                      background: "var(--mosaic-color-status-warning-subtle)",
                      color: "var(--mosaic-color-status-warning)",
                      padding: "1px 6px",
                      borderRadius: "6px",
                    }}
                  >
                    Host
                  </span>
                ) : null}

                {/* Speaking indicator dot */}
                {p.is_speaking && (
                  <div
                    style={{
                      marginTop: "10px",
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      color: "var(--mosaic-color-status-success)",
                      fontSize: "0.7rem",
                      fontWeight: 700,
                    }}
                  >
                    <Signal size={12} aria-hidden="true" />
                    <span>Speaking</span>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Bottom Voice Control Bar */}
      <div
        style={{
          padding: "14px 24px",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
          backgroundColor: "var(--mosaic-color-surface-base)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "12px",
        }}
      >
        {/* Left: Audio Spectrum Activity Meter */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {isConnected ? (
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: "3px", height: "18px" }}>
                {[0.2, 0.5, 0.9, 0.6, 0.3].map((multiplier, i) => {
                  const barHeight = Math.max(3, Math.min(18, Math.round((audioLevel * multiplier) / 5)));
                  return (
                    <div
                      key={i}
                      style={{
                        width: "3px",
                        height: `${barHeight}px`,
                        backgroundColor: isMuted
                          ? "var(--mosaic-color-text-muted)"
                          : isSpeaking
                            ? "var(--mosaic-color-status-success)"
                            : "var(--mosaic-color-border-strong)",
                        borderRadius: "2px",
                        transition: "height 0.08s ease",
                      }}
                    />
                  );
                })}
              </div>
              <span style={{ fontSize: "0.75rem", color: isMuted ? "var(--mosaic-color-status-danger)" : "var(--mosaic-color-text-secondary)" }}>
                {isMuted ? "Mic Muted" : isSpeaking ? "Transmitting Audio" : "Voice Ready"}
              </span>
            </div>
          ) : (
            <span style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
              Microphone standby • Not transmitting
            </span>
          )}
        </div>

        {/* Center: Controls Dock */}
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          {isConnected ? (
            <>
              {/* Mute Toggle */}
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={isMuted ? "Unmute Microphone" : "Mute Microphone"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "42px",
                  height: "42px",
                  borderRadius: "50%",
                  backgroundColor: isMuted ? "var(--mosaic-color-action-danger)" : "var(--mosaic-color-surface-subtle)",
                  color: isMuted ? "#ffffff" : "var(--mosaic-color-text-primary)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  cursor: "pointer",
                  transition: "background-color 0.15s ease",
                }}
                title={isMuted ? "Unmute Microphone" : "Mute Microphone"}
              >
                {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
              </button>

              {/* Deafen Toggle */}
              <button
                type="button"
                onClick={handleToggleDeafen}
                aria-label={isDeafened ? "Undeafen Audio" : "Deafen Audio"}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "42px",
                  height: "42px",
                  borderRadius: "50%",
                  backgroundColor: isDeafened ? "var(--mosaic-color-action-danger)" : "var(--mosaic-color-surface-subtle)",
                  color: isDeafened ? "#ffffff" : "var(--mosaic-color-text-primary)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  cursor: "pointer",
                  transition: "background-color 0.15s ease",
                }}
                title={isDeafened ? "Undeafen Audio" : "Deafen Audio"}
              >
                {isDeafened ? <VolumeX size={18} /> : <Headphones size={18} />}
              </button>

              {/* Disconnect Button */}
              <button
                type="button"
                onClick={handleLeaveVoice}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "0 16px",
                  height: "42px",
                  borderRadius: "21px",
                  backgroundColor: "var(--mosaic-color-action-danger)",
                  color: "#ffffff",
                  border: "none",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  cursor: "pointer",
                  transition: "background-color 0.15s ease",
                }}
                title="Disconnect from voice room"
              >
                <PhoneOff size={16} aria-hidden="true" />
                <span>Disconnect</span>
              </button>
            </>
          ) : (
            <Button
              variant="primary"
              size="md"
              onClick={handleJoinVoice}
              style={{
                backgroundColor: "var(--mosaic-color-status-success)",
                borderColor: "var(--mosaic-color-status-success)",
                color: "#ffffff",
                fontWeight: 700,
              }}
            >
              <PhoneCall size={16} aria-hidden="true" />
              <span>Join Voice Room</span>
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
