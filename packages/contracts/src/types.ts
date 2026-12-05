export interface UserProfile {
  id: string;
  username?: string | null;
  email?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  bio?: string | null;
  skills?: string[];
  interests?: string[];
  links?: string[];
  is_private?: boolean;
  is_guest: boolean;
  email_verified?: boolean;
  status: string;
  created_at: string;
}

export interface CheckUsernameResponse {
  available: boolean;
  valid: boolean;
  message: string;
}

export interface UpdateProfileRequest {
  username?: string | null;
  display_name?: string | null;
  bio?: string | null;
  skills?: string[];
  interests?: string[];
  links?: string[];
  is_private?: boolean;
  avatar_asset_id?: string | null;
}

export interface FollowResponse {
  following: boolean;
  status: string;
  followers_count: number;
}

export interface PublicUserProfileResponse {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  bio?: string | null;
  skills: string[];
  interests: string[];
  links: string[];
  is_private: boolean;
  created_at: string;
  followers_count: number;
  following_count: number;
  is_following: boolean;
  follow_status?: string | null;
  is_blocked?: boolean;
  is_muted?: boolean;
  attended_events: Array<{
    id: string;
    title: string;
    slug: string;
    template: string;
    space_type: string;
    cover_color?: string | null;
    starts_at?: string | null;
  }>;
}

export interface DeviceSessionInfo {
  id: string;
  token?: string | null;
  device_id?: string | null;
  device_label?: string | null;
  last_seen_at: string;
  expires_at: string;
}

export interface SessionDetailResponse {
  id: string;
  device_id?: string | null;
  device_label?: string | null;
  user_agent?: string | null;
  last_seen_at: string;
  expires_at: string;
  is_current: boolean;
}

export interface SessionListResponse {
  sessions: SessionDetailResponse[];
  total_count: number;
}

export interface RegisterDeviceRequest {
  device_id?: string | null;
  device_label?: string | null;
  client_type?: string;
  app_version?: string | null;
}

export interface UpdateDeviceRequest {
  device_label?: string | null;
}

export interface DeviceResponse {
  id: string;
  user_id: string;
  device_label?: string | null;
  client_type: string;
  app_version?: string | null;
  status: string;
  registered_at: string;
  last_active_at: string;
  revoked_at?: string | null;
}

export interface DeviceListResponse {
  devices: DeviceResponse[];
  total_count: number;
}

export interface MeResponse {
  user: UserProfile;
  session: DeviceSessionInfo;
}

export interface RegisterRequest {
  email: string;
  password: string;
  display_name: string;
  device_label?: string | null;
  device_id?: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
  device_label?: string | null;
  device_id?: string | null;
}

export interface GuestJoinRequest {
  display_name: string;
  device_label?: string | null;
  device_id?: string | null;
  avatar_asset_id?: string | null;
}

export interface PasswordResetRequest {
  email: string;
}

export interface PasswordResetConfirmRequest {
  token: string;
  new_password: string;
}

export interface VerifyEmailRequest {
  email?: string | null;
}

export interface VerifyEmailConfirmRequest {
  token: string;
}

export interface StatusMessageResponse {
  message: string;
  success?: boolean;
}

export interface HealthResponse {
  status: "ok" | "degraded" | "down";
  version: string;
  environment: string;
}

export interface ReadyResponse {
  status: "ok" | "degraded" | "down";
  version: string;
  checks: Record<string, boolean>;
}

export interface ErrorDetail {
  code: string;
  message: string;
  details?: unknown;
  request_id?: string | null;
}

export interface ErrorResponse {
  error: ErrorDetail;
}

export interface ConflictErrorDetail {
  code: "version_conflict" | string;
  detail: string;
  entity_type: string;
  entity_id: string;
  current_version: number;
  base_version?: number | null;
  current_state: Record<string, any>;
}

export interface ConflictErrorResponse {
  error: ConflictErrorDetail;
}

// Spaces
export interface SponsorItem {
  id: string;
  name: string;
  tier: "title" | "gold" | "silver" | "partner" | string;
  logo_url?: string | null;
  website_url?: string | null;
}

export interface CreateSpaceRequest {
  title: string;
  template?: string;
  space_type?: string;
  parent_space_id?: string | null;
  is_public?: boolean;
  enabled_capabilities?: string[];
  description?: string | null;
  cover_color?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  custom_slug?: string | null;
  entry_pin?: string | null;
  event_type?: string | null;
  sponsors?: SponsorItem[] | null;
}

export interface UpdateSpaceRequest {
  title?: string;
  description?: string | null;
  space_type?: string;
  parent_space_id?: string | null;
  is_public?: boolean;
  enabled_capabilities?: string[];
  cover_color?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  custom_slug?: string | null;
  entry_pin?: string | null;
  event_type?: string | null;
  sponsors?: SponsorItem[] | null;
  client_mutation_id?: string | null;
  base_version?: number | null;
}

export interface SpaceResponse {
  id: string;
  slug: string;
  custom_slug?: string | null;
  entry_pin?: string | null;
  space_type?: "personal" | "event" | "team" | "community" | string;
  parent_space_id?: string | null;
  is_public?: boolean;
  enabled_capabilities?: string[];
  event_type?: string;
  title: string;
  description?: string | null;
  template: string;
  cover_asset_id?: string | null;
  cover_color?: string | null;
  version: number;
  status: string;
  created_by: string;
  starts_at?: string | null;
  ends_at?: string | null;
  lifecycle_status?: "pre_event" | "live_event" | "post_event" | string;
  sponsors?: SponsorItem[];
  created_at: string;
  completed_at?: string | null;
  current_role: "host" | "curator" | "member" | "visitor" | string;
  member_count: number;
  session_token?: string | null;
}

export interface SpaceSummary {
  id: string;
  slug: string;
  custom_slug?: string | null;
  entry_pin?: string | null;
  event_type?: string;
  title: string;
  template: string;
  cover_color?: string | null;
  status: string;
  starts_at?: string | null;
  ends_at?: string | null;
  created_at: string;
  current_role: string;
  member_count: number;
}

export interface SpaceSummaryDetailResponse {
  space_id: string;
  title: string;
  template: string;
  status: string;
  cover_color?: string | null;
  member_count: number;
  message_count: number;
  asset_count: number;
  total_asset_bytes: number;
  poll_count: number;
  checklist_count: number;
  completed_checklist_items: number;
  decision_count?: number;
  key_decisions?: Array<{ id: string; title: string; outcome?: string }>;
  key_tasks?: string[];
  media_previews?: Array<{ id: string; name: string; thumbnail_url?: string | null; download_url?: string | null; mime_type?: string }>;
  starts_at?: string | null;
  ends_at?: string | null;
  created_at: string;
  completed_at?: string | null;
  duration_seconds?: number | null;
}

export interface SpaceExportResponse {
  space: SpaceResponse;
  members: Array<{
    user_id: string;
    display_name: string;
    role: string;
    joined_at: string;
  }>;
  activity_events: Array<{
    sequence: number;
    event_id: string;
    type: string;
    occurred_at: string;
    actor?: { id: string; display_name: string } | null;
    payload: Record<string, any>;
  }>;
  artifacts: Array<{
    id: string;
    type: string;
    content: Record<string, any>;
    created_by: string;
    created_at: string;
  }>;
  decisions?: Array<{
    id: string;
    title: string;
    outcome: string;
    poll_id?: string | null;
    created_by: string;
    created_at: string;
  }>;
  assets: Array<{
    id: string;
    original_name: string;
    mime_type: string;
    size_bytes: number;
    created_at: string;
  }>;
  exported_at: string;
}

// Memberships
export interface MemberProfile {
  user_id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  role: "host" | "curator" | "member" | "visitor" | string;
  role_tag?: string | null;
  bio?: string | null;
  skills?: string[];
  interests?: string[];
  joined_at: string;
  is_guest: boolean;
  presence_status: "online" | "away" | "offline";
}

export interface ParticipantProfile {
  user_id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  role: string;
  role_tag?: string | null;
  skills?: string[];
  interests?: string[];
  bio?: string | null;
  joined_at: string;
  presence_status: "online" | "away" | "offline";
}

export interface ParticipantListResponse {
  space_id: string;
  participants: ParticipantProfile[];
  total_count: number;
}

export interface MemberListResponse {
  space_id: string;
  members: MemberProfile[];
  total_count: number;
}

// Invites
export interface CreateInviteRequest {
  mode?: string;
  role_on_join?: string;
  expires_in_hours?: number | null;
  max_uses?: number | null;
}

export interface InviteResponse {
  id: string;
  space_id: string;
  token?: string | null;
  mode: string;
  role_on_join: string;
  expires_at?: string | null;
  max_uses?: number | null;
  uses_count: number;
  revoked_at?: string | null;
  created_at: string;
  is_valid: boolean;
}

export interface InviteListResponse {
  invites: InviteResponse[];
  total_count: number;
}

export interface InvitePreviewResponse {
  space_id: string;
  space_title: string;
  space_template: string;
  cover_color?: string | null;
  description?: string | null;
  host_display_name: string;
  starts_at?: string | null;
  ends_at?: string | null;
  member_count: number;
  is_valid: boolean;
  status_reason?:
    | "active"
    | "expired"
    | "revoked"
    | "max_uses_reached"
    | string
    | null;
  custom_slug?: string | null;
  entry_pin?: string | null;
  event_type?: string;
  sponsors?: SponsorItem[];
  token?: string | null;
}

export interface JoinSpaceRequest {
  display_name?: string | null;
  device_label?: string | null;
  role_tag?: string | null;
}

// Activity Events & Catch-up
export interface EventActorInfo {
  id: string;
  display_name: string;
  avatar_asset_id?: string | null;
}

export interface ActivityEventResponse {
  event_id: string;
  space_id: string;
  sequence: number;
  type: string;
  occurred_at: string;
  actor: EventActorInfo;
  data: Record<string, any>;
}

export interface ActivityFeedResponse {
  space_id: string;
  events: ActivityEventResponse[];
  latest_sequence: number;
  has_more: boolean;
}

// Artifacts (Messages, Polls, Checklists, Announcements, Decisions)
export interface CreateMessageRequest {
  text: string;
  reply_to_id?: string | null;
  mentions?: string[] | null;
  client_mutation_id?: string | null;
}

export interface EditMessageRequest {
  text: string;
  client_mutation_id?: string | null;
  base_version?: number | null;
}

export interface AddReactionRequest {
  emoji: string;
  client_mutation_id?: string | null;
}

export interface CreateAnnouncementRequest {
  title: string;
  body: string;
  client_mutation_id?: string | null;
}

export interface RecordDecisionRequest {
  poll_id?: string | null;
  title: string;
  outcome: string;
  client_mutation_id?: string | null;
}

export interface CreatePollRequest {
  question: string;
  options: string[];
  allow_multiple?: boolean;
  client_mutation_id?: string | null;
}

export interface VotePollRequest {
  option_ids: string[];
  client_mutation_id?: string | null;
  base_version?: number | null;
}

export interface CreateChecklistRequest {
  title: string;
  items: string[];
  client_mutation_id?: string | null;
}

export interface ToggleChecklistItemRequest {
  completed: boolean;
  client_mutation_id?: string | null;
  base_version?: number | null;
}

export interface DeleteChecklistItemRequest {
  client_mutation_id?: string | null;
  base_version?: number | null;
}

export interface PollOption {
  id: string;
  label: string;
  votes: string[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  completed: boolean;
  completed_by?: string | null;
  is_deleted?: boolean;
  deleted_at?: string | null;
}

export interface QuestionContent {
  question: string;
  is_anonymous: boolean;
  author_role_tag?: string | null;
  upvotes: string[];
  upvote_count: number;
  is_pinned: boolean;
  is_answered: boolean;
}

export interface CreateQuestionRequest {
  question: string;
  is_anonymous?: boolean;
  author_role_tag?: string | null;
  client_mutation_id?: string | null;
}

export interface UpdateQuestionStatusRequest {
  is_pinned?: boolean | null;
  is_answered?: boolean | null;
  client_mutation_id?: string | null;
}

// Group Bill & Tab Splitter
export interface BillSplitItem {
  id: string;
  name: string;
  price: number;
  assigned_user_ids: string[];
}

export interface BillSplitUserBreakdown {
  user_id: string;
  display_name: string;
  subtotal: number;
  tax_and_tip: number;
  total_owed: number;
  paid: number;
  net_balance: number;
}

export interface BillSplitSettlement {
  from_user_id: string;
  from_user_name: string;
  to_user_id: string;
  to_user_name: string;
  amount: number;
  is_settled: boolean;
}

export interface BillSplitContent {
  title: string;
  currency: string;
  items: BillSplitItem[];
  tax_amount: number;
  tip_amount: number;
  subtotal: number;
  total_amount: number;
  payer_id: string;
  payer_name: string;
  payment_methods?: Record<string, string>;
  user_breakdowns: BillSplitUserBreakdown[];
  settlements: BillSplitSettlement[];
}

export interface CreateBillSplitRequest {
  title: string;
  currency?: string;
  tax_amount?: number;
  tip_amount?: number;
  payer_id?: string | null;
  items: BillSplitItem[];
  payment_methods?: Record<string, string> | null;
  client_mutation_id?: string | null;
}

export interface UpdateBillItemClaimRequest {
  item_id: string;
  user_id?: string | null;
  client_mutation_id?: string | null;
}

export interface SettleBillPaymentRequest {
  from_user_id: string;
  to_user_id: string;
  is_settled: boolean;
  client_mutation_id?: string | null;
}

export interface ArtifactResponse {
  id: string;
  space_id: string;
  type: "message" | "poll" | "checklist" | "file" | "announcement" | "decision" | string;
  created_by: string;
  version: number;
  status: string;
  content: Record<string, any>;
  created_at: string;
  updated_at: string;
  creator: EventActorInfo;
}

export interface ArtifactListResponse {
  space_id: string;
  artifacts: ArtifactResponse[];
  total_count: number;
}

// Notifications
export interface NotificationResponse {
  id: string;
  user_id: string;
  space_id?: string | null;
  actor_id?: string | null;
  type: "mention" | "reply" | "poll_created" | "direct_transfer" | "announcement" | "invite" | "decision" | string;
  title: string;
  body: string;
  reference_id?: string | null;
  is_read: boolean;
  created_at: string;
  actor?: EventActorInfo | null;
}

export interface NotificationListResponse {
  notifications: NotificationResponse[];
  unread_count: number;
  total_count: number;
}

export interface MarkReadResponse {
  updated_count: number;
  success: boolean;
}

// Assets & Uploads
export interface SignUploadRequest {
  original_name: string;
  mime_type: string;
  size_bytes: number;
  client_mutation_id?: string | null;
  function_id?: string | null;
  caption?: string | null;
  is_photographer?: boolean;
  author_name?: string | null;
}

export interface SignUploadResponse {
  asset_id: string;
  upload_url: string;
  method: string;
  headers: Record<string, string>;
  expires_in_seconds: number;
}

export interface CompleteUploadRequest {
  sha256_hash?: string | null;
  client_mutation_id?: string | null;
  function_id?: string | null;
  caption?: string | null;
  is_photographer?: boolean;
  author_name?: string | null;
}

export interface AssetResponse {
  id: string;
  space_id: string;
  uploader_id: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash?: string | null;
  storage_key: string;
  thumbnail_key?: string | null;
  download_url?: string | null;
  thumbnail_url?: string | null;
  status: string;
  created_at: string;
  completed_at?: string | null;
  uploader: EventActorInfo;
  function_id?: string | null;
  function_name?: string | null;
  caption?: string | null;
  is_photographer?: boolean;
  is_approved_for_wall?: boolean;
  author_name?: string | null;
  reactions?: Record<string, number>;
}

export interface WeddingFunction {
  id: string;
  space_id: string;
  name: string;
  slug: string;
  description?: string | null;
  date?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
  venue_map_url?: string | null;
  dress_code?: string | null;
  cover_asset_id?: string | null;
  order_index: number;
  asset_count: number;
  created_at: string;
}

export interface WeddingWish {
  id: string;
  space_id: string;
  function_id?: string | null;
  author_id?: string | null;
  author_name: string;
  message: string;
  media_asset_id?: string | null;
  media_url?: string | null;
  media_type?: string | null;
  is_pinned: boolean;
  is_approved: boolean;
  reactions: Record<string, number>;
  created_at: string;
}

export interface PhotographerMemberResponse {
  user_id: string;
  display_name: string;
  avatar_asset_id?: string | null;
  role: string;
  role_tag?: string | null;
  joined_at: string;
}

export interface PhotographerListResponse {
  photographers: PhotographerMemberResponse[];
}

export interface PhotographerInviteResponse {
  token: string;
  invite_url: string;
  role_on_join: string;
}

export interface AssetUrlResponse {
  asset_id: string;
  download_url: string;
  expires_in_seconds: number;
}

export interface AssetListResponse {
  space_id: string;
  assets: AssetResponse[];
  total_count: number;
}

// Direct WebRTC Transfers
export interface DirectTransferIntentRequest {
  recipient_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash?: string | null;
  client_mutation_id?: string | null;
}

export interface DirectTransferResponse {
  id: string;
  space_id: string;
  sender_id: string;
  recipient_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash?: string | null;
  status:
    | "pending_approval"
    | "accepted"
    | "declined"
    | "transferring"
    | "completed"
    | "failed"
    | "cancelled"
    | string;
  created_at: string;
  completed_at?: string | null;
  sender: EventActorInfo;
  recipient: EventActorInfo;
}

export interface TransferResponseAction {
  action: "accept" | "decline";
}

export interface TransferStatusUpdateRequest {
  status: "transferring" | "completed" | "failed" | "cancelled";
  error_message?: string | null;
}

export interface IceServerConfig {
  urls: string[] | string;
  username?: string | null;
  credential?: string | null;
}

export interface IceServersResponse {
  ice_servers: IceServerConfig[];
}

// PartyMesh (Phase 4 Local Mosaic Network)
export type PartyMeshPeerPresence =
  | "online"
  | "connecting"
  | "directly_connected"
  | "relay_connected"
  | "disconnected"
  | "offline";

export interface PartyMeshPeerDiagnostics {
  peer_user_id: string;
  display_name: string;
  presence: PartyMeshPeerPresence;
  ice_connection_state: string;
  ice_candidate_type?: "host" | "srflx" | "relay" | "unknown";
  data_channel_state?: string;
  latency_ms?: number;
  last_seen_at?: string;
  bytes_sent: number;
  bytes_received: number;
}

export interface SwarmDropManifest {
  transfer_id: string;
  space_id: string;
  sender_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string;
  chunk_size: number;
  total_chunks: number;
  created_at: string;
}

export interface SwarmDropProgress {
  transfer_id: string;
  file_name: string;
  bytes_transferred: number;
  bytes_total: number;
  chunks_completed: number;
  total_chunks: number;
  percent: number;
  speed_bps: number;
  status:
    | "idle"
    | "connecting"
    | "transferring"
    | "paused"
    | "verifying"
    | "completed"
    | "failed";
  error_message?: string;
}

// =========================================================================
// Phase 6: Physical Event OS (EventOS, TripOS, WalkTogether)
// =========================================================================

export interface RSVPEntry {
  user_id: string;
  display_name: string;
  status: "going" | "maybe" | "not_going";
  updated_at: string;
}

export interface RSVPSummary {
  going: number;
  maybe: number;
  not_going: number;
  total: number;
}

export interface RSVPRequest {
  status: "going" | "maybe" | "not_going";
  client_mutation_id?: string | null;
}

export interface ScheduleItemResponse {
  id: string;
  space_id: string;
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  timezone: string;
  venue_name?: string | null;
  venue_address?: string | null;
  organizer_id?: string | null;
  linked_task_id?: string | null;
  status: string;
  rsvp_enabled?: boolean;
  rsvps?: RSVPEntry[];
  rsvp_summary?: RSVPSummary;
  my_rsvp?: "going" | "maybe" | "not_going" | null;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateScheduleItemRequest {
  title: string;
  description?: string | null;
  start_time: string;
  end_time: string;
  timezone?: string;
  venue_name?: string | null;
  venue_address?: string | null;
  organizer_id?: string | null;
  linked_task_id?: string | null;
  status?: string;
  rsvp_enabled?: boolean;
  client_mutation_id?: string | null;
}

export interface UpdateScheduleItemRequest {
  title?: string;
  description?: string | null;
  start_time?: string;
  end_time?: string;
  timezone?: string;
  venue_name?: string | null;
  venue_address?: string | null;
  organizer_id?: string | null;
  linked_task_id?: string | null;
  status?: string;
  rsvp_enabled?: boolean;
  client_mutation_id?: string | null;
  base_version?: number;
}

export interface ItineraryStopResponse {
  id: string;
  space_id: string;
  day_number: number;
  order_index: number;
  title: string;
  destination: string;
  address?: string | null;
  arrival_time?: string | null;
  departure_time?: string | null;
  transport_mode?: string | null;
  notes?: string | null;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CreateItineraryStopRequest {
  day_number?: number;
  order_index?: number;
  title: string;
  destination: string;
  address?: string | null;
  arrival_time?: string | null;
  departure_time?: string | null;
  transport_mode?: string | null;
  notes?: string | null;
  client_mutation_id?: string | null;
}

export interface UpdateItineraryStopRequest {
  day_number?: number;
  order_index?: number;
  title?: string;
  destination?: string;
  address?: string | null;
  arrival_time?: string | null;
  departure_time?: string | null;
  transport_mode?: string | null;
  notes?: string | null;
  client_mutation_id?: string | null;
  base_version?: number;
}

export interface ReorderItineraryRequest {
  day_number: number;
  stop_ids: string[];
  client_mutation_id?: string | null;
}

export interface ExpenseItemResponse {
  id: string;
  space_id: string;
  description: string;
  amount_minor: number;
  currency: string;
  payer_id: string;
  payer_name: string;
  split_method: string;
  participants: string[];
  shares: Record<string, number>;
  category: string;
  notes?: string | null;
  created_by: string;
  created_at: string;
}

export interface CreateExpenseRequest {
  description: string;
  amount_minor: number;
  currency?: string;
  payer_id: string;
  split_method?: "equal" | "exact";
  participants: string[];
  shares?: Record<string, number>;
  category?: string;
  notes?: string | null;
  client_mutation_id?: string | null;
}

export interface ParticipantBalance {
  user_id: string;
  user_name: string;
  total_paid_minor: number;
  total_owed_minor: number;
  net_balance_minor: number;
}

export interface SettlementSuggestion {
  from_user_id: string;
  from_user_name: string;
  to_user_id: string;
  to_user_name: string;
  amount_minor: number;
  currency: string;
}

export interface ExpenseSummaryResponse {
  space_id: string;
  currency: string;
  total_expenses_minor: number;
  balances: ParticipantBalance[];
  suggested_settlements: SettlementSuggestion[];
  expenses: ExpenseItemResponse[];
}

export interface MeetingPointResponse {
  id: string;
  space_id: string;
  name: string;
  description?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  meeting_time?: string | null;
  instructions?: string | null;
  created_by: string;
  created_at: string;
}

export interface CreateMeetingPointRequest {
  name: string;
  description?: string | null;
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  meeting_time?: string | null;
  instructions?: string | null;
  client_mutation_id?: string | null;
}

export interface CheckInResponse {
  id: string;
  space_id: string;
  meeting_point_id: string;
  user_id: string;
  user_name: string;
  checked_in_at: string;
  note?: string | null;
}

export interface CreateCheckInRequest {
  meeting_point_id: string;
  note?: string | null;
  client_mutation_id?: string | null;
}

export interface LocationSessionResponse {
  id: string;
  space_id: string;
  user_id: string;
  user_name: string;
  active: boolean;
  expires_at: string;
  revoked_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  last_updated_at?: string | null;
}

export interface StartLocationSessionRequest {
  consent_given: boolean;
  duration_minutes?: number;
  initial_latitude?: number | null;
  initial_longitude?: number | null;
  client_mutation_id?: string | null;
}

export interface UpdateLocationRequest {
  latitude: number;
  longitude: number;
  client_mutation_id?: string | null;
}

export interface EmergencyContact {
  user_id: string;
  name: string;
  role: string;
  contact_info?: string | null;
}

export interface EmergencyPlanResponse {
  space_id: string;
  space_title: string;
  template: string;
  primary_meeting_points: MeetingPointResponse[];
  essential_contacts: EmergencyContact[];
  upcoming_schedule: ScheduleItemResponse[];
  emergency_notes: string[];
  last_synced_at: string;
}

export interface EventOverviewResponse {
  space_id: string;
  title: string;
  description?: string | null;
  template: string;
  status: string;
  starts_at?: string | null;
  ends_at?: string | null;
  member_count: number;
  next_schedule_item?: ScheduleItemResponse | null;
  today_schedule_count: number;
  pending_tasks_count: number;
  completed_tasks_count: number;
  pending_decisions_count: number;
  meeting_points_count: number;
  active_location_shares_count: number;
}

export interface EventRecapResponse {
  space_id: string;
  title: string;
  template: string;
  status: string;
  starts_at?: string | null;
  ends_at?: string | null;
  completed_at?: string | null;
  total_schedule_items: number;
  completed_tasks: string[];
  recorded_decisions: Array<Record<string, any>>;
  poll_results?: Array<{
    poll_id: string;
    question: string;
    winning_option?: string | null;
    total_votes: number;
    closed: boolean;
  }>;
  media_previews?: Array<{
    id: string;
    original_name: string;
    mime_type: string;
    thumbnail_url?: string | null;
    download_url?: string | null;
    size_bytes: number;
  }>;
  total_media_count: number;
  total_expenses_minor: number;
  currency: string;
  recap_generated_at: string;
}

// ==========================================
// Phase 7: Collective Intelligence & Memory
// ==========================================

export interface RecallSourceReference {
  source_type: string;
  source_id: string;
  title: string;
  snippet: string;
  author_id?: string | null;
  author_name?: string | null;
  created_at: string;
  url_or_preview?: string | null;
  provenance_url: string;
  confidence_score: number;
}

export interface RecallSearchResponse {
  space_id: string;
  query: string;
  total_matches: number;
  total_count: number;
  grounded_summary?: string | null;
  results: RecallSourceReference[];
}

export interface SourceReference {
  type: string;
  id: string;
  label?: string | null;
}

export interface CreateKnowledgeItemRequest {
  title: string;
  content: string;
  category?: "decision" | "plan" | "important" | "resource" | "preference" | "lesson" | "note" | "link" | "reference" | "secret";
  source_type?: "explicit" | "derived";
  source_references?: SourceReference[];
  is_confirmed?: boolean;
  tags?: string[];
  client_mutation_id?: string | null;
}

export interface UpdateKnowledgeItemRequest {
  title?: string;
  content?: string;
  category?: "decision" | "plan" | "important" | "resource" | "preference" | "lesson" | "note" | "link" | "reference" | "secret";
  is_confirmed?: boolean;
  tags?: string[];
  client_mutation_id?: string | null;
  base_version?: number;
}

export interface KnowledgeItemResponse {
  id: string;
  space_id: string;
  title: string;
  content: string;
  category: string;
  source_type: string;
  source_references: SourceReference[];
  is_confirmed: boolean;
  tags: string[];
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MemoryItemRef {
  item_type: "photo" | "message" | "decision" | "milestone" | "note";
  target_id?: string | null;
  item_id?: string | null;
  title?: string | null;
  description?: string | null;
  caption?: string | null;
  asset_id?: string | null;
  timestamp?: string | null;
  created_at?: string | null;
}

export interface CreateMemoryCollectionRequest {
  title: string;
  description?: string | null;
  cover_asset_id?: string | null;
  visibility?: "members" | "private" | "space";
  items?: MemoryItemRef[];
  client_mutation_id?: string | null;
}

export interface UpdateMemoryCollectionRequest {
  title?: string;
  description?: string | null;
  cover_asset_id?: string | null;
  visibility?: "members" | "private" | "space";
  items?: MemoryItemRef[];
  client_mutation_id?: string | null;
  base_version?: number;
}

export interface MemoryCollectionResponse {
  id: string;
  space_id: string;
  title: string;
  description?: string | null;
  cover_asset_id?: string | null;
  visibility: string;
  items: MemoryItemRef[];
  item_count: number;
  version: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface MemoryCollectionExportResponse {
  collection_id: string;
  space_id: string;
  space_title: string;
  title: string;
  description?: string | null;
  items: MemoryItemRef[];
  item_count: number;
  export_format: string;
  curated_by: string;
  exported_at: string;
}

// ==========================================
// Phase 8: Reality Engine + IRL Game Platform
// ==========================================

export interface RuleTrigger {
  trigger_type: string;
  params?: Record<string, any>;
}

export interface RuleCondition {
  field: string;
  operator: "equals" | "not_equals" | "greater_than" | "greater_than_or_equal" | "contains" | "in";
  value: any;
}

export interface RuleAction {
  action_type: "unlock_stage" | "reveal_clue" | "award_points" | "broadcast_announcement" | "complete_game";
  params?: Record<string, any>;
}

export interface RealityRule {
  id: string;
  name: string;
  trigger: RuleTrigger;
  conditions: RuleCondition[];
  actions: RuleAction[];
  is_enabled: boolean;
}

export interface ChallengePublic {
  id: string;
  title: string;
  challenge_type: string;
  question: string;
  options?: string[] | null;
  points: number;
  clue?: string | null;
}

export interface ChallengeDefinition extends ChallengePublic {
  secret_answer?: string | null;
}

export interface CheckpointDef {
  id: string;
  name: string;
  instructions?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  radius_meters?: number | null;
  clue_revealed_on_checkin?: string | null;
}

export interface StagePublic {
  stage_index: number;
  title: string;
  description?: string | null;
  clue?: string | null;
  challenges: ChallengePublic[];
  checkpoint?: CheckpointDef | null;
  required_challenges_count: number;
}

export interface StageDefinition {
  stage_index: number;
  title: string;
  description?: string | null;
  clue?: string | null;
  challenges: ChallengeDefinition[];
  checkpoint?: CheckpointDef | null;
  required_challenges_count: number;
}

export interface CreateGameRequest {
  title: string;
  description?: string | null;
  template?: "mystery_trail" | "scavenger_hunt" | "trivia_trail" | "custom";
  stages?: StageDefinition[];
  rules?: RealityRule[];
  mode?: "individual" | "shared";
  client_mutation_id?: string | null;
}

export interface UpdateGameRequest {
  title?: string | null;
  description?: string | null;
  stages?: StageDefinition[] | null;
  rules?: RealityRule[] | null;
  status?: "draft" | "active" | "paused" | "completed" | "cancelled" | null;
  client_mutation_id?: string | null;
}

export interface GameResponse {
  id: string;
  space_id: string;
  title: string;
  description?: string | null;
  template: string;
  status: string;
  mode: string;
  stage_count: number;
  stages: StagePublic[];
  rules: RealityRule[];
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface SubmitChallengeRequest {
  challenge_id: string;
  answer: string;
  client_mutation_id?: string | null;
}

export interface SubmitChallengeResponse {
  challenge_id: string;
  is_correct: boolean;
  points_awarded: number;
  message: string;
  stage_unlocked: boolean;
  new_stage_index?: number | null;
  revealed_clue?: string | null;
  game_completed: boolean;
}

export interface CheckinCheckpointRequest {
  checkpoint_id: string;
  latitude?: number | null;
  longitude?: number | null;
  manual_fallback?: boolean;
  client_mutation_id?: string | null;
}

export interface CheckinCheckpointResponse {
  checkpoint_id: string;
  verified: boolean;
  verification_method: string;
  message: string;
  revealed_clue?: string | null;
  stage_unlocked: boolean;
  new_stage_index?: number | null;
}

export interface GameProgressResponse {
  game_id: string;
  participant_id: string;
  participant_name: string;
  current_stage_index: number;
  completed_challenge_ids: string[];
  verified_checkpoint_ids: string[];
  score: number;
  status: string;
  completed_at?: string | null;
}

export interface LeaderboardEntry {
  participant_id: string;
  participant_name: string;
  score: number;
  current_stage_index: number;
  completed_at?: string | null;
}

// -------------------------------------------------------------
// PHASE 9: DEVICE ORCHESTRA, GAMEMESH & CREATOR PLATFORM
// -------------------------------------------------------------

export interface CapabilityStatus {
  supported: boolean;
  permitted: boolean;
  status: "ready" | "unavailable" | "restricted";
  details?: Record<string, any> | null;
}

export interface RegisterCapabilitiesRequest {
  device_id: string;
  device_label?: string | null;
  client_type?: string;
  capabilities: Record<string, CapabilityStatus>;
}

export interface DeviceCapabilityRecord {
  device_id: string;
  user_id: string;
  device_label?: string | null;
  client_type: string;
  capabilities: Record<string, CapabilityStatus>;
  last_reported_at: string;
}

export interface DeviceCapabilityListResponse {
  devices: DeviceCapabilityRecord[];
  total_count: number;
}

export interface OrchestraAction {
  id: string;
  action_type: "visual_cue" | "audio_chime" | "vibration" | "countdown_sync" | "role_prompt" | string;
  target_type: "all" | "device" | "role" | "team";
  target_id?: string | null;
  parameters: Record<string, any>;
  sequence: number;
  timeout_seconds: number;
}

export interface CreateOrchestraSessionRequest {
  title: string;
  description?: string | null;
  action_plan: OrchestraAction[];
}

export interface AcknowledgeActionRequest {
  device_id: string;
  status: "delivered" | "acknowledged" | "executed" | "failed";
  client_time?: string | null;
  error_message?: string | null;
}

export interface UpdateOrchestraStatusRequest {
  status: "configuring" | "ready" | "running" | "paused" | "completed" | "cancelled";
}

export interface OrchestraSessionResponse {
  id: string;
  space_id: string;
  title: string;
  description?: string | null;
  status: string;
  host_user_id: string;
  action_plan: OrchestraAction[];
  current_action_index: number;
  action_states: Record<string, Record<string, string>>;
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface GameMeshParticipant {
  user_id: string;
  display_name: string;
  team?: string | null;
  role: string;
  score: number;
  status: string;
  device_id?: string | null;
  last_active_at: string;
}

export interface CreateGameMeshSessionRequest {
  game_id: string;
  game_version?: string;
  title: string;
  team_mode?: boolean;
  teams?: string[];
}

export interface JoinGameMeshSessionRequest {
  team?: string | null;
  role?: string;
  device_id?: string | null;
}

export interface GameMeshActionRequest {
  action_type: "submit_answer" | "checkpoint_checkin" | "buzzer_press" | "trigger_clue" | string;
  target_id?: string | null;
  payload?: Record<string, any>;
  client_mutation_id?: string | null;
}

export interface GameMeshActionOutcome {
  success: boolean;
  message: string;
  points_awarded: number;
  new_stage_unlocked: boolean;
  unlocked_stage_id?: string | null;
  unlocked_clue?: string | null;
}

export interface GameMeshSessionResponse {
  id: string;
  space_id: string;
  game_id: string;
  game_version: string;
  title: string;
  status: "preparing" | "active" | "paused" | "completed" | "cancelled";
  host_user_id: string;
  team_mode: boolean;
  state_version: number;
  current_stage_id?: string | null;
  current_stage_index: number;
  participants: GameMeshParticipant[];
  team_scores: Record<string, number>;
  unlocked_clues: string[];
  created_at: string;
  started_at?: string | null;
  completed_at?: string | null;
}

export interface ReconcileGameMeshRequest {
  known_state_version: number;
}

export interface ReconcileGameMeshResponse {
  is_in_sync: boolean;
  state_version: number;
  session: GameMeshSessionResponse;
  missed_events: Record<string, any>[];
}

export interface UpdateGameMeshStatusRequest {
  status: "active" | "paused" | "completed" | "cancelled";
}

export interface ValidationIssue {
  level: "error" | "warning";
  path: string;
  message: string;
}

export interface ValidationResult {
  is_valid: boolean;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
}

export interface CreateCreatorDraftRequest {
  title: string;
  description?: string | null;
  template_type: string;
  stages: Record<string, any>[];
  rules: Record<string, any>[];
  visibility?: "private" | "members" | "community";
}

export interface UpdateCreatorDraftRequest {
  title?: string;
  description?: string | null;
  template_type?: string;
  stages?: Record<string, any>[];
  rules?: Record<string, any>[];
  visibility?: string;
}

export interface PublishGameVersionRequest {
  version_tag: string;
  release_notes?: string | null;
}

export interface PublishedGameVersionResponse {
  id: string;
  game_id: string;
  space_id: string;
  version_tag: string;
  title: string;
  description?: string | null;
  template_type: string;
  stages: Record<string, any>[];
  rules: Record<string, any>[];
  visibility: string;
  created_by: string;
  published_at: string;
  version_hash: string;
}

export interface CreatorTemplateResponse {
  template_type: string;
  name: string;
  description: string;
  category: string;
  required_capabilities: string[];
  default_stages: Record<string, any>[];
  default_rules: Record<string, any>[];
}

export interface CloneGameRequest {
  target_space_id: string;
  new_title?: string | null;
}

export interface GameDiscoveryItem {
  game_id: string;
  title: string;
  description?: string | null;
  template_type: string;
  latest_version: string;
  creator_name: string;
  published_at: string;
  play_count: number;
}

export interface TriviaOption {
  id: string;
  text: string;
  color: "red" | "blue" | "yellow" | "green" | string;
  symbol: "▲" | "◆" | "●" | "■" | string;
}

export interface TriviaQuestion {
  id: string;
  question: string;
  options: TriviaOption[];
  correct_option_id: string;
  explanation?: string | null;
}

export interface TriviaAnswerRecord {
  option_id: string;
  elapsed_seconds: number;
  is_correct: boolean;
  points: number;
  user_name: string;
  avatar_url?: string | null;
}

export interface TriviaLeaderboardEntry {
  user_id: string;
  user_name: string;
  avatar_url?: string | null;
  score: number;
  streak: number;
}

export interface TriviaQuizContent {
  title: string;
  time_limit_seconds: number;
  questions: TriviaQuestion[];
  current_question_index: number;
  phase: "waiting" | "question" | "revealed" | "finished";
  question_started_at?: string | null;
  answers: Record<string, Record<string, TriviaAnswerRecord>>;
  leaderboard: TriviaLeaderboardEntry[];
}

export interface CreateTriviaQuizRequest {
  title: string;
  time_limit_seconds: number;
  questions: TriviaQuestion[];
  client_mutation_id?: string | null;
}

export interface AdvanceTriviaRequest {
  action: "start" | "next" | "reveal" | "end" | string;
}

export interface SubmitTriviaAnswerRequest {
  question_id: string;
  option_id: string;
  elapsed_seconds: number;
}

// Hackathon Demo Day & Project Expo Deck
export interface ProjectJudgingRecord {
  judge_name: string;
  innovation_score: number;
  ui_ux_score: number;
  depth_score: number;
  average_score: number;
  feedback?: string | null;
}

export interface ProjectSubmissionContent {
  title: string;
  tagline: string;
  track: string;
  demo_url?: string | null;
  repo_url?: string | null;
  cover_image_url?: string | null;
  team_members: string[];
  upvotes: string[];
  upvote_count: number;
  judging: Record<string, ProjectJudgingRecord>;
  overall_score: number;
}

export interface SubmitProjectRequest {
  title: string;
  tagline: string;
  track?: string;
  demo_url?: string | null;
  repo_url?: string | null;
  cover_image_url?: string | null;
  team_members?: string[];
  client_mutation_id?: string | null;
}

export interface JudgeProjectRequest {
  innovation_score: number;
  ui_ux_score: number;
  depth_score: number;
  feedback?: string | null;
}

export interface UpvoteProjectRequest {
  client_mutation_id?: string | null;
}

// Coffee & Food Run Aggregator
export interface FoodRunItem {
  id: string;
  user_id: string;
  user_name: string;
  item_name: string;
  customizations?: string | null;
  estimated_price: number;
  is_purchased: boolean;
  created_at: string;
}

export interface FoodRunContent {
  destination: string;
  window_minutes: number;
  expires_at: string;
  notes?: string | null;
  is_closed: boolean;
  items: FoodRunItem[];
  total_estimated_cost: number;
}

export interface StartFoodRunRequest {
  destination: string;
  window_minutes?: number;
  notes?: string | null;
  client_mutation_id?: string | null;
}

export interface SubmitFoodOrderItemRequest {
  item_name: string;
  customizations?: string | null;
  estimated_price?: number;
  client_mutation_id?: string | null;
}

export interface ToggleFoodItemPurchasedRequest {
  item_id: string;
  is_purchased: boolean;
}

// Secret Santa & Mystery Pairing
export interface SecretSantaParticipant {
  user_id: string;
  display_name: string;
  wishlist?: string;
  joined_at: string;
}

export interface SecretSantaAssignment {
  recipient_id: string;
  recipient_name: string;
  wishlist?: string;
}

export interface SecretSantaContent {
  title: string;
  budget_limit?: string;
  exchange_date?: string;
  rules_note?: string;
  status: "open" | "drawn" | "completed";
  participants: SecretSantaParticipant[];
  assignments?: Record<string, SecretSantaAssignment>;
  drawn_at?: string | null;
  created_by: string;
}

export interface CreateSecretSantaRequest {
  title: string;
  budget_limit?: string;
  exchange_date?: string;
  rules_note?: string;
  my_wishlist?: string;
  client_mutation_id?: string | null;
}

export interface JoinSecretSantaRequest {
  wishlist?: string;
  client_mutation_id?: string | null;
}

// Pillar 12: Sponsor Lead Capture & Digital Swag Bag
export interface SponsorPerk {
  id: string;
  title: string;
  code?: string;
  link?: string;
  description?: string;
  claimed_by?: string[];
}

export interface SponsorLead {
  user_id: string;
  display_name: string;
  email: string;
  linkedin_url?: string;
  github_url?: string;
  note?: string;
  dropped_at: string;
}

export interface SponsorBoothContent {
  name: string;
  tier: "title" | "gold" | "silver" | "community";
  logo_emoji?: string;
  tagline: string;
  description?: string;
  website_url?: string;
  booth_location?: string;
  perks: SponsorPerk[];
  leads?: SponsorLead[];
  created_by: string;
}

export interface CreateSponsorBoothRequest {
  name: string;
  tier?: "title" | "gold" | "silver" | "community";
  logo_emoji?: string;
  tagline: string;
  description?: string;
  website_url?: string;
  booth_location?: string;
  perks?: Array<{
    title: string;
    code?: string;
    link?: string;
    description?: string;
  }>;
  client_mutation_id?: string | null;
}

export interface DropContactRequest {
  display_name?: string;
  email: string;
  linkedin_url?: string;
  github_url?: string;
  note?: string;
  client_mutation_id?: string | null;
}

export interface ClaimPerkRequest {
  perk_id: string;
  client_mutation_id?: string | null;
}

export interface SponsorLeadsExportResponse {
  booth_id: string;
  booth_name: string;
  leads: SponsorLead[];
  total_count: number;
}

export interface ChannelResponse {
  id: string;
  space_id: string;
  name: string;
  type: string;
  topic?: string | null;
  position: number;
  is_private: boolean;
  created_at: string;
}

export interface ChannelCreateRequest {
  name: string;
  type?: string;
  topic?: string | null;
  position?: number;
  is_private?: boolean;
}

export interface ChannelSenderProfile {
  id: string;
  display_name: string;
  username?: string | null;
  avatar_asset_id?: string | null;
}

export interface ChannelMessageResponse {
  id: string;
  channel_id: string;
  sender_id: string;
  sender?: ChannelSenderProfile | null;
  body: string;
  media_asset_ids: string[];
  reactions: Record<string, string[]>;
  reply_to_id?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateChannelMessageRequest {
  body: string;
  media_asset_ids?: string[];
  reply_to_id?: string | null;
}

export interface ToggleReactionRequest {
  emoji: string;
}

export interface TeamMemberInfo {
  user_id: string;
  role: string;
  display_name: string;
  username?: string | null;
  avatar_asset_id?: string | null;
}

export interface CreateTeamRequest {
  title: string;
  description?: string | null;
  member_ids?: string[];
}

export interface TeamSummaryResponse {
  id: string;
  parent_space_id?: string | null;
  title: string;
  description?: string | null;
  space_type: string;
  created_by: string;
  created_at: string;
  members: TeamMemberInfo[];
}

// Phase 4: Social Feeds, Posts, Comments & Vertical Reels
export type PostType = "post" | "reel" | "discussion";
export type PostVisibility = "public" | "followers" | "space";

export interface AuthorProfile {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
}

export interface PostResponse {
  id: string;
  author_id: string;
  author: AuthorProfile;
  type: PostType;
  visibility: PostVisibility;
  target_space_id?: string | null;
  title?: string | null;
  body?: string | null;
  media_asset_ids: any[];
  video_asset_id?: string | null;
  thumbnail_asset_id?: string | null;
  likes_count: number;
  upvotes_count: number;
  downvotes_count: number;
  comments_count: number;
  created_at: string;
  is_liked: boolean;
  user_vote?: number | null;
  is_saved: boolean;
  is_following_author: boolean;
}

export interface CreatePostRequest {
  type?: PostType;
  visibility?: PostVisibility;
  target_space_id?: string | null;
  title?: string | null;
  body?: string | null;
  media_asset_ids?: any[];
  video_asset_id?: string | null;
  thumbnail_asset_id?: string | null;
}

export interface PostInteractionRequest {
  type: "like" | "upvote" | "downvote" | "save";
  action?: string | null;
}

export interface PostInteractionResponse {
  likes_count: number;
  upvotes_count: number;
  downvotes_count: number;
  is_liked: boolean;
  user_vote?: number | null;
  is_saved: boolean;
}

export interface CommentResponse {
  id: string;
  post_id: string;
  author_id: string;
  author: AuthorProfile;
  parent_comment_id?: string | null;
  body: string;
  upvotes_count: number;
  created_at: string;
  replies: CommentResponse[];
}

export interface CreateCommentRequest {
  body: string;
  parent_comment_id?: string | null;
}

// Phase 5: Direct Messaging & Privacy
export interface ParticipantUser {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  role: string;
  joined_at: string;
  last_read_message_id?: string | null;
}

export interface MessageSender {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
}

export interface SharedPostPreview {
  id: string;
  title?: string | null;
  body?: string | null;
  type: string;
  author_id: string;
  author_display_name?: string | null;
  author_username?: string | null;
  media_asset_ids: string[];
}

export interface SharedEventPreview {
  id: string;
  title: string;
  slug: string;
  template: string;
  space_type?: string;
  cover_color?: string | null;
  starts_at?: string | null;
}

export interface ConversationMessageResponse {
  id: string;
  conversation_id: string;
  sender_id: string;
  sender: MessageSender;
  body: string;
  media_asset_ids: string[];
  shared_post_id?: string | null;
  shared_post?: SharedPostPreview | null;
  shared_event_id?: string | null;
  shared_event?: SharedEventPreview | null;
  snap_mode?: "none" | "view_once" | "allow_replay" | string;
  snap_view_count?: number;
  snap_viewed_at?: string | null;
  snap_expired?: boolean;
  created_at: string;
}

export interface ConversationResponse {
  id: string;
  type: "direct" | "group";
  title?: string | null;
  created_by: string;
  last_message_at?: string | null;
  created_at: string;
  participants: ParticipantUser[];
  last_message?: ConversationMessageResponse | null;
  unread_count: number;
}

export interface CreateConversationRequest {
  type?: "direct" | "group";
  participant_ids: string[];
  title?: string | null;
}

export interface SendConversationMessageRequest {
  body?: string;
  media_asset_ids?: string[];
  shared_post_id?: string | null;
  shared_event_id?: string | null;
  snap_mode?: "none" | "view_once" | "allow_replay";
}

export interface OpenSnapResponse {
  message_id: string;
  conversation_id: string;
  snap_mode: string;
  snap_view_count: number;
  snap_viewed_at: string;
  snap_expired: boolean;
  media_asset_ids: string[];
  body: string;
}

export interface BlockResponse {
  blocked: boolean;
  target_user_id: string;
}

export interface MuteResponse {
  muted: boolean;
  target_user_id: string;
}

export interface FollowRequestActionResponse {
  status: string;
  follower_id: string;
}

export interface PendingFollowRequest {
  follower_id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  created_at: string;
}

// Phase 6: Unified Discover, Search & Moderation
export interface DiscoveredEvent {
  id: string;
  slug: string;
  title: string;
  short_description?: string | null;
  category?: string | null;
  tags: string[];
  banner_url?: string | null;
  starts_at: string;
  ends_at: string;
  time_zone: string;
  venue_name?: string | null;
  city?: string | null;
  associated_space_id?: string | null;
  registration_policy?: string | null;
}

export interface DiscoveredCommunity {
  id: string;
  slug: string;
  custom_slug?: string | null;
  title: string;
  description?: string | null;
  event_type: string;
  cover_color?: string | null;
  cover_asset_id?: string | null;
  member_count: number;
  created_at: string;
}

export interface DiscoveredPerson {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
  bio?: string | null;
  skills: string[];
  interests: string[];
  is_private: boolean;
  is_following?: boolean;
  follow_status?: string | null;
}

export interface DiscoveredContent {
  id: string;
  author: {
    id: string;
    username?: string | null;
    display_name: string;
    avatar_asset_id?: string | null;
  };
  type: string;
  visibility: string;
  title?: string | null;
  body?: string | null;
  media_asset_ids: string[];
  video_asset_id?: string | null;
  thumbnail_asset_id?: string | null;
  likes_count: number;
  upvotes_count: number;
  comments_count: number;
  created_at: string;
}

export interface UnifiedSearchResponse {
  query?: string | null;
  category?: string | null;
  type: "all" | "events" | "communities" | "people" | "content";
  events: DiscoveredEvent[];
  communities: DiscoveredCommunity[];
  people: DiscoveredPerson[];
  content: DiscoveredContent[];
  total_matches: number;
}

export interface UnifiedSearchParams {
  q?: string;
  category?: string;
  type?: "all" | "events" | "communities" | "people" | "content";
  city?: string;
  starts_after?: string;
  starts_before?: string;
  limit?: number;
}

export interface CreateReportRequest {
  target_type: "post" | "comment" | "user" | "space";
  target_id: string;
  reason: "spam" | "harassment" | "inappropriate" | "misleading" | "other";
  notes?: string | null;
}

export interface ResolveReportRequest {
  action: "reviewed" | "dismissed";
  notes?: string | null;
}

export interface ReportResponse {
  id: string;
  reporter_id: string;
  reporter_display_name?: string | null;
  target_type: "post" | "comment" | "user" | "space";
  target_id: string;
  reason: "spam" | "harassment" | "inappropriate" | "misleading" | "other";
  notes?: string | null;
  status: "pending" | "reviewed" | "dismissed";
  created_at: string;
}

export interface TieredPresenceStatusResponse {
  space_id: string;
  space_type: string;
  active_users_count: number;
  is_tiered: boolean;
  threshold: number;
}

// Phase 11: Stories, Moments Archive, Highlights & Status Notes
export interface SocialAuthorSummary {
  id: string;
  username?: string | null;
  display_name: string;
  avatar_asset_id?: string | null;
}

export interface CreateStoryRequest {
  media_url: string;
  mime_type?: string;
  caption?: string | null;
  visibility?: "public" | "followers" | "space";
  story_kind?: "story" | "instant";
  space_id?: string | null;
  is_archived?: boolean;
}

export interface StoryItemResponse {
  id: string;
  author_id: string;
  author: SocialAuthorSummary;
  space_id?: string | null;
  space_title?: string | null;
  visibility: string;
  story_kind: string;
  media_url: string;
  mime_type: string;
  caption?: string | null;
  is_archived: boolean;
  likes_count: number;
  views_count: number;
  viewed_by_me: boolean;
  liked_by_me: boolean;
  expires_at: string;
  created_at: string;
}

export interface StoryGroupResponse {
  group_key: string;
  group_type: "user" | "space";
  label: string;
  subtitle?: string | null;
  user?: SocialAuthorSummary | null;
  space_id?: string | null;
  has_unviewed: boolean;
  items: StoryItemResponse[];
}

export interface HighlightItemResponse {
  id: string;
  highlight_id: string;
  story_id?: string | null;
  media_url: string;
  mime_type: string;
  caption?: string | null;
  position: number;
  created_at: string;
}

export interface HighlightResponse {
  id: string;
  owner_user_id?: string | null;
  space_id?: string | null;
  title: string;
  cover_url?: string | null;
  items: HighlightItemResponse[];
  created_at: string;
}

export interface CreateHighlightRequest {
  title: string;
  space_id?: string | null;
  cover_url?: string | null;
  story_ids?: string[];
  media_items?: Array<{ media_url: string; caption?: string | null; mime_type?: string }>;
}

export interface CreateMomentsRecapRequest {
  story_ids: string[];
  title?: string | null;
  body?: string | null;
  visibility?: "public" | "followers" | "space";
  target_space_id?: string | null;
}

export interface MomentsRecapResponse {
  post_id: string;
  media_count: number;
  created_at: string;
}

export interface UpsertStatusNoteRequest {
  note_text: string;
  emoji?: string | null;
}

export interface StatusNoteResponse {
  user_id: string;
  user: SocialAuthorSummary;
  note_text: string;
  emoji?: string | null;
  expires_at: string;
  updated_at: string;
}


