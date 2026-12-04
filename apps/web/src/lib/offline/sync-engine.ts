import { outboxRepo } from "./repositories/outbox-repo";
import { artifactsRepo } from "./repositories/artifacts-repo";
import { checkpointsRepo } from "./repositories/checkpoints-repo";
import { eventsRepo } from "./repositories/events-repo";
import { conflictsRepo } from "./repositories/conflicts-repo";
import { executeOutboxOperation } from "./sync-transport";
import { connectivityMonitor } from "./connectivity";
import { api } from "../api";

export type SyncState = "idle" | "syncing" | "error";
type SyncStateListener = (state: SyncState, pendingCount: number) => void;

class SyncEngine {
  private isProcessing = false;
  private syncState: SyncState = "idle";
  private listeners: Set<SyncStateListener> = new Set();

  constructor() {
    if (typeof window !== "undefined") {
      // Trigger sync on connectivity restore
      connectivityMonitor.subscribe((isOnline) => {
        if (isOnline) {
          this.triggerSync();
        }
      });
    }
  }

  public subscribe(listener: SyncStateListener): () => void {
    this.listeners.add(listener);
    this.notify();
    return () => this.listeners.delete(listener);
  }

  private async notify() {
    const pending = await outboxRepo.getAllPending();
    this.listeners.forEach((fn) => fn(this.syncState, pending.length));
  }

  public async triggerSync(spaceId?: string): Promise<void> {
    if (this.isProcessing) return;
    if (!connectivityMonitor.getStatus()) {
      this.syncState = "idle";
      this.notify();
      return;
    }

    // Acquire Web Lock to guarantee single-tab synchronization
    if (typeof navigator !== "undefined" && "locks" in navigator) {
      try {
        await navigator.locks.request("mosaic_sync_lock", { ifAvailable: true }, async (lock) => {
          if (!lock) {
            // Another tab is currently synchronizing
            return;
          }
          await this.processQueue(spaceId);
        });
      } catch {
        // Fallback if Web Locks API fails
        await this.processQueue(spaceId);
      }
    } else {
      await this.processQueue(spaceId);
    }
  }

  private async processQueue(targetSpaceId?: string): Promise<void> {
    this.isProcessing = true;
    this.syncState = "syncing";
    this.notify();

    try {
      const pendingOperations = targetSpaceId
        ? await outboxRepo.getPendingBySpace(targetSpaceId)
        : await outboxRepo.getAllPending();

      for (const op of pendingOperations) {
        // Stop if disconnected mid-process
        if (!connectivityMonitor.getStatus()) {
          break;
        }

        // Mark syncing
        await outboxRepo.updateStatus(op.operation_id, "syncing");
        this.notify();

        const result = await executeOutboxOperation(op);

        if (result.success && result.result) {
          // A. Success: persist confirmed server artifact
          await artifactsRepo.saveArtifact(op.space_id, result.result);

          // Remove optimistic artifact if one was created
          const optimisticId = `optimistic-${op.operation_id}`;
          await artifactsRepo.deleteArtifact(optimisticId);

          // Remove completed operation from outbox
          await outboxRepo.remove(op.operation_id);

          // B. Pull latest events to advance checkpoint
          await this.pullCatchupEvents(op.space_id);
        } else if (result.retryable) {
          // Recoverable error: schedule retry wait
          await outboxRepo.updateStatus(op.operation_id, "retry_wait", result.error);
        } else if (result.conflict) {
          // Conflict detected: mark outbox conflict and save to conflicts store
          await outboxRepo.updateStatus(op.operation_id, "conflict", result.error);
          await conflictsRepo.saveConflict({
            conflict_id: `conf-${op.operation_id}`,
            space_id: op.space_id,
            operation_id: op.operation_id,
            local_payload: op.payload,
            server_error: result.error || "Version conflict detected.",
            created_at: new Date().toISOString(),
            resolved: false,
          });
        } else {
          // Non-retryable permanent error: mark rejected
          await outboxRepo.updateStatus(op.operation_id, "rejected", result.error);
        }

        this.notify();
      }

      this.syncState = "idle";
    } catch (err: any) {
      console.warn("[SyncEngine] Sync processing error:", err);
      this.syncState = "error";
    } finally {
      this.isProcessing = false;
      this.notify();
    }
  }

  /**
   * Catches up any server events that occurred while offline
   * and advances the confirmed sync checkpoint.
   */
  public async pullCatchupEvents(spaceId: string): Promise<void> {
    try {
      const checkpoint = await checkpointsRepo.getCheckpoint(spaceId);
      const afterSeq = checkpoint ? checkpoint.last_confirmed_sequence : 0;

      const feed = await api.getActivity(spaceId, afterSeq, 100);
      if (feed && feed.events && feed.events.length > 0) {
        await eventsRepo.saveEvents(spaceId, feed.events);
        const maxSeq = Math.max(...feed.events.map((e) => e.sequence));
        await checkpointsRepo.updateCheckpoint(spaceId, maxSeq);
      }
    } catch {
      // Ignored: will retry on next cycle
    }
  }
}

export const syncEngine = new SyncEngine();
