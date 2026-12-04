import { SwarmDropManifest, SwarmDropProgress } from "@mosaic/contracts";

export const SWARMDROP_CHUNK_SIZE = 64 * 1024; // 64 KB
export const SWARMDROP_WINDOW_SIZE = 8; // Sliding window: max 8 inflight chunks per peer

export type { SwarmDropManifest, SwarmDropProgress };

export interface StoredSwarmDropTransfer {
  transfer_id: string;
  space_id: string;
  sender_id: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string;
  chunk_size: number;
  total_chunks: number;
  completed_chunk_indexes: number[];
  status:
    | "transferring"
    | "paused"
    | "verifying"
    | "completed"
    | "failed";
  created_at: string;
  updated_at: string;
}

export interface StoredSwarmDropChunk {
  composite_key: string;
  transfer_id: string;
  chunk_index: number;
  data: ArrayBuffer;
  chunk_sha256: string;
}
