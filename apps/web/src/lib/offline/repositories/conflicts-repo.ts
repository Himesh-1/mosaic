import { offlineDB } from "../db";
import { ConflictRecord } from "../types";

export class ConflictsRepository {
  public async saveConflict(conflict: ConflictRecord): Promise<void> {
    await offlineDB.put("conflicts", conflict);
  }

  public async getConflictsBySpace(spaceId: string): Promise<ConflictRecord[]> {
    const all = await offlineDB.getAll<ConflictRecord>("conflicts");
    return all.filter((c) => c.space_id === spaceId && !c.resolved);
  }

  public async getAllUnresolved(): Promise<ConflictRecord[]> {
    const all = await offlineDB.getAll<ConflictRecord>("conflicts");
    return all.filter((c) => !c.resolved);
  }

  public async resolveConflict(conflictId: string): Promise<void> {
    const conflict = await offlineDB.get<ConflictRecord>("conflicts", conflictId);
    if (conflict) {
      conflict.resolved = true;
      await offlineDB.put("conflicts", conflict);
    }
  }

  public async removeConflict(conflictId: string): Promise<void> {
    await offlineDB.delete("conflicts", conflictId);
  }
}

export const conflictsRepo = new ConflictsRepository();
