import { ActivityEventResponse } from "@mosaic/contracts";
import { offlineDB } from "../db";
import { CachedActivityEventRecord } from "../types";

export const eventsRepo = {
  async saveEvents(spaceId: string, events: ActivityEventResponse[]): Promise<void> {
    for (const event of events) {
      const record: CachedActivityEventRecord = {
        event_id: event.event_id,
        space_id: spaceId,
        sequence: event.sequence,
        data: event,
        created_at: event.occurred_at || new Date().toISOString(),
      };
      await offlineDB.put("activity_events", record);
    }
  },

  async getEvents(spaceId: string): Promise<ActivityEventResponse[]> {
    const records = await offlineDB.getAllByIndex<CachedActivityEventRecord>(
      "activity_events",
      "by_space",
      spaceId
    );
    // Sort by monotonic sequence ASC
    return records
      .sort((a, b) => a.sequence - b.sequence)
      .map((r) => r.data);
  },

  async getLatestSequence(spaceId: string): Promise<number> {
    const events = await this.getEvents(spaceId);
    if (events.length === 0) return 0;
    return events[events.length - 1].sequence;
  },
};
