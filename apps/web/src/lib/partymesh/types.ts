import {
  PartyMeshPeerDiagnostics,
  PartyMeshPeerPresence,
  SwarmDropManifest,
  SwarmDropProgress,
} from "@mosaic/contracts";

export type {
  PartyMeshPeerDiagnostics,
  PartyMeshPeerPresence,
  SwarmDropManifest,
  SwarmDropProgress,
};

export const PARTY_MESH_PROTOCOL_VERSION = 1;
export const MAX_PEER_CONNECTIONS = 4; // Bounded mesh per Space/device

export interface PeerSignalMessage {
  type: "peer.signal";
  space_id: string;
  sender_user_id: string;
  target_user_id: string;
  signal: {
    type: "offer" | "answer" | "candidate" | "disconnect";
    sdp?: string;
    candidate?: RTCIceCandidateInit;
  };
}

export type PartyMeshDataChannelMessage =
  | {
      type: "partymesh.hello";
      protocol_version: number;
      user_id: string;
      display_name: string;
      space_id: string;
      capabilities: string[];
      timestamp: number;
    }
  | {
      type: "partymesh.ack";
      protocol_version: number;
      user_id: string;
      display_name: string;
      space_id: string;
      capabilities: string[];
      timestamp: number;
    }
  | {
      type: "partymesh.ping";
      timestamp: number;
    }
  | {
      type: "partymesh.pong";
      timestamp: number;
    }
  | {
      type: "pocketlan.sync_op";
      operation_id: string;
      operation_type: string;
      space_id: string;
      payload: any;
      base_version?: number;
      origin_replica_id: string;
      origin_user_id: string;
      timestamp: string;
    }
  | {
      type: "pocketlan.op_ack";
      operation_id: string;
      status: "accepted" | "duplicate" | "conflict";
      detail?: string;
    }
  | {
      type: "swarmdrop.manifest";
      manifest: SwarmDropManifest;
    }
  | {
      type: "swarmdrop.chunk_req";
      transfer_id: string;
      chunk_indexes: number[];
    }
  | {
      type: "swarmdrop.chunk_data";
      transfer_id: string;
      chunk_index: number;
      total_chunks: number;
      data_base64: string;
      chunk_sha256: string;
    }
  | {
      type: "swarmdrop.chunk_ack";
      transfer_id: string;
      chunk_index: number;
    };
