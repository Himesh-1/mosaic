import { offlineDB } from "../db";
import { SyncCheckpoint } from "../types";

export const checkpointsRepo = {
  async getCheckpoint(spaceId: string): Promise<SyncCheckpoint | null> {
    return offlineDB.get<SyncCheckpoint>("sync_checkpoints", spaceId);
  },

  async updateCheckpoint(spaceId: string, sequence: number): Promise<void> {
    const existing = await this.getCheckpoint(spaceId);
    if (existing && existing.last_confirmed_sequence >= sequence) {
      return; // Never regress checkpoints
    }

    const checkpoint: SyncCheckpoint = {
      space_id: spaceId,
      last_confirmed_sequence: sequence,
      last_sync_timestamp: new Date().toISOString(),
    };
    await offlineDB.put("sync_checkpoints", checkpoint);
  },
};
