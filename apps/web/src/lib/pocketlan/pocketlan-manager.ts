import { PartyMeshManager } from "../partymesh/mesh-manager";
import { PartyMeshDataChannelMessage, PartyMeshPeerConnection } from "../partymesh";
import { artifactsRepo } from "../offline/repositories/artifacts-repo";
import { eventsRepo } from "../offline/repositories/events-repo";
import { OutboxRecord } from "../offline/types";
import { ActivityEventResponse, ArtifactResponse } from "@mosaic/contracts";

export interface PocketLANState {
  peerCount: number;
  replicatedOpCount: number;
}

export type PocketLANStateListener = (state: PocketLANState) => void;

export class PocketLANManager {
  private spaceId: string;
  private currentUserId: string;
  private meshManager: PartyMeshManager;
  private appliedOpIds: Set<string> = new Set();
  private replicatedOpCount = 0;
  private listeners: Set<PocketLANStateListener> = new Set();
  private unsubscribeMesh: (() => void) | null = null;

  constructor(
    spaceId: string,
    currentUserId: string,
    meshManager: PartyMeshManager
  ) {
    this.spaceId = spaceId;
    this.currentUserId = currentUserId;
    this.meshManager = meshManager;

    this.init();
  }

  private init() {
    this.unsubscribeMesh = this.meshManager.subscribeMessages((msg, peer) => {
      this.handlePeerMessage(msg, peer);
    });
  }

  public subscribe(listener: PocketLANStateListener): () => void {
    this.listeners.add(listener);
    listener({
      peerCount: this.meshManager.getConnectedPeerIds().length,
      replicatedOpCount: this.replicatedOpCount,
    });
    return () => this.listeners.delete(listener);
  }

  private notify() {
    const state: PocketLANState = {
      peerCount: this.meshManager.getConnectedPeerIds().length,
      replicatedOpCount: this.replicatedOpCount,
    };
    this.listeners.forEach((fn) => fn(state));
  }

  /**
   * Broadcast a newly queued local outbox mutation to all connected peers in the Space.
   */
  public broadcastOutboxOperation(op: OutboxRecord): number {
    if (op.space_id !== this.spaceId) return 0;
    const connectedPeers = this.meshManager.getConnectedPeerIds();
    if (connectedPeers.length === 0) return 0;

    const syncMessage: PartyMeshDataChannelMessage = {
      type: "pocketlan.sync_op",
      operation_id: op.operation_id,
      operation_type: op.operation_type,
      space_id: op.space_id,
      payload: op.payload,
      base_version: op.base_version != null ? Number(op.base_version) : undefined,
      origin_replica_id: op.replica_id || "",
      origin_user_id: this.currentUserId,
      timestamp: op.created_at,
    };

    return this.meshManager.broadcastData(syncMessage);
  }

  /**
   * Process incoming peer messages for PocketLAN.
   */
  private async handlePeerMessage(
    msg: PartyMeshDataChannelMessage,
    peer: PartyMeshPeerConnection
  ) {
    if (msg.type === "pocketlan.sync_op") {
      await this.applyPeerOperation(msg, peer);
    } else if (msg.type === "pocketlan.op_ack") {
      // Peer acknowledged receipt of our operation
      this.appliedOpIds.add(msg.operation_id);
    }
  }

  /**
   * Apply an authorized peer operation locally and update local IndexedDB repositories.
   */
  private async applyPeerOperation(
    op: {
      type: "pocketlan.sync_op";
      operation_id: string;
      operation_type: string;
      space_id: string;
      payload: any;
      base_version?: number;
      origin_replica_id: string;
      origin_user_id: string;
      timestamp: string;
    },
    peer: PartyMeshPeerConnection
  ) {
    if (op.space_id !== this.spaceId) return;

    // Deduplication check
    if (this.appliedOpIds.has(op.operation_id)) {
      peer.send({
        type: "pocketlan.op_ack",
        operation_id: op.operation_id,
        status: "duplicate",
      });
      return;
    }
    this.appliedOpIds.add(op.operation_id);
    this.replicatedOpCount++;
    this.notify();

    try {
      if (op.operation_type === "create_message") {
        const msgArtifact: ArtifactResponse = {
          id: `peer-${op.operation_id}`,
          space_id: op.space_id,
          type: "message",
          version: op.base_version || 1,
          created_by: op.origin_user_id,
          status: "active",
          created_at: op.timestamp,
          updated_at: op.timestamp,
          creator: {
            id: op.origin_user_id,
            display_name: peer.remoteDisplayName || "Peer",
            avatar_asset_id: null,
          },
          content: {
            text: op.payload.text,
            reply_to_id: op.payload.reply_to_id,
            mentions: op.payload.mentions || [],
            peer_replicated: true,
            origin_replica_id: op.origin_replica_id,
          },
        };
        await artifactsRepo.saveArtifact(op.space_id, msgArtifact);

        const ev: ActivityEventResponse = {
          event_id: `ev-peer-${op.operation_id}`,
          space_id: op.space_id,
          sequence: 0,
          type: "artifact.created",
          occurred_at: op.timestamp,
          actor: {
            id: op.origin_user_id,
            display_name: peer.remoteDisplayName || "Peer",
          },
          data: {
            artifact: msgArtifact,
            peer_replicated: true,
          },
        };
        await eventsRepo.saveEvents(op.space_id, [ev]);

        this.dispatchUIUpdate("artifact", msgArtifact);
      } else if (op.operation_type === "toggle_checklist_item") {
        const checklist = await artifactsRepo.getArtifact(op.payload.checklist_id);
        if (checklist && checklist.content?.items) {
          const items = checklist.content.items.map((it: any) => {
            if (it.id === op.payload.item_id) {
              return {
                ...it,
                completed: op.payload.completed,
                completed_by_id: op.origin_user_id,
              };
            }
            return it;
          });
          const updated: ArtifactResponse = {
            ...checklist,
            version: (checklist.version || 1) + 1,
            content: { ...checklist.content, items, peer_replicated: true },
          };
          await artifactsRepo.saveArtifact(op.space_id, updated);
          this.dispatchUIUpdate("artifact", updated);
        }
      } else if (op.operation_type === "vote_poll") {
        const poll = await artifactsRepo.getArtifact(op.payload.poll_id);
        if (poll && poll.content?.options) {
          const updatedOptions = poll.content.options.map((opt: any) => {
            const hasVoted = op.payload.option_ids.includes(opt.id);
            const currentVoters = new Set(opt.voter_ids || []);
            if (hasVoted) {
              currentVoters.add(op.origin_user_id);
            }
            return {
              ...opt,
              voter_ids: Array.from(currentVoters),
              vote_count: currentVoters.size,
            };
          });
          const updated: ArtifactResponse = {
            ...poll,
            version: (poll.version || 1) + 1,
            content: { ...poll.content, options: updatedOptions, peer_replicated: true },
          };
          await artifactsRepo.saveArtifact(op.space_id, updated);
          this.dispatchUIUpdate("artifact", updated);
        }
      }

      // Send positive ACK back to peer
      peer.send({
        type: "pocketlan.op_ack",
        operation_id: op.operation_id,
        status: "accepted",
      });
    } catch (err: any) {
      console.warn("[PocketLAN] Failed to apply peer operation:", err);
      peer.send({
        type: "pocketlan.op_ack",
        operation_id: op.operation_id,
        status: "conflict",
        detail: err.message,
      });
    }
  }

  private dispatchUIUpdate(kind: string, data: any) {
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("mosaic:pocketlan_update", {
          detail: { kind, data, space_id: this.spaceId },
        })
      );
    }
  }

  public destroy() {
    if (this.unsubscribeMesh) {
      this.unsubscribeMesh();
      this.unsubscribeMesh = null;
    }
    this.listeners.clear();
  }
}
