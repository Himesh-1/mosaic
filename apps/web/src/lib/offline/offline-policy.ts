// Offline Policy & Restrictions (Phase 2 - Section 4.2 / Section 8)
import { OfflineOperationType } from "./types";

export interface OperationPolicy {
  supportedOffline: boolean;
  requiresOnlineText?: string;
  optimisticFeedback: boolean;
  idempotent: boolean;
}

export const OPERATION_POLICIES: Record<OfflineOperationType, OperationPolicy> = {
  create_message: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  edit_message: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  delete_message: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  create_poll: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  vote_poll: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  create_checklist: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  toggle_checklist_item: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  delete_checklist_item: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  update_space: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  create_announcement: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
  record_decision: {
    supportedOffline: true,
    optimisticFeedback: true,
    idempotent: true,
  },
};

/**
 * Checks whether an action can be performed offline.
 * WebRTC direct transfers, uploads, and creating/joining spaces require active connectivity.
 */
export function isOperationSupportedOffline(type: string): boolean {
  return type in OPERATION_POLICIES && OPERATION_POLICIES[type as OfflineOperationType].supportedOffline;
}
