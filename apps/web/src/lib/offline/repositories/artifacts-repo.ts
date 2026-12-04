import { ArtifactResponse } from "@mosaic/contracts";
import { offlineDB } from "../db";
import { CachedArtifactRecord } from "../types";

export const artifactsRepo = {
  async saveArtifacts(spaceId: string, artifacts: ArtifactResponse[]): Promise<void> {
    for (const art of artifacts) {
      const record: CachedArtifactRecord = {
        id: art.id,
        space_id: spaceId,
        data: art,
        updated_at: art.updated_at || new Date().toISOString(),
      };
      await offlineDB.put("artifacts", record);
    }
  },

  async saveArtifact(spaceId: string, art: ArtifactResponse): Promise<void> {
    const record: CachedArtifactRecord = {
      id: art.id,
      space_id: spaceId,
      data: art,
      updated_at: art.updated_at || new Date().toISOString(),
    };
    await offlineDB.put("artifacts", record);
  },

  async getArtifacts(spaceId: string): Promise<ArtifactResponse[]> {
    const records = await offlineDB.getAllByIndex<CachedArtifactRecord>(
      "artifacts",
      "by_space",
      spaceId
    );
    return records.map((r) => r.data);
  },

  async getArtifact(id: string): Promise<ArtifactResponse | null> {
    const record = await offlineDB.get<CachedArtifactRecord>("artifacts", id);
    return record ? record.data : null;
  },

  async deleteArtifact(id: string): Promise<void> {
    await offlineDB.delete("artifacts", id);
  },
};
