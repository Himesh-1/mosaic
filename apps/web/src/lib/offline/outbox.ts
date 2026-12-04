import { outboxRepo } from "./repositories/outbox-repo";
import { artifactsRepo } from "./repositories/artifacts-repo";
import { OutboxRecord, OfflineOperationType } from "./types";
import { ArtifactResponse } from "@mosaic/contracts";

export function generateOperationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `op-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

const REPLICA_ID_KEY = "mosaic_replica_id";
const DEVICE_ID_KEY = "mosaic_device_id";
const LOCAL_SEQ_KEY = "mosaic_local_seq";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined" || !window.localStorage) {
    return "device-ssr";
  }
  let id = localStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dev-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    localStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export function getOrCreateReplicaId(): string {
  if (typeof window === "undefined" || !window.localStorage) {
    return "replica-ssr";
  }
  let id = localStorage.getItem(REPLICA_ID_KEY);
  if (!id) {
    id =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `rep-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    localStorage.setItem(REPLICA_ID_KEY, id);
  }
  return id;
}

export function getNextLocalSequence(): number {
  if (typeof window === "undefined" || !window.localStorage) {
    return 1;
  }
  const current = parseInt(localStorage.getItem(LOCAL_SEQ_KEY) || "0", 10);
  const next = current + 1;
  localStorage.setItem(LOCAL_SEQ_KEY, next.toString());
  return next;
}

type OutboxChangeListener = (record?: OutboxRecord) => void;

class OutboxManager {
  private listeners: Set<OutboxChangeListener> = new Set();

  public subscribe(listener: OutboxChangeListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(record?: OutboxRecord) {
    this.listeners.forEach((fn) => fn(record));
  }

  /**
   * Durably queues an offline-capable mutation in IndexedDB
   * and generates an optimistic representation for immediate local UI display.
   */
  public async queueOperation(params: {
    spaceId: string;
    userId: string;
    userDisplayName: string;
    type: OfflineOperationType;
    payload: Record<string, any>;
    baseVersion?: number | string | null;
    dependencies?: string[];
  }): Promise<{ operationId: string; optimisticArtifact?: ArtifactResponse }> {
    const operationId = generateOperationId();
    const replicaId = getOrCreateReplicaId();
    const localSeq = getNextLocalSequence();

    const baseVer =
      typeof params.baseVersion === "number"
        ? params.baseVersion
        : params.baseVersion
        ? parseInt(String(params.baseVersion), 10)
        : null;

    const record: OutboxRecord = {
      operation_id: operationId,
      space_id: params.spaceId,
      user_id: params.userId,
      replica_id: replicaId,
      local_sequence: localSeq,
      operation_type: params.type,
      payload: params.payload,
      created_at: new Date().toISOString(),
      attempt_count: 0,
      status: "pending",
      base_version: baseVer,
      dependencies: params.dependencies,
      schema_version: 1,
    };

    // 1. Durably persist to IndexedDB
    await outboxRepo.enqueue(record);

    // 2. Build optimistic artifact for instant UI feedback
    let optimisticArtifact: ArtifactResponse | undefined;

    if (params.type === "create_message") {
      optimisticArtifact = {
        id: `optimistic-${operationId}`,
        space_id: params.spaceId,
        type: "message",
        version: 1,
        created_by: params.userId,
        status: "active",
        content: {
          text: params.payload.text,
          reply_to: params.payload.reply_to_id,
          mentions: params.payload.mentions || [],
          reactions: {},
          is_optimistic: true,
          operation_id: operationId,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        creator: {
          id: params.userId,
          display_name: params.userDisplayName,
        },
      };
      await artifactsRepo.saveArtifact(params.spaceId, optimisticArtifact);
    } else if (params.type === "create_poll") {
      optimisticArtifact = {
        id: `optimistic-${operationId}`,
        space_id: params.spaceId,
        type: "poll",
        version: 1,
        created_by: params.userId,
        status: "active",
        content: {
          question: params.payload.question,
          options: (params.payload.options || []).map((opt: string, idx: number) => ({
            id: `opt-${idx}`,
            label: opt,
            votes: [],
          })),
          allow_multiple: !!params.payload.allow_multiple,
          is_optimistic: true,
          operation_id: operationId,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        creator: {
          id: params.userId,
          display_name: params.userDisplayName,
        },
      };
      await artifactsRepo.saveArtifact(params.spaceId, optimisticArtifact);
    } else if (params.type === "create_checklist") {
      optimisticArtifact = {
        id: `optimistic-${operationId}`,
        space_id: params.spaceId,
        type: "checklist",
        version: 1,
        created_by: params.userId,
        status: "active",
        content: {
          title: params.payload.title,
          items: (params.payload.items || []).map((it: any, idx: number) => ({
            id: `item-${idx}`,
            text: typeof it === "string" ? it : it.text,
            completed: false,
          })),
          is_optimistic: true,
          operation_id: operationId,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        creator: {
          id: params.userId,
          display_name: params.userDisplayName,
        },
      };
      await artifactsRepo.saveArtifact(params.spaceId, optimisticArtifact);
    } else if (params.type === "create_announcement") {
      optimisticArtifact = {
        id: `optimistic-${operationId}`,
        space_id: params.spaceId,
        type: "announcement",
        version: 1,
        created_by: params.userId,
        status: "active",
        content: {
          title: params.payload.title,
          body: params.payload.body,
          is_optimistic: true,
          operation_id: operationId,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        creator: {
          id: params.userId,
          display_name: params.userDisplayName,
        },
      };
      await artifactsRepo.saveArtifact(params.spaceId, optimisticArtifact);
    } else if (params.type === "record_decision") {
      optimisticArtifact = {
        id: `optimistic-${operationId}`,
        space_id: params.spaceId,
        type: "decision",
        version: 1,
        created_by: params.userId,
        status: "active",
        content: {
          title: params.payload.title,
          outcome: params.payload.outcome,
          poll_id: params.payload.poll_id,
          is_optimistic: true,
          operation_id: operationId,
        },
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        creator: {
          id: params.userId,
          display_name: params.userDisplayName,
        },
      };
      await artifactsRepo.saveArtifact(params.spaceId, optimisticArtifact);
    }

    this.notify(record);
    return { operationId, optimisticArtifact };
  }

  public async getPending(spaceId: string): Promise<OutboxRecord[]> {
    return outboxRepo.getPendingBySpace(spaceId);
  }

  public async remove(operationId: string): Promise<void> {
    await outboxRepo.remove(operationId);
    this.notify();
  }
}

export const outboxManager = new OutboxManager();
