import { api, ApiError } from "../api";
import { OutboxRecord } from "./types";
import { ArtifactResponse } from "@mosaic/contracts";

export interface TransportResult {
  success: boolean;
  result?: ArtifactResponse;
  retryable: boolean;
  conflict?: boolean;
  conflictDetail?: any;
  error?: string;
}

export async function executeOutboxOperation(op: OutboxRecord): Promise<TransportResult> {
  try {
    let result: ArtifactResponse | undefined;

    switch (op.operation_type) {
      case "create_message":
        result = await api.createMessage(op.space_id, {
          text: op.payload.text,
          reply_to_id: op.payload.reply_to_id,
          mentions: op.payload.mentions,
          client_mutation_id: op.operation_id,
        });
        break;

      case "edit_message":
        result = await api.editMessage(op.space_id, op.payload.message_id, {
          text: op.payload.text,
          client_mutation_id: op.operation_id,
          base_version: op.base_version != null ? Number(op.base_version) : undefined,
        });
        break;

      case "delete_message":
        await api.deleteMessage(op.space_id, op.payload.message_id);
        break;

      case "create_poll":
        result = await api.createPoll(op.space_id, {
          question: op.payload.question,
          options: op.payload.options,
          allow_multiple: op.payload.allow_multiple,
          client_mutation_id: op.operation_id,
        });
        break;

      case "vote_poll":
        result = await api.votePoll(op.space_id, op.payload.poll_id, {
          option_ids: op.payload.option_ids,
          client_mutation_id: op.operation_id,
          base_version: op.base_version != null ? Number(op.base_version) : undefined,
        });
        break;

      case "create_checklist":
        result = await api.createChecklist(op.space_id, {
          title: op.payload.title,
          items: op.payload.items,
          client_mutation_id: op.operation_id,
        });
        break;

      case "toggle_checklist_item":
        result = await api.toggleChecklistItem(
          op.space_id,
          op.payload.checklist_id,
          op.payload.item_id,
          {
            completed: op.payload.completed,
            client_mutation_id: op.operation_id,
            base_version: op.base_version != null ? Number(op.base_version) : undefined,
          }
        );
        break;

      case "delete_checklist_item":
        result = await api.deleteChecklistItem(
          op.space_id,
          op.payload.checklist_id,
          op.payload.item_id
        );
        break;

      case "update_space":
        await api.updateSpace(op.space_id, {
          ...op.payload,
          client_mutation_id: op.operation_id,
          base_version: op.base_version != null ? Number(op.base_version) : undefined,
        });
        break;

      case "create_announcement":
        result = await api.createAnnouncement(op.space_id, {
          title: op.payload.title,
          body: op.payload.body,
          client_mutation_id: op.operation_id,
        });
        break;

      case "record_decision":
        result = await api.recordDecision(op.space_id, {
          title: op.payload.title,
          outcome: op.payload.outcome,
          poll_id: op.payload.poll_id,
          client_mutation_id: op.operation_id,
        });
        break;

      default:
        return {
          success: false,
          retryable: false,
          error: `Unsupported offline operation: ${op.operation_type}`,
        };
    }

    return {
      success: true,
      result,
      retryable: false,
    };
  } catch (err: any) {
    if (err instanceof ApiError) {
      // 409 Conflict: OCC version mismatch, item deleted, or idempotency conflict
      if (
        err.status === 409 ||
        err.code === "409" ||
        err.code === "version_conflict" ||
        err.code === "item_deleted_conflict" ||
        err.message?.includes("idempotency_key_reused") ||
        err.message?.toLowerCase().includes("conflict")
      ) {
        return {
          success: false,
          retryable: false,
          conflict: true,
          conflictDetail: err.details,
          error: err.message || "Conflict: Operation collided with a newer or conflicting server state.",
        };
      }
      // 401 / 403: Authorization rejected; do not retry infinitely
      if (err.code === "401" || err.code === "403" || err.status === 401 || err.status === 403) {
        return {
          success: false,
          retryable: false,
          error: err.message || "Permission denied or expired session.",
        };
      }
      // 400 Validation error: Not retryable
      if (err.code === "400" || err.status === 400) {
        return {
          success: false,
          retryable: false,
          error: err.message || "Invalid operation payload.",
        };
      }
    }

    // Network timeout or 5xx server error: Recoverable and retryable
    return {
      success: false,
      retryable: true,
      error: err.message || "Network error. Retrying with exponential backoff.",
    };
  }
}
