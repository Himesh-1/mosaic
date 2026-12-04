import { offlineDB } from "../offline/db";
import { StoredSwarmDropChunk, StoredSwarmDropTransfer } from "./types";

export const swarmDropRepo = {
  async saveTransfer(record: StoredSwarmDropTransfer): Promise<void> {
    await offlineDB.put("swarmdrop_transfers", record);
  },

  async getTransfer(transferId: string): Promise<StoredSwarmDropTransfer | null> {
    return await offlineDB.get<StoredSwarmDropTransfer>("swarmdrop_transfers", transferId);
  },

  async updateTransferProgress(
    transferId: string,
    completedChunkIndex: number
  ): Promise<StoredSwarmDropTransfer | null> {
    const transfer = await this.getTransfer(transferId);
    if (!transfer) return null;

    if (!transfer.completed_chunk_indexes.includes(completedChunkIndex)) {
      transfer.completed_chunk_indexes.push(completedChunkIndex);
    }
    transfer.updated_at = new Date().toISOString();
    if (transfer.completed_chunk_indexes.length >= transfer.total_chunks) {
      transfer.status = "verifying";
    }
    await this.saveTransfer(transfer);
    return transfer;
  },

  async saveChunk(
    transferId: string,
    chunkIndex: number,
    data: ArrayBuffer,
    chunkSha256: string
  ): Promise<void> {
    const record: StoredSwarmDropChunk = {
      composite_key: `${transferId}_${chunkIndex}`,
      transfer_id: transferId,
      chunk_index: chunkIndex,
      data,
      chunk_sha256: chunkSha256,
    };
    await offlineDB.put("swarmdrop_chunks", record);
  },

  async getChunk(
    transferId: string,
    chunkIndex: number
  ): Promise<StoredSwarmDropChunk | null> {
    return await offlineDB.get<StoredSwarmDropChunk>(
      "swarmdrop_chunks",
      `${transferId}_${chunkIndex}`
    );
  },

  async assembleFileChunks(
    transferId: string,
    totalChunks: number
  ): Promise<ArrayBuffer[] | null> {
    const chunks: ArrayBuffer[] = [];
    for (let i = 0; i < totalChunks; i++) {
      const chunk = await this.getChunk(transferId, i);
      if (!chunk) return null;
      chunks.push(chunk.data);
    }
    return chunks;
  },

  async clearTransferChunks(transferId: string): Promise<void> {
    const db = await offlineDB.getDB();
    if (!db) return;

    return new Promise((resolve, reject) => {
      const tx = db.transaction("swarmdrop_chunks", "readwrite");
      const store = tx.objectStore("swarmdrop_chunks");
      const index = store.index("by_transfer");
      const req = index.getAllKeys(transferId);

      req.onsuccess = () => {
        const keys = req.result;
        keys.forEach((key) => store.delete(key));
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  },
};
