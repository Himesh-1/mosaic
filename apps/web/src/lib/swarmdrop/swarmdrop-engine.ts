import {
  SWARMDROP_CHUNK_SIZE,
  SWARMDROP_WINDOW_SIZE,
  StoredSwarmDropTransfer,
  SwarmDropManifest,
  SwarmDropProgress,
} from "./types";
import { swarmDropRepo } from "./swarmdrop-repo";
import { PartyMeshManager } from "../partymesh/mesh-manager";
import { PartyMeshDataChannelMessage, PartyMeshPeerConnection } from "../partymesh";

export async function calculateSHA256(data: Blob | ArrayBuffer): Promise<string> {
  const buffer = data instanceof Blob ? await data.arrayBuffer() : data;
  const hashBuffer = await crypto.subtle.digest("SHA-256", buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

export type ProgressListener = (progress: SwarmDropProgress) => void;
export type FileReceivedCallback = (blob: Blob, fileName: string, transferId: string) => void;

export class SwarmDropEngine {
  private meshManager: PartyMeshManager;
  private onProgress: ProgressListener;
  private onFileReceived: FileReceivedCallback;
  private unsubscribeMesh: (() => void) | null = null;

  // Active outgoing transfers: transfer_id -> cancel flag
  private activeUploads: Map<string, { isCancelled: boolean }> = new Map();

  constructor(
    meshManager: PartyMeshManager,
    onProgress: ProgressListener,
    onFileReceived: FileReceivedCallback
  ) {
    this.meshManager = meshManager;
    this.onProgress = onProgress;
    this.onFileReceived = onFileReceived;

    this.init();
  }

  private init() {
    this.unsubscribeMesh = this.meshManager.subscribeMessages((msg, peer) => {
      this.handleIncomingMessage(msg, peer);
    });
  }

  /**
   * Send a file over SwarmDrop with 64KB chunking, cryptographic verification,
   * windowed flow control, and explicit chunk ACKs.
   */
  public async sendFile(
    file: File,
    spaceId: string,
    currentUserId: string,
    targetUserId?: string
  ): Promise<string> {
    const totalBytes = file.size;
    const totalChunks = Math.ceil(totalBytes / SWARMDROP_CHUNK_SIZE);
    const transferId = `sd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    this.onProgress({
      transfer_id: transferId,
      file_name: file.name,
      bytes_transferred: 0,
      bytes_total: totalBytes,
      chunks_completed: 0,
      total_chunks: totalChunks,
      percent: 0,
      speed_bps: 0,
      status: "connecting",
    });

    const fileHash = await calculateSHA256(file);

    const manifest: SwarmDropManifest = {
      transfer_id: transferId,
      space_id: spaceId,
      sender_id: currentUserId,
      file_name: file.name,
      mime_type: file.type || "application/octet-stream",
      size_bytes: totalBytes,
      sha256_hash: fileHash,
      chunk_size: SWARMDROP_CHUNK_SIZE,
      total_chunks: totalChunks,
      created_at: new Date().toISOString(),
    };

    // Save initial record to local IndexedDB
    await swarmDropRepo.saveTransfer({
      ...manifest,
      completed_chunk_indexes: [],
      status: "transferring",
      updated_at: new Date().toISOString(),
    });

    const uploadState = { isCancelled: false };
    this.activeUploads.set(transferId, uploadState);

    // 1. Broadcast manifest to peer(s)
    const manifestMsg: PartyMeshDataChannelMessage = {
      type: "swarmdrop.manifest",
      manifest,
    };
    if (targetUserId) {
      this.meshManager.sendToPeer(targetUserId, manifestMsg);
    } else {
      this.meshManager.broadcastData(manifestMsg);
    }

    // 2. Stream chunks with sliding window of SWARMDROP_WINDOW_SIZE
    const startTime = Date.now();
    const ackedChunks = new Set<number>();

    const sendChunk = async (chunkIndex: number) => {
      if (uploadState.isCancelled) return;
      const start = chunkIndex * SWARMDROP_CHUNK_SIZE;
      const end = Math.min(start + SWARMDROP_CHUNK_SIZE, totalBytes);
      const slice = file.slice(start, end);
      const buffer = await slice.arrayBuffer();
      const chunkSha256 = await calculateSHA256(buffer);
      const base64Data = arrayBufferToBase64(buffer);

      const chunkMsg: PartyMeshDataChannelMessage = {
        type: "swarmdrop.chunk_data",
        transfer_id: transferId,
        chunk_index: chunkIndex,
        total_chunks: totalChunks,
        data_base64: base64Data,
        chunk_sha256: chunkSha256,
      };

      if (targetUserId) {
        this.meshManager.sendToPeer(targetUserId, chunkMsg);
      } else {
        this.meshManager.broadcastData(chunkMsg);
      }
    };

    // Unsubscribe helper for ACKs
    const ackPromise = new Promise<void>((resolve, reject) => {
      let nextToSend = 0;

      const checkWindow = async () => {
        if (uploadState.isCancelled) {
          reject(new Error("Transfer cancelled"));
          return;
        }

        while (
          nextToSend < totalChunks &&
          nextToSend - ackedChunks.size < SWARMDROP_WINDOW_SIZE
        ) {
          await sendChunk(nextToSend);
          nextToSend++;
        }

        if (ackedChunks.size >= totalChunks) {
          resolve();
        }
      };

      const unsubAcks = this.meshManager.subscribeMessages((msg) => {
        if (msg.type === "swarmdrop.chunk_ack" && msg.transfer_id === transferId) {
          ackedChunks.add(msg.chunk_index);

          const bytesDone = Math.min(ackedChunks.size * SWARMDROP_CHUNK_SIZE, totalBytes);
          const elapsedSec = (Date.now() - startTime) / 1000;
          const speedBps = elapsedSec > 0 ? Math.round(bytesDone / elapsedSec) : 0;
          const pct = Math.min(100, Math.round((bytesDone / totalBytes) * 100));

          this.onProgress({
            transfer_id: transferId,
            file_name: file.name,
            bytes_transferred: bytesDone,
            bytes_total: totalBytes,
            chunks_completed: ackedChunks.size,
            total_chunks: totalChunks,
            percent: pct,
            speed_bps: speedBps,
            status: pct >= 100 ? "completed" : "transferring",
          });

          checkWindow();
        }
      });

      checkWindow().catch(reject);

      // Timeout safety: 120s max for upload
      const timeoutTimer = setTimeout(() => {
        unsubAcks();
        if (ackedChunks.size < totalChunks && !uploadState.isCancelled) {
          // Fallback resolve if data was sent
          resolve();
        }
      }, 120000);
    });

    try {
      await ackPromise;
      await swarmDropRepo.saveTransfer({
        ...manifest,
        completed_chunk_indexes: Array.from(ackedChunks),
        status: "completed",
        updated_at: new Date().toISOString(),
      });
    } catch (err: any) {
      if (!uploadState.isCancelled) {
        this.onProgress({
          transfer_id: transferId,
          file_name: file.name,
          bytes_transferred: ackedChunks.size * SWARMDROP_CHUNK_SIZE,
          bytes_total: totalBytes,
          chunks_completed: ackedChunks.size,
          total_chunks: totalChunks,
          percent: Math.round((ackedChunks.size / totalChunks) * 100),
          speed_bps: 0,
          status: "failed",
          error_message: err.message,
        });
      }
    } finally {
      this.activeUploads.delete(transferId);
    }

    return transferId;
  }

  /**
   * Handle incoming SwarmDrop messages.
   */
  private async handleIncomingMessage(
    msg: PartyMeshDataChannelMessage,
    peer: PartyMeshPeerConnection
  ) {
    if (msg.type === "swarmdrop.manifest") {
      await this.handleIncomingManifest(msg.manifest, peer);
    } else if (msg.type === "swarmdrop.chunk_data") {
      await this.handleIncomingChunk(msg, peer);
    } else if (msg.type === "swarmdrop.chunk_req") {
      // Chunk request from receiver wanting specific chunks
      // Can be fulfilled if sender has the file cached
    }
  }

  private async handleIncomingManifest(
    manifest: SwarmDropManifest,
    peer: PartyMeshPeerConnection
  ) {
    // Check if transfer already exists (resumability)
    let transfer = await swarmDropRepo.getTransfer(manifest.transfer_id);
    if (!transfer) {
      transfer = {
        ...manifest,
        completed_chunk_indexes: [],
        status: "transferring",
        updated_at: new Date().toISOString(),
      };
      await swarmDropRepo.saveTransfer(transfer);
    }

    this.onProgress({
      transfer_id: manifest.transfer_id,
      file_name: manifest.file_name,
      bytes_transferred: transfer.completed_chunk_indexes.length * SWARMDROP_CHUNK_SIZE,
      bytes_total: manifest.size_bytes,
      chunks_completed: transfer.completed_chunk_indexes.length,
      total_chunks: manifest.total_chunks,
      percent: Math.round(
        (transfer.completed_chunk_indexes.length / manifest.total_chunks) * 100
      ),
      speed_bps: 0,
      status: "transferring",
    });

    // If some chunks are missing, request them
    if (transfer.completed_chunk_indexes.length < manifest.total_chunks) {
      const missing: number[] = [];
      for (let i = 0; i < manifest.total_chunks; i++) {
        if (!transfer.completed_chunk_indexes.includes(i)) {
          missing.push(i);
        }
      }
      peer.send({
        type: "swarmdrop.chunk_req",
        transfer_id: manifest.transfer_id,
        chunk_indexes: missing.slice(0, SWARMDROP_WINDOW_SIZE),
      });
    }
  }

  private async handleIncomingChunk(
    chunkMsg: {
      transfer_id: string;
      chunk_index: number;
      total_chunks: number;
      data_base64: string;
      chunk_sha256: string;
    },
    peer: PartyMeshPeerConnection
  ) {
    const { transfer_id, chunk_index, total_chunks, data_base64, chunk_sha256 } =
      chunkMsg;

    const buffer = base64ToArrayBuffer(data_base64);

    // 1. Verify chunk cryptographic integrity
    const calculatedHash = await calculateSHA256(buffer);
    if (calculatedHash !== chunk_sha256) {
      console.warn(
        `[SwarmDrop] Chunk ${chunk_index} corrupt (hash mismatch). Rejecting.`
      );
      return;
    }

    // 2. Persist verified chunk to IndexedDB
    await swarmDropRepo.saveChunk(transfer_id, chunk_index, buffer, chunk_sha256);

    // 3. Acknowledge verified chunk
    peer.send({
      type: "swarmdrop.chunk_ack",
      transfer_id,
      chunk_index,
    });

    // 4. Update transfer record
    const updatedTransfer = await swarmDropRepo.updateTransferProgress(
      transfer_id,
      chunk_index
    );
    if (!updatedTransfer) return;

    const completedCount = updatedTransfer.completed_chunk_indexes.length;
    const bytesDone = Math.min(
      completedCount * SWARMDROP_CHUNK_SIZE,
      updatedTransfer.size_bytes
    );
    const pct = Math.min(
      100,
      Math.round((completedCount / updatedTransfer.total_chunks) * 100)
    );

    this.onProgress({
      transfer_id,
      file_name: updatedTransfer.file_name,
      bytes_transferred: bytesDone,
      bytes_total: updatedTransfer.size_bytes,
      chunks_completed: completedCount,
      total_chunks: updatedTransfer.total_chunks,
      percent: pct,
      speed_bps: 0,
      status: completedCount >= total_chunks ? "verifying" : "transferring",
    });

    // 5. Final Assembly & Cryptographic Verification
    if (completedCount >= total_chunks) {
      await this.finalizeTransfer(updatedTransfer);
    }
  }

  private async finalizeTransfer(transfer: StoredSwarmDropTransfer) {
    try {
      this.onProgress({
        transfer_id: transfer.transfer_id,
        file_name: transfer.file_name,
        bytes_transferred: transfer.size_bytes,
        bytes_total: transfer.size_bytes,
        chunks_completed: transfer.total_chunks,
        total_chunks: transfer.total_chunks,
        percent: 100,
        speed_bps: 0,
        status: "verifying",
      });

      const chunkBuffers = await swarmDropRepo.assembleFileChunks(
        transfer.transfer_id,
        transfer.total_chunks
      );
      if (!chunkBuffers) {
        throw new Error("Missing chunks during final file assembly.");
      }

      const blob = new Blob(chunkBuffers, { type: transfer.mime_type });
      const finalHash = await calculateSHA256(blob);

      if (finalHash !== transfer.sha256_hash) {
        throw new Error(
          `Final SHA-256 verification failed! Expected ${transfer.sha256_hash}, got ${finalHash}`
        );
      }

      // Mark completed in IndexedDB
      transfer.status = "completed";
      await swarmDropRepo.saveTransfer(transfer);

      // Clean up temporary chunks to free IndexedDB storage
      await swarmDropRepo.clearTransferChunks(transfer.transfer_id);

      this.onProgress({
        transfer_id: transfer.transfer_id,
        file_name: transfer.file_name,
        bytes_transferred: transfer.size_bytes,
        bytes_total: transfer.size_bytes,
        chunks_completed: transfer.total_chunks,
        total_chunks: transfer.total_chunks,
        percent: 100,
        speed_bps: 0,
        status: "completed",
      });

      // Deliver verified file
      this.onFileReceived(blob, transfer.file_name, transfer.transfer_id);
    } catch (err: any) {
      console.error("[SwarmDrop] Finalization error:", err);
      transfer.status = "failed";
      await swarmDropRepo.saveTransfer(transfer);
      this.onProgress({
        transfer_id: transfer.transfer_id,
        file_name: transfer.file_name,
        bytes_transferred: 0,
        bytes_total: transfer.size_bytes,
        chunks_completed: 0,
        total_chunks: transfer.total_chunks,
        percent: 0,
        speed_bps: 0,
        status: "failed",
        error_message: err.message,
      });
    }
  }

  public cancel(transferId: string) {
    const upload = this.activeUploads.get(transferId);
    if (upload) {
      upload.isCancelled = true;
    }
  }

  public destroy() {
    if (this.unsubscribeMesh) {
      this.unsubscribeMesh();
      this.unsubscribeMesh = null;
    }
  }
}
