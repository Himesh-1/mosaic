import {
  ArtifactResponse,
  ActivityEventResponse,
  MemberProfile,
  SpaceResponse,
} from "@mosaic/contracts";

export type OutboxOperationStatus =
  | "pending"
  | "syncing"
  | "acknowledged"
  | "retry_wait"
  | "conflict"
  | "rejected";

export type OfflineOperationType =
  | "create_message"
  | "edit_message"
  | "delete_message"
  | "create_poll"
  | "vote_poll"
  | "create_checklist"
  | "toggle_checklist_item"
  | "delete_checklist_item"
  | "update_space"
  | "create_announcement"
  | "record_decision";

export interface OutboxRecord {
  operation_id: string; // Stable UUID generated once
  space_id: string;
  user_id: string; // Bound to actor identity for security
  replica_id?: string; // Phase 3 client replica identity
  local_sequence?: number; // Phase 3 monotonic client sequence
  operation_type: OfflineOperationType;
  payload: Record<string, any>;
  created_at: string;
  attempt_count: number;
  status: OutboxOperationStatus;
  last_attempt_at?: string;
  last_error?: string;
  base_version?: number | null;
  conflict_detail?: any;
  dependencies?: string[];
  schema_version: number;
}

export interface SyncCheckpoint {
  space_id: string;
  last_confirmed_sequence: number;
  last_sync_timestamp: string;
}

export interface CachedSpaceRecord {
  id: string;
  data: SpaceResponse;
  updated_at: string;
}

export interface CachedMemberRecord {
  composite_key: string; // `${space_id}:${user_id}`
  space_id: string;
  user_id: string;
  data: MemberProfile;
  updated_at: string;
}

export interface CachedArtifactRecord {
  id: string;
  space_id: string;
  data: ArtifactResponse;
  updated_at: string;
}

export interface CachedActivityEventRecord {
  event_id: string;
  space_id: string;
  sequence: number;
  data: ActivityEventResponse;
  created_at: string;
}

export interface LocalDraftRecord {
  composite_key: string; // `${space_id}:${draft_type}`
  space_id: string;
  draft_type: string;
  content: string;
  updated_at: string;
}

export interface ConflictRecord {
  conflict_id: string;
  space_id: string;
  operation_id: string;
  local_payload: Record<string, any>;
  server_error: string;
  created_at: string;
  resolved: boolean;
}
