"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

export function GlobalCallManager() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [callStatus, setCallStatus] = useState<"idle" | "incoming" | "connected">("idle");
  const [callType, setCallType] = useState<"audio" | "video">("audio");
  const [callConvId, setCallConvId] = useState<string | null>(null);
  const [callPeerName, setCallPeerName] = useState<string>("");
  const [callMuted, setCallMuted] = useState(false);
  const [callCameraOff, setCallCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const callStatusRef = useRef(callStatus);
  const callConvIdRef = useRef(callConvId);
  const callTypeRef = useRef(callType);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    callStatusRef.current = callStatus;
  }, [callStatus]);

  useEffect(() => {
    callConvIdRef.current = callConvId;
  }, [callConvId]);

  useEffect(() => {
    callTypeRef.current = callType;
  }, [callType]);

  useEffect(() => {
    if (callStatus !== "connected") {
      setCallDuration(0);
      return;
    }
    const timer = setInterval(() => setCallDuration((d) => d + 1), 1000);
    return () => clearInterval(timer);
  }, [callStatus]);

  const sendCallWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const cleanupCall = useCallback(() => {
    if (pcRef.current) {
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
    if (remoteAudioRef.current) {
      remoteAudioRef.current.pause();
      remoteAudioRef.current.srcObject = null;
    }
    setCallStatus("idle");
    setCallConvId(null);
    setCallPeerName("");
    setCallMuted(false);
    setCallCameraOff(false);
    setCallDuration(0);
  }, []);

  const createCallPeerConnection = useCallback(
    (convId: string, type: "audio" | "video") => {
      if (pcRef.current) {
        pcRef.current.close();
      }
      const pc = new RTCPeerConnection({
        iceServers: [
          { urls: "stun:stun.l.google.com:19302" },
          { urls: "stun:stun1.l.google.com:19302" },
        ],
      });
      pcRef.current = pc;

      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((track) => {
          pc.addTrack(track, localStreamRef.current!);
        });
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendCallWs({
            type: "conversation.call.signal",
            conversation_id: convId,
            call_type: type,
            signal: { type: "candidate", candidate: event.candidate },
          });
        }
      };

      pc.ontrack = (event) => {
        const [stream] = event.streams;
        if (!stream) return;
        if (remoteVideoRef.current) {
          remoteVideoRef.current.srcObject = stream;
          remoteVideoRef.current.play().catch(() => {});
        }
        if (remoteAudioRef.current) {
          remoteAudioRef.current.srcObject = stream;
          remoteAudioRef.current.play().catch(() => {});
        }
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          setCallStatus("connected");
        } else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          cleanupCall();
        }
      };

      return pc;
    },
    [cleanupCall, sendCallWs]
  );

  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;

    const buildWsUrl = () => {
      const configured = process.env.NEXT_PUBLIC_WS_URL;
      let base = configured ? configured.replace(/\/+$/, "") : "";
      if (!base) {
        const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
        if (window.location.port === "3000") {
          base = `${protocol}//${window.location.hostname}:8000/api/v1/realtime`;
        } else {
          base = `${protocol}//${window.location.host}/api/v1/realtime`;
        }
      }
      const token = localStorage.getItem("mosaic_session_token");
      return token ? `${base}?token=${encodeURIComponent(token)}` : base;
    };

    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(buildWsUrl());
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.sender_user_id === user.id) return;

          if (payload.type === "conversation.call.invite") {
            if (window.location.pathname.startsWith("/messages")) return;
            if (callStatusRef.current !== "idle") {
              sendCallWs({
                type: "conversation.call.reject",
                conversation_id: payload.conversation_id,
              });
              return;
            }
            setCallType(payload.call_type === "video" ? "video" : "audio");
            setCallConvId(payload.conversation_id);
            setCallPeerName(payload.sender_name || "Someone");
            setCallStatus("incoming");
          } else if (payload.type === "conversation.call.end") {
            if (callConvIdRef.current === payload.conversation_id) {
              showToast("Call ended.", "info");
              cleanupCall();
            }
          } else if (payload.type === "conversation.call.signal") {
            if (callConvIdRef.current !== payload.conversation_id || !payload.signal) return;
            const sig = payload.signal;
            if (sig.type === "offer" && sig.sdp) {
              const pc = pcRef.current || createCallPeerConnection(payload.conversation_id, callTypeRef.current);
              pc.setRemoteDescription(new RTCSessionDescription(sig.sdp))
                .then(() => pc.createAnswer())
                .then((answer) => pc.setLocalDescription(answer).then(() => answer))
                .then((answer) => {
                  sendCallWs({
                    type: "conversation.call.signal",
                    conversation_id: payload.conversation_id,
                    call_type: callTypeRef.current,
                    signal: { type: "answer", sdp: answer },
                  });
                })
                .catch(() => cleanupCall());
            } else if (sig.type === "candidate" && sig.candidate && pcRef.current) {
              pcRef.current.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
            }
          }
        } catch {
          // ignore malformed messages
        }
      };
    } catch {
      // ignore ws errors
    }

    return () => {
      if (ws) {
        ws.close();
      }
      wsRef.current = null;
    };
  }, [user?.id, cleanupCall, createCallPeerConnection, sendCallWs, showToast]);

  const acceptCall = async () => {
    if (!callConvId) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: callType === "video",
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && callType === "video") {
        localVideoRef.current.srcObject = stream;
      }
      createCallPeerConnection(callConvId, callType);
      setCallStatus("connected");
      sendCallWs({
        type: "conversation.call.accept",
        conversation_id: callConvId,
        call_type: callType,
      });
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not access microphone/camera.", "error");
      sendCallWs({
        type: "conversation.call.reject",
        conversation_id: callConvId,
      });
      cleanupCall();
    }
  };

  const rejectCall = () => {
    if (callConvId) {
      sendCallWs({
        type: "conversation.call.reject",
        conversation_id: callConvId,
      });
    }
    cleanupCall();
  };

  const endCall = () => {
    if (callConvId) {
      sendCallWs({
        type: "conversation.call.end",
        conversation_id: callConvId,
      });
    }
    cleanupCall();
  };

  const toggleCallMute = () => {
    if (!localStreamRef.current) return;
    const nextMuted = !callMuted;
    localStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setCallMuted(nextMuted);
  };

  const toggleCallCamera = () => {
    if (!localStreamRef.current) return;
    const nextOff = !callCameraOff;
    localStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !nextOff;
    });
    setCallCameraOff(nextOff);
  };

  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: "none" }} />
      {callStatus !== "idle" && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 1300,
            background: "rgba(10, 12, 18, 0.92)",
            backdropFilter: "blur(12px)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            color: "#fff",
          }}
        >
          {callType === "video" && callStatus === "connected" ? (
            <div
              style={{
                position: "relative",
                width: "100%",
                maxWidth: "720px",
                aspectRatio: "16 / 9",
                borderRadius: "16px",
                overflow: "hidden",
                background: "#111827",
                marginBottom: "24px",
              }}
            >
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                style={{
                  position: "absolute",
                  right: "12px",
                  bottom: "12px",
                  width: "140px",
                  height: "100px",
                  borderRadius: "10px",
                  objectFit: "cover",
                  border: "2px solid rgba(255,255,255,0.3)",
                  background: "#1f2937",
                }}
              />
            </div>
          ) : (
            <div style={{ textAlign: "center", marginBottom: "28px" }}>
              <div
                style={{
                  width: "84px",
                  height: "84px",
                  borderRadius: "50%",
                  background: "var(--mosaic-color-brand-primary, #6366f1)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "2rem",
                  fontWeight: 700,
                  margin: "0 auto 14px",
                }}
              >
                {callPeerName.charAt(0).toUpperCase() || "?"}
              </div>
              <h2 style={{ margin: "0 0 6px", fontSize: "1.35rem" }}>{callPeerName}</h2>
              <p style={{ margin: 0, color: "rgba(255,255,255,0.72)", fontSize: "0.95rem" }}>
                {callStatus === "incoming"
                  ? `Incoming ${callType} call...`
                  : `${Math.floor(callDuration / 60)}:${String(callDuration % 60).padStart(2, "0")}`}
              </p>
            </div>
          )}

          <div style={{ display: "flex", gap: "16px", alignItems: "center" }}>
            {callStatus === "incoming" ? (
              <>
                <button
                  type="button"
                  onClick={() => void acceptCall()}
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    border: "none",
                    background: "#16a34a",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  aria-label="Accept call"
                >
                  {callType === "video" ? <Video size={24} /> : <Phone size={24} />}
                </button>
                <button
                  type="button"
                  onClick={rejectCall}
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    border: "none",
                    background: "#dc2626",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  aria-label="Decline call"
                >
                  <PhoneOff size={24} />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={toggleCallMute}
                  style={{
                    width: "50px",
                    height: "50px",
                    borderRadius: "50%",
                    border: "1px solid rgba(255,255,255,0.2)",
                    background: callMuted ? "#ef4444" : "rgba(255,255,255,0.14)",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  aria-label={callMuted ? "Unmute microphone" : "Mute microphone"}
                >
                  {callMuted ? <MicOff size={22} /> : <Mic size={22} />}
                </button>
                {callType === "video" && (
                  <button
                    type="button"
                    onClick={toggleCallCamera}
                    style={{
                      width: "50px",
                      height: "50px",
                      borderRadius: "50%",
                      border: "1px solid rgba(255,255,255,0.2)",
                      background: callCameraOff ? "#ef4444" : "rgba(255,255,255,0.14)",
                      color: "#fff",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                    }}
                    aria-label={callCameraOff ? "Turn camera on" : "Turn camera off"}
                  >
                    {callCameraOff ? <VideoOff size={22} /> : <Video size={22} />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={endCall}
                  style={{
                    width: "56px",
                    height: "56px",
                    borderRadius: "50%",
                    border: "none",
                    background: "#dc2626",
                    color: "#fff",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  aria-label="End call"
                >
                  <PhoneOff size={24} />
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
