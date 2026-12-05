"use client";

import React, { Suspense, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Sparkles, ArrowLeft } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../../../context/AuthContext";
import { api } from "../../../lib/api";
import { useSpaceRealtime } from "../../../hooks/useSpaceRealtime";
import { Button } from "../../../components/Button";
import { Card } from "../../../components/Card";
import { AuthModal } from "../../../components/AuthModal";
import { InviteModal } from "../../../components/InviteModal";
import { CreatePollModal } from "../../../components/CreatePollModal";
import { CreateChecklistModal } from "../../../components/CreateChecklistModal";
import { UploadModal } from "../../../components/UploadModal";
import { MediaLightbox } from "../../../components/MediaLightbox";
import { DirectTransferModal } from "../../../components/DirectTransferModal";
import { IncomingTransferModal } from "../../../components/IncomingTransferModal";
import { SpaceSummaryModal } from "../../../components/SpaceSummaryModal";
import { CompleteSpaceModal } from "../../../components/CompleteSpaceModal";
import { DiagnosticsModal } from "../../../components/DiagnosticsModal";
import { SpaceOnboardingTour } from "../../../components/SpaceOnboardingTour";
import { DoorCheckInModal } from "../../../components/DoorCheckInModal";
import { AutoDestructModal } from "../../../components/AutoDestructModal";
import { GhostModeModal } from "../../../components/GhostModeModal";
import { CreateSecretSantaModal } from "../../../components/CreateSecretSantaModal";
import { RendezvousRadar } from "../../../components/radar/RendezvousRadar";
import { NfcPairingModal } from "../../../components/nfc/NfcPairingModal";
import { SpaceCheatSheet } from "../../../components/SpaceCheatSheet";
import { DemoBanner } from "../../../components/DemoBanner";
import { ConflictBanner } from "../../../components/ConflictBanner";
import { ManageModulesModal } from "../../../components/ManageModulesModal";
import {
  DEMO_SPACE,
  DEMO_MEMBERS,
  DEMO_ARTIFACTS,
  DEMO_MESSAGES,
  DEMO_EVENTS,
  DEMO_ASSETS,
} from "../../../lib/demoData";
import {
  SpaceHeader,
  SpaceNavigation,
  CompletedSpaceBanner,
  SpaceSettingsModal,
  CreateAnnouncementModal,
  ActivityTab,
  ChatTab,
  GalleryTab,
  OrganizeTab,
  PeopleTab,
  EventOSTab,
  EVENT_OS_SECTIONS,
  IntelligenceTab,
  GamesTab,
  OrchestraTab,
  SpaceDashboard,
  QATab,
  BillSplitTab,
  FocusRoomTab,
  TriviaTab,
  ProjectExpoTab,
  FoodRunTab,
  SponsorHubTab,
  LiveChat,
  TeamFormationTab,
  GuestbookTab,
} from "./components";
import { ConfettiCanvas } from "../../../components/ConfettiCanvas";

import type { TabId } from "./components/SpaceNavigation";
import type { EventOSSection } from "./components/EventOSTab";
import type {
  AssetResponse,
  DirectTransferResponse,
  MemberProfile,
  ArtifactResponse,
} from "@mosaic/contracts";
import {
  WebRTCTransferSender,
  WebRTCTransferReceiver,
  TransferProgress,
} from "../../../lib/webrtc";
import { spacesRepo } from "../../../lib/offline/repositories/spaces-repo";
import { artifactsRepo } from "../../../lib/offline/repositories/artifacts-repo";
import { outboxManager } from "../../../lib/offline/outbox";
import { connectivityMonitor } from "../../../lib/offline/connectivity";
import { syncEngine } from "../../../lib/offline/sync-engine";
import { PartyMeshManager } from "../../../lib/partymesh/mesh-manager";
import { PocketLANManager } from "../../../lib/pocketlan/pocketlan-manager";
import { SwarmDropEngine } from "../../../lib/swarmdrop/swarmdrop-engine";
import type { PartyMeshPeerDiagnostics, SwarmDropProgress } from "@mosaic/contracts";

const SPACE_TAB_IDS: TabId[] = [
  "home", "event", "qa", "expo", "foodrun", "trivia", "bills", "focus",
  "games", "orchestra", "intelligence", "chat", "gallery", "guestbook", "organize", "people", "sponsors", "teams",
];

function isSpaceTab(value: string | null): value is TabId {
  return value !== null && SPACE_TAB_IDS.includes(value as TabId);
}

function isEventOSSection(value: string | null): value is EventOSSection {
  return value !== null && EVENT_OS_SECTIONS.includes(value as EventOSSection);
}

function SpaceDetailPageContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const spaceId = params?.id as string;
  const isDemo = spaceId === "demo";
  const { user } = useAuth();

  const requestedTab = searchParams?.get("tab") ?? null;
  const activeTab: TabId = isSpaceTab(requestedTab) ? requestedTab : "home";
  const requestedEventSection = searchParams?.get("event_section") ?? null;
  const activeEventSection: EventOSSection = isEventOSSection(
    requestedEventSection,
  )
    ? requestedEventSection
    : "overview";
  const [hasVisitedEventOS, setHasVisitedEventOS] = useState(
    activeTab === "event",
  );
  const eventOSSpaceIdRef = useRef(spaceId);

  useEffect(() => {
    if (activeTab === "event") setHasVisitedEventOS(true);
  }, [activeTab]);

  useEffect(() => {
    if (eventOSSpaceIdRef.current === spaceId) return;
    eventOSSpaceIdRef.current = spaceId;
    setHasVisitedEventOS(activeTab === "event");
  }, [activeTab, spaceId]);

  const navigateToTab = (tab: TabId) => {
    const nextParams = new URLSearchParams(searchParams?.toString() || "");
    if (tab === "home") nextParams.delete("tab");
    else nextParams.set("tab", tab);
    const query = nextParams.toString();
    router.push(
      `/spaces/${encodeURIComponent(spaceId)}${query ? `?${query}` : ""}`,
      {
        scroll: false,
      },
    );
  };

  useEffect(() => {
    const rawTab = searchParams?.get("tab");
    const rawEventSection = searchParams?.get("event_section");
    const hasInvalidTab = rawTab !== null && !isSpaceTab(rawTab);
    const hasInvalidEventSection =
      rawEventSection !== null && !isEventOSSection(rawEventSection);
    if (!hasInvalidTab && !hasInvalidEventSection) return;
    const nextParams = new URLSearchParams(searchParams?.toString() || "");
    if (hasInvalidTab) nextParams.delete("tab");
    if (hasInvalidEventSection) nextParams.delete("event_section");
    const query = nextParams.toString();
    router.replace(
      `/spaces/${encodeURIComponent(spaceId)}${query ? `?${query}` : ""}`,
      {
        scroll: false,
      },
    );
  }, [router, searchParams, spaceId]);

  const navigateToEventSection = (section: EventOSSection) => {
    if (section === activeEventSection && activeTab === "event") return;
    const nextParams = new URLSearchParams(searchParams?.toString() || "");
    nextParams.set("tab", "event");
    if (section === "overview") nextParams.delete("event_section");
    else nextParams.set("event_section", section);
    const query = nextParams.toString();
    router.push(
      `/spaces/${encodeURIComponent(spaceId)}${query ? `?${query}` : ""}`,
      {
        scroll: false,
      },
    );
  };
  const [demoArtifacts, setDemoArtifacts] =
    useState<ArtifactResponse[]>(DEMO_ARTIFACTS);
  const [demoMessages, setDemoMessages] =
    useState<ArtifactResponse[]>(DEMO_MESSAGES);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isPollModalOpen, setIsPollModalOpen] = useState(false);
  const [isChecklistModalOpen, setIsChecklistModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [isDirectTransferOpen, setIsDirectTransferOpen] = useState(false);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [isCompleteModalOpen, setIsCompleteModalOpen] = useState(false);
  const [isDiagnosticsOpen, setIsDiagnosticsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isDoorCheckInOpen, setIsDoorCheckInOpen] = useState(false);
  const [isManageModulesOpen, setIsManageModulesOpen] = useState(false);
  const [isAnnouncementModalOpen, setIsAnnouncementModalOpen] = useState(false);
  const [isTourOpen, setIsTourOpen] = useState(false);
  const [isAutoDestructOpen, setIsAutoDestructOpen] = useState(false);
  const [isGhostModeOpen, setIsGhostModeOpen] = useState(false);
  const [isRadarOpen, setIsRadarOpen] = useState(false);
  const [isNfcOpen, setIsNfcOpen] = useState(false);
  const [isSecretSantaModalOpen, setIsSecretSantaModalOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isJoiningSpace, setIsJoiningSpace] = useState(false);
  const [ghostAlias, setGhostAlias] = useState<string | null>(null);
  const [selectedAssetForPreview, setSelectedAssetForPreview] =
    useState<AssetResponse | null>(null);

  const handleJoinPublicSpace = async () => {
    if (!user || user.is_guest) {
      setIsAuthOpen(true);
      return;
    }
    setIsJoiningSpace(true);
    try {
      await api.joinPublicSpace(spaceId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["space", spaceId] }),
        queryClient.invalidateQueries({ queryKey: ["space-members", spaceId] }),
      ]);
    } catch (err) {
      console.error("Failed to join public event space:", err);
    } finally {
      setIsJoiningSpace(false);
    }
  };

  const getEventCountdown = (startsAt?: string | null): string => {
    if (!startsAt) return "a few days";
    const diffMs = new Date(startsAt).getTime() - Date.now();
    if (diffMs <= 0) return "soon";
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays > 0) return `${diffDays} day${diffDays === 1 ? "" : "s"}`;
    if (diffHours > 0) return `${diffHours} hour${diffHours === 1 ? "" : "s"}`;
    const diffMinutes = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `${diffMinutes} minute${diffMinutes === 1 ? "" : "s"}`;
  };

  // WebRTC Incoming & Outgoing Transfer state
  const [incomingTransfer, setIncomingTransfer] =
    useState<DirectTransferResponse | null>(null);
  const [incomingProgress, setIncomingProgress] =
    useState<TransferProgress | null>(null);
  const [receivedBlobUrl, setReceivedBlobUrl] = useState<string | null>(null);
  const activeSenderRef = useRef<WebRTCTransferSender | null>(null);
  const activeReceiverRef = useRef<WebRTCTransferReceiver | null>(null);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // PartyMesh, PocketLAN, and SwarmDrop state & refs
  const [peerDiagnostics, setPeerDiagnostics] = useState<
    PartyMeshPeerDiagnostics[]
  >([]);
  const [swarmDropProgress, setSwarmDropProgress] =
    useState<SwarmDropProgress | null>(null);
  const meshManagerRef = useRef<PartyMeshManager | null>(null);
  const pocketlanManagerRef = useRef<PocketLANManager | null>(null);
  const swarmDropEngineRef = useRef<SwarmDropEngine | null>(null);

  const justCreatedHandledRef = useRef(false);

  // Auto-open invite sheet if newly created or direct transfer if requested
  useEffect(() => {
    if (
      searchParams?.get("justCreated") === "true" &&
      !justCreatedHandledRef.current
    ) {
      justCreatedHandledRef.current = true;
      setIsInviteOpen(true);
    }
    const action = searchParams?.get("action");
    if (action === "transfer" || action === "direct-transfer") {
      setIsDirectTransferOpen(true);
    }
  }, [searchParams]);

  // First-time member onboarding tour check
  useEffect(() => {
    try {
      const key = `mosaic_tour_completed_${spaceId}_${user?.id || "guest"}`;
      if (
        !localStorage.getItem(key) &&
        searchParams?.get("justCreated") !== "true"
      ) {
        const timer = setTimeout(() => setIsTourOpen(true), 1200);
        return () => clearTimeout(timer);
      }
    } catch {
      // LocalStorage access safe
    }
  }, [spaceId, user?.id, searchParams]);

  // Load Ghost Mode burner pseudonym from storage
  useEffect(() => {
    try {
      const saved = localStorage.getItem(`mosaic_ghost_alias_${spaceId}`);
      if (saved) setGhostAlias(saved);
    } catch {
      // LocalStorage access safe
    }
  }, [spaceId]);

  const handleSaveGhostAlias = (alias: string | null) => {
    setGhostAlias(alias);
    try {
      if (alias) {
        localStorage.setItem(`mosaic_ghost_alias_${spaceId}`, alias);
      } else {
        localStorage.removeItem(`mosaic_ghost_alias_${spaceId}`);
      }
    } catch {
      // LocalStorage access safe
    }
  };

  // 1. Fetch Space details (with IndexedDB offline cache fallback)
  const {
    data: space,
    isLoading: isSpaceLoading,
    error: spaceError,
  } = useQuery({
    queryKey: ["space", spaceId],
    queryFn: async () => {
      try {
        const res = await api.getSpace(spaceId);
        await spacesRepo.saveSpace(res);
        return res;
      } catch (err) {
        const cached = await spacesRepo.getSpace(spaceId);
        if (cached) return cached;
        throw err;
      }
    },
    enabled: !!spaceId && !isDemo,
    retry: 1,
  });

  const isVisitor = space?.current_role === "visitor";

  // Fetch Parent Space details if this is a linked child team space
  const { data: parentSpaceData } = useQuery({
    queryKey: ["space", space?.parent_space_id],
    queryFn: () => (space?.parent_space_id ? api.getSpace(space.parent_space_id) : null),
    enabled: Boolean(space?.parent_space_id && space?.space_type === "team" && !isDemo),
    staleTime: 60000,
  });

  // 2. Fetch Members (with IndexedDB offline cache fallback)
  const {
    data: membersData,
    isLoading: isMembersLoading,
    isError: isMembersError,
  } = useQuery({
    queryKey: ["space-members", spaceId],
    queryFn: async () => {
      try {
        const res = await api.getMembers(spaceId);
        await spacesRepo.saveMembers(spaceId, res.members);
        return res;
      } catch (err) {
        const cached = await spacesRepo.getMembers(spaceId);
        if (cached && cached.length > 0) {
          return { members: cached, total_count: cached.length };
        }
        throw err;
      }
    },
    enabled: !!spaceId && !isDemo,
    staleTime: 30000,
  });

  // 3. Fetch All Artifacts (with IndexedDB cache & optimistic pending artifacts merge)
  const {
    data: artifactsData,
    isLoading: isArtifactsLoading,
    isError: isArtifactsError,
  } = useQuery({
    queryKey: ["space-artifacts", spaceId],
    queryFn: async () => {
      let serverArtifacts: ArtifactResponse[] = [];
      try {
        const res = await api.listArtifacts(spaceId);
        serverArtifacts = res.artifacts;
        await artifactsRepo.saveArtifacts(spaceId, res.artifacts);
      } catch (err) {
        const cached = await artifactsRepo.getArtifacts(spaceId);
        if (cached && cached.length > 0) {
          return {
            artifacts: cached,
            total_count: cached.length,
            space_id: spaceId,
          };
        }
        throw err;
      }
      const cached = await artifactsRepo.getArtifacts(spaceId);
      const optimistic = cached.filter((a) => a.id.startsWith("optimistic-"));
      if (optimistic.length > 0) {
        return {
          space_id: spaceId,
          artifacts: [...serverArtifacts, ...optimistic],
          total_count: serverArtifacts.length + optimistic.length,
        };
      }
      return {
        space_id: spaceId,
        artifacts: serverArtifacts,
        total_count: serverArtifacts.length,
      };
    },
    enabled: !!spaceId && !isDemo && !isVisitor,
    staleTime: 60000,
  });

  // 4. Fetch Gallery Assets
  const {
    data: assetsData,
    isLoading: isAssetsLoading,
    isError: isAssetsError,
  } = useQuery({
    queryKey: ["space-assets", spaceId],
    queryFn: () => api.listAssets(spaceId),
    enabled: !!spaceId && !isDemo && !isVisitor,
    staleTime: 60000,
  });

  // 5. Fetch Notifications
  const { data: notificationsData } = useQuery({
    queryKey: ["space-notifications", spaceId],
    queryFn: () => api.listNotifications(spaceId),
    enabled: !!spaceId && !isDemo && !isVisitor,
    staleTime: 30000,
  });

  // 6. Realtime Activity & Connection Sync
  const {
    events,
    connectionStatus,
    sendWebSocketMessage,
    startTyping,
    stopTyping,
    typingUsers,
  } = useSpaceRealtime({
    spaceId,
    enabled: !isVisitor,
    onEventReceived: (event) => {
      // Selective invalidation based on event type to avoid redundant multi-endpoint refetches
      if (
        event.type.startsWith("artifact.") ||
        event.type.startsWith("message.") ||
        event.type.startsWith("reaction.") ||
        event.type.startsWith("poll.") ||
        event.type.startsWith("checklist.") ||
        event.type.startsWith("decision.") ||
        event.type.startsWith("qa.")
      ) {
        queryClient.invalidateQueries({
          queryKey: ["space-artifacts", spaceId],
        });
      } else if (event.type.startsWith("asset.")) {
        queryClient.invalidateQueries({ queryKey: ["space-assets", spaceId] });
      } else if (event.type.startsWith("membership.")) {
        queryClient.invalidateQueries({ queryKey: ["space-members", spaceId] });
        queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
      } else if (event.type.startsWith("space.")) {
        queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
      }

      // Confetti burst for major milestones
      if (
        event.type === "decision.recorded" ||
        event.type === "poll.resolved"
      ) {
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("trigger-confetti", { detail: { count: 100 } }),
          );
        }
      }

      // Only invalidate notifications if event is a notification, announcement, or decision
      if (
        event.type.startsWith("notification.") ||
        event.type === "announcement.created" ||
        event.type === "decision.recorded"
      ) {
        queryClient.invalidateQueries({
          queryKey: ["space-notifications", spaceId],
        });
      }
    },
    onRawMessageReceived: (msg: any) => {
      if (msg.type === "peer.signal") {
        meshManagerRef.current?.handleIncomingSignal(msg);
      } else if (msg.type === "direct_transfer.requested" && msg.transfer) {
        if (msg.transfer.recipient_id === user?.id) {
          setIncomingTransfer(msg.transfer);
        }
      } else if (msg.type === "direct_transfer.signal") {
        if (msg.target_user_id === user?.id) {
          if (activeSenderRef.current) {
            activeSenderRef.current.handleSignal(msg.signal);
          }
          if (activeReceiverRef.current) {
            if (msg.signal?.type === "offer") {
              activeReceiverRef.current.handleOffer(msg.signal.sdp);
            } else {
              activeReceiverRef.current.handleSignal(msg.signal);
            }
          }
        }
      }
    },
  });

  // WebRTC Sender Flow Helper
  const handleStartDirectTransfer = async (
    file: File,
    recipientId: string,
    onProgress: (p: TransferProgress) => void,
  ) => {
    const iceResp = await api.getIceServers(spaceId);
    const iceServers: RTCIceServer[] = iceResp.ice_servers.map((s) => ({
      urls: s.urls,
      username: s.username || undefined,
      credential: s.credential || undefined,
    }));

    const sender = new WebRTCTransferSender(
      file,
      iceServers,
      (signal) => {
        sendWebSocketMessage({
          type: "direct_transfer.signal",
          space_id: spaceId,
          target_user_id: recipientId,
          signal,
        });
      },
      onProgress,
    );

    activeSenderRef.current = sender;
    await sender.startOffer();
  };

  // WebRTC Recipient Accepted Helper
  const handleRecipientAccepted = async () => {
    if (!incomingTransfer) return;
    const iceResp = await api.getIceServers(spaceId);
    const iceServers: RTCIceServer[] = iceResp.ice_servers.map((s) => ({
      urls: s.urls,
      username: s.username || undefined,
      credential: s.credential || undefined,
    }));

    const receiver = new WebRTCTransferReceiver(
      iceServers,
      (signal) => {
        sendWebSocketMessage({
          type: "direct_transfer.signal",
          space_id: spaceId,
          target_user_id: incomingTransfer.sender_id,
          transfer_id: incomingTransfer.id,
          signal,
        });
      },
      (p) => setIncomingProgress(p),
      (blob) => {
        const url = URL.createObjectURL(blob);
        setReceivedBlobUrl(url);
      },
    );

    activeReceiverRef.current = receiver;
  };

  // Mutations
  const removeMemberMutation = useMutation({
    mutationFn: (userId: string) => api.removeMember(spaceId, userId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-members", spaceId] });
      queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
    },
  });

  // Subscribe to local outbox mutations to keep active artifact list in sync & broadcast over PocketLAN
  useEffect(() => {
    const unsub = outboxManager.subscribe((record) => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      if (record && pocketlanManagerRef.current) {
        pocketlanManagerRef.current.broadcastOutboxOperation(record);
      }
    });
    return () => unsub();
  }, [spaceId, queryClient]);

  // PartyMesh, PocketLAN, and SwarmDrop Lifecycle
  useEffect(() => {
    if (!spaceId || !user?.id) return;

    const meshManager = new PartyMeshManager(spaceId, user.id, (msg) => {
      sendWebSocketMessage(msg);
    });
    meshManagerRef.current = meshManager;

    const unsubDiags = meshManager.subscribeDiagnostics((diags) => {
      setPeerDiagnostics(diags);
    });

    const pocketlanManager = new PocketLANManager(
      spaceId,
      user.id,
      meshManager,
    );
    pocketlanManagerRef.current = pocketlanManager;

    const swarmDropEngine = new SwarmDropEngine(
      meshManager,
      (progress) => setSwarmDropProgress(progress),
      (blob) => {
        const url = URL.createObjectURL(blob);
        setReceivedBlobUrl(url);
      },
    );
    swarmDropEngineRef.current = swarmDropEngine;

    const handlePocketLANUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    };
    window.addEventListener("mosaic:pocketlan_update", handlePocketLANUpdate);

    return () => {
      unsubDiags();
      pocketlanManager.destroy();
      swarmDropEngine.destroy();
      meshManager.disconnectAll();
      meshManagerRef.current = null;
      pocketlanManagerRef.current = null;
      swarmDropEngineRef.current = null;
      window.removeEventListener(
        "mosaic:pocketlan_update",
        handlePocketLANUpdate,
      );
    };
  }, [spaceId, user?.id, sendWebSocketMessage, queryClient]);

  // Connect with active Space members over PartyMesh
  useEffect(() => {
    const memberList = membersData?.members;
    if (!memberList || !meshManagerRef.current || !user?.id) return;
    memberList.forEach((m) => {
      if (m.user_id !== user.id) {
        meshManagerRef.current?.connectToPeer(m.user_id, m.display_name);
      }
    });
  }, [membersData?.members, user?.id]);

  const votePollMutation = useMutation({
    mutationFn: async ({
      pollId,
      optionIds,
    }: {
      pollId: string;
      optionIds: string[];
    }) => {
      const clientMutationId = `vote-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const isOnline = connectivityMonitor.getStatus();
      if (!isOnline) {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: user?.display_name || "You",
          type: "vote_poll",
          payload: {
            poll_id: pollId,
            option_ids: optionIds,
            client_mutation_id: clientMutationId,
          },
        });
        return;
      }
      try {
        return await api.votePoll(spaceId, pollId, {
          option_ids: optionIds,
          client_mutation_id: clientMutationId,
        });
      } catch {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: user?.display_name || "You",
          type: "vote_poll",
          payload: {
            poll_id: pollId,
            option_ids: optionIds,
            client_mutation_id: clientMutationId,
          },
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      syncEngine.triggerSync(spaceId).catch(() => {});
    },
  });

  const toggleChecklistMutation = useMutation({
    mutationFn: async ({
      checklistId,
      itemId,
      completed,
    }: {
      checklistId: string;
      itemId: string;
      completed: boolean;
    }) => {
      const clientMutationId = `toggle-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const isOnline = connectivityMonitor.getStatus();
      if (!isOnline) {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: user?.display_name || "You",
          type: "toggle_checklist_item",
          payload: {
            checklist_id: checklistId,
            item_id: itemId,
            completed,
            client_mutation_id: clientMutationId,
          },
        });
        return;
      }
      try {
        return await api.toggleChecklistItem(spaceId, checklistId, itemId, {
          completed,
          client_mutation_id: clientMutationId,
        });
      } catch {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: user?.display_name || "You",
          type: "toggle_checklist_item",
          payload: {
            checklist_id: checklistId,
            item_id: itemId,
            completed,
            client_mutation_id: clientMutationId,
          },
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      syncEngine.triggerSync(spaceId).catch(() => {});
    },
  });

  const reopenSpaceMutation = useMutation({
    mutationFn: () => api.reopenSpace(spaceId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
    },
  });

  const [isSendingMessage, setIsSendingMessage] = useState(false);

  const handleSendMessage = async (
    text: string,
    replyToId?: string,
    mentions?: string[],
  ) => {
    setIsSendingMessage(true);
    const effectiveText = ghostAlias ? `[👻 ${ghostAlias}]: ${text}` : text;
    if (isDemo) {
      const now = new Date().toISOString();
      const newMsg: ArtifactResponse = {
        id: `demo-msg-${Date.now()}`,
        space_id: "demo",
        type: "message",
        created_by: user?.id || "demo-guest",
        created_at: now,
        updated_at: now,
        status: "active",
        version: 1,
        content: { text: effectiveText, reply_to_id: replyToId, mentions },
        creator: {
          id: user?.id || "demo-guest",
          display_name:
            ghostAlias || user?.display_name || "You (Explorer Guest)",
        },
      };
      setDemoMessages((prev) => [...prev, newMsg]);
      setDemoArtifacts((prev) => [...prev, newMsg]);
      setIsSendingMessage(false);
      return;
    }
    try {
      const clientMutationId = `msg-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
      const isOnline = connectivityMonitor.getStatus();
      if (!isOnline) {
        await outboxManager.queueOperation({
          spaceId,
          userId: user?.id || "anonymous",
          userDisplayName: ghostAlias || user?.display_name || "You",
          type: "create_message",
          payload: {
            text: effectiveText,
            reply_to_id: replyToId,
            mentions,
            client_mutation_id: clientMutationId,
          },
        });
        queryClient.invalidateQueries({
          queryKey: ["space-artifacts", spaceId],
        });
      } else {
        try {
          await api.createMessage(spaceId, {
            text: effectiveText,
            reply_to_id: replyToId,
            mentions,
            client_mutation_id: clientMutationId,
          });
        } catch {
          await outboxManager.queueOperation({
            spaceId,
            userId: user?.id || "anonymous",
            userDisplayName: ghostAlias || user?.display_name || "You",
            type: "create_message",
            payload: {
              text: effectiveText,
              reply_to_id: replyToId,
              mentions,
              client_mutation_id: clientMutationId,
            },
          });
        }
        queryClient.invalidateQueries({
          queryKey: ["space-artifacts", spaceId],
        });
        syncEngine.triggerSync(spaceId).catch(() => {});
      }
    } finally {
      setIsSendingMessage(false);
    }
  };

  const handleEditMessage = async (messageId: string, newText: string) => {
    await api.editMessage(spaceId, messageId, { text: newText });
    queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
  };

  const handleDeleteMessage = async (messageId: string) => {
    await api.deleteMessage(spaceId, messageId);
    queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
  };

  const handleToggleReaction = async (messageId: string, emoji: string) => {
    const artifact = artifactsData?.artifacts.find((a) => a.id === messageId);
    const existingReaction = artifact?.content?.reactions?.find(
      (r: any) => r.emoji === emoji && r.users?.includes(user?.id),
    );

    if (existingReaction) {
      await api.removeReaction(spaceId, messageId, emoji);
    } else {
      await api.addReaction(spaceId, messageId, { emoji });
    }
    queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
  };

  const handleResolveDecision = async (pollId: string, topOption: string) => {
    const clientMutationId = `dec-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const isOnline = connectivityMonitor.getStatus();
    if (!isOnline) {
      await outboxManager.queueOperation({
        spaceId,
        userId: user?.id || "anonymous",
        userDisplayName: user?.display_name || "You",
        type: "record_decision",
        payload: {
          poll_id: pollId,
          title: `Decision from Poll`,
          outcome: topOption,
          client_mutation_id: clientMutationId,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
      return;
    }
    try {
      await api.recordDecision(spaceId, {
        poll_id: pollId,
        title: `Decision from Poll`,
        outcome: topOption,
        client_mutation_id: clientMutationId,
      });
    } catch {
      await outboxManager.queueOperation({
        spaceId,
        userId: user?.id || "anonymous",
        userDisplayName: user?.display_name || "You",
        type: "record_decision",
        payload: {
          poll_id: pollId,
          title: `Decision from Poll`,
          outcome: topOption,
          client_mutation_id: clientMutationId,
        },
      });
    }
    queryClient.invalidateQueries({ queryKey: ["space-artifacts", spaceId] });
    syncEngine.triggerSync(spaceId).catch(() => {});
  };

  if (!isDemo && isSpaceLoading) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "var(--mosaic-color-text-secondary)",
        }}
      >
        <div style={{ textAlign: "center" }}>
          <Sparkles
            size={32}
            color="var(--mosaic-color-brand-primary)"
            style={{
              animation: "spin 2s linear infinite",
              marginBottom: "12px",
            }}
          />
          <div>Loading Space...</div>
        </div>
      </div>
    );
  }

  if (!isDemo && (spaceError || !space)) {
    return (
      <div
        className="container"
        style={{ padding: "var(--mosaic-space-8) 0", maxWidth: "600px" }}
      >
        <Card padding="lg" style={{ textAlign: "center" }}>
          <h2
            style={{
              fontSize: "1.25rem",
              fontWeight: 700,
              marginBottom: "var(--mosaic-space-3)",
            }}
          >
            Access Denied or Space Not Found
          </h2>
          <p
            style={{
              color: "var(--mosaic-color-text-secondary)",
              marginBottom: "var(--mosaic-space-6)",
            }}
          >
            You may not be an active member of this Space, or the Space no
            longer exists.
          </p>
          <Button variant="primary" onClick={() => router.push("/")}>
            <ArrowLeft size={16} />
            <span>Back to My Spaces</span>
          </Button>
        </Card>
      </div>
    );
  }

  const activeSpace = isDemo ? DEMO_SPACE : space!;
  const isHost = activeSpace.current_role === "host";
  const isCompleted = activeSpace.status === "completed";
  const members = isDemo ? DEMO_MEMBERS : membersData?.members || [];
  const artifacts = isDemo ? demoArtifacts : artifactsData?.artifacts || [];
  const assets = isDemo ? DEMO_ASSETS : assetsData?.assets || [];
  const displayEvents = isDemo ? DEMO_EVENTS : events;
  const notifications = notificationsData?.notifications || [];
  const unreadNotificationsCount = notifications.filter(
    (n) => !n.is_read,
  ).length;

  // Filter artifacts by category
  const messages = isDemo
    ? demoMessages
    : artifacts.filter((a) => a.type === "message");
  const polls = artifacts.filter((a) => a.type === "poll");
  const checklists = artifacts.filter((a) => a.type === "checklist");
  const decisions = artifacts.filter((a) => a.type === "decision");
  const questions = artifacts.filter((a) => a.type === "question");

  return (
    <div
      className="space-page"
      style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}
    >
      {isDemo && <DemoBanner onExit={() => router.push("/")} />}

      <SpaceHeader
        space={activeSpace}
        connectionStatus={connectionStatus}
        unreadNotificationsCount={unreadNotificationsCount}
        members={members}
        onOpenInvite={() => setIsInviteOpen(true)}
        onOpenSummary={() => setIsSummaryOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenAnnouncement={() => setIsAnnouncementModalOpen(true)}
        onOpenDiagnostics={() => setIsDiagnosticsOpen(true)}
        onOpenCompleteModal={() => setIsCompleteModalOpen(true)}
        onReopenSpace={() => reopenSpaceMutation.mutate()}
        isReopening={reopenSpaceMutation.isPending}
        onOpenTour={() => setIsTourOpen(true)}
        onOpenDoorCheckIn={() => setIsDoorCheckInOpen(true)}
        onOpenAutoDestruct={() => setIsAutoDestructOpen(true)}
        onOpenGhostMode={() => setIsGhostModeOpen(true)}
        ghostAlias={ghostAlias}
        onOpenRadar={() => setIsRadarOpen(true)}
        onOpenNfc={() => setIsNfcOpen(true)}
        onOpenManageModules={() => setIsManageModulesOpen(true)}
      />

      {isCompleted && (
        <CompletedSpaceBanner
          spaceId={activeSpace.id}
          onOpenSummary={() => setIsSummaryOpen(true)}
        />
      )}

      {/* Non-member Public Event Visitor Preview Banner */}
      {activeSpace.current_role === "visitor" && (
        <div
          className="visitor-preview-banner"
          style={{
            background: "linear-gradient(135deg, rgba(36, 106, 90, 0.16) 0%, rgba(36, 106, 90, 0.06) 100%)",
            borderBottom: "1px solid var(--mosaic-color-brand-primary)",
            padding: "12px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "0.95rem",
          }}
        >
          <div>
            <strong>Previewing Event Community:</strong> You are exploring this space as a visitor. Join to chat, discover teammates, and participate in activities.
          </div>
          <Button
            variant="primary"
            size="sm"
            onClick={handleJoinPublicSpace}
            isLoading={isJoiningSpace}
          >
            Join Event Community
          </Button>
        </div>
      )}

      {/* Event Lifecycle Banner (Pre-Event, Live-Event, Post-Event) */}
      {activeSpace.space_type === "event" && (
        <div
          className={`event-lifecycle-banner event-lifecycle-banner--${activeSpace.lifecycle_status || "live_event"}`}
          style={{
            background:
              activeSpace.lifecycle_status === "pre_event"
                ? "var(--mosaic-color-surface-hover, rgba(36,106,90,0.08))"
                : activeSpace.lifecycle_status === "post_event"
                  ? "rgba(100, 116, 139, 0.08)"
                  : "linear-gradient(90deg, rgba(36,106,90,0.15) 0%, rgba(46,125,50,0.1) 100%)",
            borderBottom: "1px solid var(--mosaic-color-border-subtle)",
            padding: "10px 24px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "12px",
            fontSize: "0.9rem",
          }}
        >
          {activeSpace.lifecycle_status === "pre_event" && (
            <>
              <div>
                <strong style={{ color: "var(--mosaic-color-brand-strong)" }}>Pre-Event Community</strong>
                {" • "}
                <span>
                  Event starts in {getEventCountdown(activeSpace.starts_at)}. Discover teammates, browse skills, and explore channels.
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigateToTab("people")}
              >
                Browse Participant Skills
              </Button>
            </>
          )}

          {(activeSpace.lifecycle_status === "live_event" || !activeSpace.lifecycle_status) && (
            <>
              <div>
                <strong style={{ color: "var(--mosaic-color-brand-primary)" }}>Event is Live!</strong>
                {" • "}
                <span>Stay tuned for announcements, schedule updates, and team collaboration.</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigateToTab("event")}
              >
                Live Schedule
              </Button>
            </>
          )}

          {activeSpace.lifecycle_status === "post_event" && (
            <>
              <div>
                <strong style={{ color: "var(--mosaic-color-text-secondary)" }}>Event Concluded</strong>
                {" • "}
                <span>Explore showcase projects, export Memory Capsule, and stay connected.</span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => navigateToTab("expo")}
              >
                Explore Showcase
              </Button>
            </>
          )}
        </div>
      )}

      {/* Team Space Linked Banner */}
      {activeSpace.space_type === "team" && activeSpace.parent_space_id && (
        <div
          style={{
            background: "var(--mosaic-color-brand-subtle)",
            border: "1px solid var(--mosaic-color-border-strong)",
            borderRadius: "var(--mosaic-radius-md)",
            padding: "0.75rem 1.25rem",
            margin: "0 auto 1rem auto",
            maxWidth: "1200px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "0.75rem",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <span style={{ fontSize: "1.2rem" }}>👥</span>
            <div>
              <strong style={{ color: "var(--mosaic-color-brand-strong)", fontSize: "0.95rem" }}>Team Space</strong>
              {" • "}
              <span style={{ color: "var(--mosaic-color-text-secondary)", fontSize: "0.9rem" }}>
                Linked to {parentSpaceData?.title ? <strong style={{ color: "var(--mosaic-color-text-primary)" }}>{parentSpaceData.title}</strong> : "Parent Event"}
              </span>
            </div>
          </div>
          <Link
            href={`/spaces/${activeSpace.parent_space_id}`}
            style={{
              fontSize: "0.85rem",
              fontWeight: 600,
              color: "var(--mosaic-color-brand-strong)",
              textDecoration: "underline",
              display: "flex",
              alignItems: "center",
              gap: "0.25rem",
            }}
          >
            ← Return to {parentSpaceData?.title || "Event Space"}
          </Link>
        </div>
      )}

      <div className="space-main container">
        <SpaceNavigation
          activeTab={activeTab}
          onSelectTab={(tab: TabId) => navigateToTab(tab)}
          spaceId={activeSpace.id}
          spaceType={activeSpace.space_type}
          template={activeSpace.template}
          eventType={activeSpace.event_type}
          enabledCapabilities={activeSpace.enabled_capabilities}
          messageCount={messages.length}
          assetCount={assets.length}
          organizeCount={polls.length + checklists.length + decisions.length}
          memberCount={members.length}
          qaCount={questions.length}
          sponsorCount={
            artifacts.filter(
              (a) => a.type === "sponsor_booth" && a.status === "active",
            ).length
          }
          onOpenShare={() => setIsUploadModalOpen(true)}
          isHost={isHost}
          onOpenManageModules={() => setIsManageModulesOpen(true)}
        />

        <main
          className="space-content-area"
          style={{ flex: 1, minWidth: 0, width: "100%" }}
        >
          <ConflictBanner spaceId={activeSpace.id} />

          {activeTab === "home" && (
            <>
              <SpaceCheatSheet spaceId={activeSpace.id} isHost={isHost} />
              <SpaceDashboard
                events={displayEvents}
                artifacts={artifacts}
                memberCount={members.length}
                membersLoading={!isDemo && isMembersLoading}
                membersUnavailable={!isDemo && isMembersError && !membersData}
                assets={assets}
                polls={polls}
                checklists={checklists}
                connectionStatus={connectionStatus}
                isCompleted={isCompleted}
                artifactsLoading={!isDemo && isArtifactsLoading}
                assetsLoading={!isDemo && isAssetsLoading}
                artifactsUnavailable={
                  !isDemo && isArtifactsError && !artifactsData
                }
                assetsUnavailable={!isDemo && isAssetsError && !assetsData}
                onNavigateTab={(tab) => isSpaceTab(tab) && navigateToTab(tab)}
                onRetryOverview={() => {
                  void queryClient.invalidateQueries({
                    queryKey: ["space-members", spaceId],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["space-artifacts", spaceId],
                  });
                  void queryClient.invalidateQueries({
                    queryKey: ["space-assets", spaceId],
                  });
                }}
                onOpenUpload={() => setIsUploadModalOpen(true)}
                onOpenDirectTransfer={() => setIsDirectTransferOpen(true)}
                onOpenPollModal={() => setIsPollModalOpen(true)}
                onOpenChecklistModal={() => setIsChecklistModalOpen(true)}
                onOpenInvite={() => setIsInviteOpen(true)}
                onOpenSummary={() => setIsSummaryOpen(true)}
                onSendReaction={(emoji) => {
                  sendWebSocketMessage({
                    type: "stage.reaction",
                    space_id: activeSpace.id,
                    emoji,
                  });
                }}
                template={activeSpace.template}
                eventType={activeSpace.event_type}
                spaceId={activeSpace.id}
                isHost={isHost}
                onOpenManageModules={() => setIsManageModulesOpen(true)}
              />
            </>
          )}

          {(activeTab === "event" || hasVisitedEventOS) && (
            <div
              className="space-event-os-panel"
              hidden={activeTab !== "event"}
            >
              <EventOSTab
                key={activeSpace.id}
                space={activeSpace}
                members={members}
                currentUserId={user?.id}
                isHost={isHost}
                isCompleted={isCompleted}
                isActive={activeTab === "event"}
                activeSection={activeEventSection}
                onSelectSection={navigateToEventSection}
                onNavigateTab={(tab) => isSpaceTab(tab) && navigateToTab(tab)}
                announcements={artifacts.filter(
                  (artifact) => artifact.type === "announcement",
                )}
                announcementsLoading={!isDemo && isArtifactsLoading}
                announcementsUnavailable={
                  !isDemo && isArtifactsError && !artifactsData
                }
                onRetryAnnouncements={() => {
                  void queryClient.invalidateQueries({
                    queryKey: ["space-artifacts", spaceId],
                  });
                }}
              />
            </div>
          )}

          {activeTab === "qa" && (
            <QATab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              currentUserRoleTag={
                members.find((m) => m.user_id === user?.id)?.role_tag ||
                undefined
              }
            />
          )}

          {activeTab === "trivia" && (
            <TriviaTab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "expo" && (
            <ProjectExpoTab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "sponsors" && (
            <SponsorHubTab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              currentUserName={user?.display_name}
              currentUserEmail={user?.email || undefined}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "foodrun" && (
            <FoodRunTab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              onSwitchToBills={() => navigateToTab("bills")}
            />
          )}

          {activeTab === "bills" && (
            <BillSplitTab
              spaceId={activeSpace.id}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "focus" && (
            <FocusRoomTab
              space={activeSpace}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "games" && (
            <GamesTab
              space={activeSpace}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              artifacts={artifacts}
              onRefreshArtifacts={() => {
                queryClient.invalidateQueries({
                  queryKey: ["space-artifacts", spaceId],
                });
              }}
            />
          )}

          {activeTab === "orchestra" && (
            <OrchestraTab
              space={activeSpace}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "intelligence" && (
            <IntelligenceTab
              space={activeSpace}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              onNavigateTab={(tab) => isSpaceTab(tab) && navigateToTab(tab)}
            />
          )}

          {activeTab === "chat" && (
            <LiveChat
              spaceId={activeSpace.id}
              members={members}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              onOpenUpload={() => setIsUploadModalOpen(true)}
              onOpenPollModal={() => setIsPollModalOpen(true)}
              onOpenAnnouncement={() => setIsAnnouncementModalOpen(true)}
              onNavigateToTeams={() => navigateToTab("teams")}
            />
          )}

          {activeTab === "teams" && (
            <TeamFormationTab
              spaceId={activeSpace.id}
              spaceTitle={activeSpace.title}
              members={members}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
            />
          )}

          {activeTab === "gallery" && (
            <GalleryTab
              spaceId={activeSpace.id}
              assets={assets}
              isCompleted={isCompleted}
              onSelectAsset={(asset: AssetResponse) =>
                setSelectedAssetForPreview(asset)
              }
              onOpenUpload={() => setIsUploadModalOpen(true)}
              currentUser={
                user
                  ? { id: user.id, display_name: user.display_name }
                  : undefined
              }
              spaceType={activeSpace.space_type}
              eventType={activeSpace.event_type}
              template={activeSpace.template}
            />
          )}

          {activeTab === "guestbook" && (
            <GuestbookTab
              spaceId={activeSpace.id}
              isHost={isHost}
              currentUser={
                user
                  ? { id: user.id, display_name: user.display_name }
                  : undefined
              }
              template={activeSpace.template}
              eventType={activeSpace.event_type}
            />
          )}

          {activeTab === "organize" && (
            <OrganizeTab
              spaceId={activeSpace.id}
              spaceTitle={activeSpace.title}
              polls={polls}
              checklists={checklists}
              decisions={decisions}
              currentUserId={user?.id}
              isHost={isHost}
              isCompleted={isCompleted}
              onOpenPollModal={() => setIsPollModalOpen(true)}
              onOpenChecklistModal={() => setIsChecklistModalOpen(true)}
              onVotePoll={(pollId: string, optionIds: string[]) => {
                if (isDemo) {
                  setDemoArtifacts((prev) =>
                    prev.map((a) => {
                      if (a.id === pollId) {
                        const opts = (a.content?.options || []).map(
                          (o: any) => {
                            const isVoted = optionIds.includes(o.id);
                            const currentVotes: string[] = o.votes || [];
                            const myId = user?.id || "demo-guest";
                            const filtered = currentVotes.filter(
                              (id) => id !== myId,
                            );
                            return {
                              ...o,
                              votes: isVoted ? [...filtered, myId] : filtered,
                            };
                          },
                        );
                        return {
                          ...a,
                          content: { ...a.content, options: opts },
                        };
                      }
                      return a;
                    }),
                  );
                } else {
                  votePollMutation.mutate({ pollId, optionIds });
                }
              }}
              onToggleChecklistItem={(
                checklistId: string,
                itemId: string,
                completed: boolean,
              ) => {
                if (isDemo) {
                  setDemoArtifacts((prev) =>
                    prev.map((a) => {
                      if (a.id === checklistId) {
                        const items = (a.content?.items || []).map((it: any) =>
                          it.id === itemId ? { ...it, completed } : it,
                        );
                        return { ...a, content: { ...a.content, items } };
                      }
                      return a;
                    }),
                  );
                } else {
                  toggleChecklistMutation.mutate({
                    checklistId,
                    itemId,
                    completed,
                  });
                }
              }}
              onResolveDecision={handleResolveDecision}
            />
          )}

          {activeTab === "people" && (
            <PeopleTab
              spaceId={activeSpace.id}
              members={members}
              currentUserId={user?.id}
              isHost={isHost}
              onInitiateTransfer={() => setIsDirectTransferOpen(true)}
              onRemoveMember={(userId: string) =>
                removeMemberMutation.mutate(userId)
              }
              onOpenInviteModal={() => setIsInviteOpen(true)}
              onOpenDoorCheckIn={() => setIsDoorCheckInOpen(true)}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <InviteModal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        spaceId={activeSpace.id}
        spaceTitle={activeSpace.title}
        isHost={isHost}
        entryPin={activeSpace.entry_pin}
        customSlug={activeSpace.custom_slug}
      />
      <CreatePollModal
        isOpen={isPollModalOpen}
        onClose={() => setIsPollModalOpen(false)}
        spaceId={activeSpace.id}
        onPollCreated={() =>
          queryClient.invalidateQueries({
            queryKey: ["space-artifacts", spaceId],
          })
        }
      />
      <CreateChecklistModal
        isOpen={isChecklistModalOpen}
        onClose={() => setIsChecklistModalOpen(false)}
        spaceId={activeSpace.id}
        onChecklistCreated={() =>
          queryClient.invalidateQueries({
            queryKey: ["space-artifacts", spaceId],
          })
        }
      />
      <UploadModal
        isOpen={isUploadModalOpen}
        onClose={() => setIsUploadModalOpen(false)}
        spaceId={activeSpace.id}
        onUploadCompleted={() => {
          queryClient.invalidateQueries({
            queryKey: ["space-assets", spaceId],
          });
          queryClient.invalidateQueries({
            queryKey: ["space-artifacts", spaceId],
          });
        }}
      />
      <MediaLightbox
        asset={selectedAssetForPreview}
        assets={assets}
        spaceId={activeSpace.id}
        onClose={() => setSelectedAssetForPreview(null)}
        onNavigate={(asset) => setSelectedAssetForPreview(asset)}
      />
      <DirectTransferModal
        isOpen={isDirectTransferOpen}
        onClose={() => setIsDirectTransferOpen(false)}
        spaceId={activeSpace.id}
        members={members}
        currentUserId={user?.id}
        onStartTransfer={handleStartDirectTransfer}
        onFallbackToCloud={() => setIsUploadModalOpen(true)}
      />
      <IncomingTransferModal
        transfer={incomingTransfer}
        spaceId={activeSpace.id}
        progress={incomingProgress}
        receivedBlobUrl={receivedBlobUrl}
        onClose={() => {
          setIncomingTransfer(null);
          setIncomingProgress(null);
          setReceivedBlobUrl(null);
        }}
        onAccepted={handleRecipientAccepted}
      />
      <SpaceSummaryModal
        isOpen={isSummaryOpen}
        onClose={() => setIsSummaryOpen(false)}
        spaceId={activeSpace.id}
      />
      <CompleteSpaceModal
        isOpen={isCompleteModalOpen}
        onClose={() => setIsCompleteModalOpen(false)}
        spaceId={activeSpace.id}
        spaceTitle={activeSpace.title}
        isCompleted={isCompleted}
        onStatusChanged={() => {
          queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
          queryClient.invalidateQueries({
            queryKey: ["space-summary", spaceId],
          });
        }}
      />
      <DiagnosticsModal
        isOpen={isDiagnosticsOpen}
        onClose={() => setIsDiagnosticsOpen(false)}
        spaceId={activeSpace.id}
        connectionStatus={connectionStatus}
        latestSequence={
          events.length > 0 ? Math.max(...events.map((e) => e.sequence)) : 0
        }
        peerDiagnostics={peerDiagnostics}
      />
      <SpaceSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        space={activeSpace}
        onUpdated={() => {
          queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
          setIsSettingsOpen(false);
        }}
      />
      <CreateAnnouncementModal
        spaceId={activeSpace.id}
        isOpen={isAnnouncementModalOpen}
        onClose={() => setIsAnnouncementModalOpen(false)}
        onCreated={() => {
          queryClient.invalidateQueries({
            queryKey: ["space-artifacts", spaceId],
          });
        }}
      />
      <SpaceOnboardingTour
        spaceId={activeSpace.id}
        userId={user?.id}
        isOpen={isTourOpen}
        onClose={() => setIsTourOpen(false)}
        onNavigateTab={(tab) => isSpaceTab(tab) && navigateToTab(tab)}
      />
      <DoorCheckInModal
        isOpen={isDoorCheckInOpen}
        onClose={() => setIsDoorCheckInOpen(false)}
        spaceTitle={activeSpace.title}
        members={members}
      />
      <AutoDestructModal
        isOpen={isAutoDestructOpen}
        onClose={() => setIsAutoDestructOpen(false)}
        spaceId={activeSpace.id}
        spaceTitle={activeSpace.title}
        endsAt={activeSpace.ends_at}
        onUpdatedEndsAt={() => {
          queryClient.invalidateQueries({ queryKey: ["space", spaceId] });
        }}
      />
      <GhostModeModal
        isOpen={isGhostModeOpen}
        onClose={() => setIsGhostModeOpen(false)}
        spaceId={activeSpace.id}
        currentGhostAlias={ghostAlias}
        onSaveGhostAlias={handleSaveGhostAlias}
      />
      <CreateSecretSantaModal
        isOpen={isSecretSantaModalOpen}
        onClose={() => setIsSecretSantaModalOpen(false)}
        spaceId={activeSpace.id}
        onCreated={() => {
          queryClient.invalidateQueries({
            queryKey: ["space-artifacts", spaceId],
          });
        }}
      />
      {isRadarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="radar-modal-title"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            backgroundColor: "rgba(0, 0, 0, 0.75)",
            backdropFilter: "blur(6px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsRadarOpen(false);
          }}
        >
          <div
            style={{
              position: "relative",
              width: "100%",
              maxWidth: "480px",
              maxHeight: "90vh",
              overflowY: "auto",
            }}
          >
            <button
              type="button"
              onClick={() => setIsRadarOpen(false)}
              aria-label="Close Radar"
              style={{
                position: "absolute",
                top: "14px",
                right: "14px",
                zIndex: 10,
                background: "rgba(0,0,0,0.5)",
                border: "none",
                borderRadius: "50%",
                width: "32px",
                height: "32px",
                color: "#fff",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ✕
            </button>
            <RendezvousRadar spaceId={activeSpace.id} isHost={isHost} />
          </div>
        </div>
      )}
      <NfcPairingModal
        isOpen={isNfcOpen}
        onClose={() => setIsNfcOpen(false)}
        spaceTitle={activeSpace.title}
        inviteUrl={
          typeof window !== "undefined"
            ? `${window.location.origin}/invite/${activeSpace.id}`
            : `/invite/${activeSpace.id}`
        }
        isHost={isHost}
      />
      <ManageModulesModal
        isOpen={isManageModulesOpen}
        onClose={() => setIsManageModulesOpen(false)}
        spaceId={activeSpace.id}
        currentCapabilities={activeSpace.enabled_capabilities || []}
        template={activeSpace.template}
        onCapabilitiesUpdated={(newCaps) => {
          queryClient.setQueryData(["space", spaceId], (prev: any) =>
            prev ? { ...prev, enabled_capabilities: newCaps } : prev
          );
        }}
      />
      <AuthModal isOpen={isAuthOpen} onClose={() => setIsAuthOpen(false)} />
      <ConfettiCanvas />
    </div>
  );
}

export default function SpaceDetailPage() {
  return (
    <Suspense
      fallback={
        <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
          Loading Space…
        </div>
      }
    >
      <SpaceDetailPageContent />
    </Suspense>
  );
}
