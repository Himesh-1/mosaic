// Storage Quota and Eviction Policy (Phase 2 - Section 4.2 / Section 7)

export interface StorageEstimateInfo {
  quota: number;
  usage: number;
  percentageUsed: number;
  isNearQuota: boolean; // >80% usage
}

export async function checkStorageQuota(): Promise<StorageEstimateInfo> {
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) {
    try {
      const estimate = await navigator.storage.estimate();
      const quota = estimate.quota || 0;
      const usage = estimate.usage || 0;
      const percentageUsed = quota > 0 ? (usage / quota) * 100 : 0;
      return {
        quota,
        usage,
        percentageUsed,
        isNearQuota: percentageUsed >= 80,
      };
    } catch {
      // Fallback
    }
  }

  return {
    quota: 0,
    usage: 0,
    percentageUsed: 0,
    isNearQuota: false,
  };
}

/**
 * Requests persistent storage from the browser to protect IndexedDB from automatic eviction.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
