// Mosaic IndexedDB Storage Engine (Phase 2 - Offline Data Layer)

const DB_NAME = "mosaic_offline_db";
const DB_VERSION = 3;

export class OfflineDB {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private isBrowser(): boolean {
    return typeof window !== "undefined" && typeof indexedDB !== "undefined";
  }

  public async getDB(): Promise<IDBDatabase | null> {
    if (!this.isBrowser()) return null;
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = request.result;

        // 1. Spaces store
        if (!db.objectStoreNames.contains("spaces")) {
          db.createObjectStore("spaces", { keyPath: "id" });
        }

        // 2. Memberships store
        if (!db.objectStoreNames.contains("memberships")) {
          const store = db.createObjectStore("memberships", {
            keyPath: "composite_key",
          });
          store.createIndex("by_space", "space_id", { unique: false });
        }

        // 3. Activity events store (ordered sequence)
        if (!db.objectStoreNames.contains("activity_events")) {
          const store = db.createObjectStore("activity_events", {
            keyPath: "event_id",
          });
          store.createIndex("by_space_seq", ["space_id", "sequence"], {
            unique: true,
          });
          store.createIndex("by_space", "space_id", { unique: false });
        }

        // 4. Artifacts store
        if (!db.objectStoreNames.contains("artifacts")) {
          const store = db.createObjectStore("artifacts", { keyPath: "id" });
          store.createIndex("by_space", "space_id", { unique: false });
        }

        // 5. Durable outbox queue
        if (!db.objectStoreNames.contains("outbox")) {
          const store = db.createObjectStore("outbox", {
            keyPath: "operation_id",
          });
          store.createIndex("by_space_status", ["space_id", "status"], {
            unique: false,
          });
          store.createIndex("by_status", "status", { unique: false });
          store.createIndex("by_user", "user_id", { unique: false });
        }

        // 6. Sync checkpoints
        if (!db.objectStoreNames.contains("sync_checkpoints")) {
          db.createObjectStore("sync_checkpoints", { keyPath: "space_id" });
        }

        // 7. Local drafts
        if (!db.objectStoreNames.contains("local_drafts")) {
          db.createObjectStore("local_drafts", { keyPath: "composite_key" });
        }

        // 8. Conflicts
        if (!db.objectStoreNames.contains("conflicts")) {
          const store = db.createObjectStore("conflicts", {
            keyPath: "conflict_id",
          });
          store.createIndex("by_space", "space_id", { unique: false });
        }

        // 9. SwarmDrop transfers store (resumable progress)
        if (!db.objectStoreNames.contains("swarmdrop_transfers")) {
          const store = db.createObjectStore("swarmdrop_transfers", {
            keyPath: "transfer_id",
          });
          store.createIndex("by_space", "space_id", { unique: false });
          store.createIndex("by_status", "status", { unique: false });
        }

        // 10. SwarmDrop temporary verified chunks
        if (!db.objectStoreNames.contains("swarmdrop_chunks")) {
          const store = db.createObjectStore("swarmdrop_chunks", {
            keyPath: "composite_key",
          });
          store.createIndex("by_transfer", "transfer_id", { unique: false });
        }

        // Event state changes use a retry ledger; payment, validation, and checkout are never auto-flushed offline.
        if (!db.objectStoreNames.contains("event_registration_outbox")) {
          db.createObjectStore("event_registration_outbox", {
            keyPath: "operation_key",
          });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => {
        console.warn(
          "[IndexedDB] Upgrade blocked by other active browser tab.",
        );
      };
    });

    return this.dbPromise;
  }

  // Generic Put Item
  public async put<T>(storeName: string, item: T): Promise<void> {
    const db = await this.getDB();
    if (!db) return;

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.put(item);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // Generic Get Item by Key
  public async get<T>(storeName: string, key: IDBValidKey): Promise<T | null> {
    const db = await this.getDB();
    if (!db) return null;

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as T) || null);
      req.onerror = () => reject(req.error);
    });
  }

  // Generic Delete Item by Key
  public async delete(storeName: string, key: IDBValidKey): Promise<void> {
    const db = await this.getDB();
    if (!db) return;

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // Generic Get All Items
  public async getAll<T>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    if (!db) return [];

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  // Generic Get by Index
  public async getAllByIndex<T>(
    storeName: string,
    indexName: string,
    query: IDBValidKey | IDBKeyRange,
  ): Promise<T[]> {
    const db = await this.getDB();
    if (!db) return [];

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readonly");
      const store = tx.objectStore(storeName);
      const index = store.index(indexName);
      const req = index.getAll(query);
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  }

  // Clear a specific store
  public async clearStore(storeName: string): Promise<void> {
    const db = await this.getDB();
    if (!db) return;

    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }
}

export const offlineDB = new OfflineDB();
