"use client";

import React, { useState, useEffect, useRef } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Hash,
  Megaphone,
  Plus,
  Search,
  Users,
  CornerDownRight,
  X,
  Volume2,
  FileText,
  ShieldAlert,
  Star,
} from "lucide-react";
import {
  ChannelMessageResponse,
  ChannelResponse,
  MemberProfile,
} from "@mosaic/contracts";
import { api } from "../../../../lib/api";
import { Avatar } from "../../../../components/Avatar";
import { Button } from "../../../../components/Button";
import { useToast } from "../../../../context/ToastContext";
import { VoiceRoom } from "./chat/VoiceRoom";
import { ChatBubble, DateSeparatorPill } from "../../../../components/chat/ChatBubble";
import { ChatComposer } from "../../../../components/chat/ChatComposer";
import { ChatSearchBar } from "../../../../components/chat/ChatSearchBar";
import { ScrollToBottomButton } from "../../../../components/chat/ScrollToBottomButton";
import { ChatSelectionBar, PinnedMessageBar } from "../../../../components/chat/ChatOverlays";
import { ForwardMessageModal } from "../../../../components/chat/ForwardMessageModal";
import { MessageInfoModal } from "../../../../components/chat/MessageInfoModal";
import { useChatMessageActions } from "../../../../components/chat/useChatMessageActions";
import {
  ChatMessageItem,
  formatDatePill,
  isSameDay,
  shouldGroupWithPrevious,
} from "../../../../components/chat/types";

interface LiveChatProps {
  spaceId: string;
  members: MemberProfile[];
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  onOpenUpload?: () => void;
  onOpenPollModal?: () => void;
  onOpenAnnouncement?: () => void;
  onNavigateToTeams?: () => void;
}

const COMMON_EMOJIS = ["👍", "❤️", "🚀", "🔥", "🎉", "👏"];

export function LiveChat({
  spaceId,
  members,
  currentUserId,
  isHost,
  isCompleted,
  onOpenUpload,
  onOpenPollModal,
  onOpenAnnouncement,
  onNavigateToTeams,
}: LiveChatProps) {
  const queryClient = useQueryClient();
  const { showToast, toast } = useToast();
  const [activeChannelId, setActiveChannelId] = useState<string | null>(null);
  const [inputText, setInputText] = useState("");
  const [replyingTo, setReplyingTo] = useState<ChannelMessageResponse | null>(null);
  const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
  const [newChannelName, setNewChannelName] = useState("");
  const [newChannelType, setNewChannelType] = useState("chat");
  const [newChannelTopic, setNewChannelTopic] = useState("");
  const [isCreatingChannel, setIsCreatingChannel] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isScrolledUp, setIsScrolledUp] = useState(false);
  const [unreadWhileScrolled, setUnreadWhileScrolled] = useState(0);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);
  const prevMsgCountRef = useRef<number>(0);

  // Close create-channel modal on Escape
  useEffect(() => {
    if (!isCreateChannelOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsCreateChannelOpen(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isCreateChannelOpen]);

  // 1. Fetch Channels for the space
  const { data: channels = [], isLoading: isChannelsLoading } = useQuery<ChannelResponse[]>({
    queryKey: ["space-channels", spaceId],
    queryFn: () => api.listChannels(spaceId),
    staleTime: 1000 * 30,
  });

  // Automatically select the first channel once loaded
  useEffect(() => {
    if (channels.length > 0 && !activeChannelId) {
      // Prefer announcements or general if present, else first
      const defaultCh =
        channels.find((c) => c.name === "announcements") ||
        channels.find((c) => c.name === "general") ||
        channels[0];
      setActiveChannelId(defaultCh.id);
    }
  }, [channels, activeChannelId]);

  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];

  const currentMember = members.find((m) => m.user_id === currentUserId);
  const currentUserObj = currentMember
    ? { id: currentMember.user_id, display_name: currentMember.display_name, avatar_asset_id: currentMember.avatar_asset_id }
    : currentUserId
      ? { id: currentUserId, display_name: "You" }
      : undefined;

  // 2. Fetch Messages for active channel
  const {
    data: messages = [],
    isLoading: isMessagesLoading,
  } = useQuery<ChannelMessageResponse[]>({
    queryKey: ["channel-messages", spaceId, activeChannel?.id],
    queryFn: () =>
      activeChannel ? api.listChannelMessages(spaceId, activeChannel.id) : Promise.resolve([]),
    enabled: Boolean(activeChannel?.id) && activeChannel?.type !== "voice",
    refetchInterval: 5000,
  });

  // Scroll to bottom on new messages
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // 3. Send Message Mutation
  const sendMutation = useMutation({
    mutationFn: async (text: string) => {
      if (!activeChannel) return;
      return api.sendChannelMessage(spaceId, activeChannel.id, {
        body: text,
        reply_to_id: replyingTo ? replyingTo.id : undefined,
      });
    },
    onSuccess: () => {
      setInputText("");
      setReplyingTo(null);
      void queryClient.invalidateQueries({
        queryKey: ["channel-messages", spaceId, activeChannel?.id],
      });
    },
  });

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim() || sendMutation.isPending) return;
    sendMutation.mutate(inputText.trim());
  };

  // 4. Toggle Reaction Mutation
  const toggleReactionMutation = useMutation({
    mutationFn: async ({ messageId, emoji }: { messageId: string; emoji: string }) => {
      if (!activeChannel) return;
      return api.toggleChannelReaction(spaceId, activeChannel.id, messageId, emoji);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["channel-messages", spaceId, activeChannel?.id],
      });
    },
  });

  // 4b. Delete Channel Message Mutation
  const deleteMessageMutation = useMutation({
    mutationFn: async (messageId: string) => {
      if (!activeChannel) return;
      return api.deleteChannelMessage(spaceId, activeChannel.id, messageId);
    },
    onSuccess: () => {
      showToast("Message deleted", "info");
      void queryClient.invalidateQueries({
        queryKey: ["channel-messages", spaceId, activeChannel?.id],
      });
    },
    onError: (err: unknown) => {
      showToast(err instanceof Error ? err.message : "Could not delete message", "error");
    },
  });

  const memberNamesById = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const m of members) {
      map[m.user_id] = m.display_name;
    }
    return map;
  }, [members]);

  const chatActions = useChatMessageActions({
    scopeKey: `space_${spaceId}_${activeChannel?.id || "default"}`,
    showToast,
    onDeleteMessage: async (messageId) => {
      await deleteMessageMutation.mutateAsync(messageId);
    },
  });

  // 5. Create Channel Mutation
  const handleCreateChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newChannelName.trim()) return;
    setIsCreatingChannel(true);
    try {
      const created = await api.createChannel(spaceId, {
        name: newChannelName.trim(),
        type: newChannelType,
        topic: newChannelTopic.trim() || undefined,
      });
      setIsCreateChannelOpen(false);
      setNewChannelName("");
      setNewChannelTopic("");
      setNewChannelType("chat");
      await queryClient.invalidateQueries({ queryKey: ["space-channels", spaceId] });
      setActiveChannelId(created.id);
    } catch (err: any) {
      toast.error(err?.message || "Failed to create channel");
    } finally {
      setIsCreatingChannel(false);
    }
  };

  const normalizedMessages: ChatMessageItem[] = React.useMemo(() => {
    return messages.map((msg) => {
      const replyMsg = msg.reply_to_id
        ? messages.find((m) => m.id === msg.reply_to_id)
        : null;
      return {
        id: msg.id,
        senderId: msg.sender_id,
        senderName: msg.sender?.display_name || "Space Member",
        senderAvatarAssetId: msg.sender?.avatar_asset_id ?? null,
        body: msg.body,
        createdAt: msg.created_at,
        reactions: msg.reactions || {},
        mediaAssetIds: msg.media_asset_ids || [],
        status: msg.sender_id === currentUserId ? "delivered" : undefined,
        isStarred: chatActions.starredIds.has(msg.id),
        isPinned: chatActions.pinnedMessageId === msg.id,
        replyTo: replyMsg
          ? {
              id: replyMsg.id,
              senderName: replyMsg.sender?.display_name || "Member",
              body: replyMsg.body,
            }
          : null,
      };
    });
  }, [messages, currentUserId, chatActions.starredIds, chatActions.pinnedMessageId]);

  const pinnedMessageItem = normalizedMessages.find(
    (m) => m.id === chatActions.pinnedMessageId
  );

  const jumpToMessage = (targetId: string) => {
    const el = document.getElementById(`chat-msg-${targetId}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMsgId(targetId);
      setTimeout(() => setHighlightedMsgId(null), 1800);
    }
  };

  const isAnnouncement = activeChannel?.type === "announcement";
  const cannotPost = isAnnouncement && !isHost;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "min(680px, calc(100dvh - 210px))",
        minHeight: "360px",
        background: "var(--mosaic-color-surface-card)",
        borderRadius: "var(--mosaic-radius-lg)",
        border: "1px solid var(--mosaic-color-border-card)",
        boxShadow: "var(--mosaic-shadow-sm)",
        overflow: "hidden",
      }}
    >
      {/* --- Topic Channel Switcher Bar --- */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: "0.5rem",
          padding: "0.6rem 0.85rem",
          background: "var(--mosaic-color-surface-sunken)",
          borderBottom: "1px solid var(--mosaic-color-border-subtle)",
          overflowX: "auto",
        }}
      >
        <span
          style={{
            fontSize: "0.75rem",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.05em",
            color: "var(--mosaic-color-text-muted)",
            marginRight: "0.25rem",
            whiteSpace: "nowrap",
          }}
        >
          Channels:
        </span>

        {channels.map((ch) => {
          const isActive = ch.id === activeChannel?.id;
          const isAnnounce = ch.type === "announcement";
          const isVoice = ch.type === "voice";

          return (
            <button
              key={ch.id}
              onClick={() => {
                setActiveChannelId(ch.id);
                setReplyingTo(null);
              }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
                padding: "0.35rem 0.75rem",
                borderRadius: "var(--mosaic-radius-md)",
                fontSize: "0.85rem",
                fontWeight: isActive ? 700 : 500,
                color: isActive
                  ? isAnnounce
                    ? "var(--mosaic-color-status-warning)"
                    : "var(--mosaic-color-brand-primary)"
                  : "var(--mosaic-color-text-secondary)",
                background: isActive
                  ? isAnnounce
                    ? "var(--mosaic-color-status-warning-subtle)"
                    : "var(--mosaic-color-brand-subtle)"
                  : "transparent",
                border: isActive
                  ? isAnnounce
                    ? "1px solid var(--mosaic-color-status-warning)"
                    : "1px solid var(--mosaic-color-brand-primary)"
                  : "1px solid transparent",
                cursor: "pointer",
                whiteSpace: "nowrap",
                transition: "all 0.15s ease",
              }}
            >
              {isAnnounce ? (
                <Megaphone size={14} style={{ color: "var(--mosaic-color-status-warning)" }} />
              ) : isVoice ? (
                <Volume2 size={14} />
              ) : (
                <Hash size={14} opacity={0.75} />
              )}
              <span>{ch.name}</span>
              {isAnnounce && (
                <span
                  style={{
                    fontSize: "0.65rem",
                    padding: "0.1rem 0.35rem",
                    background: "var(--mosaic-color-status-warning-subtle)",
                    color: "var(--mosaic-color-status-warning)",
                    borderRadius: "4px",
                    fontWeight: 700,
                  }}
                >
                  OFFICIAL
                </span>
              )}
            </button>
          );
        })}

        {/* "+ Channel" button for hosts */}
        {isHost && (
          <button
            onClick={() => setIsCreateChannelOpen(true)}
            title="Create a new topic channel"
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "0.25rem",
              padding: "0.35rem 0.6rem",
              borderRadius: "var(--mosaic-radius-md)",
              fontSize: "0.8rem",
              fontWeight: 600,
              color: "var(--mosaic-color-brand-primary)",
              background: "var(--mosaic-color-brand-subtle)",
              border: "1px dashed var(--mosaic-color-brand-primary)",
              cursor: "pointer",
              whiteSpace: "nowrap",
              marginLeft: "auto",
            }}
          >
            <Plus size={14} />
            <span>Channel</span>
          </button>
        )}
      </div>

      {/* --- Active Channel Header & Topic --- */}
      {activeChannel && (
        <div
          style={{
            padding: "0.55rem 1rem",
            background: "var(--mosaic-color-surface-card)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "1rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", minWidth: 0 }}>
            {activeChannel.type === "announcement" ? (
              <Megaphone size={16} style={{ color: "var(--mosaic-color-status-warning)", flexShrink: 0 }} />
            ) : activeChannel.type === "voice" ? (
              <Volume2 size={16} style={{ color: "var(--mosaic-color-status-success)", flexShrink: 0 }} />
            ) : (
              <Hash size={16} style={{ color: "var(--mosaic-color-brand-primary)", flexShrink: 0 }} />
            )}
            <strong style={{ fontSize: "0.95rem", color: "var(--mosaic-color-text-primary)" }}>
              {activeChannel.name}
            </strong>
            {activeChannel.topic && (
              <span
                style={{
                  fontSize: "0.8rem",
                  color: "var(--mosaic-color-text-secondary)",
                  borderLeft: "1px solid var(--mosaic-color-border-subtle)",
                  paddingLeft: "0.5rem",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {activeChannel.topic}
              </span>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
            {activeChannel.name === "team-formation" && onNavigateToTeams && (
              <button
                type="button"
                onClick={onNavigateToTeams}
                style={{
                  fontSize: "0.8rem",
                  color: "var(--mosaic-color-brand-primary)",
                  background: "var(--mosaic-color-brand-subtle)",
                  border: "1px solid var(--mosaic-color-brand-primary)",
                  padding: "0.25rem 0.6rem",
                  borderRadius: "6px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "0.3rem",
                }}
              >
                <Users size={13} />
                <span>View Teams & Formation →</span>
              </button>
            )}
            {activeChannel.type !== "voice" && messages.length > 0 && (
              <button
                type="button"
                onClick={() => chatActions.setShowStarredOnly((v) => !v)}
                className={`wa-sticky-search-btn ${chatActions.showStarredOnly ? "active" : ""}`}
                title="Show starred messages"
                aria-label="Filter starred messages"
              >
                <Star
                  className="wa-sticky-search-icon"
                  fill={chatActions.showStarredOnly ? "currentColor" : "none"}
                />
                <span className="wa-sticky-search-label">
                  {chatActions.showStarredOnly ? "Starred" : "Starred"}
                </span>
              </button>
            )}
            {activeChannel.type !== "voice" && !isSearchOpen && messages.length > 0 && (
              <button
                type="button"
                onClick={() => setIsSearchOpen(true)}
                className="wa-sticky-search-btn"
                title="Search messages"
                aria-label="Search messages"
              >
                <Search className="wa-sticky-search-icon" />
                <span className="wa-sticky-search-label">Search</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* --- Main Channel Area: Voice Room vs Text Channel --- */}
      {activeChannel?.type === "voice" ? (
        <VoiceRoom
          spaceId={spaceId}
          channel={activeChannel}
          currentUser={currentUserObj}
          members={members}
          isHost={isHost}
        />
      ) : (
        <>
          {/* --- Announcement Restriction Banner for Non-Hosts --- */}
          {cannotPost && (
            <div
              style={{
                background: "var(--mosaic-color-status-warning-subtle)",
                borderBottom: "1px solid var(--mosaic-color-border-subtle)",
                padding: "0.6rem 1rem",
                display: "flex",
                alignItems: "center",
                gap: "0.6rem",
                color: "var(--mosaic-color-status-warning)",
                fontSize: "0.85rem",
              }}
            >
              <ShieldAlert size={16} style={{ flexShrink: 0 }} />
              <span>Only event organizers and hosts can post announcements.</span>
            </div>
          )}

          {/* --- In-Chat Search Bar --- */}
          {isSearchOpen && (
            <ChatSearchBar
              value={searchQuery}
              onChange={setSearchQuery}
              onClose={() => setIsSearchOpen(false)}
              matchCount={
                searchQuery.trim()
                  ? messages.filter((m) =>
                      m.body.toLowerCase().includes(searchQuery.trim().toLowerCase())
                    ).length
                  : undefined
              }
              placeholder={`Search #${activeChannel?.name || "channel"}...`}
            />
          )}

          {/* --- Pinned Message Banner --- */}
          <PinnedMessageBar
            message={pinnedMessageItem}
            onJump={jumpToMessage}
            onUnpin={chatActions.clearPin}
          />

          {/* --- Messages Stream --- */}
          <div className="wa-stream-wrap">
            <div
              ref={chatScrollRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
                const scrolledUp = distFromBottom > 120;
                setIsScrolledUp(scrolledUp);
                if (!scrolledUp) setUnreadWhileScrolled(0);
              }}
              className="wa-scroll-area"
            >
            {isMessagesLoading ? (
              <div style={{ textAlign: "center", padding: "2rem", color: "var(--mosaic-color-text-muted)", fontSize: "0.9rem" }}>
                Loading #{activeChannel?.name || "channel"} messages...
              </div>
            ) : messages.length === 0 ? (
              <div
                style={{
                  textAlign: "center",
                  margin: "auto",
                  padding: "2rem",
                  maxWidth: "400px",
                  color: "var(--mosaic-color-text-secondary)",
                }}
              >
                <div
                  style={{
                    width: "48px",
                    height: "48px",
                    borderRadius: "50%",
                    background: isAnnouncement
                      ? "var(--mosaic-color-status-warning-subtle)"
                      : "var(--mosaic-color-brand-subtle)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    margin: "0 auto 0.75rem auto",
                  }}
                >
                  {isAnnouncement ? (
                    <Megaphone size={24} style={{ color: "var(--mosaic-color-status-warning)" }} />
                  ) : (
                    <Hash size={24} style={{ color: "var(--mosaic-color-brand-primary)" }} />
                  )}
                </div>
                <h3 style={{ fontSize: "1.1rem", color: "var(--mosaic-color-text-primary)", marginBottom: "0.25rem" }}>
                  Welcome to #{activeChannel?.name || "chat"}!
                </h3>
                <p style={{ fontSize: "0.85rem", lineHeight: 1.4 }}>
                  {isAnnouncement
                    ? "This is the official announcements channel. Important updates will be broadcast here."
                    : "This is the start of the channel. Send a message to get the conversation going!"}
                </p>
              </div>
            ) : (
              (() => {
                const filteredNormalized = normalizedMessages.filter((item) => {
                  if (chatActions.showStarredOnly && !chatActions.starredIds.has(item.id)) {
                    return false;
                  }
                  if (searchQuery.trim()) {
                    const q = searchQuery.toLowerCase();
                    return (
                      item.body.toLowerCase().includes(q) ||
                      item.senderName.toLowerCase().includes(q)
                    );
                  }
                  return true;
                });

                if (filteredNormalized.length === 0) {
                  return (
                    <div className="wa-search-empty">
                      {chatActions.showStarredOnly
                        ? "No starred messages yet. Right-click a message and choose Star."
                        : `No messages matching "${searchQuery}"`}
                    </div>
                  );
                }

                return filteredNormalized.map((item, idx) => {
                  const prev = idx > 0 ? filteredNormalized[idx - 1] : undefined;
                  const showDatePill = !prev || !isSameDay(prev.createdAt, item.createdAt);
                  const isGrouped = shouldGroupWithPrevious(item, prev);
                  const rawMsg = messages.find((m) => m.id === item.id);
                  const canDeleteMsg = !isCompleted && (item.senderId === currentUserId || isHost);

                  return (
                    <React.Fragment key={item.id}>
                      {showDatePill && <DateSeparatorPill label={formatDatePill(item.createdAt)} />}
                      <div id={`chat-msg-${item.id}`}>
                        <ChatBubble
                          message={item}
                          isOwn={item.senderId === currentUserId}
                          isGrouped={isGrouped}
                          isHighlighted={highlightedMsgId === item.id}
                          searchQuery={searchQuery}
                          currentUserId={currentUserId}
                          showSenderName={true}
                          canDelete={canDeleteMsg}
                          isStarred={chatActions.starredIds.has(item.id)}
                          isPinned={chatActions.pinnedMessageId === item.id}
                          selectionMode={chatActions.selectionMode}
                          isSelected={chatActions.selectedIds.has(item.id)}
                          onToggleSelect={chatActions.toggleSelectId}
                          onReply={!cannotPost && rawMsg ? () => setReplyingTo(rawMsg) : undefined}
                          onReact={
                            !isCompleted
                              ? (messageId, emoji) =>
                                  toggleReactionMutation.mutate({ messageId, emoji })
                              : undefined
                          }
                          onDelete={
                            canDeleteMsg
                              ? (messageId) => deleteMessageMutation.mutate(messageId)
                              : undefined
                          }
                          onInfo={chatActions.setInfoMessage}
                          onCopy={chatActions.copyMessage}
                          onForward={(m) => chatActions.setForwardMessages([m])}
                          onPin={chatActions.togglePin}
                          onStar={chatActions.toggleStar}
                          onEnterSelectMode={chatActions.enterSelectMode}
                          onSaveAs={chatActions.saveAsMessage}
                          onShare={chatActions.shareMessage}
                          onOpenWith={chatActions.openWithMessage}
                          onJumpToMessage={jumpToMessage}
                        />
                      </div>
                    </React.Fragment>
                  );
                });
              })()
            )}
            <div ref={chatBottomRef} />
          </div>

          <ScrollToBottomButton
            visible={isScrolledUp}
            unreadCount={unreadWhileScrolled}
            onClick={() => {
              chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
              setUnreadWhileScrolled(0);
            }}
          />
          </div>

          {/* --- Composer or Multi-Select Action Bar --- */}
          {chatActions.selectionMode ? (
            <ChatSelectionBar
              selectedCount={chatActions.selectedIds.size}
              canDeleteAny={
                !isCompleted &&
                normalizedMessages.some(
                  (m) =>
                    chatActions.selectedIds.has(m.id) &&
                    (m.senderId === currentUserId || isHost)
                )
              }
              onCopy={() => chatActions.copySelected(normalizedMessages)}
              onStar={chatActions.starSelected}
              onForward={() => chatActions.forwardSelected(normalizedMessages)}
              onDelete={() =>
                chatActions.deleteSelected(
                  normalizedMessages,
                  (m) => !isCompleted && (m.senderId === currentUserId || isHost)
                )
              }
              onCancel={chatActions.exitSelectMode}
            />
          ) : cannotPost ? (
            <div
              style={{
                padding: "0.75rem 1rem",
                background: "var(--mosaic-color-surface-sunken)",
                borderTop: "1px solid var(--mosaic-color-border-subtle)",
              }}
            >
              <div
                style={{
                  padding: "0.6rem",
                  textAlign: "center",
                  color: "var(--mosaic-color-text-secondary)",
                  fontSize: "0.85rem",
                  background: "var(--mosaic-color-surface-card)",
                  borderRadius: "6px",
                }}
              >
                Posting is restricted to event organizers and hosts in #{activeChannel?.name}.
              </div>
            </div>
          ) : (
            <ChatComposer
              value={inputText}
              onChange={setInputText}
              onSend={() => {
                if (!inputText.trim() || !activeChannel?.id || isCompleted) return;
                sendMutation.mutate(inputText.trim());
              }}
              disabled={isCompleted}
              isSending={sendMutation.isPending}
              placeholder={`Message #${activeChannel?.name || "channel"}...`}
              replyingTo={
                replyingTo
                  ? {
                      id: replyingTo.id,
                      senderName: replyingTo.sender?.display_name || "Member",
                      body: replyingTo.body,
                    }
                  : null
              }
              onCancelReply={() => setReplyingTo(null)}
              onAttachClick={onOpenUpload}
              onVoiceNoteRecorded={(res) => {
                if (!activeChannel?.id || isCompleted) return;
                sendMutation.mutate(`🎤 Voice note (${res.durationSeconds}s)`);
              }}
            />
          )}
        </>
      )}

      {/* --- "+ Channel" Host Modal --- */}
      {isCreateChannelOpen && (
        <div
          className="mosaic-modal-backdrop"
          style={{ zIndex: 1000 }}
        >
          <div
            className="mosaic-modal-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-channel-title"
            style={{
              padding: "1.5rem",
              maxWidth: "440px",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
              <h3 id="create-channel-title" style={{ fontSize: "1.1rem", fontWeight: 700, margin: 0 }}>Create Topic Channel</h3>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setIsCreateChannelOpen(false)}
                className="mosaic-clear-icon-btn"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateChannel} style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, marginBottom: "0.35rem" }}>
                  Channel Name
                </label>
                <div style={{ display: "flex", alignItems: "center", background: "var(--mosaic-color-surface-sunken)", border: "1px solid var(--mosaic-color-border-card)", borderRadius: "6px", padding: "0 0.5rem" }}>
                  <span style={{ color: "var(--mosaic-color-text-muted)", fontWeight: 600 }}>#</span>
                  <input
                    type="text"
                    value={newChannelName}
                    onChange={(e) => setNewChannelName(e.target.value.toLowerCase().replace(/\s+/g, "-"))}
                    placeholder="e.g. dev-discussions, resources"
                    required
                    style={{
                      flex: 1,
                      padding: "0.55rem 0.5rem",
                      background: "transparent",
                      border: "none",
                      color: "var(--mosaic-color-text-primary)",
                      outline: "none",
                      fontSize: "0.9rem",
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, marginBottom: "0.35rem" }}>
                  Channel Type
                </label>
                <select
                  value={newChannelType}
                  onChange={(e) => setNewChannelType(e.target.value)}
                  className="mosaic-field"
                  style={{ width: "100%", padding: "0.55rem 0.75rem", fontSize: "0.9rem" }}
                >
                  <option value="chat">Chat (General discussion)</option>
                  <option value="announcement">Announcement (Only hosts can post)</option>
                  <option value="voice">Voice Room (Audio huddle)</option>
                </select>
              </div>

              <div>
                <label style={{ display: "block", fontSize: "0.85rem", fontWeight: 600, marginBottom: "0.35rem" }}>
                  Topic / Description (Optional)
                </label>
                <input
                  type="text"
                  value={newChannelTopic}
                  onChange={(e) => setNewChannelTopic(e.target.value)}
                  placeholder="What is this channel for?"
                  className="mosaic-field"
                  style={{ width: "100%", padding: "0.55rem 0.75rem", fontSize: "0.9rem" }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "0.5rem" }}>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsCreateChannelOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={!newChannelName.trim() || isCreatingChannel}
                >
                  {isCreatingChannel ? "Creating..." : "Create Channel"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Message Info & Forward Modals */}
      <MessageInfoModal
        message={chatActions.infoMessage}
        memberNamesById={memberNamesById}
        onClose={() => chatActions.setInfoMessage(null)}
      />
      <ForwardMessageModal
        messages={chatActions.forwardMessages}
        onClose={() => chatActions.setForwardMessages([])}
      />
    </div>
  );
}
