"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ActivityEventResponse } from "@mosaic/contracts";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import { eventsRepo } from "../lib/offline/repositories/events-repo";
import { checkpointsRepo } from "../lib/offline/repositories/checkpoints-repo";

export type ConnectionStatus = "connected" | "reconnecting" | "offline";

interface UseSpaceRealtimeOptions {
  spaceId: string;
  initialEvents?: ActivityEventResponse[];
  onEventReceived?: (event: ActivityEventResponse) => void;
  onRawMessageReceived?: (msg: any) => void;
  enabled?: boolean;
}

export function useSpaceRealtime({
  spaceId,
  initialEvents = [],
  onEventReceived,
  onRawMessageReceived,
  enabled = true,
}: UseSpaceRealtimeOptions) {
  const queryClient = useQueryClient();
  const { session, isLoading: isAuthLoading } = useAuth();
  const [events, setEvents] = useState<ActivityEventResponse[]>(initialEvents);
  const [connectionStatus, setConnectionStatus] =
    useState<ConnectionStatus>("offline");
  const [latestSequence, setLatestSequence] = useState<number>(() => {
    if (initialEvents.length > 0) {
      return Math.max(...initialEvents.map((e) => e.sequence));
    }
    return 0;
  });
  const [typingUsers, setTypingUsers] = useState<string[]>([]);
  const typingTimeoutsRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  const wsRef = useRef<WebSocket | null>(null);
  const heartbeatIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const retryCountRef = useRef<number>(0);
  const authFailedRef = useRef<boolean>(false);
  const latestSequenceRef = useRef<number>(latestSequence);
  latestSequenceRef.current = latestSequence;

  // Store volatile callbacks in refs to prevent reconnection render-loops
  const onEventReceivedRef = useRef(onEventReceived);
  onEventReceivedRef.current = onEventReceived;

  const onRawMessageReceivedRef = useRef(onRawMessageReceived);
  onRawMessageReceivedRef.current = onRawMessageReceived;

  // Send message helper
  const sendWebSocketMessage = useCallback((msg: any) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
    }
  }, []);

  // Merge helper: deduplicates by event_id, sorts by sequence ASC
  const mergeEvents = useCallback(
    (newEvents: ActivityEventResponse[]) => {
      if (newEvents.length === 0) return;

      setEvents((prev) => {
        const map = new Map<string, ActivityEventResponse>();
        prev.forEach((e) => map.set(e.event_id, e));
        newEvents.forEach((e) => map.set(e.event_id, e));

        const merged = Array.from(map.values()).sort(
          (a, b) => a.sequence - b.sequence,
        );
        const maxSeq =
          merged.length > 0 ? merged[merged.length - 1].sequence : 0;
        setLatestSequence(maxSeq);
        return merged;
      });

      // Durably cache events to IndexedDB
      if (spaceId) {
        eventsRepo.saveEvents(spaceId, newEvents).catch(() => {});
        const maxSeq = Math.max(...newEvents.map((e) => e.sequence), 0);
        if (maxSeq > 0) {
          checkpointsRepo.updateCheckpoint(spaceId, maxSeq).catch(() => {});
        }
      }
    },
    [spaceId],
  );

  // Load cached events from IndexedDB on initial mount
  useEffect(() => {
    if (!spaceId) return;
    eventsRepo
      .getEvents(spaceId)
      .then((cached) => {
        if (cached && cached.length > 0) {
          mergeEvents(cached);
        }
      })
      .catch(() => {});
  }, [spaceId, mergeEvents]);

  // Catch up from REST API
  const performCatchup = useCallback(async () => {
    if (!spaceId || !enabled) return;
    try {
      const feed = await api.getActivity(
        spaceId,
        latestSequenceRef.current,
        100,
      );
      if (feed.events && feed.events.length > 0) {
        mergeEvents(feed.events);
        // Invalidate domain caches on catchup to ensure UI is fresh
        queryClient.invalidateQueries({ queryKey: ["artifacts", spaceId] });
        queryClient.invalidateQueries({ queryKey: ["polls", spaceId] });
        queryClient.invalidateQueries({ queryKey: ["checklists", spaceId] });
        queryClient.invalidateQueries({ queryKey: ["members", spaceId] });
        queryClient.invalidateQueries({ queryKey: ["assets", spaceId] });
      }
    } catch {
      // Ignored
    }
  }, [spaceId, mergeEvents, queryClient, enabled]);

  useEffect(() => {
    if (!spaceId || typeof window === "undefined" || !enabled) {
      if (!enabled) setConnectionStatus("offline");
      return;
    }
    if (spaceId === "demo") {
      setConnectionStatus("connected");
      return;
    }

    let isUnmounted = false;

    // Do not connect until auth context has resolved, unless a token is already active
    if (isAuthLoading && !session?.token && !session?.id) {
      setConnectionStatus("offline");
      return;
    }

    const getStoredToken = () => {
      if (session?.token) return session.token;
      if (session?.id) return session.id;
      if (typeof window !== "undefined") {
        return localStorage.getItem("mosaic_session_token") || null;
      }
      return null;
    };

    const storedToken = getStoredToken();
    if (!storedToken) {
      setConnectionStatus("offline");
      return;
    }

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

      const activeToken = getStoredToken();
      if (activeToken) {
        const separator = base.includes("?") ? "&" : "?";
        return `${base}${separator}token=${encodeURIComponent(activeToken)}`;
      }
      return base;
    };

    const connect = () => {
      if (isUnmounted) return;
      if (
        wsRef.current &&
        (wsRef.current.readyState === WebSocket.OPEN ||
          wsRef.current.readyState === WebSocket.CONNECTING)
      ) {
        return;
      }

      setConnectionStatus("reconnecting");

      try {
        const currentUrl = buildWsUrl();
        const ws = new WebSocket(currentUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          if (isUnmounted) {
            ws.close();
            return;
          }
          retryCountRef.current = 0;
          authFailedRef.current = false;
          setConnectionStatus("connected");

          // Subscribe to Space with latest sequence cursor
          ws.send(
            JSON.stringify({
              type: "subscribe",
              space_id: spaceId,
              after_sequence: latestSequenceRef.current,
            }),
          );

          // Perform REST catch-up to ensure zero gap
          performCatchup();

          // Start Heartbeat every 25 seconds (keeps Render/Cloudflare proxies from dropping idle sockets at 60s)
          if (heartbeatIntervalRef.current)
            clearInterval(heartbeatIntervalRef.current);
          heartbeatIntervalRef.current = setInterval(() => {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(
                JSON.stringify({
                  type: "presence.heartbeat",
                  space_id: spaceId,
                }),
              );
            }
          }, 25000);
        };

        ws.onmessage = (event) => {
          if (isUnmounted) return;
          try {
            const msg = JSON.parse(event.data);

            if (
              msg.type === "error" &&
              (msg.code === "unauthorized" || msg.code === "unauthorized_space")
            ) {
              if (msg.code === "unauthorized") {
                authFailedRef.current = true;
                if (typeof window !== "undefined") {
                  localStorage.removeItem("mosaic_session_token");
                }
              }
              setConnectionStatus("offline");
              if (reconnectTimeoutRef.current) {
                clearTimeout(reconnectTimeoutRef.current);
                reconnectTimeoutRef.current = null;
              }
              ws.close(4001, "Unauthorized");
              return;
            }

            if (msg.type === "typing.started" && msg.display_name) {
              const name = msg.display_name;
              setTypingUsers((prev) => Array.from(new Set([...prev, name])));
              if (typingTimeoutsRef.current.has(name)) {
                clearTimeout(typingTimeoutsRef.current.get(name)!);
              }
              const timeout = setTimeout(() => {
                setTypingUsers((prev) => prev.filter((u) => u !== name));
                typingTimeoutsRef.current.delete(name);
              }, 4000);
              typingTimeoutsRef.current.set(name, timeout);
            } else if (msg.type === "typing.stopped" && msg.display_name) {
              const name = msg.display_name;
              if (typingTimeoutsRef.current.has(name)) {
                clearTimeout(typingTimeoutsRef.current.get(name)!);
                typingTimeoutsRef.current.delete(name);
              }
              setTypingUsers((prev) => prev.filter((u) => u !== name));
            }

            if (onRawMessageReceivedRef.current) {
              onRawMessageReceivedRef.current(msg);
            }

            // Handle ActivityEvent message envelope
            if (msg.event_id && msg.sequence !== undefined) {
              const activityEvent: ActivityEventResponse = {
                event_id: msg.event_id,
                space_id: msg.space_id,
                sequence: msg.sequence,
                type: msg.type,
                occurred_at: msg.occurred_at,
                actor: msg.actor,
                data: msg.data || {},
              };
              mergeEvents([activityEvent]);
              if (onEventReceivedRef.current) {
                onEventReceivedRef.current(activityEvent);
              }
              // Invalidate domain caches based on event type
              if (msg.type?.startsWith("poll.")) {
                queryClient.invalidateQueries({ queryKey: ["polls", spaceId] });
              } else if (msg.type?.startsWith("checklist.")) {
                queryClient.invalidateQueries({ queryKey: ["checklists", spaceId] });
              } else if (msg.type?.startsWith("member.")) {
                queryClient.invalidateQueries({ queryKey: ["members", spaceId] });
              } else if (msg.type?.startsWith("asset.") || msg.type === "media.uploaded") {
                queryClient.invalidateQueries({ queryKey: ["assets", spaceId] });
              } else if (msg.type?.startsWith("channel") || msg.type === "team.created") {
                queryClient.invalidateQueries({ queryKey: ["channel-messages", spaceId] });
                queryClient.invalidateQueries({ queryKey: ["space-channels", spaceId] });
                queryClient.invalidateQueries({ queryKey: ["space-teams", spaceId] });
              }
            }
          } catch {
            // Ignored non-json
          }
        };

        ws.onclose = (event: CloseEvent) => {
          if (isUnmounted) return;
          setConnectionStatus("offline");
          if (heartbeatIntervalRef.current) {
            clearInterval(heartbeatIntervalRef.current);
            heartbeatIntervalRef.current = null;
          }

          // If rejected due to authentication failure, DO NOT RECONNECT
          if (
            authFailedRef.current ||
            event.code === 1008 ||
            event.code === 4401 ||
            event.code === 4403
          ) {
            console.warn(
              `[Mosaic Realtime] WebSocket closed due to authorization failure (code ${event.code}). Stopping reconnection.`,
            );
            return;
          }

          // Exponential backoff: 2s, 3s, 4.5s, 6.75s, max 30s
          const currentRetry = retryCountRef.current;
          const delay = Math.min(2000 * Math.pow(1.5, currentRetry), 30000);
          retryCountRef.current = currentRetry + 1;

          if (reconnectTimeoutRef.current)
            clearTimeout(reconnectTimeoutRef.current);
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, delay);
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        if (isUnmounted) return;
        setConnectionStatus("offline");
        if (reconnectTimeoutRef.current)
          clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = setTimeout(() => {
          connect();
        }, 5000);
      }
    };

    // Only initiate connection; ws.onopen performs the catch-up request
    connect();

    return () => {
      isUnmounted = true;
      if (heartbeatIntervalRef.current)
        clearInterval(heartbeatIntervalRef.current);
      if (reconnectTimeoutRef.current)
        clearTimeout(reconnectTimeoutRef.current);
      if (wsRef.current) {
        const socket = wsRef.current;
        wsRef.current = null;
        if (socket.readyState === WebSocket.OPEN) {
          socket.close();
        } else if (socket.readyState === WebSocket.CONNECTING) {
          socket.onopen = () => {
            socket.close();
          };
        }
      }
    };
  }, [
    spaceId,
    enabled,
    isAuthLoading,
    session?.token,
    session?.id,
    mergeEvents,
    performCatchup,
    queryClient,
  ]);

  const startTyping = useCallback(() => {
    sendWebSocketMessage({ type: "typing.start", space_id: spaceId });
  }, [sendWebSocketMessage, spaceId]);

  const stopTyping = useCallback(() => {
    sendWebSocketMessage({ type: "typing.stop", space_id: spaceId });
  }, [sendWebSocketMessage, spaceId]);

  return {
    events,
    connectionStatus,
    latestSequence,
    refreshCatchup: performCatchup,
    sendWebSocketMessage,
    startTyping,
    stopTyping,
    typingUsers,
  };
}
