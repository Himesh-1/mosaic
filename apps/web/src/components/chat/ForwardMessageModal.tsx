"use client";

import React, { useEffect, useState } from "react";
import { ConversationResponse, SpaceSummary } from "@mosaic/contracts";
import { Check, Hash, MessageSquare, Search, Send, X } from "lucide-react";
import { api } from "../../lib/api";
import { useToast } from "../../context/ToastContext";

interface ForwardMessageModalProps {
  messages: { senderName: string; body: string; mediaAssetIds?: string[] }[];
  onClose: () => void;
}

export function ForwardMessageModal({
  messages,
  onClose,
}: ForwardMessageModalProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [spaces, setSpaces] = useState<SpaceSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sendingTargetId, setSendingTargetId] = useState<string | null>(null);
  const [sentTargetIds, setSentTargetIds] = useState<Set<string>>(new Set());

  const isOpen = messages.length > 0;

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setIsLoading(true);
    setSentTargetIds(new Set());
    Promise.all([
      api.getConversations().catch(() => [] as ConversationResponse[]),
      api.getMySpaces().catch(() => [] as SpaceSummary[]),
    ])
      .then(([convs, spaceList]) => {
        if (!active) return;
        setConversations(convs);
        setSpaces(spaceList.filter((s) => s.status === "active"));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const formattedBody = messages
    .map((m) =>
      messages.length > 1 ? `${m.senderName}: ${m.body}` : m.body || "Shared attachment"
    )
    .join("\n");

  const forwardPayloadText =
    messages.length === 1 && messages[0].body
      ? `↪ Forwarded from ${messages[0].senderName}:\n${messages[0].body}`
      : `↪ Forwarded messages:\n${formattedBody}`;

  const q = search.trim().toLowerCase();

  const filteredConvs = conversations.filter((c) => {
    const label =
      c.title ||
      c.participants.map((p) => p.display_name).join(", ") ||
      "Direct Message";
    return !q || label.toLowerCase().includes(q);
  });

  const filteredSpaces = spaces.filter(
    (s) => !q || s.title.toLowerCase().includes(q)
  );

  const handleForwardToConversation = async (conv: ConversationResponse) => {
    const key = `conv:${conv.id}`;
    if (sendingTargetId || sentTargetIds.has(key)) return;
    setSendingTargetId(key);
    try {
      const media = messages.flatMap((m) => m.mediaAssetIds || []);
      await api.sendConversationMessage(conv.id, {
        body: forwardPayloadText,
        media_asset_ids: media.length > 0 ? media : undefined,
      });
      setSentTargetIds((prev) => new Set(prev).add(key));
      showToast("Message forwarded!", "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to forward message.", "error");
    } finally {
      setSendingTargetId(null);
    }
  };

  const handleForwardToSpace = async (space: SpaceSummary) => {
    const key = `space:${space.id}`;
    if (sendingTargetId || sentTargetIds.has(key)) return;
    setSendingTargetId(key);
    try {
      const channels = await api.listChannels(space.id);
      const targetChannel =
        channels.find((c) => c.type === "chat" && c.name === "general") ||
        channels.find((c) => c.type === "chat") ||
        channels[0];
      if (!targetChannel) {
        showToast("This Space has no chat channels yet.", "error");
        return;
      }
      await api.sendChannelMessage(space.id, targetChannel.id, {
        body: forwardPayloadText,
      });
      setSentTargetIds((prev) => new Set(prev).add(key));
      showToast(`Forwarded to ${space.title} (#${targetChannel.name})!`, "success");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Failed to forward to Space.", "error");
    } finally {
      setSendingTargetId(null);
    }
  };

  return (
    <div className="mosaic-modal-backdrop" onClick={onClose}>
      <div
        className="mosaic-modal-panel"
        style={{ maxWidth: "440px", padding: "1.25rem" }}
        role="dialog"
        aria-modal="true"
        aria-label="Forward message"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: "12px",
          }}
        >
          <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
            Forward {messages.length > 1 ? `${messages.length} messages` : "message"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="btn-icon-sm"
            aria-label="Close forward modal"
          >
            <X size={16} />
          </button>
        </div>

        {/* Preview */}
        <div
          style={{
            padding: "8px 12px",
            borderRadius: "10px",
            background: "var(--mosaic-color-surface-sunken)",
            border: "1px solid var(--mosaic-color-border-subtle)",
            fontSize: "0.8125rem",
            color: "var(--mosaic-color-text-secondary)",
            marginBottom: "12px",
            maxHeight: "72px",
            overflow: "hidden",
            whiteSpace: "pre-wrap",
          }}
        >
          {forwardPayloadText}
        </div>

        {/* Search */}
        <div className="wa-emoji-pack-search-wrap" style={{ marginBottom: "12px" }}>
          <Search className="wa-emoji-pack-search-icon" size={14} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people or Spaces..."
            className="wa-emoji-pack-search"
            autoFocus
          />
        </div>

        <div style={{ maxHeight: "280px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "6px" }}>
          {isLoading ? (
            <div style={{ padding: "24px", textAlign: "center", fontSize: "0.85rem", color: "var(--mosaic-color-text-muted)" }}>
              Loading chats...
            </div>
          ) : (
            <>
              {filteredConvs.length > 0 && (
                <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "var(--mosaic-color-text-muted)", padding: "4px 4px 2px" }}>
                  Direct &amp; Group Chats
                </div>
              )}
              {filteredConvs.map((conv) => {
                const key = `conv:${conv.id}`;
                const sent = sentTargetIds.has(key);
                const label =
                  conv.title ||
                  conv.participants.map((p) => p.display_name).join(", ") ||
                  "Direct Message";
                return (
                  <div key={conv.id} className="wa-forward-row">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <MessageSquare size={15} style={{ flexShrink: 0, color: "var(--mosaic-color-brand-primary)" }} />
                      <span style={{ fontSize: "0.875rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {label}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={sendingTargetId === key || sent}
                      onClick={() => handleForwardToConversation(conv)}
                      className={`wa-forward-send-btn ${sent ? "sent" : ""}`}
                    >
                      {sent ? <Check size={14} /> : <Send size={13} />}
                      <span>{sent ? "Sent" : "Send"}</span>
                    </button>
                  </div>
                );
              })}

              {filteredSpaces.length > 0 && (
                <div style={{ fontSize: "0.7rem", fontWeight: 700, textTransform: "uppercase", color: "var(--mosaic-color-text-muted)", padding: "8px 4px 2px" }}>
                  Spaces
                </div>
              )}
              {filteredSpaces.map((space) => {
                const key = `space:${space.id}`;
                const sent = sentTargetIds.has(key);
                return (
                  <div key={space.id} className="wa-forward-row">
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                      <Hash size={15} style={{ flexShrink: 0, color: "var(--mosaic-color-brand-primary)" }} />
                      <span style={{ fontSize: "0.875rem", fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {space.title}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={sendingTargetId === key || sent}
                      onClick={() => handleForwardToSpace(space)}
                      className={`wa-forward-send-btn ${sent ? "sent" : ""}`}
                    >
                      {sent ? <Check size={14} /> : <Send size={13} />}
                      <span>{sent ? "Sent" : "Send"}</span>
                    </button>
                  </div>
                );
              })}

              {filteredConvs.length === 0 && filteredSpaces.length === 0 && (
                <div style={{ padding: "20px", textAlign: "center", fontSize: "0.85rem", color: "var(--mosaic-color-text-muted)" }}>
                  No matching chats or Spaces found.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
