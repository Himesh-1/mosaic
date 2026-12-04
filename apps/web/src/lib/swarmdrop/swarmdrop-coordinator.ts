import { PartyMeshManager } from "../partymesh/mesh-manager";
import { SWARMDROP_WINDOW_SIZE, SwarmDropManifest } from "./types";
import { swarmDropRepo } from "./swarmdrop-repo";

export class SwarmDropMultiPeerCoordinator {
  private meshManager: PartyMeshManager;
  private manifest: SwarmDropManifest;
  private pendingChunkRequests: Map<number, { peerId: string; requestedAt: number }> =
    new Map();
  private isCompleted = false;

  constructor(meshManager: PartyMeshManager, manifest: SwarmDropManifest) {
    this.meshManager = meshManager;
    this.manifest = manifest;
  }

  /**
   * Coordinate chunk requests across all connected PartyMesh peers in the Space.
   * Partitions missing chunks disjointly to maximize throughput and minimize redundant traffic.
   */
  public async scheduleMissingChunks(): Promise<void> {
    if (this.isCompleted) return;

    const transfer = await swarmDropRepo.getTransfer(this.manifest.transfer_id);
    const completedSet = new Set(transfer?.completed_chunk_indexes || []);

    const missingIndexes: number[] = [];
    for (let i = 0; i < this.manifest.total_chunks; i++) {
      if (!completedSet.has(i)) {
        missingIndexes.push(i);
      }
    }

    if (missingIndexes.length === 0) {
      this.isCompleted = true;
      return;
    }

    const connectedPeerIds = this.meshManager.getConnectedPeerIds();
    if (connectedPeerIds.length === 0) {
      return; // No peers available
    }

    // Check for timed out requests (> 5000ms) and remove them for reassignment
    const now = Date.now();
    this.pendingChunkRequests.forEach((req, chunkIdx) => {
      if (now - req.requestedAt > 5000) {
        this.pendingChunkRequests.delete(chunkIdx);
      }
    });

    // Partition missing chunks round-robin among connected peers
    const peerAssignments: Map<string, number[]> = new Map();
    connectedPeerIds.forEach((id) => peerAssignments.set(id, []));

    let peerIdx = 0;
    for (const chunkIdx of missingIndexes) {
      if (this.pendingChunkRequests.has(chunkIdx)) {
        continue; // Already inflight
      }

      const assignedPeer = connectedPeerIds[peerIdx % connectedPeerIds.length];
      const currentList = peerAssignments.get(assignedPeer)!;

      if (currentList.length < SWARMDROP_WINDOW_SIZE) {
        currentList.push(chunkIdx);
        this.pendingChunkRequests.set(chunkIdx, {
          peerId: assignedPeer,
          requestedAt: now,
        });
      }

      peerIdx++;
    }

    // Send targeted chunk requests to assigned peers
    peerAssignments.forEach((chunkList, peerId) => {
      if (chunkList.length > 0) {
        this.meshManager.sendToPeer(peerId, {
          type: "swarmdrop.chunk_req",
          transfer_id: this.manifest.transfer_id,
          chunk_indexes: chunkList,
        });
      }
    });
  }

  /**
   * Called when a chunk has successfully arrived and verified.
   */
  public onChunkReceived(chunkIndex: number) {
    this.pendingChunkRequests.delete(chunkIndex);
  }

  /**
   * Reassign chunks if a peer disconnects.
   */
  public onPeerDisconnected(disconnectedPeerId: string) {
    this.pendingChunkRequests.forEach((req, chunkIdx) => {
      if (req.peerId === disconnectedPeerId) {
        this.pendingChunkRequests.delete(chunkIdx);
      }
    });
    this.scheduleMissingChunks();
  }
}
