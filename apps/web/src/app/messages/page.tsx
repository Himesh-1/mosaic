"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Archive,
  ArrowLeft,
  ArrowUpRight,
  Bell,
  BellOff,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  CircleDashed,
  Eye,
  EyeOff,
  ExternalLink,
  FileText,
  Flame,
  Image as ImageIcon,
  Info,
  Layers,
  Link2,
  MessageSquare,
  Mic,
  MicOff,
  MoreVertical,
  PanelRightClose,
  Phone,
  PhoneOff,
  Pin,
  Plus,
  Search,
  Sparkles,
  Star,
  Upload,
  Users,
  Video,
  VideoOff,
  X,
} from "lucide-react";
import {
  ConversationMessageResponse,
  ConversationResponse,
  DiscoveredPerson,
  OpenSnapResponse,
  SpaceSummary,
  StatusNoteResponse,
  StoryGroupResponse,
} from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Header } from "../../components/Header";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
import { CameraCaptureModal, CaptureOptions } from "../../components/instagram/CameraCaptureModal";
import { StoryViewerModal, StoryItem } from "../../components/instagram/StoryViewerModal";
import { ChatBubble, DateSeparatorPill } from "../../components/chat/ChatBubble";
import { ChatComposer } from "../../components/chat/ChatComposer";
import { ChatSearchBar } from "../../components/chat/ChatSearchBar";
import { ScrollToBottomButton } from "../../components/chat/ScrollToBottomButton";
import { ChatSelectionBar, PinnedMessageBar } from "../../components/chat/ChatOverlays";
import { ForwardMessageModal } from "../../components/chat/ForwardMessageModal";
import { MessageInfoModal } from "../../components/chat/MessageInfoModal";
import { useChatMessageActions } from "../../components/chat/useChatMessageActions";
import {
  ChatMessageItem,
  ChatQuotedMessage,
  formatDatePill,
  isSameDay,
  shouldGroupWithPrevious,
} from "../../components/chat/types";
import type { VoiceRecordingResult } from "../../hooks/useVoiceRecorder";

type NavSection = "chats" | "calls" | "status" | "spaces" | "starred";
type InboxFilter = "all" | "unread" | "direct" | "groups" | "archived";
type InfoDrawerTab = "media" | "links" | "members";

interface ConvPrefs {
  pinnedIds: string[];
  mutedIds: string[];
  archivedIds: string[];
}

interface StarredIndexEntry {
  id: string;
  conversationId: string;
  convTitle: string;
  senderName: string;
  body: string;
  createdAt: string;
}

const DEFAULT_PREFS: ConvPrefs = {
  pinnedIds: [],
  mutedIds: [],
  archivedIds: [],
};

function isAudioUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    lower.startsWith("data:audio") ||
    lower.endsWith(".webm") ||
    lower.endsWith(".ogg") ||
    lower.endsWith(".mp3") ||
    lower.endsWith(".wav") ||
    lower.endsWith(".m4a")
  );
}

function extractUrls(text: string): string[] {
  if (!text) return [];
  const matches = text.match(/https?:\/\/[^\s)]+/gi);
  return matches ? Array.from(new Set(matches)) : [];
}

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read file."));
    reader.onload = () => {
      const rawUrl = reader.result as string;
      const img = new window.Image();
      img.onload = () => {
        const maxSide = 1200;
        const ratio = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * ratio));
        canvas.height = Math.max(1, Math.round(img.height * ratio));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        } else {
          resolve(rawUrl);
        }
      };
      img.onerror = () => resolve(rawUrl);
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

function MessagesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const { showToast, toast } = useToast();

  const queryConvId = searchParams.get("conversation");
  const queryUser = searchParams.get("user");

  // WhatsApp Navigation & Inbox Filter State
  const [navSection, setNavSection] = useState<NavSection>("chats");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");
  const [openMenuConvId, setOpenMenuConvId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<ConvPrefs>(DEFAULT_PREFS);
  const [starredIndex, setStarredIndex] = useState<StarredIndexEntry[]>([]);

  // Right-side Chat Info Drawer
  const [isInfoDrawerOpen, setIsInfoDrawerOpen] = useState(false);
  const [infoDrawerTab, setInfoDrawerTab] = useState<InfoDrawerTab>("media");

  // Core Conversations & Messages State
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(queryConvId);
  const [messages, setMessages] = useState<ConversationMessageResponse[]>([]);
  const [loadingConvs, setLoadingConvs] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [messageText, setMessageText] = useState("");
  const [sending, setSending] = useState(false);
  const [attachments, setAttachments] = useState<string[]>([]);
  const [showAttachInput, setShowAttachInput] = useState(false);
  const [attachUrl, setAttachUrl] = useState("");
  const [isDragOver, setIsDragOver] = useState(false);
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatQuotedMessage | null>(null);
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [firstUnreadMsgId, setFirstUnreadMsgId] = useState<string | null>(null);
  const [localReactions, setLocalReactions] = useState<Record<string, Record<string, string[]>>>({});

  // Live Typing Indicator map: convId -> { userId -> displayName }
  const [typingByConv, setTypingByConv] = useState<Record<string, Record<string, string>>>({});
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingExpireTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const isCurrentlyTypingRef = useRef<string | null>(null);

  // Space Chats tab & Suggested contacts when inbox empty
  const [mySpaces, setMySpaces] = useState<SpaceSummary[]>([]);
  const [loadingSpaces, setLoadingSpaces] = useState(false);
  const [starterPeople, setStarterPeople] = useState<DiscoveredPerson[]>([]);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);
  const attachFileRef = useRef<HTMLInputElement>(null);

  // WhatsApp-style Voice & Video Call state
  const [callStatus, setCallStatus] = useState<"idle" | "outgoing" | "incoming" | "connected">("idle");
  const [callType, setCallType] = useState<"audio" | "video">("audio");
  const [callConvId, setCallConvId] = useState<string | null>(null);
  const [callPeerName, setCallPeerName] = useState<string>("");
  const [callMuted, setCallMuted] = useState(false);
  const [callCameraOff, setCallCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);

  const callStatusRef = useRef(callStatus);
  const callConvIdRef = useRef(callConvId);
  const callTypeRef = useRef(callType);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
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
    remoteStreamRef.current = null;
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
        remoteStreamRef.current = stream;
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

  const startCall = async (type: "audio" | "video", targetConv?: ConversationResponse) => {
    const conv = targetConv ?? activeConv;
    const convId = conv?.id ?? activeConvId;
    if (!convId || !conv) return;
    if (callStatus !== "idle") return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: type === "video",
      });
      localStreamRef.current = stream;
      if (localVideoRef.current && type === "video") {
        localVideoRef.current.srcObject = stream;
      }
      const peerName =
        conv.title ||
        conv.participants.find((p) => p.id !== currentUser?.id)?.display_name ||
        "Chat";
      setCallType(type);
      setCallConvId(convId);
      setCallPeerName(peerName);
      setCallStatus("outgoing");
      sendCallWs({
        type: "conversation.call.invite",
        conversation_id: convId,
        call_type: type,
      });
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not access microphone/camera.");
      cleanupCall();
    }
  };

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
      toast.error(err instanceof Error ? err.message : "Could not access microphone/camera.");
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

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  // Load persisted conversation preferences (pin, mute, archive) and starred index
  useEffect(() => {
    if (!currentUser?.id || typeof window === "undefined") return;
    try {
      const rawPrefs = window.localStorage.getItem(`mosaic_msg_prefs_${currentUser.id}`);
      if (rawPrefs) {
        const parsed = JSON.parse(rawPrefs);
        setPrefs({
          pinnedIds: Array.isArray(parsed.pinnedIds) ? parsed.pinnedIds : [],
          mutedIds: Array.isArray(parsed.mutedIds) ? parsed.mutedIds : [],
          archivedIds: Array.isArray(parsed.archivedIds) ? parsed.archivedIds : [],
        });
      }
      const rawStarred = window.localStorage.getItem(`mosaic_msg_starred_index_${currentUser.id}`);
      if (rawStarred) {
        const parsed = JSON.parse(rawStarred);
        if (Array.isArray(parsed)) setStarredIndex(parsed);
      }
    } catch {
      // ignore malformed storage
    }
  }, [currentUser?.id]);

  const persistPrefs = useCallback(
    (next: ConvPrefs) => {
      setPrefs(next);
      if (!currentUser?.id || typeof window === "undefined") return;
      try {
        window.localStorage.setItem(`mosaic_msg_prefs_${currentUser.id}`, JSON.stringify(next));
      } catch {
        // ignore
      }
    },
    [currentUser?.id]
  );

  const togglePref = useCallback(
    (key: keyof ConvPrefs, convId: string, labelAdded: string, labelRemoved: string) => {
      const exists = prefs[key].includes(convId);
      const nextList = exists
        ? prefs[key].filter((id) => id !== convId)
        : key === "pinnedIds" && prefs.pinnedIds.length >= 3
        ? null
        : [...prefs[key], convId];
      if (!nextList) {
        showToast("You can pin up to 3 chats.", "info");
        return;
      }
      persistPrefs({ ...prefs, [key]: nextList });
      showToast(exists ? labelRemoved : labelAdded, "info");
      setOpenMenuConvId(null);
    },
    [prefs, persistPrefs, showToast]
  );

  // Notes, Status Stories & DM Snaps
  const [statusNotes, setStatusNotes] = useState<StatusNoteResponse[]>([]);
  const [statusStories, setStatusStories] = useState<StoryGroupResponse[]>([]);
  const [isNoteModalOpen, setIsNoteModalOpen] = useState(false);
  const [noteTextInput, setNoteTextInput] = useState("");
  const [noteEmojiInput, setNoteEmojiInput] = useState("☕");
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isStatusCameraOpen, setIsStatusCameraOpen] = useState(false);
  const [isDmSnapOpen, setIsDmSnapOpen] = useState(false);
  const [activeStatusStories, setActiveStatusStories] = useState<StoryItem[] | null>(null);
  const [snapLightbox, setSnapLightbox] = useState<OpenSnapResponse | null>(null);
  const [openingSnapId, setOpeningSnapId] = useState<string | null>(null);

  // Close row dropdown menu on outside click
  useEffect(() => {
    if (!openMenuConvId) return;
    const close = () => setOpenMenuConvId(null);
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, [openMenuConvId]);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    setUnreadWhileScrolled(0);
  }, []);

  const handleStreamScroll = () => {
    const el = messagesScrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const scrolledUp = distanceFromBottom > 120;
    setIsScrolledUp(scrolledUp);
    if (!scrolledUp) setUnreadWhileScrolled(0);
  };

  // 1. Fetch Conversations
  const fetchConversations = useCallback(async () => {
    if (!currentUser) {
      setLoadingConvs(false);
      return;
    }
    try {
      const data = await api.getConversations();
      setConversations(data);
      return data;
    } catch (err) {
      console.error("Failed to load conversations:", err);
    } finally {
      setLoadingConvs(false);
    }
  }, [currentUser]);

  useEffect(() => {
    void fetchConversations();
  }, [fetchConversations]);

  // Fetch active Spaces for Space Chats tab
  useEffect(() => {
    if (!currentUser) return;
    setLoadingSpaces(true);
    api
      .getMySpaces()
      .then((list) => setMySpaces(list.filter((s) => s.status === "active")))
      .catch(() => {})
      .finally(() => setLoadingSpaces(false));
  }, [currentUser]);

  // Fetch 24h Status Notes & Contact Stories
  const fetchNotesAndStatuses = useCallback(async () => {
    if (!currentUser) return;
    try {
      const [notesRes, storiesRes] = await Promise.all([
        api.listStatusNotes().catch(() => []),
        api.listStories({ scope: "contacts" }).catch(() => []),
      ]);
      setStatusNotes(notesRes);
      setStatusStories(storiesRes);
    } catch {
      // ignore
    }
  }, [currentUser]);

  useEffect(() => {
    void fetchNotesAndStatuses();
  }, [fetchNotesAndStatuses]);

  // Load curated starter contacts when inbox is empty
  useEffect(() => {
    if (!currentUser || loadingConvs || conversations.length > 0) return;
    api
      .searchDiscover({ type: "people", limit: 8 })
      .then((res) => {
        const others = (res.people || []).filter((p) => p.id !== currentUser.id);
        const curated = others.filter((p) => Boolean(p.username));
        setStarterPeople((curated.length > 0 ? curated : others).slice(0, 6));
      })
      .catch(() => {});
  }, [currentUser, loadingConvs, conversations.length]);

  // 2. Handle ?user= query param (open or start 1:1 DM from profile)
  useEffect(() => {
    if (!queryUser || !currentUser) return;
    let active = true;
    api
      .createConversation({ type: "direct", participant_ids: [queryUser] })
      .then((conv) => {
        if (!active) return;
        setActiveConvId(conv.id);
        void fetchConversations();
      })
      .catch((err) => {
        console.error("Failed to start DM from user query:", err);
      });
    return () => {
      active = false;
    };
  }, [queryUser, currentUser, fetchConversations]);

  // 3. Sync active conversation with query param
  useEffect(() => {
    if (queryConvId && queryConvId !== activeConvIdRef.current) {
      setActiveConvId(queryConvId);
    }
  }, [queryConvId]);

  // 4. Fetch Messages when activeConvId changes & track first unread message for banner
  useEffect(() => {
    if (!activeConvId || !currentUser) {
      setMessages([]);
      setFirstUnreadMsgId(null);
      return;
    }
    let isMounted = true;
    setLoadingMessages(true);
    setErrorMsg(null);
    setFirstUnreadMsgId(null);
    setUnreadWhileScrolled(0);

    const convSnapshot = conversations.find((c) => c.id === activeConvId);
    const myParticipant = convSnapshot?.participants.find((p) => p.id === currentUser.id);
    const prevReadId = myParticipant?.last_read_message_id ?? null;

    api
      .getConversationMessages(activeConvId, { limit: 60 })
      .then((data) => {
        if (!isMounted) return;
        setMessages(data);

        // Identify first unread message from another user
        if (convSnapshot && convSnapshot.unread_count > 0) {
          if (prevReadId) {
            const readIdx = data.findIndex((m) => m.id === prevReadId);
            if (readIdx >= 0) {
              const firstUnread = data
                .slice(readIdx + 1)
                .find((m) => m.sender_id !== currentUser.id);
              if (firstUnread) setFirstUnreadMsgId(firstUnread.id);
            }
          } else {
            const firstFromOther = data.find((m) => m.sender_id !== currentUser.id);
            if (firstFromOther) setFirstUnreadMsgId(firstFromOther.id);
          }
        }

        const latestId = data.length > 0 ? data[data.length - 1].id : undefined;
        api.markConversationRead(activeConvId, latestId ? { last_read_message_id: latestId } : {}).catch(() => {});
        setConversations((prev) =>
          prev.map((c) => (c.id === activeConvId ? { ...c, unread_count: 0 } : c))
        );
      })
      .catch((err: unknown) => {
        if (isMounted) {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load messages.");
        }
      })
      .finally(() => {
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
    // Intentionally omit `conversations` so incoming read updates don't re-fetch messages
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeConvId, currentUser]);

  // Auto scroll on new messages only if user isn't scrolled up
  useEffect(() => {
    if (!isScrolledUp) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, isScrolledUp]);

  // 5. WebSocket realtime listener (messages, delete, read receipts, typing)
  useEffect(() => {
    if (!currentUser || typeof window === "undefined") return;

    const buildWsUrl = () => {
      let base = process.env.NEXT_PUBLIC_WS_URL?.replace(/\/+$/, "");
      if (!base && process.env.NEXT_PUBLIC_API_URL) {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL.trim().replace(/\/+$/, "");
        if (apiUrl.startsWith("http://") || apiUrl.startsWith("https://")) {
          const wsProtocol = apiUrl.startsWith("https:") ? "wss:" : "ws:";
          const cleanBase = apiUrl
            .replace(/^https?:\/\//, "")
            .replace(/\/api\/v1$/, "")
            .replace(/\/+$/, "");
          base = `${wsProtocol}//${cleanBase}/api/v1/realtime`;
        }
      }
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

    const wsUrl = buildWsUrl();
    let ws: WebSocket | null = null;

    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === "conversation.message") {
            const incomingMsg = payload.message as ConversationMessageResponse;
            const convId = payload.conversation_id as string;
            const isCurrentActive = convId === activeConvIdRef.current;

            // Clear sender's typing indicator when message lands
            setTypingByConv((prev) => {
              const convMap = prev[convId];
              if (!convMap || !convMap[incomingMsg.sender_id]) return prev;
              const nextConvMap = { ...convMap };
              delete nextConvMap[incomingMsg.sender_id];
              return { ...prev, [convId]: nextConvMap };
            });

            if (isCurrentActive) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === incomingMsg.id)) return prev;
                return [...prev, incomingMsg];
              });
              if (messagesScrollRef.current) {
                const el = messagesScrollRef.current;
                if (el.scrollHeight - el.scrollTop - el.clientHeight > 120) {
                  setUnreadWhileScrolled((c) => c + 1);
                }
              }
              api
                .markConversationRead(convId, { last_read_message_id: incomingMsg.id })
                .catch(() => {});
            }

            setConversations((prev) => {
              const existing = prev.find((c) => c.id === convId);
              if (!existing) {
                void fetchConversations();
                return prev;
              }
              const updated = {
                ...existing,
                last_message: incomingMsg,
                last_message_at: incomingMsg.created_at,
                unread_count: isCurrentActive ? 0 : existing.unread_count + 1,
              };
              return [updated, ...prev.filter((c) => c.id !== convId)];
            });
          } else if (payload.type === "conversation.message_deleted") {
            const { conversation_id, message_id } = payload;
            if (conversation_id === activeConvIdRef.current) {
              setMessages((prev) => prev.filter((m) => m.id !== message_id));
            }
          } else if (payload.type === "conversation.read") {
            const { conversation_id, user_id, last_read_message_id } = payload;
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== conversation_id) return c;
                return {
                  ...c,
                  unread_count: user_id === currentUser.id ? 0 : c.unread_count,
                  participants: c.participants.map((p) =>
                    p.id === user_id && last_read_message_id
                      ? { ...p, last_read_message_id }
                      : p
                  ),
                };
              })
            );
          } else if (payload.type === "conversation.typing") {
            const { conversation_id, user_id, display_name, is_typing } = payload;
            if (!conversation_id || !user_id || user_id === currentUser.id) return;
            const timerKey = `${conversation_id}:${user_id}`;
            if (typingExpireTimersRef.current[timerKey]) {
              clearTimeout(typingExpireTimersRef.current[timerKey]);
            }
            if (is_typing) {
              setTypingByConv((prev) => ({
                ...prev,
                [conversation_id]: {
                  ...(prev[conversation_id] || {}),
                  [user_id]: display_name || "Someone",
                },
              }));
              typingExpireTimersRef.current[timerKey] = setTimeout(() => {
                setTypingByConv((prev) => {
                  const convMap = prev[conversation_id];
                  if (!convMap || !convMap[user_id]) return prev;
                  const nextConvMap = { ...convMap };
                  delete nextConvMap[user_id];
                  return { ...prev, [conversation_id]: nextConvMap };
                });
              }, 3500);
            } else {
              setTypingByConv((prev) => {
                const convMap = prev[conversation_id];
                if (!convMap || !convMap[user_id]) return prev;
                const nextConvMap = { ...convMap };
                delete nextConvMap[user_id];
                return { ...prev, [conversation_id]: nextConvMap };
              });
            }
          } else if (payload.type === "conversation.call.invite") {
            if (payload.sender_user_id === currentUser.id) return;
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
          } else if (payload.type === "conversation.call.accept") {
            if (payload.sender_user_id === currentUser.id) return;
            if (callStatusRef.current === "outgoing" && callConvIdRef.current === payload.conversation_id) {
              const pc = createCallPeerConnection(payload.conversation_id, callTypeRef.current);
              setCallStatus("connected");
              pc.createOffer()
                .then((offer) => pc.setLocalDescription(offer).then(() => offer))
                .then((offer) => {
                  sendCallWs({
                    type: "conversation.call.signal",
                    conversation_id: payload.conversation_id,
                    call_type: callTypeRef.current,
                    signal: { type: "offer", sdp: offer },
                  });
                })
                .catch(() => cleanupCall());
            }
          } else if (payload.type === "conversation.call.reject") {
            if (payload.sender_user_id === currentUser.id) return;
            if (callConvIdRef.current === payload.conversation_id) {
              toast.info(`${payload.sender_name || "User"} declined the call.`);
              cleanupCall();
            }
          } else if (payload.type === "conversation.call.end") {
            if (payload.sender_user_id === currentUser.id) return;
            if (callConvIdRef.current === payload.conversation_id) {
              toast.info("Call ended.");
              cleanupCall();
            }
          } else if (payload.type === "conversation.call.signal") {
            if (payload.sender_user_id === currentUser.id) return;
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
            } else if (sig.type === "answer" && sig.sdp && pcRef.current) {
              pcRef.current.setRemoteDescription(new RTCSessionDescription(sig.sdp)).catch(() => {});
            } else if (sig.type === "candidate" && sig.candidate && pcRef.current) {
              pcRef.current.addIceCandidate(new RTCIceCandidate(sig.candidate)).catch(() => {});
            }
          } else if (payload.type === "conversation.snap_opened") {
            const {
              conversation_id,
              message_id,
              snap_view_count,
              snap_viewed_at,
              snap_expired,
            } = payload;
            if (conversation_id === activeConvIdRef.current) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === message_id
                    ? {
                        ...m,
                        snap_view_count,
                        snap_viewed_at,
                        snap_expired,
                        media_asset_ids: snap_expired ? [] : m.media_asset_ids,
                      }
                    : m
                )
              );
            }
          }
        } catch {
          // ignore non-json frames
        }
      };
    } catch {
      // fallback polling handles updates
    }

    const interval = setInterval(() => {
      const curActive = activeConvIdRef.current;
      if (curActive) {
        api
          .getConversationMessages(curActive, { limit: 60 })
          .then((data) => setMessages(data))
          .catch(() => {});
      }
      void fetchConversations();
    }, 8000);

    const expireTimers = typingExpireTimersRef.current;
    return () => {
      clearInterval(interval);
      Object.values(expireTimers).forEach((t) => clearTimeout(t));
      if (ws) ws.close();
    };
  }, [currentUser, fetchConversations]);

  // Emit conversation typing status
  const emitTyping = useCallback((convId: string, typing: boolean) => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: typing ? "conversation.typing.start" : "conversation.typing.stop",
        conversation_id: convId,
      })
    );
  }, []);

  const handleComposerChange = (nextVal: string) => {
    setMessageText(nextVal);
    if (!activeConvId) return;
    if (nextVal.trim().length > 0) {
      if (isCurrentlyTypingRef.current !== activeConvId) {
        isCurrentlyTypingRef.current = activeConvId;
        emitTyping(activeConvId, true);
      }
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        if (isCurrentlyTypingRef.current === activeConvId) {
          isCurrentlyTypingRef.current = null;
          emitTyping(activeConvId, false);
        }
      }, 2200);
    } else if (isCurrentlyTypingRef.current === activeConvId) {
      isCurrentlyTypingRef.current = null;
      emitTyping(activeConvId, false);
    }
  };

  // Send text / attachments / voice note
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeConvId || (!messageText.trim() && attachments.length === 0)) return;

    if (isCurrentlyTypingRef.current === activeConvId) {
      isCurrentlyTypingRef.current = null;
      emitTyping(activeConvId, false);
    }

    const rawText = messageText.trim();
    const textToSend = replyingTo
      ? `↩ ${replyingTo.senderName}: "${replyingTo.body.slice(0, 80)}${replyingTo.body.length > 80 ? "…" : ""}"\n${rawText}`
      : rawText;
    const currentAttachments = [...attachments];
    const prevReply = replyingTo;
    setMessageText("");
    setAttachments([]);
    setReplyingTo(null);
    setShowAttachInput(false);

    const optimisticId = `optimistic-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const optimisticMsg: ConversationMessageResponse = {
      id: optimisticId,
      conversation_id: activeConvId,
      sender_id: currentUser?.id ?? "",
      sender: {
        id: currentUser?.id ?? "",
        display_name: currentUser?.display_name ?? "You",
        avatar_asset_id: currentUser?.avatar_asset_id ?? null,
      },
      body: textToSend,
      media_asset_ids: currentAttachments,
      created_at: nowIso,
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setConversations((prev) => {
      const existing = prev.find((c) => c.id === activeConvId);
      if (!existing) return prev;
      const updated = {
        ...existing,
        last_message: optimisticMsg,
        last_message_at: nowIso,
        unread_count: 0,
      };
      return [updated, ...prev.filter((c) => c.id !== activeConvId)];
    });

    try {
      const sentMsg = await api.sendConversationMessage(activeConvId, {
        body: textToSend,
        media_asset_ids: currentAttachments,
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === sentMsg.id)) {
          return prev.filter((m) => m.id !== optimisticId);
        }
        return prev.map((m) => (m.id === optimisticId ? sentMsg : m));
      });

      setConversations((prev) => {
        const existing = prev.find((c) => c.id === activeConvId);
        if (!existing) return prev;
        const updated = {
          ...existing,
          last_message: sentMsg,
          last_message_at: sentMsg.created_at,
          unread_count: 0,
        };
        return [updated, ...prev.filter((c) => c.id !== activeConvId)];
      });
    } catch (err: unknown) {
      setMessages((prev) => prev.filter((m) => m.id !== optimisticId));
      toast.error(err instanceof Error ? err.message : "Failed to send message.");
      setMessageText(rawText);
      setAttachments(currentAttachments);
      setReplyingTo(prevReply);
    }
  };

  const handleVoiceNoteRecorded = async (result: VoiceRecordingResult) => {
    if (!activeConvId) return;
    setSending(true);
    try {
      const m = Math.floor(result.durationSeconds / 60);
      const s = result.durationSeconds % 60;
      const durLabel = `${m}:${s.toString().padStart(2, "0")}`;
      const sentMsg = await api.sendConversationMessage(activeConvId, {
        body: `Voice message (${durLabel})`,
        media_asset_ids: [result.dataUrl],
      });
      setMessages((prev) => (prev.some((x) => x.id === sentMsg.id) ? prev : [...prev, sentMsg]));
      showToast("Voice note sent", "success");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not send voice note.");
    } finally {
      setSending(false);
    }
  };

  const handleAttachFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (files.length === 0) {
      showToast("Drop image files (PNG, JPEG, WebP) to attach.", "info");
      return;
    }
    try {
      const encoded = await Promise.all(files.slice(0, 4).map(compressImageToDataUrl));
      setAttachments((prev) => [...prev, ...encoded]);
      setShowAttachInput(false);
    } catch {
      toast.error("Failed to prepare image attachment.");
    }
  };

  const handleQuickStartChat = async (person: DiscoveredPerson) => {
    if (!currentUser) return;
    setStartingUserId(person.id);
    try {
      const conv = await api.createConversation({
        type: "direct",
        participant_ids: [person.id],
      });
      setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
      setActiveConvId(conv.id);
      setNavSection("chats");
      router.replace(`/messages?conversation=${conv.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not open chat with this user.");
    } finally {
      setStartingUserId(null);
    }
  };

  const dmActions = useChatMessageActions({
    scopeKey: `dm_${activeConvId || "none"}`,
    showToast,
    onDeleteMessage: async (messageId) => {
      if (!activeConvId) return;
      try {
        await api.deleteConversationMessage(activeConvId, messageId);
        setMessages((prev) => prev.filter((m) => m.id !== messageId));
        showToast("Message deleted", "info");
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to delete message", "error");
      }
    },
  });

  const activeConv = conversations.find((c) => c.id === activeConvId);

  const getConvDetails = useCallback(
    (conv: ConversationResponse) => {
      if (conv.type === "group") {
        return {
          title: conv.title || "Group Conversation",
          handle: `${conv.participants.length} participants`,
          avatar: null,
          isGroup: true,
          participant: undefined,
        };
      }
      const otherParticipant =
        conv.participants.find((p) => p.id !== currentUser?.id) || conv.participants[0];
      return {
        title: otherParticipant?.display_name || "Direct Message",
        handle: otherParticipant?.username ? `@${otherParticipant.username}` : "",
        avatar: otherParticipant?.avatar_asset_id,
        isGroup: false,
        participant: otherParticipant,
      };
    },
    [currentUser?.id]
  );

  // Sync Starred global index whenever user toggles star on a DM
  const handleToggleStarMessage = (item: ChatMessageItem) => {
    const currentlyStarred = dmActions.starredIds.has(item.id);
    dmActions.toggleStar(item);
    if (!currentUser?.id || !activeConv) return;
    const details = getConvDetails(activeConv);
    setStarredIndex((prev) => {
      const next = currentlyStarred
        ? prev.filter((e) => e.id !== item.id)
        : [
            {
              id: item.id,
              conversationId: activeConv.id,
              convTitle: details.title,
              senderName: item.senderName,
              body: item.body || "Attachment",
              createdAt: item.createdAt,
            },
            ...prev.filter((e) => e.id !== item.id),
          ].slice(0, 100);
      try {
        window.localStorage.setItem(
          `mosaic_msg_starred_index_${currentUser.id}`,
          JSON.stringify(next)
        );
      } catch {
        // ignore
      }
      return next;
    });
  };

  const dmMemberNamesById = useMemo(() => {
    const map: Record<string, string> = {};
    if (activeConv) {
      for (const p of activeConv.participants) {
        map[p.id] = p.display_name;
      }
    }
    if (currentUser) {
      map[currentUser.id] = currentUser.display_name;
    }
    return map;
  }, [activeConv, currentUser]);

  const jumpToDmMessage = (targetId: string) => {
    const el = document.getElementById(`dm-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(targetId);
      setTimeout(() => setHighlightedMsgId(null), 1800);
    }
  };

  // Compute highest read timestamp among other participants for blue double ticks
  const otherReadCutoffTime = useMemo(() => {
    if (!activeConv || !currentUser || messages.length === 0) return 0;
    const msgTimeById = new Map<string, number>();
    for (const m of messages) {
      msgTimeById.set(m.id, new Date(m.created_at).getTime());
    }
    let maxReadTs = 0;
    for (const p of activeConv.participants) {
      if (p.id === currentUser.id || !p.last_read_message_id) continue;
      const t = msgTimeById.get(p.last_read_message_id);
      if (t && t > maxReadTs) maxReadTs = t;
    }
    return maxReadTs;
  }, [activeConv, currentUser, messages]);

  const normalizedDmMessages: ChatMessageItem[] = useMemo(() => {
    return messages.map((msg) => {
      const isMe = msg.sender_id === currentUser?.id;
      const msgTs = new Date(msg.created_at).getTime();
      const isReadByOther = isMe && otherReadCutoffTime > 0 && msgTs <= otherReadCutoffTime;

      const mediaList = msg.media_asset_ids || [];
      const audioUrls = mediaList.filter(isAudioUrl);
      const imageUrls = mediaList.filter((u) => !isAudioUrl(u));
      const snapMode = msg.snap_mode && msg.snap_mode !== "none" ? msg.snap_mode : null;

      const snapCard = snapMode ? (
        <div className="wa-snap-bubble">
          {msg.snap_expired ? (
            <div className="wa-snap-pill is-opened">
              <EyeOff size={14} aria-hidden="true" />
              <span>
                {snapMode === "view_once" ? "Snap Opened" : "Snap Expired"}
              </span>
            </div>
          ) : isMe ? (
            <div className="wa-snap-pill is-sent">
              <Flame size={14} aria-hidden="true" />
              <span>
                {snapMode === "view_once"
                  ? "Sent View-Once Snap"
                  : `Sent Replay Snap (${msg.snap_view_count || 0}/2 views)`}
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={openingSnapId === msg.id || !activeConvId}
              onClick={async () => {
                if (!activeConvId) return;
                setOpeningSnapId(msg.id);
                try {
                  const res = await api.openConversationSnap(activeConvId, msg.id);
                  setSnapLightbox(res);
                  setMessages((prev) =>
                    prev.map((m) =>
                      m.id === msg.id
                        ? {
                            ...m,
                            snap_view_count: res.snap_view_count,
                            snap_viewed_at: res.snap_viewed_at,
                            snap_expired: res.snap_expired,
                            media_asset_ids: [],
                          }
                        : m
                    )
                  );
                } catch (err: any) {
                  toast.info(err?.message || "Snap is no longer available.");
                } finally {
                  setOpeningSnapId(null);
                }
              }}
              className="wa-snap-pill is-ready"
            >
              <Eye size={14} aria-hidden="true" />
              <span>
                {openingSnapId === msg.id
                  ? "Opening Snap…"
                  : snapMode === "allow_replay" && (msg.snap_view_count || 0) > 0
                    ? "Tap to Replay Snap (1 left)"
                    : "Tap to View Snap"}
              </span>
            </button>
          )}
        </div>
      ) : null;

      const extraContent =
        snapCard || msg.shared_post || msg.shared_event || mediaList.length > 0 ? (
          <div className="wa-shared-stack">
            {snapCard}
            {msg.shared_post && (
              <Link
                href={`/feed?post=${msg.shared_post.id}`}
                className={`wa-shared-card ${
                  isMe ? "wa-shared-card--own" : "wa-shared-card--other"
                }`}
              >
                <div className="wa-shared-card-eyebrow">
                  <span>
                    @{msg.shared_post.author_username ||
                      msg.shared_post.author_display_name ||
                      "user"}
                  </span>
                  <ExternalLink size={11} />
                </div>
                {msg.shared_post.title && (
                  <div className="wa-shared-card-title">{msg.shared_post.title}</div>
                )}
                {msg.shared_post.body && (
                  <div className="wa-shared-card-body">{msg.shared_post.body}</div>
                )}
                {msg.shared_post.media_asset_ids?.length > 0 && (
                  <div className="wa-shared-card-meta">
                    <ImageIcon size={12} />
                    <span>{msg.shared_post.media_asset_ids.length} photo(s)</span>
                  </div>
                )}
              </Link>
            )}

            {msg.shared_event && (
              <Link
                href={`/spaces/${msg.shared_event.slug || msg.shared_event.id}`}
                className={`wa-shared-card ${
                  isMe ? "wa-shared-card--own" : "wa-shared-card--other"
                }`}
              >
                <div className="wa-shared-card-eyebrow">
                  <Calendar size={12} /> Event Invitation
                </div>
                <div className="wa-shared-card-title">{msg.shared_event.title}</div>
              </Link>
            )}

            {!snapMode && imageUrls.length > 0 && (
              <div className="wa-media-stack">
                {imageUrls.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt="Shared media"
                    className="wa-media-img"
                  />
                ))}
              </div>
            )}

            {audioUrls.length > 0 && (
              <div className="wa-audio-stack">
                {audioUrls.map((url, idx) => (
                  <audio key={idx} controls src={url} className="wa-voice-audio" />
                ))}
              </div>
            )}
          </div>
        ) : undefined;

      const primaryUrl =
        mediaList[0] ||
        (msg.shared_event ? `/spaces/${msg.shared_event.slug || msg.shared_event.id}` : null) ||
        (msg.shared_post ? `/feed?post=${msg.shared_post.id}` : null);

      return {
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender.display_name,
        body: msg.body || "",
        createdAt: msg.created_at,
        reactions: localReactions[msg.id] || {},
        mediaAssetIds: mediaList,
        status: isMe ? (isReadByOther ? "read" : "delivered") : undefined,
        extraContent,
        primaryUrl,
        isStarred: dmActions.starredIds.has(msg.id),
        isPinned: dmActions.pinnedMessageId === msg.id,
      };
    });
  }, [
    messages,
    currentUser?.id,
    otherReadCutoffTime,
    localReactions,
    dmActions.starredIds,
    dmActions.pinnedMessageId,
    activeConvId,
    openingSnapId,
    toast,
  ]);

  const pinnedDmItem = normalizedDmMessages.find((m) => m.id === dmActions.pinnedMessageId);

  // Extract Media & Links for Right Chat Info Drawer
  const drawerMedia = useMemo(() => {
    const items: Array<{ id: string; url: string; kind: "image" | "audio"; createdAt: string }> = [];
    for (const m of messages) {
      for (const url of m.media_asset_ids || []) {
        items.push({
          id: `${m.id}-${items.length}`,
          url,
          kind: isAudioUrl(url) ? "audio" : "image",
          createdAt: m.created_at,
        });
      }
    }
    return items.reverse();
  }, [messages]);

  const drawerLinks = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      sublabel: string;
      href: string;
      external?: boolean;
    }> = [];
    for (const m of messages) {
      if (m.shared_event) {
        items.push({
          id: `ev-${m.id}`,
          label: m.shared_event.title,
          sublabel: "Shared Event Space",
          href: `/spaces/${m.shared_event.slug || m.shared_event.id}`,
        });
      }
      if (m.shared_post) {
        items.push({
          id: `post-${m.id}`,
          label: m.shared_post.title || m.shared_post.body || "Shared Post",
          sublabel: `@${m.shared_post.author_username || "creator"}`,
          href: `/feed?post=${m.shared_post.id}`,
        });
      }
      for (const u of extractUrls(m.body || "")) {
        items.push({
          id: `url-${m.id}-${u}`,
          label: u,
          sublabel: new Date(m.created_at).toLocaleDateString(),
          href: u,
          external: true,
        });
      }
    }
    return items.reverse();
  }, [messages]);

  // Filter & Sort conversations (Pin to top, filter Unread / Direct / Groups / Archived)
  const totalUnreadChats = useMemo(
    () =>
      conversations.filter(
        (c) => c.unread_count > 0 && !prefs.archivedIds.includes(c.id)
      ).length,
    [conversations, prefs.archivedIds]
  );

  const archivedCount = useMemo(
    () => conversations.filter((c) => prefs.archivedIds.includes(c.id)).length,
    [conversations, prefs.archivedIds]
  );

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return conversations
      .filter((c) => {
        const isArchived = prefs.archivedIds.includes(c.id);
        if (inboxFilter === "archived") {
          if (!isArchived) return false;
        } else {
          if (isArchived) return false;
          if (inboxFilter === "unread" && c.unread_count === 0) return false;
          if (inboxFilter === "direct" && c.type !== "direct") return false;
          if (inboxFilter === "groups" && c.type !== "group") return false;
        }

        if (!q) return true;
        const details = getConvDetails(c);
        return (
          details.title.toLowerCase().includes(q) ||
          details.handle.toLowerCase().includes(q) ||
          (c.last_message?.body && c.last_message.body.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        const aPin = prefs.pinnedIds.includes(a.id) ? 1 : 0;
        const bPin = prefs.pinnedIds.includes(b.id) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        const aTs = a.last_message_at ? new Date(a.last_message_at).getTime() : 0;
        const bTs = b.last_message_at ? new Date(b.last_message_at).getTime() : 0;
        return bTs - aTs;
      });
  }, [conversations, prefs.archivedIds, prefs.pinnedIds, inboxFilter, searchQuery, getConvDetails]);

  const activeTypingNames = useMemo(() => {
    if (!activeConvId) return [];
    return Object.values(typingByConv[activeConvId] || {});
  }, [activeConvId, typingByConv]);

  // Not authenticated
  if (!currentUser && !loadingConvs) {
    return (
      <div className="mosaic-shell" style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
        <Header />
        <main className="mosaic-page-main mosaic-page-main--narrow" style={{ textAlign: "center", paddingTop: "64px" }}>
          <div className="mosaic-empty-state">
            <div className="mosaic-empty-state-icon">
              <MessageSquare size={28} aria-hidden="true" />
            </div>
            <h1 style={{ fontSize: "1.625rem", fontWeight: 800, marginBottom: "10px", color: "var(--mosaic-color-text-primary)" }}>
              Direct Messages &amp; Groups
            </h1>
            <p style={{ color: "var(--mosaic-color-text-secondary)", marginBottom: "24px", lineHeight: 1.6, maxWidth: "420px", marginInline: "auto" }}>
              Sign in or create a profile to connect with friends, teammates, and event partners.
            </p>
            <Link href="/create?auth=1">
              <Button variant="primary" size="lg">Sign in / Register</Button>
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mosaic-shell msg-app-shell">
      <Header />

      <main className="msg-workspace">
        {/* 1. WHATSAPP-STYLE LEFT SLIM NAV RAIL */}
        <nav className="wa-nav-rail" aria-label="Messaging sections">
          <button
            type="button"
            onClick={() => setNavSection("chats")}
            className={`wa-rail-btn ${navSection === "chats" ? "is-active" : ""}`}
            aria-label="Chats"
            title="Chats"
          >
            <MessageSquare size={19} aria-hidden="true" />
            {totalUnreadChats > 0 && (
              <span className="wa-rail-badge">{totalUnreadChats > 9 ? "9+" : totalUnreadChats}</span>
            )}
            <span className="wa-rail-label">Chats</span>
          </button>

          <button
            type="button"
            onClick={() => setNavSection("calls")}
            className={`wa-rail-btn ${navSection === "calls" ? "is-active" : ""}`}
            aria-label="Calls"
            title="Calls"
          >
            <Phone size={19} aria-hidden="true" />
            <span className="wa-rail-label">Calls</span>
          </button>

          <button
            type="button"
            onClick={() => setNavSection("status")}
            className={`wa-rail-btn ${navSection === "status" ? "is-active" : ""}`}
            aria-label="Status Stories"
            title="Status"
          >
            <CircleDashed size={19} aria-hidden="true" />
            {statusStories.some((g) => g.has_unviewed) && (
              <span className="wa-rail-dot" aria-hidden="true" />
            )}
            <span className="wa-rail-label">Status</span>
          </button>

          <button
            type="button"
            onClick={() => setNavSection("spaces")}
            className={`wa-rail-btn ${navSection === "spaces" ? "is-active" : ""}`}
            aria-label="Space Chats"
            title="Space Chats"
          >
            <Layers size={19} aria-hidden="true" />
            <span className="wa-rail-label">Spaces</span>
          </button>

          <button
            type="button"
            onClick={() => setNavSection("starred")}
            className={`wa-rail-btn ${navSection === "starred" ? "is-active" : ""}`}
            aria-label="Starred Messages"
            title="Starred Messages"
          >
            <Star size={19} aria-hidden="true" />
            <span className="wa-rail-label">Starred</span>
          </button>
        </nav>

        {/* 2. LEFT PANEL: Chats / Space Chats / Starred */}
        <aside className={`msg-sidebar ${activeConvId ? "messages-sidebar-hidden-mobile" : ""}`}>
          <div className="msg-sidebar-header">
            <h2 className="msg-sidebar-title">
              {navSection === "chats"
                ? "Messages"
                : navSection === "calls"
                ? "Calls"
                : navSection === "status"
                ? "Status & Notes"
                : navSection === "spaces"
                ? "Space Chats"
                : "Starred Messages"}
            </h2>
            {navSection === "chats" ? (
              <Button variant="primary" size="sm" onClick={() => setIsNewChatModalOpen(true)}>
                <Plus size={15} /> New Chat
              </Button>
            ) : navSection === "status" ? (
              <Button variant="primary" size="sm" onClick={() => setIsStatusCameraOpen(true)}>
                <Camera size={14} /> Add Story
              </Button>
            ) : navSection === "spaces" ? (
              <Link href="/create" className="msg-mini-link">
                <Plus size={14} /> New Space
              </Link>
            ) : null}
          </div>

          {navSection === "calls" && (
            <div className="msg-sidebar-list" style={{ padding: "8px 12px" }}>
              {conversations.length === 0 ? (
                <div style={{ padding: "24px 12px", textAlign: "center", color: "var(--mosaic-color-text-muted)", fontSize: "0.875rem" }}>
                  No conversations yet. Start a chat to place voice or video calls.
                </div>
              ) : (
                conversations.map((conv) => {
                  const details = getConvDetails(conv);
                  return (
                    <div
                      key={conv.id}
                      className="msg-conv-item"
                      style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px", cursor: "default" }}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveConvId(conv.id)}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "10px",
                          background: "transparent",
                          border: "none",
                          padding: 0,
                          color: "inherit",
                          textAlign: "left",
                          flex: 1,
                          minWidth: 0,
                          cursor: "pointer",
                        }}
                      >
                        <Avatar name={details.title} size="sm" />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: "0.88rem", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                            {details.title}
                          </div>
                          <div style={{ fontSize: "0.75rem", color: "var(--mosaic-color-text-muted)" }}>
                            {details.isGroup ? "Group call" : "Direct call"}
                          </div>
                        </div>
                      </button>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConvId(conv.id);
                            void startCall("audio", conv);
                          }}
                          className="wa-sticky-search-btn"
                          title={`Voice call ${details.title}`}
                          aria-label={`Voice call ${details.title}`}
                          disabled={callStatus !== "idle"}
                        >
                          <Phone size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConvId(conv.id);
                            void startCall("video", conv);
                          }}
                          className="wa-sticky-search-btn"
                          title={`Video call ${details.title}`}
                          aria-label={`Video call ${details.title}`}
                          disabled={callStatus !== "idle"}
                        >
                          <Video size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {navSection === "chats" && (
            <>
              {/* Instagram Notes / 24h Status Bubble Strip */}
              <div className="wa-notes-strip" aria-label="Friend Status Notes">
                {(() => {
                  const myNote = statusNotes.find((n) => n.user_id === currentUser?.id);
                  const friendNotes = statusNotes.filter((n) => n.user_id !== currentUser?.id);
                  return (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setNoteTextInput(myNote?.note_text || "");
                          setNoteEmojiInput(myNote?.emoji || "☕");
                          setIsNoteModalOpen(true);
                        }}
                        className="wa-note-item"
                      >
                        <span className="wa-note-bubble">
                          {myNote ? `${myNote.emoji ? `${myNote.emoji} ` : ""}${myNote.note_text}` : "+ Note"}
                        </span>
                        <Avatar name={currentUser?.display_name || "You"} size="sm" />
                        <span className="wa-note-author">Your note</span>
                      </button>

                      {friendNotes.map((note) => (
                        <button
                          key={note.user_id}
                          type="button"
                          onClick={async () => {
                            try {
                              const conv = await api.createConversation({
                                type: "direct",
                                participant_ids: [note.user_id],
                              });
                              setConversations((prev) => [
                                conv,
                                ...prev.filter((c) => c.id !== conv.id),
                              ]);
                              setActiveConvId(conv.id);
                              router.replace(`/messages?conversation=${conv.id}`);
                            } catch {
                              // ignore
                            }
                          }}
                          className="wa-note-item"
                          title={`Message ${note.user.display_name}`}
                        >
                          <span className="wa-note-bubble is-friend">
                            {note.emoji ? `${note.emoji} ` : ""}
                            {note.note_text}
                          </span>
                          <Avatar name={note.user.display_name} size="sm" />
                          <span className="wa-note-author">{note.user.display_name}</span>
                        </button>
                      ))}
                    </>
                  );
                })()}
              </div>

              {/* Search Conversations */}
              <div className="msg-search-wrap">
                <div className="mosaic-input-shell" style={{ padding: "6px 12px" }}>
                  <Search size={15} style={{ color: "var(--mosaic-color-text-secondary)", flexShrink: 0 }} aria-hidden="true" />
                  <input
                    type="text"
                    aria-label="Search conversations"
                    placeholder="Search chats or messages..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    style={{ fontSize: "0.85rem" }}
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery("")}
                      className="mosaic-clear-icon-btn"
                      aria-label="Clear search"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>

              {/* WhatsApp Filter Pills */}
              <div className="wa-inbox-filters" role="group" aria-label="Filter conversations">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "unread", label: totalUnreadChats > 0 ? `Unread (${totalUnreadChats})` : "Unread" },
                    { id: "direct", label: "Direct" },
                    { id: "groups", label: "Groups" },
                    { id: "archived", label: archivedCount > 0 ? `Archived (${archivedCount})` : "Archived" },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setInboxFilter(f.id)}
                    className={`wa-inbox-pill ${inboxFilter === f.id ? "is-active" : ""}`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {/* Conversation List */}
              <div className="msg-sidebar-list">
                {loadingConvs ? (
                  <div className="msg-sidebar-empty">Loading conversations...</div>
                ) : filteredConversations.length === 0 ? (
                  <div className="msg-sidebar-empty">
                    <p style={{ marginBottom: "14px" }}>
                      {searchQuery
                        ? "No matching conversations."
                        : inboxFilter === "unread"
                        ? "No unread messages — all caught up!"
                        : inboxFilter === "archived"
                        ? "No archived chats."
                        : "No conversations yet."}
                    </p>

                    {inboxFilter === "all" && !searchQuery && starterPeople.length > 0 && (
                      <div className="msg-starter-list">
                        <div className="msg-starter-heading">Quick start a chat</div>
                        {starterPeople.map((person) => (
                          <button
                            key={person.id}
                            type="button"
                            disabled={startingUserId === person.id}
                            onClick={() => void handleQuickStartChat(person)}
                            className="msg-starter-row"
                          >
                            <Avatar name={person.display_name} size="sm" />
                            <div className="msg-starter-meta">
                              <span className="msg-starter-name">{person.display_name}</span>
                              <span className="msg-starter-handle">
                                {person.username ? `@${person.username}` : "Mosaic member"}
                              </span>
                            </div>
                            <span className="msg-starter-cta">
                              {startingUserId === person.id ? "..." : "Chat"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setIsNewChatModalOpen(true)}
                      style={{ marginTop: "12px" }}
                    >
                      <Plus size={14} /> Start New Chat
                    </Button>
                  </div>
                ) : (
                  filteredConversations.map((conv) => {
                    const details = getConvDetails(conv);
                    const isSelected = conv.id === activeConvId;
                    const lastMsg = conv.last_message;
                    const isPinned = prefs.pinnedIds.includes(conv.id);
                    const isMuted = prefs.mutedIds.includes(conv.id);
                    const isArchived = prefs.archivedIds.includes(conv.id);
                    const typingHere = Object.values(typingByConv[conv.id] || {});
                    const lastReadByOther =
                      lastMsg &&
                      lastMsg.sender_id === currentUser?.id &&
                      conv.participants.some(
                        (p) => p.id !== currentUser?.id && p.last_read_message_id === lastMsg.id
                      );

                    return (
                      <div
                        key={conv.id}
                        className={`msg-conv-row-wrap ${isSelected ? "is-selected" : ""}`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setActiveConvId(conv.id);
                            router.replace(`/messages?conversation=${conv.id}`);
                          }}
                          className="msg-conv-row"
                        >
                          <div style={{ position: "relative", flexShrink: 0 }}>
                            {details.isGroup ? (
                              <div className="msg-group-avatar">
                                <Users size={20} />
                              </div>
                            ) : (
                              <Avatar name={details.title} size="md" />
                            )}
                            {conv.unread_count > 0 && (
                              <span className="msg-unread-badge">{conv.unread_count}</span>
                            )}
                          </div>

                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div className="msg-conv-top">
                              <span className={`msg-conv-name ${conv.unread_count > 0 ? "is-unread" : ""}`}>
                                {details.title}
                              </span>
                              <div className="msg-conv-meta-right">
                                {isMuted && <BellOff size={12} className="msg-conv-flag" aria-label="Muted" />}
                                {isPinned && <Pin size={12} className="msg-conv-flag" aria-label="Pinned" />}
                                {conv.last_message_at && (
                                  <span className="msg-conv-time">
                                    {new Date(conv.last_message_at).toLocaleTimeString([], {
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className={`msg-conv-preview ${conv.unread_count > 0 ? "is-unread" : ""}`}>
                              {typingHere.length > 0 ? (
                                <span className="msg-typing-preview">typing...</span>
                              ) : lastMsg ? (
                                <>
                                  {lastMsg.sender_id === currentUser?.id && (
                                    <span className={`msg-row-tick ${lastReadByOther ? "is-read" : ""}`}>
                                      {lastReadByOther ? (
                                        <CheckCheck size={13} aria-hidden="true" />
                                      ) : (
                                        <Check size={13} aria-hidden="true" />
                                      )}
                                    </span>
                                  )}
                                  <span>
                                    {lastMsg.shared_post_id ? "Shared post · " : ""}
                                    {lastMsg.shared_event_id ? "Shared event · " : ""}
                                    {lastMsg.body || "Attachment"}
                                  </span>
                                </>
                              ) : (
                                <span>{details.handle || "Start conversation"}</span>
                              )}
                            </div>
                          </div>
                        </button>

                        {/* Row Menu Button */}
                        <button
                          type="button"
                          className="msg-conv-menu-trigger"
                          aria-label={`Chat options for ${details.title}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuConvId((cur) => (cur === conv.id ? null : conv.id));
                          }}
                        >
                          <MoreVertical size={15} />
                        </button>

                        {openMenuConvId === conv.id && (
                          <div className="msg-conv-dropdown" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => togglePref("pinnedIds", conv.id, "Pinned chat", "Unpinned chat")}
                            >
                              <Pin size={13} /> {isPinned ? "Unpin chat" : "Pin to top"}
                            </button>
                            <button
                              type="button"
                              onClick={() => togglePref("mutedIds", conv.id, "Notifications muted", "Unmuted")}
                            >
                              {isMuted ? <Bell size={13} /> : <BellOff size={13} />}{" "}
                              {isMuted ? "Unmute" : "Mute notifications"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                togglePref("archivedIds", conv.id, "Chat archived", "Restored to inbox")
                              }
                            >
                              <Archive size={13} /> {isArchived ? "Unarchive" : "Archive chat"}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}

          {/* STATUS TAB (WhatsApp Status / 24h Contact Stories) */}
          {navSection === "status" && (
            <div className="msg-sidebar-list">
              <div className="wa-status-cta-card">
                <button
                  type="button"
                  onClick={() => setIsStatusCameraOpen(true)}
                  className="wa-status-my-row"
                >
                  <span className="wa-status-avatar-ring is-add">
                    <Avatar name={currentUser?.display_name || "You"} size="sm" />
                    <span className="wa-status-plus">
                      <Plus size={11} />
                    </span>
                  </span>
                  <div className="wa-status-meta">
                    <strong>My Status</strong>
                    <span>Tap to snap or share a 24h update</span>
                  </div>
                </button>
              </div>

              {statusStories.length === 0 ? (
                <div className="msg-sidebar-empty">
                  <p>No recent 24h Stories from your DM contacts yet. Share yours above!</p>
                </div>
              ) : (
                statusStories.map((grp) => (
                  <button
                    key={grp.group_key}
                    type="button"
                    className="wa-status-my-row"
                    onClick={() => {
                      const items: StoryItem[] = grp.items.map((st) => ({
                        id: st.id,
                        authorId: st.author_id,
                        authorName: st.author.display_name,
                        mediaUrl: st.media_url,
                        mimeType: st.mime_type,
                        caption: st.caption || undefined,
                        createdAt: st.created_at,
                        likesCount: st.likes_count,
                        viewsCount: st.views_count,
                        storyKind: st.story_kind,
                      }));
                      setActiveStatusStories(items);
                    }}
                  >
                    <span className={`wa-status-avatar-ring ${grp.has_unviewed ? "is-unviewed" : "is-seen"}`}>
                      <Avatar name={grp.label} size="sm" />
                    </span>
                    <div className="wa-status-meta">
                      <strong>{grp.label}</strong>
                      <span>
                        {grp.items.length} {grp.items.length === 1 ? "update" : "updates"} ·{" "}
                        {new Date(grp.items[grp.items.length - 1].created_at).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}

          {/* SPACE CHATS TAB */}
          {navSection === "spaces" && (
            <div className="msg-sidebar-list">
              {loadingSpaces ? (
                <div className="msg-sidebar-empty">Loading Spaces...</div>
              ) : mySpaces.length === 0 ? (
                <div className="msg-sidebar-empty">
                  <p style={{ marginBottom: "14px" }}>
                    Join or create a Space to jump into its group topic channels here.
                  </p>
                  <Link href="/spaces">
                    <Button variant="secondary" size="sm">Browse Spaces</Button>
                  </Link>
                </div>
              ) : (
                mySpaces.map((sp) => (
                  <Link key={sp.id} href={`/spaces/${sp.id}?tab=chat`} className="msg-space-chat-row">
                    <span
                      className="msg-space-dot"
                      style={{ backgroundColor: sp.cover_color || "var(--mosaic-color-brand-primary)" }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="msg-conv-name">{sp.title}</div>
                      <div className="msg-conv-preview">
                        <span style={{ textTransform: "capitalize" }}>{sp.template}</span> · Open live chat
                      </div>
                    </div>
                    <ArrowUpRight size={15} style={{ color: "var(--mosaic-color-text-muted)" }} />
                  </Link>
                ))
              )}
            </div>
          )}

          {/* GLOBAL STARRED MESSAGES TAB */}
          {navSection === "starred" && (
            <div className="msg-sidebar-list">
              {starredIndex.length === 0 ? (
                <div className="msg-sidebar-empty">
                  <p>
                    Star important messages in any chat via right-click or hover menu to keep them easy to find here.
                  </p>
                </div>
              ) : (
                starredIndex.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className="msg-starred-row"
                    onClick={() => {
                      setActiveConvId(entry.conversationId);
                      setNavSection("chats");
                      router.replace(`/messages?conversation=${entry.conversationId}`);
                      setTimeout(() => jumpToDmMessage(entry.id), 350);
                    }}
                  >
                    <div className="msg-conv-top">
                      <span className="msg-conv-name">{entry.convTitle}</span>
                      <span className="msg-conv-time">
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="msg-starred-body">
                      <strong>{entry.senderName}:</strong> {entry.body}
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </aside>

        {/* 3. RIGHT COLUMN: Active Chat Stream & Composer */}
        <section
          className={`msg-chat-pane ${!activeConvId ? "messages-chat-hidden-mobile" : ""}`}
          onDragOver={(e) => {
            if (!activeConvId) return;
            e.preventDefault();
            setIsDragOver(true);
          }}
          onDragLeave={() => setIsDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragOver(false);
            if (activeConvId) void handleAttachFiles(e.dataTransfer.files);
          }}
        >
          {isDragOver && (
            <div className="wa-drop-overlay" aria-hidden="true">
              <Upload size={28} />
              <span>Drop image to attach to this chat</span>
            </div>
          )}

          {activeConvId && activeConv ? (
            <>
              {/* Active Conversation Header */}
              {(() => {
                const details = getConvDetails(activeConv);
                return (
                  <div className="msg-chat-header">
                    <div className="msg-chat-header-left">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConvId(null);
                          setIsInfoDrawerOpen(false);
                          router.replace("/messages");
                        }}
                        className="messages-back-btn msg-back-btn"
                        title="Back to conversations"
                        aria-label="Back to conversations"
                      >
                        <ArrowLeft size={19} />
                      </button>

                      {details.isGroup ? (
                        <div className="msg-group-avatar msg-group-avatar--sm">
                          <Users size={17} />
                        </div>
                      ) : (
                        <Avatar name={details.title} size="sm" />
                      )}

                      <button
                        type="button"
                        className="msg-chat-identity-btn"
                        onClick={() => setIsInfoDrawerOpen((v) => !v)}
                        title="Open chat info"
                      >
                        <div className="msg-chat-title">{details.title}</div>
                        <div className="msg-chat-sub">
                          {activeTypingNames.length > 0 ? (
                            <span className="msg-typing-preview">
                              {activeTypingNames.length === 1
                                ? "typing..."
                                : `${activeTypingNames[0]} typing...`}
                            </span>
                          ) : (() => {
                            const partnerId =
                              activeConv.type === "direct"
                                ? activeConv.participants.find((p) => p.id !== currentUser?.id)?.id
                                : null;
                            const partnerNote = partnerId
                              ? statusNotes.find((n) => n.user_id === partnerId)
                              : null;
                            if (partnerNote) {
                              return (
                                <span style={{ color: "var(--mosaic-color-brand-strong)" }}>
                                  {partnerNote.emoji ? `${partnerNote.emoji} ` : ""}
                                  {partnerNote.note_text}
                                </span>
                              );
                            }
                            if (details.handle) return <span>{details.handle}</span>;
                            return <span>Click for info</span>;
                          })()}
                        </div>
                      </button>
                    </div>

                    <div className="msg-chat-header-actions">
                      <button
                        type="button"
                        onClick={() => void startCall("audio")}
                        className="wa-sticky-search-btn"
                        title="Voice call"
                        aria-label="Start voice call"
                        disabled={callStatus !== "idle"}
                      >
                        <Phone size={17} />
                      </button>
                      <button
                        type="button"
                        onClick={() => void startCall("video")}
                        className="wa-sticky-search-btn"
                        title="Video call"
                        aria-label="Start video call"
                        disabled={callStatus !== "idle"}
                      >
                        <Video size={17} />
                      </button>
                      {messages.length > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => dmActions.setShowStarredOnly((v) => !v)}
                            className={`wa-sticky-search-btn ${dmActions.showStarredOnly ? "active" : ""}`}
                            title="Filter starred messages"
                            aria-label="Filter starred messages"
                          >
                            <Star
                              className="wa-sticky-search-icon"
                              fill={dmActions.showStarredOnly ? "currentColor" : "none"}
                            />
                            <span className="wa-sticky-search-label">Starred</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setIsChatSearchOpen((v) => !v)}
                            className={`wa-sticky-search-btn ${isChatSearchOpen ? "active" : ""}`}
                            title="Search messages"
                            aria-label="Search messages"
                          >
                            <Search className="wa-sticky-search-icon" />
                            <span className="wa-sticky-search-label">Search</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => setIsInfoDrawerOpen((v) => !v)}
                        className={`wa-sticky-search-btn ${isInfoDrawerOpen ? "active" : ""}`}
                        title="Chat info & shared media"
                        aria-label="Chat info & shared media"
                      >
                        <Info className="wa-sticky-search-icon" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {isChatSearchOpen && (
                <ChatSearchBar
                  value={chatSearchQuery}
                  onChange={setChatSearchQuery}
                  onClose={() => {
                    setIsChatSearchOpen(false);
                    setChatSearchQuery("");
                  }}
                  matchCount={
                    chatSearchQuery.trim()
                      ? normalizedDmMessages.filter((m) =>
                          m.body.toLowerCase().includes(chatSearchQuery.trim().toLowerCase())
                        ).length
                      : undefined
                  }
                  placeholder="Search conversation..."
                />
              )}

              <PinnedMessageBar
                message={pinnedDmItem}
                onJump={jumpToDmMessage}
                onUnpin={dmActions.clearPin}
              />

              {/* Message Stream */}
              <div
                ref={messagesScrollRef}
                onScroll={handleStreamScroll}
                className="msg-stream"
              >
                {errorMsg && (
                  <div className="msg-error-banner">{errorMsg}</div>
                )}

                {loadingMessages ? (
                  <div className="msg-sidebar-empty">Loading messages...</div>
                ) : messages.length === 0 ? (
                  <div className="msg-empty-thread">
                    <div className="msg-empty-thread-icon">
                      <Sparkles size={22} />
                    </div>
                    <h3>Private Conversation</h3>
                    <p>Send a message, photo, or voice note to start talking.</p>
                  </div>
                ) : (
                  (() => {
                    const activeQuery = chatSearchQuery.trim().toLowerCase();
                    const filteredMessages = normalizedDmMessages.filter((item) => {
                      if (dmActions.showStarredOnly && !dmActions.starredIds.has(item.id)) {
                        return false;
                      }
                      if (activeQuery) {
                        return (
                          item.body.toLowerCase().includes(activeQuery) ||
                          item.senderName.toLowerCase().includes(activeQuery)
                        );
                      }
                      return true;
                    });

                    if (filteredMessages.length === 0) {
                      return (
                        <div className="wa-search-empty">
                          {dmActions.showStarredOnly
                            ? "No starred messages yet. Right-click a message and choose Star."
                            : `No messages matching "${chatSearchQuery}"`}
                        </div>
                      );
                    }

                    return filteredMessages.map((item, idx) => {
                      const prev = idx > 0 ? filteredMessages[idx - 1] : undefined;
                      const showDatePill = !prev || !isSameDay(prev.createdAt, item.createdAt);
                      const isGrouped = shouldGroupWithPrevious(item, prev);
                      const isOwnMsg = item.senderId === currentUser?.id;
                      const showUnreadDivider = firstUnreadMsgId === item.id;

                      return (
                        <React.Fragment key={item.id}>
                          {showDatePill && <DateSeparatorPill label={formatDatePill(item.createdAt)} />}
                          {showUnreadDivider && (
                            <div className="wa-unread-divider">
                              <span>Unread messages</span>
                            </div>
                          )}
                          <div id={`dm-msg-${item.id}`}>
                            <ChatBubble
                              message={item}
                              isOwn={isOwnMsg}
                              isGrouped={isGrouped}
                              isHighlighted={highlightedMsgId === item.id}
                              searchQuery={chatSearchQuery}
                              currentUserId={currentUser?.id}
                              showSenderName={activeConv.type === "group"}
                              canDelete={isOwnMsg}
                              isStarred={dmActions.starredIds.has(item.id)}
                              isPinned={dmActions.pinnedMessageId === item.id}
                              selectionMode={dmActions.selectionMode}
                              isSelected={dmActions.selectedIds.has(item.id)}
                              onToggleSelect={dmActions.toggleSelectId}
                              onReply={(m) =>
                                setReplyingTo({
                                  id: m.id,
                                  senderName: m.senderName,
                                  body: m.body,
                                })
                              }
                              onReact={(messageId, emoji) => {
                                if (!currentUser?.id) return;
                                setLocalReactions((prevReactions) => {
                                  const msgReacts = { ...(prevReactions[messageId] || {}) };
                                  const users = msgReacts[emoji] || [];
                                  if (users.includes(currentUser.id)) {
                                    msgReacts[emoji] = users.filter((u) => u !== currentUser.id);
                                  } else {
                                    msgReacts[emoji] = [...users, currentUser.id];
                                  }
                                  return { ...prevReactions, [messageId]: msgReacts };
                                });
                              }}
                              onDelete={
                                isOwnMsg
                                  ? async (messageId) => {
                                      if (!activeConvId) return;
                                      try {
                                        await api.deleteConversationMessage(activeConvId, messageId);
                                        setMessages((prev) => prev.filter((m) => m.id !== messageId));
                                        showToast("Message deleted", "info");
                                      } catch (err) {
                                        showToast(
                                          err instanceof Error ? err.message : "Failed to delete message",
                                          "error"
                                        );
                                      }
                                    }
                                  : undefined
                              }
                              onInfo={dmActions.setInfoMessage}
                              onCopy={dmActions.copyMessage}
                              onForward={(m) => dmActions.setForwardMessages([m])}
                              onPin={dmActions.togglePin}
                              onStar={handleToggleStarMessage}
                              onEnterSelectMode={dmActions.enterSelectMode}
                              onSaveAs={dmActions.saveAsMessage}
                              onShare={dmActions.shareMessage}
                              onOpenWith={dmActions.openWithMessage}
                              onJumpToMessage={jumpToDmMessage}
                            />
                          </div>
                        </React.Fragment>
                      );
                    });
                  })()
                )}
                <div ref={messagesEndRef} />
              </div>

              <ScrollToBottomButton
                visible={isScrolledUp}
                unreadCount={unreadWhileScrolled}
                onClick={scrollToBottom}
              />

              {/* Message Input Bar or Selection Toolbar */}
              {dmActions.selectionMode ? (
                <ChatSelectionBar
                  selectedCount={dmActions.selectedIds.size}
                  canDeleteAny={normalizedDmMessages.some(
                    (m) => dmActions.selectedIds.has(m.id) && m.senderId === currentUser?.id
                  )}
                  onCopy={() => dmActions.copySelected(normalizedDmMessages)}
                  onStar={dmActions.starSelected}
                  onForward={() => dmActions.forwardSelected(normalizedDmMessages)}
                  onDelete={() =>
                    dmActions.deleteSelected(
                      normalizedDmMessages,
                      (m) => m.senderId === currentUser?.id
                    )
                  }
                  onCancel={dmActions.exitSelectMode}
                />
              ) : (
                <div>
                  {showAttachInput && (
                    <div className="msg-attach-tray">
                      <input
                        ref={attachFileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        style={{ display: "none" }}
                        onChange={(e) => {
                          void handleAttachFiles(e.target.files);
                          e.target.value = "";
                        }}
                      />
                      <Button
                        variant="secondary"
                        size="sm"
                        type="button"
                        onClick={() => attachFileRef.current?.click()}
                      >
                        <Upload size={13} /> Upload Photo
                      </Button>
                      <input
                        type="url"
                        placeholder="Or paste photo URL..."
                        value={attachUrl}
                        onChange={(e) => setAttachUrl(e.target.value)}
                        className="msg-attach-url-input"
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        type="button"
                        onClick={() => {
                          if (attachUrl.trim()) {
                            setAttachments((prev) => [...prev, attachUrl.trim()]);
                            setAttachUrl("");
                            setShowAttachInput(false);
                          }
                        }}
                      >
                        Attach
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => setShowAttachInput(false)}
                        aria-label="Close attachment bar"
                      >
                        <X size={14} />
                      </Button>
                    </div>
                  )}

                  <ChatComposer
                    value={messageText}
                    onChange={handleComposerChange}
                    onSend={() => void handleSendMessage()}
                    isSending={sending}
                    placeholder="Type a message..."
                    typingNames={activeTypingNames}
                    replyingTo={replyingTo}
                    onCancelReply={() => setReplyingTo(null)}
                    attachments={attachments}
                    onRemoveAttachment={(idx) =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    onAttachClick={() => setShowAttachInput((v) => !v)}
                    onVoiceNoteRecorded={handleVoiceNoteRecorded}
                    extraToolbar={
                      <button
                        type="button"
                        onClick={() => setIsDmSnapOpen(true)}
                        className="wa-composer-icon-btn"
                        aria-label="Send ephemeral Snap"
                        title="Send Snap (View Once / Replay)"
                      >
                        <Camera size={19} />
                      </button>
                    }
                  />
                </div>
              )}
            </>
          ) : (
            <div className="msg-empty-welcome">
              <div className="msg-empty-welcome-icon">
                <MessageSquare size={30} />
              </div>
              <h2>Your Messages</h2>
              <p>
                Select a chat on the left, jump into a Space live channel, or message someone directly.
              </p>
              <Button variant="primary" onClick={() => setIsNewChatModalOpen(true)}>
                <Plus size={16} /> Start New Chat
              </Button>
            </div>
          )}
        </section>

        {/* WhatsApp-style Voice & Video Call Overlay */}
        <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: "none" }} />
        {callStatus !== "idle" && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              zIndex: 1200,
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
            {callType === "video" && callStatus !== "incoming" ? (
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
                    : callStatus === "outgoing"
                      ? `Calling (${callType})...`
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

        {/* 4. WHATSAPP-STYLE RIGHT CHAT INFO DRAWER */}
        {activeConvId && activeConv && isInfoDrawerOpen && (
          <aside className="wa-info-drawer" aria-label="Chat Info">
            {(() => {
              const details = getConvDetails(activeConv);
              const isPinned = prefs.pinnedIds.includes(activeConv.id);
              const isMuted = prefs.mutedIds.includes(activeConv.id);
              const isArchived = prefs.archivedIds.includes(activeConv.id);

              return (
                <>
                  <div className="wa-drawer-header">
                    <span>{details.isGroup ? "Group Info" : "Contact Info"}</span>
                    <button
                      type="button"
                      onClick={() => setIsInfoDrawerOpen(false)}
                      className="mosaic-clear-icon-btn"
                      aria-label="Close info drawer"
                    >
                      <PanelRightClose size={17} />
                    </button>
                  </div>

                  <div className="wa-drawer-profile">
                    {details.isGroup ? (
                      <div className="msg-group-avatar msg-group-avatar--lg">
                        <Users size={28} />
                      </div>
                    ) : (
                      <Avatar name={details.title} size="lg" />
                    )}
                    <h3>{details.title}</h3>
                    {details.handle && (
                      details.participant?.username ? (
                        <Link href={`/${details.participant.username}`} className="wa-drawer-handle">
                          {details.handle} <ArrowUpRight size={12} />
                        </Link>
                      ) : (
                        <span className="wa-drawer-handle-muted">{details.handle}</span>
                      )
                    )}

                    <div className="wa-drawer-quick-actions">
                      <button
                        type="button"
                        onClick={() => togglePref("pinnedIds", activeConv.id, "Pinned chat", "Unpinned chat")}
                        className={`wa-drawer-action-btn ${isPinned ? "is-active" : ""}`}
                      >
                        <Pin size={15} />
                        <span>{isPinned ? "Pinned" : "Pin"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePref("mutedIds", activeConv.id, "Notifications muted", "Unmuted")}
                        className={`wa-drawer-action-btn ${isMuted ? "is-active" : ""}`}
                      >
                        {isMuted ? <BellOff size={15} /> : <Bell size={15} />}
                        <span>{isMuted ? "Muted" : "Mute"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePref("archivedIds", activeConv.id, "Archived", "Unarchived")}
                        className={`wa-drawer-action-btn ${isArchived ? "is-active" : ""}`}
                      >
                        <Archive size={15} />
                        <span>{isArchived ? "Archived" : "Archive"}</span>
                      </button>
                    </div>
                  </div>

                  <div className="wa-drawer-tabs" role="tablist">
                    {(
                      [
                        { id: "media", label: `Media (${drawerMedia.length})` },
                        { id: "links", label: `Links (${drawerLinks.length})` },
                        { id: "members", label: `Members (${activeConv.participants.length})` },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        role="tab"
                        aria-selected={infoDrawerTab === t.id}
                        onClick={() => setInfoDrawerTab(t.id)}
                        className={`wa-drawer-tab ${infoDrawerTab === t.id ? "is-active" : ""}`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  <div className="wa-drawer-body">
                    {infoDrawerTab === "media" && (
                      drawerMedia.length === 0 ? (
                        <div className="wa-drawer-empty">No photos or voice notes shared yet.</div>
                      ) : (
                        <div className="wa-drawer-media-grid">
                          {drawerMedia.map((item) =>
                            item.kind === "audio" ? (
                              <div key={item.id} className="wa-drawer-audio-item">
                                <Mic size={16} />
                                <audio controls src={item.url} />
                              </div>
                            ) : (
                              <a
                                key={item.id}
                                href={item.url}
                                target="_blank"
                                rel="noreferrer"
                                className="wa-drawer-media-thumb"
                              >
                                <img src={item.url} alt="Shared media thumbnail" />
                              </a>
                            )
                          )}
                        </div>
                      )
                    )}

                    {infoDrawerTab === "links" && (
                      drawerLinks.length === 0 ? (
                        <div className="wa-drawer-empty">No shared links, posts, or events yet.</div>
                      ) : (
                        <div className="wa-drawer-list">
                          {drawerLinks.map((lnk) =>
                            lnk.external ? (
                              <a
                                key={lnk.id}
                                href={lnk.href}
                                target="_blank"
                                rel="noreferrer"
                                className="wa-drawer-link-row"
                              >
                                <Link2 size={15} />
                                <div className="wa-drawer-link-meta">
                                  <span>{lnk.label}</span>
                                  <small>{lnk.sublabel}</small>
                                </div>
                              </a>
                            ) : (
                              <Link key={lnk.id} href={lnk.href} className="wa-drawer-link-row">
                                <FileText size={15} />
                                <div className="wa-drawer-link-meta">
                                  <span>{lnk.label}</span>
                                  <small>{lnk.sublabel}</small>
                                </div>
                              </Link>
                            )
                          )}
                        </div>
                      )
                    )}

                    {infoDrawerTab === "members" && (
                      <div className="wa-drawer-list">
                        {activeConv.participants.map((part) => (
                          <div key={part.id} className="wa-drawer-member-row">
                            <Avatar name={part.display_name} size="sm" />
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div className="wa-drawer-member-name">
                                {part.display_name}
                                {part.id === currentUser?.id ? " (You)" : ""}
                              </div>
                              {part.username && (
                                <Link href={`/${part.username}`} className="wa-drawer-member-handle">
                                  @{part.username}
                                </Link>
                              )}
                            </div>
                            {part.role && part.role !== "member" && (
                              <span className="wa-drawer-role-pill">{part.role}</span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              );
            })()}
          </aside>
        )}
      </main>

      {/* NEW CHAT MODAL */}
      {isNewChatModalOpen && (
        <NewChatModal
          onClose={() => setIsNewChatModalOpen(false)}
          onConversationCreated={(conv) => {
            setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
            setActiveConvId(conv.id);
            setNavSection("chats");
            router.replace(`/messages?conversation=${conv.id}`);
            setIsNewChatModalOpen(false);
          }}
        />
      )}

      {/* Message Info & Forward Modals */}
      <MessageInfoModal
        message={dmActions.infoMessage}
        memberNamesById={dmMemberNamesById}
        onClose={() => dmActions.setInfoMessage(null)}
      />
      <ForwardMessageModal
        messages={dmActions.forwardMessages}
        onClose={() => dmActions.setForwardMessages([])}
      />

      {/* Quick Status Note Editor Modal */}
      {isNoteModalOpen && (
        <div className="modal-backdrop" onClick={() => setIsNoteModalOpen(false)}>
          <div
            className="modal-container"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: "400px" }}
            role="dialog"
            aria-modal="true"
            aria-label="Set 24h Status Note"
          >
            <div className="modal-header">
              <h3 className="modal-title" style={{ margin: 0, fontSize: "1.02rem" }}>
                Share a 24h Note
              </h3>
              <button
                type="button"
                className="modal-close-button"
                onClick={() => setIsNoteModalOpen(false)}
              >
                <X size={18} />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!noteTextInput.trim()) return;
                setIsSavingNote(true);
                try {
                  await api.upsertMyStatusNote({
                    note_text: noteTextInput.trim(),
                    emoji: noteEmojiInput,
                  });
                  await fetchNotesAndStatuses();
                  setIsNoteModalOpen(false);
                  toast.success("Status Note updated for 24h");
                } catch (err: any) {
                  toast.error(err?.message || "Failed to save Note.");
                } finally {
                  setIsSavingNote(false);
                }
              }}
              style={{ padding: "18px 20px" }}
            >
              <div style={{ display: "flex", gap: "6px", marginBottom: "12px", flexWrap: "wrap" }}>
                {["☕", "💻", "🎧", "✈️", "🎉", "🔥"].map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setNoteEmojiInput(em)}
                    className={`wa-note-emoji-pick ${noteEmojiInput === em ? "is-active" : ""}`}
                  >
                    {em}
                  </button>
                ))}
              </div>
              <input
                type="text"
                maxLength={80}
                autoFocus
                required
                placeholder="Share a quick thought or vibe…"
                value={noteTextInput}
                onChange={(e) => setNoteTextInput(e.target.value)}
                className="hl-modal-input"
              />
              <div style={{ display: "flex", justifyContent: "space-between", marginTop: "16px", gap: "8px" }}>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={async () => {
                    await api.clearMyStatusNote().catch(() => {});
                    await fetchNotesAndStatuses();
                    setIsNoteModalOpen(false);
                  }}
                >
                  Clear Note
                </Button>
                <div style={{ display: "flex", gap: "8px" }}>
                  <Button type="button" variant="secondary" size="sm" onClick={() => setIsNoteModalOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" variant="primary" size="sm" disabled={isSavingNote}>
                    {isSavingNote ? "Saving…" : "Share Note"}
                  </Button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Status Story Camera */}
      {isStatusCameraOpen && (
        <CameraCaptureModal
          captureContext="story"
          headerTitle="Share 24h Status Story"
          onClose={() => setIsStatusCameraOpen(false)}
          onCapture={async (mediaUrl, caption, opts?: CaptureOptions) => {
            setIsStatusCameraOpen(false);
            try {
              await api.createStory({
                media_url: mediaUrl,
                caption: caption.trim() || null,
                story_kind: opts?.storyKind || "story",
                visibility: "followers",
              });
              toast.success("Status Story posted for 24h");
              void fetchNotesAndStatuses();
            } catch (err: any) {
              toast.error(err?.message || "Failed to post Status Story.");
            }
          }}
        />
      )}

      {/* DM Snap Camera */}
      {isDmSnapOpen && activeConvId && (
        <CameraCaptureModal
          captureContext="dm_snap"
          onClose={() => setIsDmSnapOpen(false)}
          onCapture={async (mediaUrl, caption, opts?: CaptureOptions) => {
            setIsDmSnapOpen(false);
            try {
              const sent = await api.sendConversationMessage(activeConvId, {
                body: caption.trim(),
                media_asset_ids: [mediaUrl],
                snap_mode: opts?.snapMode || "view_once",
              });
              setMessages((prev) =>
                prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]
              );
              // Also archive live snap to user's private Moments Archive
              if (opts?.snapMode !== "none") {
                void api
                  .createStory({
                    media_url: mediaUrl,
                    caption: caption.trim() || null,
                    story_kind: "instant",
                    visibility: "followers",
                    is_archived: true,
                  })
                  .catch(() => {});
              }
              scrollToBottom();
            } catch (err: any) {
              toast.error(err?.message || "Failed to send Snap.");
            }
          }}
        />
      )}

      {/* Status Story Viewer */}
      {activeStatusStories && (
        <StoryViewerModal
          stories={activeStatusStories}
          onClose={() => {
            setActiveStatusStories(null);
            void fetchNotesAndStatuses();
          }}
          onStoryViewed={(sid) => void api.markStoryViewed(sid).catch(() => {})}
          onLikeStory={(sid) => void api.toggleStoryLike(sid).catch(() => {})}
          onSendReply={(sid, replyText) => {
            const st = activeStatusStories.find((x) => x.id === sid);
            if (!st || !currentUser || st.authorId === currentUser.id) return;
            void api
              .createConversation({ type: "direct", participant_ids: [st.authorId] })
              .then((conv) =>
                api.sendConversationMessage(conv.id, {
                  body: `Replied to your status: "${replyText}"`,
                })
              )
              .then(() => toast.success(`Sent reply to ${st.authorName}`))
              .catch(() => {});
          }}
        />
      )}

      {/* View-Once / Replay Snap Lightbox */}
      {snapLightbox && (
        <div className="modal-backdrop" onClick={() => setSnapLightbox(null)}>
          <div
            className="wa-snap-lightbox"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Snap viewer"
          >
            <button
              type="button"
              onClick={() => setSnapLightbox(null)}
              className="wa-snap-lightbox-close"
              aria-label="Close Snap"
            >
              <X size={18} />
            </button>
            <div className="wa-snap-lightbox-badge">
              {snapLightbox.snap_mode === "view_once"
                ? "View Once · Vanishes on close"
                : `Replay ${snapLightbox.snap_view_count}/2`}
            </div>
            {snapLightbox.media_asset_ids[0] && (
              <img src={snapLightbox.media_asset_ids[0]} alt="Snap" />
            )}
            {snapLightbox.body && <p>{snapLightbox.body}</p>}
          </div>
        </div>
      )}

      <style jsx global>{`
        @media (max-width: 768px) {
          .messages-sidebar-hidden-mobile {
            display: none !important;
          }
          .messages-chat-hidden-mobile {
            display: none !important;
          }
        }
        @media (min-width: 769px) {
          .messages-back-btn {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

export default function MessagesPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>Loading messages…</div>}>
      <MessagesPageContent />
    </Suspense>
  );
}

interface NewChatModalProps {
  onClose: () => void;
  onConversationCreated: (conv: ConversationResponse) => void;
}

const NewChatModal: React.FC<NewChatModalProps> = ({ onClose, onConversationCreated }) => {
  const [chatType, setChatType] = useState<"direct" | "group">("direct");
  const [recipientsInput, setRecipientsInput] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const rawList = recipientsInput
      .split(/[,\s]+/)
      .map((s) => s.trim().replace(/^@/, ""))
      .filter(Boolean);

    if (rawList.length === 0) {
      setError("Please enter at least one @username or user ID.");
      return;
    }

    if (chatType === "direct" && rawList.length !== 1) {
      setError("Direct conversations must have exactly one recipient.");
      return;
    }

    setCreating(true);
    try {
      const conv = await api.createConversation({
        type: chatType,
        participant_ids: rawList,
        title: chatType === "group" ? groupTitle.trim() || undefined : undefined,
      });
      onConversationCreated(conv);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to start conversation. Recipient may have blocked you or privacy settings prevent messaging."
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className="mosaic-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-chat-modal-title"
      onClick={onClose}
    >
      <div
        className="mosaic-modal-panel"
        style={{ maxWidth: "460px", overflow: "hidden" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            padding: "16px 20px",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <h2 id="new-chat-modal-title" style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, fontSize: "1.125rem", margin: 0 }}>
            <MessageSquare size={18} color="var(--mosaic-color-brand-primary)" aria-hidden="true" />
            Start New Chat
          </h2>
          <button
            type="button"
            aria-label="Close new chat dialog"
            onClick={onClose}
            className="mosaic-clear-icon-btn"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ padding: "20px" }}>
          {error && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                background: "rgba(239, 68, 68, 0.1)",
                color: "var(--mosaic-color-danger)",
                fontSize: "0.875rem",
                marginBottom: "16px",
              }}
            >
              {error}
            </div>
          )}

          {/* Chat Type Tabs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "8px",
              padding: "4px",
              background: "var(--mosaic-color-surface-sunken)",
              borderRadius: "var(--mosaic-radius-md)",
              marginBottom: "16px",
            }}
          >
            <button
              type="button"
              onClick={() => setChatType("direct")}
              style={{
                padding: "8px",
                borderRadius: "var(--mosaic-radius-sm)",
                border: "none",
                background: chatType === "direct" ? "var(--mosaic-color-surface)" : "transparent",
                color: chatType === "direct" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                fontWeight: 600,
                fontSize: "0.875rem",
                cursor: "pointer",
                boxShadow: chatType === "direct" ? "var(--mosaic-shadow-sm)" : "none",
              }}
            >
              1:1 Direct Message
            </button>
            <button
              type="button"
              onClick={() => setChatType("group")}
              style={{
                padding: "8px",
                borderRadius: "var(--mosaic-radius-sm)",
                border: "none",
                background: chatType === "group" ? "var(--mosaic-color-surface)" : "transparent",
                color: chatType === "group" ? "var(--mosaic-color-brand-primary)" : "var(--mosaic-color-text-secondary)",
                fontWeight: 600,
                fontSize: "0.875rem",
                cursor: "pointer",
                boxShadow: chatType === "group" ? "var(--mosaic-shadow-sm)" : "none",
              }}
            >
              Group Chat
            </button>
          </div>

          {chatType === "group" && (
            <div style={{ marginBottom: "14px" }}>
              <label
                style={{
                  display: "block",
                  fontSize: "0.8125rem",
                  fontWeight: 600,
                  color: "var(--mosaic-color-text-secondary)",
                  marginBottom: "6px",
                }}
              >
                Group Name:
              </label>
              <input
                type="text"
                placeholder="e.g. Hackathon Team Alpha"
                value={groupTitle}
                onChange={(e) => setGroupTitle(e.target.value)}
                style={{
                  width: "100%",
                  padding: "9px 12px",
                  borderRadius: "var(--mosaic-radius-md)",
                  border: "1px solid var(--mosaic-color-border-subtle)",
                  background: "var(--mosaic-color-surface)",
                  color: "var(--mosaic-color-text-primary)",
                  fontSize: "0.875rem",
                  boxSizing: "border-box",
                }}
              />
            </div>
          )}

          <div style={{ marginBottom: "20px" }}>
            <label
              style={{
                display: "block",
                fontSize: "0.8125rem",
                fontWeight: 600,
                color: "var(--mosaic-color-text-secondary)",
                marginBottom: "6px",
              }}
            >
              {chatType === "direct"
                ? "Recipient (@username or User ID):"
                : "Recipients (comma-separated @usernames):"}
            </label>
            <input
              type="text"
              placeholder={chatType === "direct" ? "@alice" : "@alice, @bob, @charlie"}
              value={recipientsInput}
              onChange={(e) => setRecipientsInput(e.target.value)}
              style={{
                width: "100%",
                padding: "9px 12px",
                borderRadius: "var(--mosaic-radius-md)",
                border: "1px solid var(--mosaic-color-border-subtle)",
                background: "var(--mosaic-color-surface)",
                color: "var(--mosaic-color-text-primary)",
                fontSize: "0.875rem",
                boxSizing: "border-box",
              }}
              autoFocus
            />
          </div>

          <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit" isLoading={creating}>
              Create &amp; Chat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
