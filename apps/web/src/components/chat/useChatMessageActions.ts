"use client";

import { useCallback, useEffect, useState } from "react";
import { extractFirstUrl } from "./MessageContextMenu";
import { ChatMessageItem } from "./types";

interface UseChatMessageActionsOptions {
  scopeKey: string;
  showToast: (message: string, type?: "success" | "error" | "info" | "warning") => void;
  onDeleteMessage?: (messageId: string) => Promise<void> | void;
}

export function useChatMessageActions({
  scopeKey,
  showToast,
  onDeleteMessage,
}: UseChatMessageActionsOptions) {
  const starredStorageKey = `mosaic_starred_${scopeKey}`;
  const pinnedStorageKey = `mosaic_pinned_${scopeKey}`;

  const [starredIds, setStarredIds] = useState<Set<string>>(new Set());
  const [pinnedMessageId, setPinnedMessageId] = useState<string | null>(null);
  const [showStarredOnly, setShowStarredOnly] = useState(false);
  const [infoMessage, setInfoMessage] = useState<ChatMessageItem | null>(null);
  const [forwardMessages, setForwardMessages] = useState<ChatMessageItem[]>([]);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Load persisted stars & pinned message when scope changes
  useEffect(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
    setShowStarredOnly(false);
    if (typeof window === "undefined") return;
    try {
      const rawStarred = window.localStorage.getItem(starredStorageKey);
      const parsed = rawStarred ? JSON.parse(rawStarred) : [];
      setStarredIds(new Set(Array.isArray(parsed) ? parsed : []));
    } catch {
      setStarredIds(new Set());
    }
    try {
      const rawPinned = window.localStorage.getItem(pinnedStorageKey);
      setPinnedMessageId(rawPinned || null);
    } catch {
      setPinnedMessageId(null);
    }
  }, [starredStorageKey, pinnedStorageKey]);

  const persistStarred = useCallback(
    (next: Set<string>) => {
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(starredStorageKey, JSON.stringify(Array.from(next)));
      } catch {
        // ignore storage errors
      }
    },
    [starredStorageKey]
  );

  const toggleStar = useCallback(
    (msg: ChatMessageItem) => {
      setStarredIds((prev) => {
        const next = new Set(prev);
        if (next.has(msg.id)) {
          next.delete(msg.id);
          showToast("Removed from starred", "info");
        } else {
          next.add(msg.id);
          showToast("Message starred ★", "success");
        }
        persistStarred(next);
        return next;
      });
    },
    [persistStarred, showToast]
  );

  const togglePin = useCallback(
    (msg: ChatMessageItem) => {
      setPinnedMessageId((prev) => {
        const next = prev === msg.id ? null : msg.id;
        if (typeof window !== "undefined") {
          try {
            if (next) window.localStorage.setItem(pinnedStorageKey, next);
            else window.localStorage.removeItem(pinnedStorageKey);
          } catch {
            // ignore storage errors
          }
        }
        showToast(next ? "Message pinned to top" : "Message unpinned", "info");
        return next;
      });
    },
    [pinnedStorageKey, showToast]
  );

  const clearPin = useCallback(() => {
    setPinnedMessageId(null);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(pinnedStorageKey);
      } catch {
        // ignore
      }
    }
  }, [pinnedStorageKey]);

  const copyMessage = useCallback(
    async (msg: ChatMessageItem) => {
      const text = msg.body?.trim() || msg.primaryUrl || "";
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        showToast("Copied to clipboard", "success");
      } catch {
        showToast("Could not copy to clipboard", "error");
      }
    },
    [showToast]
  );

  const shareMessage = useCallback(
    async (msg: ChatMessageItem) => {
      const url = msg.primaryUrl || extractFirstUrl(msg.body) || undefined;
      const text = msg.body || "";
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({
            title: `Message from ${msg.senderName}`,
            text,
            url,
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === "AbortError") return;
        }
      }
      await copyMessage(msg);
    },
    [copyMessage]
  );

  const saveAsMessage = useCallback(
    (msg: ChatMessageItem) => {
      const voiceMatch = msg.body?.match(/^🎙️ \[Voice Note \d+s\]\((.+)\)$/);
      const url =
        msg.primaryUrl ||
        (msg.mediaAssetIds && msg.mediaAssetIds[0]) ||
        voiceMatch?.[1] ||
        extractFirstUrl(msg.body);
      if (!url) {
        showToast("No downloadable media found in this message.", "info");
        return;
      }
      const a = document.createElement("a");
      a.href = url;
      a.download = msg.downloadName || (voiceMatch ? "voice-note.webm" : `mosaic-attachment-${msg.id.slice(0, 6)}`);
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("Download started", "success");
    },
    [showToast]
  );

  const openWithMessage = useCallback(
    (msg: ChatMessageItem) => {
      const url = msg.primaryUrl || extractFirstUrl(msg.body);
      if (!url) return;
      window.open(url, "_blank", "noopener,noreferrer");
    },
    []
  );

  const enterSelectMode = useCallback((msg: ChatMessageItem) => {
    setSelectionMode(true);
    setSelectedIds(new Set([msg.id]));
  }, []);

  const toggleSelectId = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const exitSelectMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const copySelected = useCallback(
    async (allMessages: ChatMessageItem[]) => {
      const chosen = allMessages.filter((m) => selectedIds.has(m.id));
      if (chosen.length === 0) return;
      const text = chosen
        .map((m) => `[${m.senderName}]: ${m.body}`)
        .join("\n");
      try {
        await navigator.clipboard.writeText(text);
        showToast(`Copied ${chosen.length} message${chosen.length === 1 ? "" : "s"}`, "success");
        exitSelectMode();
      } catch {
        showToast("Could not copy messages", "error");
      }
    },
    [selectedIds, exitSelectMode, showToast]
  );

  const starSelected = useCallback(() => {
    if (selectedIds.size === 0) return;
    setStarredIds((prev) => {
      const next = new Set(prev);
      selectedIds.forEach((id) => next.add(id));
      persistStarred(next);
      return next;
    });
    showToast(`Starred ${selectedIds.size} message${selectedIds.size === 1 ? "" : "s"} ★`, "success");
    exitSelectMode();
  }, [selectedIds, persistStarred, exitSelectMode, showToast]);

  const forwardSelected = useCallback(
    (allMessages: ChatMessageItem[]) => {
      const chosen = allMessages.filter((m) => selectedIds.has(m.id));
      if (chosen.length === 0) return;
      setForwardMessages(chosen);
      exitSelectMode();
    },
    [selectedIds, exitSelectMode]
  );

  const deleteSelected = useCallback(
    async (allMessages: ChatMessageItem[], canDeleteItem: (m: ChatMessageItem) => boolean) => {
      if (!onDeleteMessage) return;
      const deletable = allMessages.filter(
        (m) => selectedIds.has(m.id) && canDeleteItem(m)
      );
      if (deletable.length === 0) {
        showToast("You can only delete your own messages.", "info");
        return;
      }
      for (const m of deletable) {
        await onDeleteMessage(m.id);
      }
      exitSelectMode();
    },
    [onDeleteMessage, selectedIds, exitSelectMode, showToast]
  );

  return {
    starredIds,
    pinnedMessageId,
    showStarredOnly,
    setShowStarredOnly,
    infoMessage,
    setInfoMessage,
    forwardMessages,
    setForwardMessages,
    selectionMode,
    selectedIds,
    toggleStar,
    togglePin,
    clearPin,
    copyMessage,
    shareMessage,
    saveAsMessage,
    openWithMessage,
    enterSelectMode,
    toggleSelectId,
    exitSelectMode,
    copySelected,
    starSelected,
    forwardSelected,
    deleteSelected,
  };
}
