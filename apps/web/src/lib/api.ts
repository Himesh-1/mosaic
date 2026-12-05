import {
  WeddingFunction,
  WeddingWish,
  PhotographerMemberResponse,
  PhotographerListResponse,
  PhotographerInviteResponse,
  CreateInviteRequest,
  CreateSpaceRequest,
  ErrorResponse,
  HealthResponse,
  InvitePreviewResponse,
  InviteResponse,
  JoinSpaceRequest,
  LoginRequest,
  MemberListResponse,
  MeResponse,
  ReadyResponse,
  RegisterRequest,
  SpaceResponse,
  SpaceSummary,
  SpaceSummaryDetailResponse,
  SpaceExportResponse,
  UpdateSpaceRequest,
  GuestJoinRequest,
  UserProfile,
  CheckUsernameResponse,
  UpdateProfileRequest,
  FollowResponse,
  PublicUserProfileResponse,
  ParticipantUser,
  MessageSender,
  SharedPostPreview,
  SharedEventPreview,
  ConversationMessageResponse,
  ConversationResponse,
  CreateConversationRequest,
  SendConversationMessageRequest,
  OpenSnapResponse,
  SocialAuthorSummary,
  CreateStoryRequest,
  StoryItemResponse,
  StoryGroupResponse,
  HighlightItemResponse,
  HighlightResponse,
  CreateHighlightRequest,
  CreateMomentsRecapRequest,
  MomentsRecapResponse,
  UpsertStatusNoteRequest,
  StatusNoteResponse,
  BlockResponse,
  MuteResponse,
  FollowRequestActionResponse,
  PendingFollowRequest,
  UnifiedSearchParams,
  UnifiedSearchResponse,
  DiscoveredEvent,
  DiscoveredCommunity,
  DiscoveredPerson,
  DiscoveredContent,
  CreateReportRequest,
  ResolveReportRequest,
  ReportResponse,
  TieredPresenceStatusResponse,
  ActivityFeedResponse,
  CreateMessageRequest,
  CreatePollRequest,
  CreateQuestionRequest,
  UpdateQuestionStatusRequest,
  CreateBillSplitRequest,
  UpdateBillItemClaimRequest,
  SettleBillPaymentRequest,
  CreateTriviaQuizRequest,
  AdvanceTriviaRequest,
  SubmitTriviaAnswerRequest,
  SubmitProjectRequest,
  JudgeProjectRequest,
  UpvoteProjectRequest,
  StartFoodRunRequest,
  SubmitFoodOrderItemRequest,
  ToggleFoodItemPurchasedRequest,
  CreateSecretSantaRequest,
  JoinSecretSantaRequest,
  VotePollRequest,
  CreateChecklistRequest,
  ToggleChecklistItemRequest,
  ArtifactResponse,
  ArtifactListResponse,
  SignUploadRequest,
  SignUploadResponse,
  CompleteUploadRequest,
  AssetResponse,
  AssetUrlResponse,
  AssetListResponse,
  DirectTransferIntentRequest,
  DirectTransferResponse,
  TransferStatusUpdateRequest,
  IceServersResponse,
  PasswordResetRequest,
  PasswordResetConfirmRequest,
  VerifyEmailRequest,
  VerifyEmailConfirmRequest,
  StatusMessageResponse,
  EditMessageRequest,
  AddReactionRequest,
  CreateAnnouncementRequest,
  RecordDecisionRequest,
  NotificationListResponse,
  NotificationResponse,
  MarkReadResponse,
  DeviceResponse,
  DeviceListResponse,
  RegisterDeviceRequest,
  UpdateDeviceRequest,
  SessionListResponse,
  InviteListResponse,
  ScheduleItemResponse,
  CreateScheduleItemRequest,
  UpdateScheduleItemRequest,
  ItineraryStopResponse,
  CreateItineraryStopRequest,
  UpdateItineraryStopRequest,
  ReorderItineraryRequest,
  ExpenseItemResponse,
  CreateExpenseRequest,
  ExpenseSummaryResponse,
  MeetingPointResponse,
  CreateMeetingPointRequest,
  CheckInResponse,
  CreateCheckInRequest,
  LocationSessionResponse,
  StartLocationSessionRequest,
  UpdateLocationRequest,
  EmergencyPlanResponse,
  EventOverviewResponse,
  EventRecapResponse,
  RecallSourceReference,
  RecallSearchResponse,
  CreateKnowledgeItemRequest,
  UpdateKnowledgeItemRequest,
  KnowledgeItemResponse,
  MemoryItemRef,
  CreateMemoryCollectionRequest,
  UpdateMemoryCollectionRequest,
  MemoryCollectionResponse,
  MemoryCollectionExportResponse,
  RuleTrigger,
  RuleCondition,
  RuleAction,
  RealityRule,
  ChallengePublic,
  ChallengeDefinition,
  CheckpointDef,
  StagePublic,
  StageDefinition,
  CreateGameRequest,
  UpdateGameRequest,
  GameResponse,
  SubmitChallengeRequest,
  SubmitChallengeResponse,
  CheckinCheckpointRequest,
  CheckinCheckpointResponse,
  GameProgressResponse,
  LeaderboardEntry,
  RegisterCapabilitiesRequest,
  DeviceCapabilityRecord,
  DeviceCapabilityListResponse,
  CreateOrchestraSessionRequest,
  AcknowledgeActionRequest,
  UpdateOrchestraStatusRequest,
  OrchestraSessionResponse,
  CreateGameMeshSessionRequest,
  JoinGameMeshSessionRequest,
  GameMeshActionRequest,
  GameMeshActionOutcome,
  GameMeshSessionResponse,
  ReconcileGameMeshRequest,
  ReconcileGameMeshResponse,
  UpdateGameMeshStatusRequest,
  ValidationResult,
  CreateCreatorDraftRequest,
  PublishGameVersionRequest,
  PublishedGameVersionResponse,
  CreatorTemplateResponse,
  CloneGameRequest,
  GameDiscoveryItem,
  CreateSponsorBoothRequest,
  DropContactRequest,
  ClaimPerkRequest,
  SponsorLeadsExportResponse,
  ChannelResponse,
  ChannelCreateRequest,
  ChannelMessageResponse,
  CreateChannelMessageRequest,
  CreateTeamRequest,
  TeamSummaryResponse,
  SponsorBoothContent,
  CreatePublicEventRequest,
  UpdatePublicEventRequest,
  PublicEventResponse,
  PublicEventListResponse,
  OrganizerPublicEventResponse,
  OrganizerPublicEventListResponse,
  PublicEventDiscoveryParams,
  EventRegistrationResponse,
  MyRegistrationListResponse,
  ParticipantListResponse,
  OrganizerRegistrationListResponse,
  CreateTicketTypeRequest,
  UpdateTicketTypeRequest,
  TicketTypeListResponse,
  TicketTypeResponse,
  CreateTicketOrderRequest,
  TicketOrderResponse,
  TicketOrderListResponse,
  MyTicketListResponse,
  MyTicketResponse,
  OrganizerTicketListResponse,
  TicketingSummaryResponse,
  TicketCredentialRequest,
  TicketValidationResponse,
  TicketStatusResponse,
  PostResponse,
  CreatePostRequest,
  PostInteractionRequest,
  PostInteractionResponse,
  CommentResponse,
  CreateCommentRequest,
} from "@mosaic/contracts";

const API_BASE = (process.env.NEXT_PUBLIC_API_URL || "/api/v1").replace(
  /\/+$/,
  "",
);

function persistSessionToken(token?: string | null): void {
  if (!token || typeof window === "undefined") return;
  try {
    localStorage.setItem("mosaic_session_token", token);
  } catch {
    // Ignore storage access errors
  }
}

function clearSessionToken(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem("mosaic_session_token");
  } catch {
    // Ignore storage access errors
  }
}

export class ApiError extends Error {
  code: string;
  status: number;
  details?: unknown;
  requestId?: string | null;

  constructor(
    message: string,
    code: string,
    details?: unknown,
    requestId?: string | null,
    status: number = 0,
  ) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.requestId = requestId;
    this.status = status;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${API_BASE}${path}`;
  const headers = new Headers(options.headers || {});

  if (!headers.has("Authorization") && typeof window !== "undefined") {
    try {
      const token = localStorage.getItem("mosaic_session_token");
      if (token) {
        headers.set("Authorization", `Bearer ${token}`);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  if (
    !headers.has("Content-Type") &&
    options.body &&
    typeof options.body === "string"
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    let errJson: ErrorResponse | null = null;
    try {
      errJson = await response.json();
    } catch {
      // Ignore non-json errors
    }

    if (errJson && errJson.error) {
      let message = errJson.error.message;
      if (
        Array.isArray(errJson.error.details) &&
        errJson.error.details.length > 0
      ) {
        const detailMsgs = (
          errJson.error.details as Array<{ msg?: string; message?: string }>
        )
          .map((d) => d.msg || d.message)
          .filter(Boolean);
        if (detailMsgs.length > 0) {
          message = detailMsgs.join(". ");
        }
      }

      throw new ApiError(
        message,
        errJson.error.code,
        errJson.error.details,
        errJson.error.request_id,
        response.status,
      );
    }

    throw new ApiError(
      `HTTP request failed with status ${response.status}`,
      `http_${response.status}`,
      undefined,
      null,
      response.status,
    );
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export const api = {
  // Health
  getHealth: () => request<HealthResponse>("/health"),
  getReadiness: () => request<ReadyResponse>("/ready"),

  // Auth
  getMe: () => request<MeResponse>("/me"),
  checkUsername: (username: string) =>
    request<CheckUsernameResponse>(`/users/check-username?username=${encodeURIComponent(username)}`),
  updateProfile: (payload: UpdateProfileRequest) =>
    request<UserProfile>("/users/me", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getUserProfile: (username: string) =>
    request<PublicUserProfileResponse>(`/users/${encodeURIComponent(username)}`),
  toggleFollow: (userId: string, mutationId?: string) =>
    request<FollowResponse>(`/users/${encodeURIComponent(userId)}/follow`, {
      method: "POST",
      headers: mutationId ? { "X-Client-Mutation-Id": mutationId } : undefined,
    }),
  followUser: (userId: string, mutationId?: string) =>
    request<FollowResponse>(`/users/${encodeURIComponent(userId)}/follow`, {
      method: "POST",
      headers: mutationId ? { "X-Client-Mutation-Id": mutationId } : undefined,
    }),
  register: async (payload: RegisterRequest) => {
    const res = await request<MeResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    persistSessionToken(res.session?.token);
    return res;
  },
  login: async (payload: LoginRequest) => {
    const res = await request<MeResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    persistSessionToken(res.session?.token);
    return res;
  },
  guestLogin: async (payload: GuestJoinRequest) => {
    const res = await request<MeResponse>("/auth/guest", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    persistSessionToken(res.session?.token);
    return res;
  },
  logout: async () => {
    try {
      return await request<void>("/auth/logout", {
        method: "POST",
      });
    } finally {
      clearSessionToken();
    }
  },
  requestPasswordReset: (payload: PasswordResetRequest) =>
    request<StatusMessageResponse>("/auth/password-reset/request", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  confirmPasswordReset: (payload: PasswordResetConfirmRequest) =>
    request<StatusMessageResponse>("/auth/password-reset/confirm", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  requestEmailVerification: (payload: VerifyEmailRequest = {}) =>
    request<StatusMessageResponse>("/auth/verify-email/request", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  confirmEmailVerification: (payload: VerifyEmailConfirmRequest) =>
    request<StatusMessageResponse>("/auth/verify-email/confirm", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listSessions: () => request<SessionListResponse>("/auth/sessions"),
  revokeSession: (sessionId: string) =>
    request<void>(`/auth/sessions/${sessionId}`, {
      method: "DELETE",
    }),
  deleteAccount: async () => {
    await request<void>("/auth/me", {
      method: "DELETE",
    });
    clearSessionToken();
  },

  // Devices (Phase 5)
  registerDevice: (payload: RegisterDeviceRequest) =>
    request<DeviceResponse>("/devices", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listDevices: () => request<DeviceListResponse>("/devices"),
  updateDevice: (deviceId: string, payload: UpdateDeviceRequest) =>
    request<DeviceResponse>(`/devices/${deviceId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  revokeDevice: (deviceId: string) =>
    request<void>(`/devices/${deviceId}`, {
      method: "DELETE",
    }),

  // Spaces
  createSpace: (payload: CreateSpaceRequest) =>
    request<SpaceResponse>("/spaces", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  getMySpaces: () => request<SpaceSummary[]>("/spaces"),
  lookupSpace: (codeOrSlug: string) =>
    request<InvitePreviewResponse>(
      `/spaces/lookup/${encodeURIComponent(codeOrSlug)}`,
    ),
  getSpace: (spaceId: string) => request<SpaceResponse>(`/spaces/${spaceId}`),
  updateSpace: (spaceId: string, payload: UpdateSpaceRequest) =>
    request<SpaceResponse>(`/spaces/${spaceId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),
  getMembers: (spaceId: string, skill?: string) =>
    request<MemberListResponse>(
      `/spaces/${spaceId}/members${skill ? `?skill=${encodeURIComponent(skill)}` : ""}`,
    ),
  getParticipants: (spaceId: string, skill?: string, q?: string) => {
    const params = new URLSearchParams();
    if (skill) params.set("skill", skill);
    if (q) params.set("q", q);
    const qs = params.toString();
    return request<ParticipantListResponse>(
      `/spaces/${spaceId}/participants${qs ? `?${qs}` : ""}`,
    );
  },
  joinPublicSpace: (spaceId: string) =>
    request<SpaceResponse>(`/spaces/${spaceId}/join`, {
      method: "POST",
    }),
  removeMember: (spaceId: string, userId: string) =>
    request<void>(`/spaces/${spaceId}/members/${userId}`, {
      method: "DELETE",
    }),
  completeSpace: (spaceId: string) =>
    request<SpaceResponse>(`/spaces/${spaceId}/complete`, {
      method: "POST",
    }),
  reopenSpace: (spaceId: string) =>
    request<SpaceResponse>(`/spaces/${spaceId}/reopen`, {
      method: "POST",
    }),
  deleteSpace: (spaceId: string) =>
    request<void>(`/spaces/${spaceId}`, {
      method: "DELETE",
    }),
  getSpaceSummary: (spaceId: string) =>
    request<SpaceSummaryDetailResponse>(`/spaces/${spaceId}/summary`),
  exportSpace: (spaceId: string) =>
    request<SpaceExportResponse>(`/spaces/${spaceId}/export`),

  // Invites
  listInvites: (spaceId: string) =>
    request<InviteListResponse>(`/spaces/${spaceId}/invites`),
  revokeInvite: (spaceId: string, inviteId: string) =>
    request<void>(`/spaces/${spaceId}/invites/${inviteId}`, {
      method: "DELETE",
    }),
  createInvite: (spaceId: string, payload: CreateInviteRequest = {}) =>
    request<InviteResponse>(`/spaces/${spaceId}/invites`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  previewInvite: (token: string) =>
    request<InvitePreviewResponse>(`/invites/${token}/preview`, {
      method: "POST",
    }),
  joinSpace: async (token: string, payload: JoinSpaceRequest = {}) => {
    const space = await request<SpaceResponse>(`/invites/${token}/join`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
    persistSessionToken(space.session_token);
    return space;
  },

  // Activity
  getActivity: (
    spaceId: string,
    afterSequence: number = 0,
    limit: number = 50,
  ) =>
    request<ActivityFeedResponse>(
      `/spaces/${spaceId}/activity?after_sequence=${afterSequence}&limit=${limit}`,
    ),

  // Artifacts
  createMessage: (spaceId: string, payload: CreateMessageRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/messages`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  editMessage: (
    spaceId: string,
    messageId: string,
    payload: EditMessageRequest,
  ) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  deleteMessage: (spaceId: string, messageId: string) =>
    request<void>(`/spaces/${spaceId}/messages/${messageId}`, {
      method: "DELETE",
    }),

  addReaction: (
    spaceId: string,
    messageId: string,
    payload: AddReactionRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/messages/${messageId}/reactions`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  removeReaction: (spaceId: string, messageId: string, emoji: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/messages/${messageId}/reactions/${encodeURIComponent(emoji)}`,
      {
        method: "DELETE",
      },
    ),

  createAnnouncement: (spaceId: string, payload: CreateAnnouncementRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/announcements`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  recordDecision: (spaceId: string, payload: RecordDecisionRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/decisions`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  createPoll: (spaceId: string, payload: CreatePollRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/polls`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  votePoll: (spaceId: string, pollId: string, payload: VotePollRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/polls/${pollId}/vote`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  createChecklist: (spaceId: string, payload: CreateChecklistRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/checklists`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  toggleChecklistItem: (
    spaceId: string,
    checklistId: string,
    itemId: string,
    payload: ToggleChecklistItemRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/checklists/${checklistId}/items/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  deleteChecklistItem: (spaceId: string, checklistId: string, itemId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/checklists/${checklistId}/items/${itemId}`,
      {
        method: "DELETE",
      },
    ),

  listArtifacts: (spaceId: string, type?: string, limit: number = 50) =>
    request<ArtifactListResponse>(
      `/spaces/${spaceId}/artifacts?limit=${limit}${type ? `&type=${type}` : ""}`,
    ),

  // Live Audience Q&A (AMA Wall)
  createQuestion: (spaceId: string, payload: CreateQuestionRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/questions`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  upvoteQuestion: (spaceId: string, questionId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/questions/${questionId}/upvote`,
      {
        method: "POST",
      },
    ),

  updateQuestionStatus: (
    spaceId: string,
    questionId: string,
    payload: UpdateQuestionStatusRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/questions/${questionId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  deleteQuestion: (spaceId: string, questionId: string) =>
    request<void>(`/spaces/${spaceId}/questions/${questionId}`, {
      method: "DELETE",
    }),

  // Group Bill & Tab Splitter
  createBillSplit: (spaceId: string, payload: CreateBillSplitRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/bills`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  updateBillItemClaim: (
    spaceId: string,
    billId: string,
    payload: UpdateBillItemClaimRequest,
  ) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/bills/${billId}/claim`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  settleBillPayment: (
    spaceId: string,
    billId: string,
    payload: SettleBillPaymentRequest,
  ) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/bills/${billId}/settle`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  deleteBillSplit: (spaceId: string, billId: string) =>
    request<void>(`/spaces/${spaceId}/bills/${billId}`, {
      method: "DELETE",
    }),

  // Live Stage Pub Trivia & Quiz Engine
  createTriviaQuiz: (spaceId: string, payload: CreateTriviaQuizRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/trivia`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  advanceTriviaQuiz: (
    spaceId: string,
    triviaId: string,
    payload: AdvanceTriviaRequest,
  ) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/trivia/${triviaId}/advance`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  submitTriviaAnswer: (
    spaceId: string,
    triviaId: string,
    payload: SubmitTriviaAnswerRequest,
  ) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/trivia/${triviaId}/answer`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteTriviaQuiz: (spaceId: string, triviaId: string) =>
    request<void>(`/spaces/${spaceId}/trivia/${triviaId}`, {
      method: "DELETE",
    }),

  // Hackathon Demo Day & Project Expo Deck
  submitProject: (spaceId: string, payload: SubmitProjectRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/projects`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  judgeProject: (
    spaceId: string,
    projectId: string,
    payload: JudgeProjectRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/projects/${projectId}/judge`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  upvoteProject: (spaceId: string, projectId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/projects/${projectId}/upvote`,
      {
        method: "POST",
      },
    ),

  deleteProject: (spaceId: string, projectId: string) =>
    request<void>(`/spaces/${spaceId}/projects/${projectId}`, {
      method: "DELETE",
    }),

  // Coffee & Food Run Aggregator
  startFoodRun: (spaceId: string, payload: StartFoodRunRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/foodruns`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  submitFoodOrderItem: (
    spaceId: string,
    foodrunId: string,
    payload: SubmitFoodOrderItemRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/foodruns/${foodrunId}/order`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  toggleFoodItemPurchased: (
    spaceId: string,
    foodrunId: string,
    itemId: string,
    isPurchased: boolean,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/foodruns/${foodrunId}/items/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify({ item_id: itemId, is_purchased: isPurchased }),
      },
    ),

  deleteFoodRun: (spaceId: string, foodrunId: string) =>
    request<void>(`/spaces/${spaceId}/foodruns/${foodrunId}`, {
      method: "DELETE",
    }),

  // Secret Santa & Mystery Pairing
  createSecretSanta: (spaceId: string, payload: CreateSecretSantaRequest) => {
    const mutationId =
      payload.client_mutation_id ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`);
    return request<ArtifactResponse>(`/spaces/${spaceId}/secret-santa`, {
      method: "POST",
      body: JSON.stringify({ ...payload, client_mutation_id: mutationId }),
      headers: { "X-Client-Mutation-Id": mutationId },
    });
  },

  joinSecretSanta: (
    spaceId: string,
    artifactId: string,
    payload: JoinSecretSantaRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/secret-santa/${artifactId}/join`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  leaveSecretSanta: (spaceId: string, artifactId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/secret-santa/${artifactId}/leave`,
      {
        method: "POST",
      },
    ),

  drawSecretSanta: (spaceId: string, artifactId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/secret-santa/${artifactId}/draw`,
      {
        method: "POST",
      },
    ),

  resetSecretSanta: (spaceId: string, artifactId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/secret-santa/${artifactId}/reset`,
      {
        method: "POST",
      },
    ),

  completeSecretSanta: (spaceId: string, artifactId: string) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/secret-santa/${artifactId}/complete`,
      {
        method: "POST",
      },
    ),

  // Notifications
  listNotifications: (spaceId?: string, unreadOnly?: boolean) => {
    const params = new URLSearchParams();
    if (spaceId) params.set("space_id", spaceId);
    if (unreadOnly) params.set("unread_only", "true");
    const query = params.toString() ? `?${params.toString()}` : "";
    return request<NotificationListResponse>(`/notifications${query}`);
  },

  markNotificationRead: (notificationId: string) =>
    request<NotificationResponse>(`/notifications/${notificationId}/read`, {
      method: "PATCH",
    }),

  markAllNotificationsRead: (spaceId?: string) => {
    const query = spaceId ? `?space_id=${spaceId}` : "";
    return request<MarkReadResponse>(`/notifications/mark-all-read${query}`, {
      method: "POST",
    });
  },

  // Uploads & Assets
  signUpload: (spaceId: string, payload: SignUploadRequest) =>
    request<SignUploadResponse>(`/spaces/${spaceId}/uploads/sign`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  completeUpload: (
    spaceId: string,
    assetId: string,
    payload: CompleteUploadRequest = {},
  ) =>
    request<AssetResponse>(`/spaces/${spaceId}/uploads/${assetId}/complete`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  getAssetUrl: (spaceId: string, assetId: string) =>
    request<AssetUrlResponse>(`/spaces/${spaceId}/assets/${assetId}/url`),

  listAssets: (spaceId: string, limit: number = 50) =>
    request<AssetListResponse>(`/spaces/${spaceId}/assets?limit=${limit}`),

  // WebRTC Direct Transfers
  createDirectTransferIntent: (
    spaceId: string,
    payload: DirectTransferIntentRequest,
  ) =>
    request<DirectTransferResponse>(
      `/spaces/${spaceId}/transfers/direct/intent`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  respondToTransfer: (
    spaceId: string,
    transferId: string,
    action: "accept" | "decline",
  ) =>
    request<DirectTransferResponse>(
      `/spaces/${spaceId}/transfers/direct/${transferId}/respond`,
      {
        method: "POST",
        body: JSON.stringify({ action }),
      },
    ),

  updateTransferStatus: (
    spaceId: string,
    transferId: string,
    payload: TransferStatusUpdateRequest,
  ) =>
    request<DirectTransferResponse>(
      `/spaces/${spaceId}/transfers/direct/${transferId}/status`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  getIceServers: (spaceId: string) =>
    request<IceServersResponse>(`/spaces/${spaceId}/webrtc/ice_servers`),

  // =========================================================================
  // Phase 6: Physical Event OS (EventOS, TripOS, WalkTogether)
  // =========================================================================

  getEventOverview: (spaceId: string) =>
    request<EventOverviewResponse>(`/spaces/${spaceId}/event/overview`),

  listScheduleItems: (spaceId: string) =>
    request<ScheduleItemResponse[]>(`/spaces/${spaceId}/event/schedule`),

  createScheduleItem: (spaceId: string, payload: CreateScheduleItemRequest) =>
    request<ScheduleItemResponse>(`/spaces/${spaceId}/event/schedule`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  updateScheduleItem: (
    spaceId: string,
    itemId: string,
    payload: UpdateScheduleItemRequest,
  ) =>
    request<ScheduleItemResponse>(
      `/spaces/${spaceId}/event/schedule/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  deleteScheduleItem: (spaceId: string, itemId: string) =>
    request<void>(`/spaces/${spaceId}/event/schedule/${itemId}`, {
      method: "DELETE",
    }),

  rsvpScheduleItem: (
    spaceId: string,
    itemId: string,
    status: "going" | "maybe" | "not_going",
    clientMutationId?: string,
  ) =>
    request<ScheduleItemResponse>(
      `/spaces/${spaceId}/event/schedule/${itemId}/rsvp`,
      {
        method: "POST",
        body: JSON.stringify({ status, client_mutation_id: clientMutationId }),
        headers: clientMutationId
          ? { "X-Client-Mutation-Id": clientMutationId }
          : {},
      },
    ),

  listItineraryStops: (spaceId: string) =>
    request<ItineraryStopResponse[]>(`/spaces/${spaceId}/event/itinerary`),

  createItineraryStop: (spaceId: string, payload: CreateItineraryStopRequest) =>
    request<ItineraryStopResponse>(`/spaces/${spaceId}/event/itinerary`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  updateItineraryStop: (
    spaceId: string,
    stopId: string,
    payload: UpdateItineraryStopRequest,
  ) =>
    request<ItineraryStopResponse>(
      `/spaces/${spaceId}/event/itinerary/${stopId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  deleteItineraryStop: (spaceId: string, stopId: string) =>
    request<void>(`/spaces/${spaceId}/event/itinerary/${stopId}`, {
      method: "DELETE",
    }),

  reorderItineraryStops: (spaceId: string, payload: ReorderItineraryRequest) =>
    request<ItineraryStopResponse[]>(
      `/spaces/${spaceId}/event/itinerary/reorder`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  listExpenses: (spaceId: string) =>
    request<ExpenseItemResponse[]>(`/spaces/${spaceId}/event/expenses`),

  createExpense: (spaceId: string, payload: CreateExpenseRequest) =>
    request<ExpenseItemResponse>(`/spaces/${spaceId}/event/expenses`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  getExpenseSummary: (spaceId: string, currency: string = "USD") =>
    request<ExpenseSummaryResponse>(
      `/spaces/${spaceId}/event/expenses/summary?currency=${currency}`,
    ),

  listMeetingPoints: (spaceId: string) =>
    request<MeetingPointResponse[]>(`/spaces/${spaceId}/event/meeting-points`),

  createMeetingPoint: (spaceId: string, payload: CreateMeetingPointRequest) =>
    request<MeetingPointResponse>(`/spaces/${spaceId}/event/meeting-points`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  deleteMeetingPoint: (spaceId: string, pointId: string) =>
    request<void>(`/spaces/${spaceId}/event/meeting-points/${pointId}`, {
      method: "DELETE",
    }),

  listCheckIns: (spaceId: string) =>
    request<CheckInResponse[]>(`/spaces/${spaceId}/event/check-ins`),

  createCheckIn: (spaceId: string, payload: CreateCheckInRequest) =>
    request<CheckInResponse>(`/spaces/${spaceId}/event/check-ins`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  startLocationSharing: (
    spaceId: string,
    payload: StartLocationSessionRequest,
  ) =>
    request<LocationSessionResponse>(
      `/spaces/${spaceId}/event/location/start`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  stopLocationSharing: (spaceId: string) =>
    request<LocationSessionResponse>(`/spaces/${spaceId}/event/location/stop`, {
      method: "POST",
    }),

  updateLocation: (spaceId: string, payload: UpdateLocationRequest) =>
    request<LocationSessionResponse>(
      `/spaces/${spaceId}/event/location/update`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  listActiveLocationSessions: (spaceId: string) =>
    request<LocationSessionResponse[]>(
      `/spaces/${spaceId}/event/location/active`,
    ),

  getEmergencyPlan: (spaceId: string) =>
    request<EmergencyPlanResponse>(`/spaces/${spaceId}/event/emergency`),

  getEventRecap: (spaceId: string) =>
    request<EventRecapResponse>(`/spaces/${spaceId}/event/recap`),

  // --- Phase 7: Recall, Collective Brain & MemoryBox ---

  recallSearch: (
    spaceId: string,
    q: string,
    category?: string,
    sourceType?: string,
  ) => {
    const params = new URLSearchParams({ q });
    if (category) params.set("category", category);
    if (sourceType) params.set("source_type", sourceType);
    return request<RecallSearchResponse>(
      `/spaces/${spaceId}/intelligence/recall?${params.toString()}`,
    );
  },

  listKnowledgeItems: (spaceId: string, category?: string) => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : "";
    return request<KnowledgeItemResponse[]>(
      `/spaces/${spaceId}/intelligence/brain${qs}`,
    );
  },

  getKnowledgeItem: (spaceId: string, itemId: string) =>
    request<KnowledgeItemResponse>(
      `/spaces/${spaceId}/intelligence/brain/${itemId}`,
    ),

  createKnowledgeItem: (spaceId: string, payload: CreateKnowledgeItemRequest) =>
    request<KnowledgeItemResponse>(`/spaces/${spaceId}/intelligence/brain`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  updateKnowledgeItem: (
    spaceId: string,
    itemId: string,
    payload: UpdateKnowledgeItemRequest,
  ) =>
    request<KnowledgeItemResponse>(
      `/spaces/${spaceId}/intelligence/brain/${itemId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  deleteKnowledgeItem: (spaceId: string, itemId: string) =>
    request<{ ok: boolean }>(
      `/spaces/${spaceId}/intelligence/brain/${itemId}`,
      {
        method: "DELETE",
      },
    ),

  listMemoryCollections: (spaceId: string) =>
    request<MemoryCollectionResponse[]>(
      `/spaces/${spaceId}/intelligence/memorybox`,
    ),

  getMemoryCollection: (spaceId: string, collectionId: string) =>
    request<MemoryCollectionResponse>(
      `/spaces/${spaceId}/intelligence/memorybox/${collectionId}`,
    ),

  createMemoryCollection: (
    spaceId: string,
    payload: CreateMemoryCollectionRequest,
  ) =>
    request<MemoryCollectionResponse>(
      `/spaces/${spaceId}/intelligence/memorybox`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  updateMemoryCollection: (
    spaceId: string,
    collectionId: string,
    payload: UpdateMemoryCollectionRequest,
  ) =>
    request<MemoryCollectionResponse>(
      `/spaces/${spaceId}/intelligence/memorybox/${collectionId}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  deleteMemoryCollection: (spaceId: string, collectionId: string) =>
    request<{ ok: boolean }>(
      `/spaces/${spaceId}/intelligence/memorybox/${collectionId}`,
      {
        method: "DELETE",
      },
    ),

  exportMemoryCollection: (spaceId: string, collectionId: string) =>
    request<MemoryCollectionExportResponse>(
      `/spaces/${spaceId}/intelligence/memorybox/${collectionId}/export`,
    ),

  // --- Phase 8: Reality Engine & IRL Games ---

  listGames: (spaceId: string, status?: string) => {
    const qs = status ? `?status=${encodeURIComponent(status)}` : "";
    return request<GameResponse[]>(`/spaces/${spaceId}/games${qs}`);
  },

  getGame: (spaceId: string, gameId: string) =>
    request<GameResponse>(`/spaces/${spaceId}/games/${gameId}`),

  getGameTemplate: (spaceId: string, templateId: string) =>
    request<{
      template: string;
      suggested_title: string;
      stages: StageDefinition[];
      rules: RealityRule[];
    }>(`/spaces/${spaceId}/games/templates/${templateId}`),

  createGame: (spaceId: string, payload: CreateGameRequest) =>
    request<GameResponse>(`/spaces/${spaceId}/games`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  updateGame: (spaceId: string, gameId: string, payload: UpdateGameRequest) =>
    request<GameResponse>(`/spaces/${spaceId}/games/${gameId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  publishGame: (spaceId: string, gameId: string) =>
    request<GameResponse>(`/spaces/${spaceId}/games/${gameId}/publish`, {
      method: "POST",
    }),

  deleteGame: (spaceId: string, gameId: string) =>
    request<{ ok: boolean }>(`/spaces/${spaceId}/games/${gameId}`, {
      method: "DELETE",
    }),

  getGameProgress: (spaceId: string, gameId: string) =>
    request<GameProgressResponse>(
      `/spaces/${spaceId}/games/${gameId}/progress`,
    ),

  submitGameChallenge: (
    spaceId: string,
    gameId: string,
    payload: SubmitChallengeRequest,
  ) =>
    request<SubmitChallengeResponse>(
      `/spaces/${spaceId}/games/${gameId}/submit`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  checkinGameCheckpoint: (
    spaceId: string,
    gameId: string,
    payload: CheckinCheckpointRequest,
  ) =>
    request<CheckinCheckpointResponse>(
      `/spaces/${spaceId}/games/${gameId}/checkin`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  getGameLeaderboard: (spaceId: string, gameId: string) =>
    request<LeaderboardEntry[]>(
      `/spaces/${spaceId}/games/${gameId}/leaderboard`,
    ),

  // --- Pillar A: Device Orchestra ---
  registerDeviceCapabilities: (
    spaceId: string,
    payload: RegisterCapabilitiesRequest,
  ) =>
    request<DeviceCapabilityRecord>(
      `/spaces/${spaceId}/orchestra/capabilities`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  listDeviceCapabilities: (spaceId: string) =>
    request<DeviceCapabilityListResponse>(
      `/spaces/${spaceId}/orchestra/capabilities`,
    ),

  createOrchestraSession: (
    spaceId: string,
    payload: CreateOrchestraSessionRequest,
  ) =>
    request<OrchestraSessionResponse>(`/spaces/${spaceId}/orchestra/sessions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listOrchestraSessions: (spaceId: string) =>
    request<OrchestraSessionResponse[]>(
      `/spaces/${spaceId}/orchestra/sessions`,
    ),

  getOrchestraSession: (spaceId: string, sessionId: string) =>
    request<OrchestraSessionResponse>(
      `/spaces/${spaceId}/orchestra/sessions/${sessionId}`,
    ),

  dispatchOrchestraAction: (
    spaceId: string,
    sessionId: string,
    actionIndex?: number,
  ) =>
    request<OrchestraSessionResponse>(
      `/spaces/${spaceId}/orchestra/sessions/${sessionId}/dispatch${typeof actionIndex === "number" ? `?action_index=${actionIndex}` : ""}`,
      { method: "POST" },
    ),

  acknowledgeOrchestraAction: (
    spaceId: string,
    sessionId: string,
    actionId: string,
    payload: AcknowledgeActionRequest,
  ) =>
    request<{ message: string; status: string }>(
      `/spaces/${spaceId}/orchestra/sessions/${sessionId}/actions/${actionId}/ack`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  updateOrchestraSessionStatus: (
    spaceId: string,
    sessionId: string,
    payload: UpdateOrchestraStatusRequest,
  ) =>
    request<OrchestraSessionResponse>(
      `/spaces/${spaceId}/orchestra/sessions/${sessionId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  // --- Pillar B: GameMesh ---
  createGameMeshSession: (
    spaceId: string,
    payload: CreateGameMeshSessionRequest,
  ) =>
    request<GameMeshSessionResponse>(`/spaces/${spaceId}/gamemesh/sessions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listGameMeshSessions: (spaceId: string) =>
    request<GameMeshSessionResponse[]>(`/spaces/${spaceId}/gamemesh/sessions`),

  getGameMeshSession: (spaceId: string, sessionId: string) =>
    request<GameMeshSessionResponse>(
      `/spaces/${spaceId}/gamemesh/sessions/${sessionId}`,
    ),

  joinGameMeshSession: (
    spaceId: string,
    sessionId: string,
    payload: JoinGameMeshSessionRequest,
  ) =>
    request<GameMeshSessionResponse>(
      `/spaces/${spaceId}/gamemesh/sessions/${sessionId}/join`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  submitGameMeshAction: (
    spaceId: string,
    sessionId: string,
    payload: GameMeshActionRequest,
  ) =>
    request<GameMeshActionOutcome>(
      `/spaces/${spaceId}/gamemesh/sessions/${sessionId}/action`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  reconcileGameMeshSession: (
    spaceId: string,
    sessionId: string,
    payload: ReconcileGameMeshRequest,
  ) =>
    request<ReconcileGameMeshResponse>(
      `/spaces/${spaceId}/gamemesh/sessions/${sessionId}/reconcile`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  updateGameMeshSessionStatus: (
    spaceId: string,
    sessionId: string,
    payload: UpdateGameMeshStatusRequest,
  ) =>
    request<GameMeshSessionResponse>(
      `/spaces/${spaceId}/gamemesh/sessions/${sessionId}/status`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      },
    ),

  // --- Pillar C: Creator Platform ---
  listCreatorTemplates: () =>
    request<CreatorTemplateResponse[]>(`/creator/templates`),

  discoverPublishedGames: (params?: { template_type?: string; q?: string }) => {
    const qParams = new URLSearchParams();
    if (params?.template_type)
      qParams.set("template_type", params.template_type);
    if (params?.q) qParams.set("q", params.q);
    const queryStr = qParams.toString() ? `?${qParams.toString()}` : "";
    return request<GameDiscoveryItem[]>(`/creator/games/discover${queryStr}`);
  },

  createCreatorDraft: (spaceId: string, payload: CreateCreatorDraftRequest) =>
    request<any>(`/spaces/${spaceId}/creator/games`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  validateGameDraft: (spaceId: string, gameId: string) =>
    request<ValidationResult>(
      `/spaces/${spaceId}/creator/games/${gameId}/validate`,
      {
        method: "POST",
      },
    ),

  publishGameVersion: (
    spaceId: string,
    gameId: string,
    payload: PublishGameVersionRequest,
  ) =>
    request<PublishedGameVersionResponse>(
      `/spaces/${spaceId}/creator/games/${gameId}/publish`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),

  listPublishedVersions: (spaceId: string, gameId: string) =>
    request<PublishedGameVersionResponse[]>(
      `/spaces/${spaceId}/creator/games/${gameId}/versions`,
    ),

  cloneGameToSpace: (
    spaceId: string,
    gameId: string,
    payload: CloneGameRequest,
  ) =>
    request<any>(`/spaces/${spaceId}/creator/games/${gameId}/clone`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // --- Pillar 12: Sponsor Lead Capture & Digital Swag Bag ---
  createSponsorBooth: (spaceId: string, payload: CreateSponsorBoothRequest) =>
    request<ArtifactResponse>(`/spaces/${spaceId}/sponsors`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: payload.client_mutation_id
        ? { "X-Client-Mutation-Id": payload.client_mutation_id }
        : {},
    }),

  listSponsorBooths: (spaceId: string) =>
    request<ArtifactResponse[]>(`/spaces/${spaceId}/sponsors`),

  dropContactSponsor: (
    spaceId: string,
    boothId: string,
    payload: DropContactRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/sponsors/${boothId}/drop-contact`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  claimSponsorPerk: (
    spaceId: string,
    boothId: string,
    payload: ClaimPerkRequest,
  ) =>
    request<ArtifactResponse>(
      `/spaces/${spaceId}/sponsors/${boothId}/claim-perk`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: payload.client_mutation_id
          ? { "X-Client-Mutation-Id": payload.client_mutation_id }
          : {},
      },
    ),

  getSponsorLeads: (spaceId: string, boothId: string) =>
    request<SponsorLeadsExportResponse>(
      `/spaces/${spaceId}/sponsors/${boothId}/leads`,
    ),

  deleteSponsorBooth: (spaceId: string, boothId: string) =>
    request<void>(`/spaces/${spaceId}/sponsors/${boothId}`, {
      method: "DELETE",
    }),

  // Public Event discovery and organizer workflow
  discoverPublicEvents: (params: PublicEventDiscoveryParams = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== "") query.set(key, String(value));
    });
    const queryString = query.toString();
    return request<PublicEventListResponse>(
      `/events${queryString ? `?${queryString}` : ""}`,
    );
  },
  getPublicEventBySlug: (slug: string) =>
    request<PublicEventResponse>(`/events/by-slug/${encodeURIComponent(slug)}`),
  listMyPublicEvents: () =>
    request<OrganizerPublicEventListResponse>("/events/mine"),
  getMyPublicEvent: (eventId: string) =>
    request<OrganizerPublicEventResponse>(
      `/events/mine/${encodeURIComponent(eventId)}`,
    ),
  createPublicEvent: (payload: CreatePublicEventRequest, mutationId: string) =>
    request<OrganizerPublicEventResponse>("/events", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: { "X-Client-Mutation-Id": mutationId },
    }),
  updatePublicEvent: (
    eventId: string,
    payload: UpdatePublicEventRequest,
    mutationId: string,
  ) =>
    request<OrganizerPublicEventResponse>(
      `/events/${encodeURIComponent(eventId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  publishPublicEvent: (eventId: string, mutationId: string) =>
    request<OrganizerPublicEventResponse>(
      `/events/${encodeURIComponent(eventId)}/publish`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  unpublishPublicEvent: (eventId: string, mutationId: string) =>
    request<OrganizerPublicEventResponse>(
      `/events/${encodeURIComponent(eventId)}/unpublish`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  cancelPublicEvent: (eventId: string, mutationId: string) =>
    request<OrganizerPublicEventResponse>(
      `/events/${encodeURIComponent(eventId)}/cancel`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  getMyEventRegistration: (eventId: string) =>
    request<EventRegistrationResponse | null>(
      `/events/${encodeURIComponent(eventId)}/registration`,
    ),
  registerForEvent: (eventId: string, mutationId: string) =>
    request<EventRegistrationResponse>(
      `/events/${encodeURIComponent(eventId)}/registrations`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  cancelMyEventRegistration: (eventId: string, mutationId: string) =>
    request<EventRegistrationResponse>(
      `/events/${encodeURIComponent(eventId)}/registration/cancel`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  listMyEventRegistrations: (limit = 20, offset = 0) =>
    request<MyRegistrationListResponse>(
      `/events/my-registrations?limit=${limit}&offset=${offset}`,
    ),
  listEventRegistrations: (eventId: string, limit = 20, offset = 0) =>
    request<OrganizerRegistrationListResponse>(
      `/events/${encodeURIComponent(eventId)}/registrations?limit=${limit}&offset=${offset}`,
    ),
  updateEventRegistration: (
    eventId: string,
    registrationId: string,
    action: "approve" | "reject" | "cancel",
    mutationId: string,
  ) =>
    request<EventRegistrationResponse>(
      `/events/${encodeURIComponent(eventId)}/registrations/${encodeURIComponent(registrationId)}/${action}`,
      {
        method: "POST",
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  listPublicTicketTypes: (eventId: string) =>
    request<TicketTypeListResponse>(
      `/events/${encodeURIComponent(eventId)}/ticket-types`,
    ),
  listManagedTicketTypes: (eventId: string) =>
    request<TicketTypeListResponse>(
      `/events/${encodeURIComponent(eventId)}/ticket-types/manage`,
    ),
  createTicketType: (
    eventId: string,
    payload: CreateTicketTypeRequest,
    mutationId: string,
  ) =>
    request<TicketTypeResponse>(
      `/events/${encodeURIComponent(eventId)}/ticket-types`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  updateTicketType: (
    eventId: string,
    ticketTypeId: string,
    payload: UpdateTicketTypeRequest,
    mutationId: string,
  ) =>
    request<TicketTypeResponse>(
      `/events/${encodeURIComponent(eventId)}/ticket-types/${encodeURIComponent(ticketTypeId)}`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  createTicketOrder: (
    eventId: string,
    payload: CreateTicketOrderRequest,
    mutationId: string,
  ) =>
    request<TicketOrderResponse>(
      `/events/${encodeURIComponent(eventId)}/orders`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  listMyTickets: (limit = 20, offset = 0) =>
    request<MyTicketListResponse>(
      `/events/my-tickets?limit=${limit}&offset=${offset}`,
    ),
  getMyTicket: (ticketId: string) =>
    request<MyTicketResponse>(`/tickets/${encodeURIComponent(ticketId)}`),
  listMyOrders: (limit = 20, offset = 0) =>
    request<TicketOrderListResponse>(
      `/orders/my?limit=${limit}&offset=${offset}`,
    ),
  getMyOrder: (orderId: string) =>
    request<TicketOrderResponse>(`/orders/${encodeURIComponent(orderId)}`),
  listEventTickets: (eventId: string, limit = 50, offset = 0) =>
    request<OrganizerTicketListResponse>(
      `/events/${encodeURIComponent(eventId)}/tickets?limit=${limit}&offset=${offset}`,
    ),
  getTicketingSummary: (eventId: string) =>
    request<TicketingSummaryResponse>(
      `/events/${encodeURIComponent(eventId)}/ticketing-summary`,
    ),
  revokeTicket: (eventId: string, ticketId: string, mutationId: string) =>
    request<TicketStatusResponse>(
      `/events/${encodeURIComponent(eventId)}/tickets/${encodeURIComponent(ticketId)}/revoke`,
      { method: "POST", headers: { "X-Client-Mutation-Id": mutationId } },
    ),
  validateTicket: (
    eventId: string,
    payload: TicketCredentialRequest,
    mutationId: string,
  ) =>
    request<TicketValidationResponse>(
      `/events/${encodeURIComponent(eventId)}/tickets/validate`,
      {
        method: "POST",
        body: JSON.stringify(payload),
        headers: { "X-Client-Mutation-Id": mutationId },
      },
    ),
  // Phase 3: Channels & Teams
  listChannels: (spaceId: string) =>
    request<ChannelResponse[]>(`/spaces/${encodeURIComponent(spaceId)}/channels`),
  createChannel: (spaceId: string, payload: ChannelCreateRequest) =>
    request<ChannelResponse>(`/spaces/${encodeURIComponent(spaceId)}/channels`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listChannelMessages: (spaceId: string, channelId: string, limit = 50) =>
    request<ChannelMessageResponse[]>(
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/messages?limit=${limit}`,
    ),
  sendChannelMessage: (
    spaceId: string,
    channelId: string,
    payload: CreateChannelMessageRequest,
  ) =>
    request<ChannelMessageResponse>(
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/messages`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      },
    ),
  toggleChannelReaction: (
    spaceId: string,
    channelId: string,
    messageId: string,
    emoji: string,
  ) =>
    request<{ reactions: Record<string, string[]> }>(
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}/reactions`,
      {
        method: "POST",
        body: JSON.stringify({ emoji }),
      },
    ),
  deleteChannelMessage: (spaceId: string, channelId: string, messageId: string) =>
    request<void>(
      `/spaces/${encodeURIComponent(spaceId)}/channels/${encodeURIComponent(channelId)}/messages/${encodeURIComponent(messageId)}`,
      {
        method: "DELETE",
      },
    ),
  createTeam: (spaceId: string, payload: CreateTeamRequest) =>
    request<TeamSummaryResponse>(`/spaces/${encodeURIComponent(spaceId)}/teams`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  listTeams: (spaceId: string) =>
    request<TeamSummaryResponse[]>(`/spaces/${encodeURIComponent(spaceId)}/teams`),

  // Phase 4: Social Feeds, Posts, Comments & Vertical Reels
  getPosts: (params?: {
    feed_type?: string;
    sort?: string;
    author_id?: string;
    username?: string;
    space_id?: string;
    type?: string;
    limit?: number;
    offset?: number;
  }) => {
    const searchParams = new URLSearchParams();
    if (params?.feed_type) searchParams.set("feed_type", params.feed_type);
    if (params?.sort) searchParams.set("sort", params.sort);
    if (params?.author_id) searchParams.set("author_id", params.author_id);
    if (params?.username) searchParams.set("username", params.username);
    if (params?.space_id) searchParams.set("space_id", params.space_id);
    if (params?.type) searchParams.set("type", params.type);
    if (params?.limit) searchParams.set("limit", String(params.limit));
    if (params?.offset) searchParams.set("offset", String(params.offset));
    const qs = searchParams.toString();
    return request<PostResponse[]>(`/posts${qs ? `?${qs}` : ""}`);
  },

  createPost: (payload: CreatePostRequest, mutationId?: string) =>
    request<PostResponse>("/posts", {
      method: "POST",
      body: JSON.stringify(payload),
      headers: mutationId ? { "X-Client-Mutation-Id": mutationId } : {},
    }),

  getPost: (id: string) =>
    request<PostResponse>(`/posts/${encodeURIComponent(id)}`),

  interactPost: (id: string, payload: PostInteractionRequest, mutationId?: string) =>
    request<PostInteractionResponse>(`/posts/${encodeURIComponent(id)}/interact`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: mutationId ? { "X-Client-Mutation-Id": mutationId } : {},
    }),

  getPostComments: (id: string) =>
    request<CommentResponse[]>(`/posts/${encodeURIComponent(id)}/comments`),

  createPostComment: (id: string, payload: CreateCommentRequest, mutationId?: string) =>
    request<CommentResponse>(`/posts/${encodeURIComponent(id)}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
      headers: mutationId ? { "X-Client-Mutation-Id": mutationId } : {},
    }),

  deletePost: (id: string) =>
    request<{ status: string; id: string }>(`/posts/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),

  // Phase 5: Messaging & Privacy Controls
  getConversations: () =>
    request<ConversationResponse[]>("/conversations"),

  createConversation: (payload: CreateConversationRequest) =>
    request<ConversationResponse>("/conversations", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getConversation: (id: string) =>
    request<ConversationResponse>(`/conversations/${encodeURIComponent(id)}`),

  getConversationMessages: (id: string, params?: { limit?: number; before?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.limit) searchParams.set("limit", String(params.limit));
    if (params?.before) searchParams.set("before", params.before);
    const qs = searchParams.toString();
    return request<ConversationMessageResponse[]>(`/conversations/${encodeURIComponent(id)}/messages${qs ? `?${qs}` : ""}`);
  },

  sendConversationMessage: (id: string, payload: SendConversationMessageRequest) =>
    request<ConversationMessageResponse>(`/conversations/${encodeURIComponent(id)}/messages`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  markConversationRead: (id: string, payload?: { last_read_message_id?: string }) =>
    request<{ success: boolean; conversation_id: string; last_read_message_id?: string }>(`/conversations/${encodeURIComponent(id)}/read`, {
      method: "POST",
      body: JSON.stringify(payload || {}),
    }),

  deleteConversationMessage: (conversationId: string, messageId: string) =>
    request<void>(`/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`, {
      method: "DELETE",
    }),

  openConversationSnap: (conversationId: string, messageId: string) =>
    request<OpenSnapResponse>(
      `/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}/open-snap`,
      { method: "POST" }
    ),

  // Stories, Moments Archive, Highlights & Status Notes
  createStory: (payload: CreateStoryRequest) =>
    request<StoryItemResponse>("/social/stories", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listStories: (params?: { spaceId?: string; scope?: "feed" | "contacts" | "self" }) => {
    const q = new URLSearchParams();
    if (params?.spaceId) q.set("space_id", params.spaceId);
    if (params?.scope) q.set("scope", params.scope);
    const qs = q.toString();
    return request<StoryGroupResponse[]>(`/social/stories${qs ? `?${qs}` : ""}`);
  },

  markStoryViewed: (storyId: string) =>
    request<{ story_id: string; views_count: number }>(
      `/social/stories/${encodeURIComponent(storyId)}/view`,
      { method: "POST" }
    ),

  toggleStoryLike: (storyId: string) =>
    request<{ story_id: string; liked: boolean; likes_count: number }>(
      `/social/stories/${encodeURIComponent(storyId)}/like`,
      { method: "POST" }
    ),

  deleteStory: (storyId: string) =>
    request<{ deleted: boolean; story_id: string }>(
      `/social/stories/${encodeURIComponent(storyId)}`,
      { method: "DELETE" }
    ),

  getMomentsArchive: (params?: { spaceId?: string; limit?: number }) => {
    const q = new URLSearchParams();
    if (params?.spaceId) q.set("space_id", params.spaceId);
    if (params?.limit) q.set("limit", String(params.limit));
    const qs = q.toString();
    return request<StoryItemResponse[]>(`/social/moments/archive${qs ? `?${qs}` : ""}`);
  },

  createMomentsRecap: (payload: CreateMomentsRecapRequest) =>
    request<MomentsRecapResponse>("/social/moments/recap", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listHighlights: (params?: { userId?: string; spaceId?: string }) => {
    const q = new URLSearchParams();
    if (params?.userId) q.set("user_id", params.userId);
    if (params?.spaceId) q.set("space_id", params.spaceId);
    const qs = q.toString();
    return request<HighlightResponse[]>(`/social/highlights${qs ? `?${qs}` : ""}`);
  },

  createHighlight: (payload: CreateHighlightRequest) =>
    request<HighlightResponse>("/social/highlights", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  addHighlightItem: (
    highlightId: string,
    payload: { story_id?: string; media_url?: string; mime_type?: string; caption?: string }
  ) =>
    request<HighlightResponse>(
      `/social/highlights/${encodeURIComponent(highlightId)}/items`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  deleteHighlight: (highlightId: string) =>
    request<{ deleted: boolean; highlight_id: string }>(
      `/social/highlights/${encodeURIComponent(highlightId)}`,
      { method: "DELETE" }
    ),

  listStatusNotes: () => request<StatusNoteResponse[]>("/social/notes"),

  upsertMyStatusNote: (payload: UpsertStatusNoteRequest) =>
    request<StatusNoteResponse>("/social/notes/me", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  clearMyStatusNote: () =>
    request<{ cleared: boolean }>("/social/notes/me", {
      method: "DELETE",
    }),

  blockUser: (userId: string) =>
    request<BlockResponse>(`/users/${encodeURIComponent(userId)}/block`, {
      method: "POST",
    }),

  muteUser: (userId: string) =>
    request<MuteResponse>(`/users/${encodeURIComponent(userId)}/mute`, {
      method: "POST",
    }),

  getFollowRequests: () =>
    request<PendingFollowRequest[]>("/users/follow-requests"),

  acceptFollowRequest: (followerId: string) =>
    request<FollowRequestActionResponse>(`/users/follow-requests/${encodeURIComponent(followerId)}/accept`, {
      method: "POST",
    }),

  rejectFollowRequest: (followerId: string) =>
    request<FollowRequestActionResponse>(`/users/follow-requests/${encodeURIComponent(followerId)}/reject`, {
      method: "POST",
    }),

  // Phase 6: Unified Search & Discovery
  searchDiscover: (params: UnifiedSearchParams = {}) => {
    const searchParams = new URLSearchParams();
    if (params.q) searchParams.set("q", params.q);
    if (params.category) searchParams.set("category", params.category);
    if (params.type) searchParams.set("type", params.type);
    if (params.city) searchParams.set("city", params.city);
    if (params.starts_after) searchParams.set("starts_after", params.starts_after);
    if (params.starts_before) searchParams.set("starts_before", params.starts_before);
    if (params.limit) searchParams.set("limit", String(params.limit));
    const qs = searchParams.toString();
    return request<UnifiedSearchResponse>(`/discover/search${qs ? `?${qs}` : ""}`);
  },

  // Phase 6: Moderation & Reports
  createReport: (payload: CreateReportRequest) =>
    request<ReportResponse>("/reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listReports: (status = "pending", targetType?: string, limit = 50, offset = 0) => {
    const searchParams = new URLSearchParams();
    if (status) searchParams.set("status", status);
    if (targetType) searchParams.set("target_type", targetType);
    searchParams.set("limit", String(limit));
    searchParams.set("offset", String(offset));
    return request<ReportResponse[]>(`/reports?${searchParams.toString()}`);
  },

  resolveReport: (reportId: string, payload: ResolveReportRequest) =>
    request<ReportResponse>(`/reports/${encodeURIComponent(reportId)}/resolve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getTieredPresenceStatus: (spaceId: string) =>
    request<TieredPresenceStatusResponse>(`/spaces/${encodeURIComponent(spaceId)}/presence/tiered-status`),

  // Wedding & Functions API
  getWeddingFunctions: (spaceId: string) =>
    request<{ functions: WeddingFunction[] }>(`/spaces/${encodeURIComponent(spaceId)}/wedding/functions`),

  createWeddingFunction: (spaceId: string, payload: Partial<WeddingFunction>) =>
    request<WeddingFunction>(`/spaces/${encodeURIComponent(spaceId)}/wedding/functions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  seedWeddingPresets: (spaceId: string) =>
    request<{ functions: WeddingFunction[] }>(`/spaces/${encodeURIComponent(spaceId)}/wedding/functions/presets`, {
      method: "POST",
      body: JSON.stringify({ include_standard_five: true }),
    }),

  reactToWeddingMemory: (spaceId: string, assetId: string, emoji: string) =>
    request<{ status: string; asset_id: string; reactions: Record<string, number> }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/memories/${encodeURIComponent(assetId)}/react`,
      {
        method: "POST",
        body: JSON.stringify({ emoji }),
      }
    ),

  moderateWeddingMemory: (spaceId: string, assetId: string, isApprovedForWall: boolean) =>
    request<{ status: string; asset_id: string; is_approved_for_wall: boolean }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/memories/${encodeURIComponent(assetId)}/moderate`,
      {
        method: "PUT",
        body: JSON.stringify({ is_approved_for_wall: isApprovedForWall }),
      }
    ),

  createWeddingWish: (spaceId: string, payload: { author_name: string; message: string; function_id?: string; media_asset_id?: string }) =>
    request<WeddingWish>(`/spaces/${encodeURIComponent(spaceId)}/wedding/guestbook`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getWeddingWishes: (spaceId: string, functionId?: string) => {
    const q = functionId ? `?function_id=${encodeURIComponent(functionId)}` : "";
    return request<{ space_id: string; wishes: WeddingWish[]; total_count: number }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/guestbook${q}`
    );
  },

  togglePinWeddingWish: (spaceId: string, wishId: string) =>
    request<{ status: string; wish_id: string; is_pinned: boolean }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/guestbook/${encodeURIComponent(wishId)}/pin`,
      { method: "PUT" }
    ),

  reactToWeddingWish: (spaceId: string, wishId: string, emoji: string) =>
    request<{ status: string; wish_id: string; reactions: Record<string, number> }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/guestbook/${encodeURIComponent(wishId)}/react`,
      {
        method: "POST",
        body: JSON.stringify({ emoji }),
      }
    ),

  deleteWeddingWish: (spaceId: string, wishId: string) =>
    request<{ status: string; wish_id: string }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/guestbook/${encodeURIComponent(wishId)}`,
      { method: "DELETE" }
    ),

  getPhotographers: (spaceId: string) =>
    request<PhotographerListResponse>(`/spaces/${encodeURIComponent(spaceId)}/wedding/photographers`),

  createPhotographerInvite: (spaceId: string) =>
    request<PhotographerInviteResponse>(`/spaces/${encodeURIComponent(spaceId)}/wedding/photographers/invite`, {
      method: "POST",
    }),

  assignPhotographerRole: (spaceId: string, userId: string) =>
    request<{ status: string; user_id: string; role: string }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/photographers/${encodeURIComponent(userId)}`,
      { method: "POST" }
    ),

  revokePhotographerRole: (spaceId: string, userId: string) =>
    request<{ status: string; user_id: string; role: string }>(
      `/spaces/${encodeURIComponent(spaceId)}/wedding/photographers/${encodeURIComponent(userId)}`,
      { method: "DELETE" }
    ),

  getWeddingVaultExportUrl: (spaceId: string) =>
    `/api/v1/spaces/${encodeURIComponent(spaceId)}/wedding/vault/export`,

  updateMemberRole: (
    spaceId: string,
    userId: string,
    payload: { role?: string; role_tag?: string | null }
  ) =>
    request<{ status: string; user_id: string; space_id: string; role: string; role_tag?: string | null }>(
      `/spaces/${encodeURIComponent(spaceId)}/members/${encodeURIComponent(userId)}/role`,
      {
        method: "PATCH",
        body: JSON.stringify(payload),
      }
    ),
};

export type {
  WeddingFunction,
  WeddingWish,
  PhotographerMemberResponse,
  PhotographerListResponse,
  PhotographerInviteResponse,
  ParticipantUser,
  MessageSender,
  SharedPostPreview,
  SharedEventPreview,
  ConversationMessageResponse,
  ConversationResponse,
  CreateConversationRequest,
  SendConversationMessageRequest,
  OpenSnapResponse,
  SocialAuthorSummary,
  CreateStoryRequest,
  StoryItemResponse,
  StoryGroupResponse,
  HighlightItemResponse,
  HighlightResponse,
  CreateHighlightRequest,
  CreateMomentsRecapRequest,
  MomentsRecapResponse,
  UpsertStatusNoteRequest,
  StatusNoteResponse,
  BlockResponse,
  MuteResponse,
  FollowRequestActionResponse,
  PendingFollowRequest,
  UnifiedSearchParams,
  UnifiedSearchResponse,
  DiscoveredEvent,
  DiscoveredCommunity,
  DiscoveredPerson,
  DiscoveredContent,
  CreateReportRequest,
  ResolveReportRequest,
  ReportResponse,
  TieredPresenceStatusResponse,
};
