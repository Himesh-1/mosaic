import { offlineDB } from "../db";
import { OutboxRecord, OutboxOperationStatus } from "../types";

export const outboxRepo = {
  async enqueue(record: OutboxRecord): Promise<void> {
    await offlineDB.put("outbox", record);
  },

  async getByOperationId(operationId: string): Promise<OutboxRecord | null> {
    return offlineDB.get<OutboxRecord>("outbox", operationId);
  },

  async getPendingBySpace(spaceId: string): Promise<OutboxRecord[]> {
    const all = await offlineDB.getAll<OutboxRecord>("outbox");
    return all
      .filter(
        (op) =>
          op.space_id === spaceId &&
          (op.status === "pending" ||
            op.status === "syncing" ||
            op.status === "retry_wait")
      )
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  },

  async getAllPending(): Promise<OutboxRecord[]> {
    const all = await offlineDB.getAll<OutboxRecord>("outbox");
    return all
      .filter(
        (op) =>
          op.status === "pending" ||
          op.status === "syncing" ||
          op.status === "retry_wait"
      )
      .sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      );
  },

  async updateStatus(
    operationId: string,
    status: OutboxOperationStatus,
    lastError?: string
  ): Promise<void> {
    const record = await this.getByOperationId(operationId);
    if (!record) return;

    record.status = status;
    record.last_attempt_at = new Date().toISOString();
    if (status === "syncing") {
      record.attempt_count += 1;
    }
    if (lastError) {
      record.last_error = lastError;
    }
    await offlineDB.put("outbox", record);
  },

  async remove(operationId: string): Promise<void> {
    await offlineDB.delete("outbox", operationId);
  },

  async clearUserOperations(userId: string): Promise<void> {
    const all = await offlineDB.getAll<OutboxRecord>("outbox");
    for (const op of all) {
      if (op.user_id === userId) {
        await offlineDB.delete("outbox", op.operation_id);
      }
    }
  },
};
