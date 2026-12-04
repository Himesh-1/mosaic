import { SpaceResponse, MemberProfile } from "@mosaic/contracts";
import { offlineDB } from "../db";
import { CachedSpaceRecord, CachedMemberRecord } from "../types";

export const spacesRepo = {
  async saveSpace(space: SpaceResponse): Promise<void> {
    const record: CachedSpaceRecord = {
      id: space.id,
      data: space,
      updated_at: new Date().toISOString(),
    };
    await offlineDB.put("spaces", record);
  },

  async getSpace(spaceId: string): Promise<SpaceResponse | null> {
    const record = await offlineDB.get<CachedSpaceRecord>("spaces", spaceId);
    return record ? record.data : null;
  },

  async saveMembers(spaceId: string, members: MemberProfile[]): Promise<void> {
    for (const member of members) {
      const record: CachedMemberRecord = {
        composite_key: `${spaceId}:${member.user_id}`,
        space_id: spaceId,
        user_id: member.user_id,
        data: member,
        updated_at: new Date().toISOString(),
      };
      await offlineDB.put("memberships", record);
    }
  },

  async getMembers(spaceId: string): Promise<MemberProfile[]> {
    const records = await offlineDB.getAllByIndex<CachedMemberRecord>(
      "memberships",
      "by_space",
      spaceId
    );
    return records.map((r) => r.data);
  },
};
