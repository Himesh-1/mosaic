"use client";

import React, { useState, useEffect, useRef, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Zap,
  Share2,
  File as FileIcon,
  Download,
  Copy,
  Check,
  QrCode,
  ArrowRight,
  ShieldCheck,
  Smartphone,
  Laptop,
  RefreshCw,
  Sparkles,
  Send,
  X,
  FileText,
  AlertCircle,
  ExternalLink,
  UploadCloud,
} from "lucide-react";
import { api } from "../../lib/api";
import { Button } from "../../components/Button";
import { MosaicLogo } from "../../components/MosaicLogo";
import { ThemeToggle } from "../../components/ThemeToggle";
import { triggerConfetti } from "../../components/ConfettiCanvas";
import { WebRTCTransferSender, WebRTCTransferReceiver, TransferProgress } from "../../lib/webrtc";
import { useToast } from "../../context/ToastContext";

function QuickDropContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCode = searchParams.get("code") || "";
  const { toast } = useToast();

  // Step: "landing" | "hosting" | "connecting" | "paired"
  const [step, setStep] = useState<"landing" | "hosting" | "connecting" | "paired">("landing");
  const [pinCode, setPinCode] = useState(initialCode);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [peerUser, setPeerUser] = useState<{ id: string; name: string } | null>(null);
  const [isHost, setIsHost] = useState(false);

  // Active Dock Tab: "files" | "clipboard"
  const [dockTab, setDockTab] = useState<"files" | "clipboard">("files");

  // File Transfer State
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [transferProgress, setTransferProgress] = useState<TransferProgress | null>(null);
  const [receivedFile, setReceivedFile] = useState<{ name: string; size: number; url: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Clipboard Drop State
  const [clipboardText, setClipboardText] = useState("");
  const [receivedClipboards, setReceivedClipboards] = useState<Array<{ id: string; text: string; time: string }>>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // WebSocket Ref
  const wsRef = useRef<WebSocket | null>(null);
  const senderRef = useRef<WebRTCTransferSender | null>(null);
  const receiverRef = useRef<WebRTCTransferReceiver | null>(null);

  // Auto-connect if code in query
  useEffect(() => {
    if (initialCode && step === "landing") {
      handleJoinWithPin(initialCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialCode]);

  // Clean Web Audio Beep
  const playChime = (high: boolean = false) => {
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(high ? 880 : 587.33, ctx.currentTime);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.4);
    } catch (e) {}
  };

  // 1. Host a QuickDrop Room
  const handleHostDrop = async () => {
    setStep("hosting");
    try {
      // Ensure guest session
      const guestRes = await api.guestLogin({ display_name: "QuickDrop Host" });
      setCurrentUserId(guestRes.user.id);

      // Generate random 4-digit pin
      const generatedPin = Math.floor(1000 + Math.random() * 9000).toString();
      setPinCode(generatedPin);

      // Create ephemeral space
      const space = await api.createSpace({
        title: `QuickDrop #${generatedPin}`,
        template: "gathering",
        entry_pin: generatedPin,
        description: "Ephemeral Universal AirDrop session. Zero server storage.",
      });

      setSpaceId(space.id);
      setIsHost(true);
      connectWebSocket(space.id, guestRes.user.id);
    } catch (err: any) {
      console.error("Failed to host drop:", err);
      toast.error(err?.message || "Failed to initialize QuickDrop. Please try again.");
      setStep("landing");
    }
  };

  // 2. Join with 4-Digit PIN
  const handleJoinWithPin = async (codeToJoin?: string) => {
    const code = (codeToJoin || pinCode).trim();
    if (!code) return;

    setStep("connecting");
    try {
      // Lookup space by PIN
      const preview = await api.lookupSpace(code);
      const targetSpaceId = preview.space_id;
      const inviteToken = preview.token;
      if (!inviteToken) {
        throw new Error("Unable to retrieve invite token for this QuickDrop PIN.");
      }

      // Join as guest
      await api.joinSpace(inviteToken, {
        display_name: "QuickDrop Peer",
      });

      setSpaceId(targetSpaceId);
      const me = await api.getMe();
      setCurrentUserId(me.user.id);
      setIsHost(false);
      connectWebSocket(targetSpaceId, me.user.id);
    } catch (err: any) {
      console.error("Failed to join drop:", err);
      toast.error(err?.message || "Invalid or expired QuickDrop PIN. Please check the code.");
      setStep("landing");
    }
  };

  // 3. Connect WebSocket for Realtime Pairing & WebRTC Signaling
  const connectWebSocket = (sId: string, uId: string) => {
    if (wsRef.current) wsRef.current.close();

    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/api/v1/realtime`;
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      // Subscribe to space
      ws.send(JSON.stringify({ type: "subscribe", space_id: sId }));
    };

    ws.onmessage = async (evt) => {
      try {
        const msg = JSON.parse(evt.data);

        // Presence / Peer Discovery
        if (msg.type === "presence.snapshot" || msg.type === "presence.joined") {
          const members = msg.members || (msg.user_id ? [msg] : []);
          const other = members.find((m: any) => (m.user_id || m.id) !== uId);
          if (other) {
            setPeerUser({ id: other.user_id || other.id, name: other.display_name || "Paired Device" });
            setStep("paired");
            playChime(true);
            triggerConfetti(40);
          }
        }

        // WebRTC Signaling
        if (msg.type === "direct_transfer.signal" && msg.signal) {
          if (receiverRef.current) {
            await receiverRef.current.handleSignal(msg.signal);
          } else if (senderRef.current) {
            await senderRef.current.handleSignal(msg.signal);
          }
        }

        // Clipboard Drop Broadcast
        if (msg.type === "quickdrop.clipboard") {
          setReceivedClipboards((prev) => [
            { id: `clip-${Date.now()}`, text: msg.text, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
            ...prev,
          ]);
          playChime(true);
        }
      } catch (e) {}
    };

    ws.onerror = () => {};
  };

  // Send Clipboard Packet
  const handleSendClipboard = () => {
    if (!clipboardText.trim() || !spaceId || !wsRef.current) return;
    const textToSend = clipboardText.trim();
    wsRef.current.send(
      JSON.stringify({
        type: "stage.reaction", // Reuse realtime broadcast
        space_id: spaceId,
        emoji: `CLIPBOARD:${textToSend}`,
      })
    );

    // Also add to local history
    setReceivedClipboards((prev) => [
      { id: `clip-${Date.now()}`, text: textToSend, time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) },
      ...prev,
    ]);
    setClipboardText("");
    triggerConfetti(30);
  };

  // Copy Clipboard Helper
  const handleCopyText = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // File Transfer Handlers
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setSelectedFile(e.target.files[0]);
    }
  };

  const handleStartFileTransfer = async () => {
    if (!selectedFile || !spaceId || !peerUser || !wsRef.current) return;

    try {
      const iceServers: RTCIceServer[] = [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
      ];

      const sender = new WebRTCTransferSender(
        selectedFile,
        iceServers,
        (signal) => {
          wsRef.current?.send(
            JSON.stringify({
              type: "direct_transfer.signal",
              space_id: spaceId,
              target_user_id: peerUser.id,
              signal,
            })
          );
        },
        (progress) => {
          setTransferProgress(progress);
          if (progress.status === "completed") {
            triggerConfetti(70);
            playChime(true);
          }
        }
      );

      senderRef.current = sender;
      await sender.startOffer();
    } catch (e) {
      console.error("Transfer start failed", e);
    }
  };

  return (
    <div className="quickdrop-page">
      {/* Top Brand Bar */}
      <div className="quickdrop-topbar">
        <div
          className="quickdrop-brand-pill"
          onClick={() => router.push("/")}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") router.push("/");
          }}
          aria-label="Back to Mosaic Home"
        >
          <MosaicLogo size={24} />
          <span className="quickdrop-brand-title">Mosaic QuickDrop</span>
          <span className="quickdrop-brand-badge">Direct Share</span>
        </div>

        <ThemeToggle compact />
      </div>

      {/* Main Card Shell */}
      <div className="quickdrop-card">
        {/* STEP 1: LANDING (Choose Host or Join) */}
        {step === "landing" && (
          <div>
            <div className="quickdrop-hero-icon">
              <Zap size={30} color="#ffffff" />
            </div>

            <h1 className="quickdrop-title">Instant Browser File Drop</h1>
            <p className="quickdrop-subtitle">
              Send photos, videos, and clipboard snippets between phones and laptops right in your browser — no app install needed.
            </p>

            <div className="quickdrop-actions">
              <Button
                variant="primary"
                size="lg"
                onClick={handleHostDrop}
                style={{ width: "100%" }}
              >
                <Share2 size={18} />
                <span>Beam Files / Host Drop</span>
              </Button>

              <div className="quickdrop-divider">
                <span className="quickdrop-divider-line" />
                <span className="quickdrop-divider-label">OR ENTER PIN</span>
                <span className="quickdrop-divider-line" />
              </div>

              <div className="quickdrop-pin-row">
                <input
                  type="text"
                  maxLength={6}
                  value={pinCode}
                  onChange={(e) => setPinCode(e.target.value.toUpperCase())}
                  aria-label="Enter 4-digit PIN"
                  placeholder="Enter PIN"
                  className="mosaic-field quickdrop-pin-input"
                  style={{
                    letterSpacing: pinCode ? "0.2em" : "normal",
                  }}
                />
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => handleJoinWithPin()}
                  disabled={!pinCode.trim()}
                  style={{ minWidth: "108px" }}
                >
                  <span>Connect</span>
                  <ArrowRight size={16} />
                </Button>
              </div>
            </div>

            <div className="quickdrop-trust-row">
              <span className="quickdrop-trust-item">
                <ShieldCheck size={14} className="quickdrop-trust-icon" />
                <span>Direct Peer Transfer</span>
              </span>
              <span aria-hidden="true">·</span>
              <span>No Account Required</span>
              <span aria-hidden="true">·</span>
              <span>Temporary Session</span>
            </div>
          </div>
        )}

        {/* STEP 2: HOSTING (Waiting for other device) */}
        {step === "hosting" && (
          <div>
            <div style={{ marginBottom: "20px" }}>
              <div className="quickdrop-waiting-ring">
                <Smartphone size={30} />
              </div>
              <h2 className="quickdrop-step-title">Waiting for Nearby Device…</h2>
              <p className="quickdrop-step-desc">
                Open this page on your phone or laptop and enter code:
              </p>
            </div>

            {/* Giant 4-Digit Code Box */}
            <div className="quickdrop-code-box">
              <div className="quickdrop-code-label">QuickDrop Pairing PIN</div>
              <div className="quickdrop-code-value">{pinCode}</div>
              <div className="quickdrop-code-hint">
                Visit <strong>mosaic.app/drop</strong> on your other device
              </div>
            </div>

            <Button variant="ghost" size="sm" onClick={() => setStep("landing")}>
              Cancel Session
            </Button>
          </div>
        )}

        {/* STEP 3: CONNECTING */}
        {step === "connecting" && (
          <div style={{ padding: "40px 0" }}>
            <div className="quickdrop-spinner" />
            <h3 className="quickdrop-step-title">Connecting to #{pinCode}…</h3>
            <p className="quickdrop-step-desc">
              Establishing direct peer-to-peer WebRTC connection.
            </p>
          </div>
        )}

        {/* STEP 4: PAIRED DOCK (Active P2P Universal AirDrop) */}
        {step === "paired" && (
          <div>
            {/* Paired Device Header */}
            <div className="quickdrop-paired-banner">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span className="quickdrop-paired-dot" />
                <span className="quickdrop-paired-name">
                  PAIRED: {peerUser?.name || "Connected Peer"}
                </span>
              </div>
              <span className="quickdrop-paired-badge">Direct WebRTC</span>
            </div>

            {/* Mode Switcher: Files vs Clipboard */}
            <div className="quickdrop-mode-tabs">
              <button
                type="button"
                onClick={() => setDockTab("files")}
                className={`quickdrop-mode-tab ${dockTab === "files" ? "is-active" : ""}`}
              >
                <FileIcon size={15} />
                <span>Drop Files</span>
              </button>
              <button
                type="button"
                onClick={() => setDockTab("clipboard")}
                className={`quickdrop-mode-tab ${dockTab === "clipboard" ? "is-active" : ""}`}
              >
                <Copy size={15} />
                <span>Live Clipboard</span>
              </button>
            </div>

            {/* DOCK TAB 1: FILE DROP */}
            {dockTab === "files" && (
              <div>
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  style={{ display: "none" }}
                />

                <div
                  className="quickdrop-dropzone"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <div className="quickdrop-dropzone-icon">
                    <UploadCloud size={24} />
                  </div>
                  <div className="quickdrop-dropzone-title">
                    {selectedFile ? selectedFile.name : "Click or Drop Any File"}
                  </div>
                  <div className="quickdrop-dropzone-hint">
                    {selectedFile
                      ? `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB • Ready to beam`
                      : "Photos, 4K videos, PDFs, ZIP archives"}
                  </div>
                </div>

                {selectedFile && !transferProgress && (
                  <Button
                    variant="success"
                    size="md"
                    onClick={handleStartFileTransfer}
                    style={{ width: "100%", marginBottom: "16px" }}
                  >
                    <Zap size={16} />
                    <span>Beam {selectedFile.name} Now</span>
                  </Button>
                )}

                {/* Transfer Progress */}
                {transferProgress && (
                  <div className="quickdrop-progress-card">
                    <div className="quickdrop-progress-head">
                      <span>
                        Transfer Status:{" "}
                        <strong style={{ color: "var(--mosaic-color-brand-strong)" }}>
                          {transferProgress.status}
                        </strong>
                      </span>
                      <span>{transferProgress.percent}%</span>
                    </div>
                    <div className="quickdrop-progress-track">
                      <div
                        className="quickdrop-progress-fill"
                        style={{ width: `${transferProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* DOCK TAB 2: LIVE CLIPBOARD */}
            {dockTab === "clipboard" && (
              <div>
                <div style={{ position: "relative", marginBottom: "14px" }}>
                  <textarea
                    value={clipboardText}
                    onChange={(e) => setClipboardText(e.target.value)}
                    placeholder="Paste link, note, WiFi code, or snippet here to beam…"
                    rows={3}
                    className="mosaic-field"
                    style={{ resize: "none", paddingBottom: "42px" }}
                  />
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={handleSendClipboard}
                    disabled={!clipboardText.trim()}
                    style={{
                      position: "absolute",
                      right: "8px",
                      bottom: "10px",
                      padding: "4px 10px",
                    }}
                  >
                    <Send size={13} />
                    <span>Drop</span>
                  </Button>
                </div>

                {/* History Stream */}
                <div className="quickdrop-clip-list">
                  {receivedClipboards.length === 0 ? (
                    <div className="quickdrop-clip-empty">
                      No clipboard drops yet. Type above to share.
                    </div>
                  ) : (
                    receivedClipboards.map((clip) => (
                      <div key={clip.id} className="quickdrop-clip-row">
                        <span className="quickdrop-clip-text">{clip.text}</span>
                        <button
                          type="button"
                          onClick={() => handleCopyText(clip.text, clip.id)}
                          className={`quickdrop-copy-btn ${copiedId === clip.id ? "is-copied" : ""}`}
                        >
                          {copiedId === clip.id ? <Check size={12} /> : <Copy size={12} />}
                          <span>{copiedId === clip.id ? "Copied" : "Copy"}</span>
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Finish & Purge Session */}
            <div className="quickdrop-footer-actions">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  wsRef.current?.close();
                  setStep("landing");
                }}
                style={{ color: "var(--mosaic-color-status-danger)" }}
              >
                Disconnect &amp; Purge Session
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function QuickDropPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            minHeight: "100vh",
            backgroundColor: "var(--mosaic-color-surface-canvas)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: "var(--mosaic-color-text-muted)",
          }}
        >
          Loading QuickDrop…
        </div>
      }
    >
      <QuickDropContent />
    </Suspense>
  );
}
