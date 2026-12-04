"use client";

import React, { Suspense, useEffect, useState, useRef } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import {
  MessageSquare,
  Search,
  Plus,
  Send,
  ArrowLeft,
  Users,
  Paperclip,
  Image as ImageIcon,
  Check,
  CheckCheck,
  ExternalLink,
  Calendar,
  X,
  Sparkles,
  Star,
} from "lucide-react";
import {
  ConversationResponse,
  ConversationMessageResponse,
  ParticipantUser,
} from "@mosaic/contracts";
import { api } from "../../lib/api";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import { Header } from "../../components/Header";
import { Avatar } from "../../components/Avatar";
import { Button } from "../../components/Button";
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

function MessagesPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user: currentUser } = useAuth();
  const { showToast, toast } = useToast();

  const queryConvId = searchParams.get("conversation");
  const queryUser = searchParams.get("user");

  // State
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
  const [isNewChatModalOpen, setIsNewChatModalOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatQuotedMessage | null>(null);
  const [isChatSearchOpen, setIsChatSearchOpen] = useState(false);
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [localReactions, setLocalReactions] = useState<Record<string, Record<string, string[]>>>({});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesScrollRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const activeConvIdRef = useRef<string | null>(activeConvId);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  // Auto-scroll to bottom of messages
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // 1. Fetch Conversations on mount & when user logs in
  const fetchConversations = async () => {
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
  };

  useEffect(() => {
    fetchConversations();
  }, [currentUser]);

  // 2. Handle ?user= query param (open or start 1:1 DM from profile)
  useEffect(() => {
    if (!queryUser || !currentUser) return;
    async function initUserDm() {
      try {
        const conv = await api.createConversation({
          type: "direct",
          participant_ids: [queryUser!],
        });
        setActiveConvId(conv.id);
        fetchConversations();
      } catch (err: any) {
        console.error("Failed to start DM from user query:", err);
      }
    }
    initUserDm();
  }, [queryUser, currentUser]);

  // 3. Sync active conversation with query param
  useEffect(() => {
    if (queryConvId && queryConvId !== activeConvId) {
      setActiveConvId(queryConvId);
    }
  }, [queryConvId]);

  // 4. Fetch Messages when activeConvId changes
  useEffect(() => {
    if (!activeConvId || !currentUser) {
      setMessages([]);
      return;
    }
    let isMounted = true;
    setLoadingMessages(true);
    setErrorMsg(null);

    api
      .getConversationMessages(activeConvId, { limit: 50 })
      .then((data) => {
        if (isMounted) {
          setMessages(data);
          // Mark as read
          api.markConversationRead(activeConvId).catch(() => {});
          // Decrement unread count locally in list
          setConversations((prev) =>
            prev.map((c) => (c.id === activeConvId ? { ...c, unread_count: 0 } : c))
          );
        }
      })
      .catch((err: any) => {
        if (isMounted) setErrorMsg(err.message || "Failed to load messages.");
      })
      .finally(() => {
        if (isMounted) setLoadingMessages(false);
      });

    return () => {
      isMounted = false;
    };
  }, [activeConvId, currentUser]);

  // 5. Connect WebSocket for live updates
  useEffect(() => {
    if (!currentUser || typeof window === "undefined") return;

    const buildWsUrl = () => {
      let base = process.env.NEXT_PUBLIC_WS_URL;
      if (!base && process.env.NEXT_PUBLIC_API_URL) {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL;
        const wsProtocol = apiUrl.startsWith("https:") ? "wss:" : "ws:";
        const cleanBase = apiUrl
          .replace(/^https?:\/\//, "")
          .replace(/\/api\/v1\/?$/, "")
          .replace(/\/$/, "");
        base = `${wsProtocol}//${cleanBase}/api/v1/realtime`;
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
            const convId = payload.conversation_id;
            const isCurrentActive = convId === activeConvIdRef.current;

            // If active conversation, append message
            if (isCurrentActive) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === incomingMsg.id)) return prev;
                return [...prev, incomingMsg];
              });
              api.markConversationRead(convId).catch(() => {});
            }

            // Update conversation list item
            setConversations((prev) => {
              const existing = prev.find((c) => c.id === convId);
              if (!existing) {
                // Fetch list if conversation is not found locally
                fetchConversations();
                return prev;
              }
              const updated = {
                ...existing,
                last_message: incomingMsg,
                last_message_at: incomingMsg.created_at,
                unread_count: isCurrentActive ? 0 : existing.unread_count + 1,
              };
              // Move updated conversation to top
              return [updated, ...prev.filter((c) => c.id !== convId)];
            });
          } else if (payload.type === "conversation.message_deleted") {
            const { conversation_id, message_id } = payload;
            if (conversation_id === activeConvIdRef.current) {
              setMessages((prev) => prev.filter((m) => m.id !== message_id));
            }
          } else if (payload.type === "conversation.read") {
            const { conversation_id, user_id } = payload;
            if (user_id === currentUser?.id) {
              setConversations((prev) =>
                prev.map((c) =>
                  c.id === conversation_id ? { ...c, unread_count: 0 } : c
                )
              );
            }
          }
        } catch {
          // ignore non-json messages
        }
      };
    } catch {
      // ws connection error, fallback to polling
    }

    // Polling fallback every 8 seconds
    const interval = setInterval(() => {
      const curActive = activeConvIdRef.current;
      if (curActive) {
        api.getConversationMessages(curActive, { limit: 50 }).then((data) => {
          setMessages(data);
        }).catch(() => {});
      }
      fetchConversations();
    }, 8000);

    return () => {
      clearInterval(interval);
      if (ws) ws.close();
    };
  }, [currentUser]);

  // 6. Handle Send Message
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeConvId || (!messageText.trim() && attachments.length === 0)) return;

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
    setSending(true);

    try {
      const sentMsg = await api.sendConversationMessage(activeConvId, {
        body: textToSend,
        media_asset_ids: currentAttachments,
      });

      setMessages((prev) => {
        if (prev.some((m) => m.id === sentMsg.id)) return prev;
        return [...prev, sentMsg];
      });

      // Update conversations list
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
    } catch (err: any) {
      toast.error(err.message || "Failed to send message.");
      setMessageText(rawText);
      setAttachments(currentAttachments);
      setReplyingTo(prevReply);
    } finally {
      setSending(false);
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

  // Find active conversation object
  const activeConv = conversations.find((c) => c.id === activeConvId);

  const dmMemberNamesById = React.useMemo(() => {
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

  const normalizedDmMessages: ChatMessageItem[] = React.useMemo(() => {
    return messages.map((msg) => {
      const isMe = msg.sender_id === currentUser?.id;
      const extraContent =
        msg.shared_post || msg.shared_event || (msg.media_asset_ids && msg.media_asset_ids.length > 0) ? (
          <div className="wa-shared-stack">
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

            {msg.media_asset_ids && msg.media_asset_ids.length > 0 && (
              <div className="wa-media-stack">
                {msg.media_asset_ids.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt="Shared media"
                    className="wa-media-img"
                  />
                ))}
              </div>
            )}
          </div>
        ) : undefined;

      const primaryUrl =
        (msg.media_asset_ids && msg.media_asset_ids[0]) ||
        (msg.shared_event ? `/spaces/${msg.shared_event.slug || msg.shared_event.id}` : null) ||
        (msg.shared_post ? `/feed?post=${msg.shared_post.id}` : null);

      return {
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender.display_name,
        body: msg.body || "",
        createdAt: msg.created_at,
        reactions: localReactions[msg.id] || {},
        mediaAssetIds: msg.media_asset_ids || [],
        status: isMe ? "delivered" : undefined,
        extraContent,
        primaryUrl,
        isStarred: dmActions.starredIds.has(msg.id),
        isPinned: dmActions.pinnedMessageId === msg.id,
      };
    });
  }, [messages, currentUser?.id, localReactions, dmActions.starredIds, dmActions.pinnedMessageId]);

  const pinnedDmItem = normalizedDmMessages.find(
    (m) => m.id === dmActions.pinnedMessageId
  );

  // Helper to determine display title and avatar for a conversation
  const getConvDetails = (conv: ConversationResponse) => {
    if (conv.type === "group") {
      return {
        title: conv.title || "Group Conversation",
        handle: `${conv.participants.length} participants`,
        avatar: null,
        isGroup: true,
      };
    }
    const otherParticipant =
      conv.participants.find((p) => p.id !== currentUser?.id) ||
      conv.participants[0];
    return {
      title: otherParticipant?.display_name || "Direct Message",
      handle: otherParticipant?.username ? `@${otherParticipant.username}` : "",
      avatar: otherParticipant?.avatar_asset_id,
      isGroup: false,
      participant: otherParticipant,
    };
  };

  // Filter conversations by search
  const filteredConversations = conversations.filter((c) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    const details = getConvDetails(c);
    return (
      details.title.toLowerCase().includes(q) ||
      details.handle.toLowerCase().includes(q) ||
      (c.last_message?.body && c.last_message.body.toLowerCase().includes(q))
    );
  });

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
    <div className="mosaic-shell" style={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Header />

      <main
        style={{
          flex: 1,
          display: "flex",
          maxWidth: "1280px",
          width: "100%",
          margin: "0 auto",
          overflow: "hidden",
          borderTop: "1px solid var(--mosaic-color-border-subtle)",
        }}
      >
        {/* LEFT COLUMN: Conversation List */}
        <div
          style={{
            width: activeConvId ? undefined : "100%",
            maxWidth: "380px",
            minWidth: "280px",
            borderRight: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            flexDirection: "column",
            background: "var(--mosaic-color-surface)",
            height: "100%",
          }}
          className={activeConvId ? "messages-sidebar-hidden-mobile" : ""}
        >
          {/* Header & New Chat button */}
          <div
            style={{
              padding: "16px",
              borderBottom: "1px solid var(--mosaic-color-border-subtle)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
            }}
          >
            <h2 style={{ fontSize: "1.25rem", fontWeight: 800, margin: 0 }}>Messages</h2>
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsNewChatModalOpen(true)}
            >
              <Plus size={16} /> New Chat
            </Button>
          </div>

          {/* Search bar */}
          <div style={{ padding: "12px 16px", borderBottom: "1px solid var(--mosaic-color-border-subtle)" }}>
            <div className="mosaic-input-shell" style={{ padding: "7px 12px" }}>
              <Search size={16} style={{ color: "var(--mosaic-color-text-secondary)", flexShrink: 0 }} aria-hidden="true" />
              <input
                type="text"
                aria-label="Search conversations"
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ fontSize: "0.875rem" }}
              />
            </div>
          </div>

          {/* List items */}
          <div style={{ flex: 1, overflowY: "auto" }}>
            {loadingConvs ? (
              <div style={{ padding: "32px 16px", textAlign: "center", color: "var(--mosaic-color-text-muted)" }}>
                Loading conversations...
              </div>
            ) : filteredConversations.length === 0 ? (
              <div style={{ padding: "48px 16px", textAlign: "center" }}>
                <p style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.875rem", marginBottom: "16px" }}>
                  {searchQuery ? "No matching conversations found." : "No messages yet."}
                </p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsNewChatModalOpen(true)}
                >
                  <Plus size={15} /> Start a conversation
                </Button>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const details = getConvDetails(conv);
                const isSelected = conv.id === activeConvId;
                const lastMsg = conv.last_message;

                return (
                  <button
                    key={conv.id}
                    type="button"
                    onClick={() => {
                      setActiveConvId(conv.id);
                      router.replace(`/messages?conversation=${conv.id}`);
                    }}
                    style={{
                      display: "flex",
                      width: "100%",
                      textAlign: "left",
                      alignItems: "center",
                      gap: "12px",
                      padding: "12px 16px",
                      cursor: "pointer",
                      border: "none",
                      background: isSelected
                        ? "var(--mosaic-color-brand-subtle)"
                        : "transparent",
                      borderBottom: "1px solid var(--mosaic-color-border-subtle)",
                      transition: "background 0.15s ease",
                    }}
                  >
                    <div style={{ position: "relative" }}>
                      {details.isGroup ? (
                        <div
                          style={{
                            width: "44px",
                            height: "44px",
                            borderRadius: "50%",
                            background: "var(--mosaic-color-surface-raised)",
                            border: "1px solid var(--mosaic-color-border-subtle)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            color: "var(--mosaic-color-brand-primary)",
                          }}
                        >
                          <Users size={22} />
                        </div>
                      ) : (
                        <Avatar
                          name={details.title}
                          size="md"
                        />
                      )}
                      {conv.unread_count > 0 && (
                        <span
                          style={{
                            position: "absolute",
                            top: "-2px",
                            right: "-2px",
                            background: "var(--mosaic-color-brand-primary)",
                            color: "#fff",
                            fontSize: "0.6875rem",
                            fontWeight: 700,
                            borderRadius: "999px",
                            minWidth: "18px",
                            height: "18px",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: "0 4px",
                            border: "2px solid var(--mosaic-color-surface)",
                          }}
                        >
                          {conv.unread_count}
                        </span>
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "baseline",
                          marginBottom: "2px",
                        }}
                      >
                        <span
                          style={{
                            fontSize: "0.9375rem",
                            fontWeight: conv.unread_count > 0 ? 800 : 600,
                            color: "var(--mosaic-color-text-primary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {details.title}
                        </span>
                        {conv.last_message_at && (
                          <span
                            style={{
                              fontSize: "0.75rem",
                              color: "var(--mosaic-color-text-muted)",
                              flexShrink: 0,
                            }}
                          >
                            {new Date(conv.last_message_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        )}
                      </div>

                      <div
                        style={{
                          fontSize: "0.8125rem",
                          color:
                            conv.unread_count > 0
                              ? "var(--mosaic-color-text-primary)"
                              : "var(--mosaic-color-text-secondary)",
                          fontWeight: conv.unread_count > 0 ? 600 : 400,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {lastMsg ? (
                          <>
                            {lastMsg.sender_id === currentUser?.id ? "You: " : ""}
                            {lastMsg.shared_post_id ? "📌 Shared post" : ""}
                            {lastMsg.shared_event_id ? "🎉 Shared event" : ""}
                            {lastMsg.body || "Attachment"}
                          </>
                        ) : (
                          details.handle || "Start conversation"
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Active Chat Stream & Input */}
        <div
          style={{
            flex: 1,
            display: "flex",
            flexDirection: "column",
            background: "var(--mosaic-color-surface-sunken)",
            height: "100%",
            position: "relative",
          }}
          className={!activeConvId ? "messages-chat-hidden-mobile" : ""}
        >
          {activeConvId && activeConv ? (
            <>
              {/* Active Conversation Header */}
              {(() => {
                const details = getConvDetails(activeConv);
                return (
                  <div
                    style={{
                      padding: "12px 18px",
                      background: "var(--mosaic-color-surface)",
                      borderBottom: "1px solid var(--mosaic-color-border-subtle)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveConvId(null);
                          router.replace("/messages");
                        }}
                        style={{
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          color: "var(--mosaic-color-text-secondary)",
                          display: "flex",
                          alignItems: "center",
                          padding: "4px",
                        }}
                        className="messages-back-btn"
                        title="Back to conversations"
                      >
                        <ArrowLeft size={20} />
                      </button>

                      {details.isGroup ? (
                        <div
                          style={{
                            width: "38px",
                            height: "38px",
                            borderRadius: "50%",
                            background: "var(--mosaic-color-brand-subtle)",
                            color: "var(--mosaic-color-brand-primary)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Users size={18} />
                        </div>
                      ) : (
                        <Avatar
                          name={details.title}
                          size="sm"
                        />
                      )}

                      <div>
                        <div style={{ fontSize: "1rem", fontWeight: 700, color: "var(--mosaic-color-text-primary)" }}>
                          {details.title}
                        </div>
                        <div style={{ fontSize: "0.8125rem", color: "var(--mosaic-color-text-secondary)" }}>
                          {!details.isGroup && details.participant?.username ? (
                            <Link
                              href={`/${details.participant.username}`}
                              style={{ color: "var(--mosaic-color-brand-primary)", textDecoration: "none" }}
                            >
                              @{details.participant.username}
                            </Link>
                          ) : (
                            details.handle
                          )}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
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
                style={{
                  flex: 1,
                  overflowY: "auto",
                  padding: "20px 16px",
                  display: "flex",
                  flexDirection: "column",
                  gap: "14px",
                }}
              >
                {loadingMessages ? (
                  <div style={{ padding: "40px", textAlign: "center", color: "var(--mosaic-color-text-muted)" }}>
                    Loading messages...
                  </div>
                ) : messages.length === 0 ? (
                  <div style={{ textAlign: "center", padding: "64px 20px" }}>
                    <div
                      style={{
                        width: "48px",
                        height: "48px",
                        borderRadius: "50%",
                        background: "var(--mosaic-color-surface)",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: "12px",
                        color: "var(--mosaic-color-brand-primary)",
                      }}
                    >
                      <Sparkles size={24} />
                    </div>
                    <h3 style={{ fontSize: "1.125rem", fontWeight: 700, margin: "0 0 6px" }}>
                      Direct & Private Conversation
                    </h3>
                    <p style={{ fontSize: "0.875rem", color: "var(--mosaic-color-text-secondary)", margin: 0 }}>
                      Send a message or share an event post to break the ice!
                    </p>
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

                      return (
                        <React.Fragment key={item.id}>
                          {showDatePill && <DateSeparatorPill label={formatDatePill(item.createdAt)} />}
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
                              onStar={dmActions.toggleStar}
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
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        padding: "8px 12px",
                        background: "var(--mosaic-color-surface-sunken)",
                        borderTop: "1px solid var(--mosaic-color-border-subtle)",
                      }}
                    >
                      <input
                        type="url"
                        placeholder="Paste photo/image URL..."
                        value={attachUrl}
                        onChange={(e) => setAttachUrl(e.target.value)}
                        style={{
                          flex: 1,
                          background: "none",
                          border: "none",
                          outline: "none",
                          fontSize: "0.875rem",
                          color: "var(--mosaic-color-text-primary)",
                        }}
                      />
                      <Button
                        variant="primary"
                        size="sm"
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
                        onClick={() => setShowAttachInput(false)}
                      >
                        <X size={14} />
                      </Button>
                    </div>
                  )}

                  <ChatComposer
                    value={messageText}
                    onChange={setMessageText}
                    onSend={() => void handleSendMessage()}
                    isSending={sending}
                    placeholder="Type a message..."
                    replyingTo={replyingTo}
                    onCancelReply={() => setReplyingTo(null)}
                    attachments={attachments}
                    onRemoveAttachment={(idx) =>
                      setAttachments((prev) => prev.filter((_, i) => i !== idx))
                    }
                    onAttachClick={() => setShowAttachInput((v) => !v)}
                  />
                </div>
              )}
            </>
          ) : (
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--mosaic-color-text-secondary)",
                padding: "40px",
                textAlign: "center",
              }}
            >
              <div
                style={{
                  width: "64px",
                  height: "64px",
                  borderRadius: "50%",
                  background: "var(--mosaic-color-surface)",
                  color: "var(--mosaic-color-brand-primary)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: "16px",
                  boxShadow: "var(--mosaic-shadow-sm)",
                }}
              >
                <MessageSquare size={32} />
              </div>
              <h2 style={{ fontSize: "1.25rem", fontWeight: 700, margin: "0 0 8px", color: "var(--mosaic-color-text-primary)" }}>
                Your Messages
              </h2>
              <p style={{ maxWidth: "340px", fontSize: "0.875rem", lineHeight: 1.5, margin: "0 0 24px" }}>
                Select an existing conversation on the left or start a new chat with friends or teammates.
              </p>
              <Button
                variant="primary"
                onClick={() => setIsNewChatModalOpen(true)}
              >
                <Plus size={16} /> Start New Chat
              </Button>
            </div>
          )}
        </div>
      </main>

      {/* NEW CHAT MODAL */}
      {isNewChatModalOpen && (
        <NewChatModal
          onClose={() => setIsNewChatModalOpen(false)}
          onConversationCreated={(conv) => {
            setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
            setActiveConvId(conv.id);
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

      {/* Responsive mobile style overrides */}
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
    } catch (err: any) {
      setError(
        err.message ||
          "Failed to start conversation. Recipient may have blocked you or privacy settings prevent messaging."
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
        style={{
          maxWidth: "460px",
          overflow: "hidden",
        }}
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
              Create & Chat
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
