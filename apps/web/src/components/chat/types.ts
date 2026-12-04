export interface ChatMessageSender {
  id: string;
  display_name: string;
  avatar_asset_id?: string | null;
}

export interface ChatQuotedMessage {
  id: string;
  senderName: string;
  body: string;
}

export interface ChatMessageItem {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatarAssetId?: string | null;
  body: string;
  createdAt: string;
  replyTo?: ChatQuotedMessage | null;
  reactions?: Record<string, string[]>;
  mediaAssetIds?: string[];
  /** Delivery status for own messages */
  status?: "sending" | "sent" | "delivered" | "read";
  /** Optional custom content renderer (e.g. shared post/event cards in DMs) */
  extraContent?: React.ReactNode;
  /** Optional external/media URL for Open with / Save as actions */
  primaryUrl?: string | null;
  downloadName?: string | null;
  isStarred?: boolean;
  isPinned?: boolean;
}

export const QUICK_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🙏"] as const;

export function isSameDay(a: string | Date, b: string | Date): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

export function formatDatePill(dateInput: string | Date): string {
  const d = new Date(dateInput);
  const now = new Date();
  if (isSameDay(d, now)) return "Today";

  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (isSameDay(d, yesterday)) return "Yesterday";

  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: d.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });
}

export function formatMessageTime(dateInput: string | Date): string {
  return new Date(dateInput).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Group consecutive messages from the same sender within 5 minutes on the same day.
 */
export function shouldGroupWithPrevious(
  current: ChatMessageItem,
  previous?: ChatMessageItem
): boolean {
  if (!previous) return false;
  if (previous.senderId !== current.senderId) return false;
  if (!isSameDay(previous.createdAt, current.createdAt)) return false;
  const diffMs =
    new Date(current.createdAt).getTime() - new Date(previous.createdAt).getTime();
  return diffMs >= 0 && diffMs < 5 * 60 * 1000;
}
