"use client";

import React, { useState } from "react";
import { ArtifactResponse, MemberProfile } from "@mosaic/contracts";
import { ChatList } from "./chat/ChatList";
import { ChatComposer } from "./chat/ChatComposer";

interface ChatTabProps {
  messages: ArtifactResponse[];
  members: MemberProfile[];
  currentUserId?: string;
  isHost: boolean;
  isCompleted: boolean;
  typingUsers: string[];
  pinnedAnnouncement?: ArtifactResponse | null;
  onSendMessage: (text: string, replyToId?: string, mentions?: string[]) => Promise<void>;
  onEditMessage: (messageId: string, newText: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
  onToggleReaction: (messageId: string, emoji: string) => Promise<void>;
  onStartTyping: () => void;
  onStopTyping: () => void;
  chatBottomRef: React.RefObject<HTMLDivElement>;
  isSending: boolean;
  onOpenUpload?: () => void;
  onOpenPollModal?: () => void;
  onOpenAnnouncement?: () => void;
  onOpenSecretSanta?: () => void;
}

export function ChatTab({
  messages,
  members,
  currentUserId,
  isHost,
  isCompleted,
  typingUsers,
  pinnedAnnouncement,
  onSendMessage,
  onEditMessage,
  onDeleteMessage,
  onToggleReaction,
  onStartTyping,
  onStopTyping,
  chatBottomRef,
  isSending,
  onOpenUpload,
  onOpenPollModal,
  onOpenAnnouncement,
  onOpenSecretSanta,
}: ChatTabProps) {
  const [replyingTo, setReplyingTo] = useState<ArtifactResponse | null>(null);

  const handleReply = (msg: ArtifactResponse) => {
    setReplyingTo(msg);
  };

  const handleCancelReply = () => {
    setReplyingTo(null);
  };

  const handleSendAndClearReply = async (text: string, replyToId?: string, mentions?: string[]) => {
    await onSendMessage(text, replyToId, mentions);
    setReplyingTo(null);
  };

  return (
    <div className="chat-tab-container">
      <ChatList
        messages={messages}
        pinnedAnnouncement={pinnedAnnouncement}
        currentUserId={currentUserId}
        isHost={isHost}
        isCompleted={isCompleted}
        typingUsers={typingUsers}
        onReply={handleReply}
        onEdit={onEditMessage}
        onDelete={onDeleteMessage}
        onToggleReaction={onToggleReaction}
        chatBottomRef={chatBottomRef}
      />

      <ChatComposer
        replyingTo={replyingTo}
        onCancelReply={handleCancelReply}
        onSendMessage={handleSendAndClearReply}
        members={members}
        onStartTyping={onStartTyping}
        onStopTyping={onStopTyping}
        isSending={isSending}
        disabled={isCompleted}
        onOpenUpload={onOpenUpload}
        onOpenPollModal={onOpenPollModal}
        onOpenAnnouncement={onOpenAnnouncement}
        onOpenSecretSanta={onOpenSecretSanta}
      />
    </div>
  );
}
