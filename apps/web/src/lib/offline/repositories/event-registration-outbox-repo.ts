import { offlineDB } from "../db";

export type EventRegistrationAction =
  | "register"
  | "attendee_cancel"
  | "approve"
  | "reject"
  | "organizer_cancel"
  | "event_create"
  | "event_update"
  | "event_publish"
  | "event_unpublish"
  | "event_cancel"
  | "ticket_type_create"
  | "ticket_type_update"
  | "ticket_checkout"
  | "ticket_revoke"
  | "ticket_validate";

interface EventRegistrationOutboxRecord {
  operation_key: string;
  mutation_id: string;
  user_id: string;
  event_id: string;
  action: EventRegistrationAction;
  resource_id: string | null;
  created_at: string;
  status: "pending";
}

function makeMutationId() {
  return typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `event-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fingerprintEventMutation(
  payload: unknown,
): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    throw new Error(
      "This browser cannot prepare a safe Event request retry key.",
    );
  }
  const encoded = new TextEncoder().encode(JSON.stringify(payload));
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function transactionComplete(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () =>
      reject(
        tx.error || new Error("Could not save the Event mutation retry key."),
      );
    tx.onabort = () =>
      reject(
        tx.error || new Error("Could not save the Event mutation retry key."),
      );
  });
}

export const eventRegistrationOutboxRepo = {
  async getOrCreateMutationId(
    userId: string,
    eventId: string,
    action: EventRegistrationAction,
    resourceId?: string,
  ): Promise<{ operationKey: string; mutationId: string }> {
    const db = await offlineDB.getDB();
    if (!db)
      throw new Error("This browser cannot save a retry-safe Event request.");

    const operationKey = `${userId}:event:${eventId}:${action}:${resourceId || "event"}`;
    const tx = db.transaction("event_registration_outbox", "readwrite");
    const store = tx.objectStore("event_registration_outbox");
    const request = store.get(operationKey);
    let mutationId: string | undefined;
    request.onsuccess = () => {
      const existing = request.result as
        EventRegistrationOutboxRecord | undefined;
      if (
        existing?.user_id === userId &&
        existing.event_id === eventId &&
        existing.action === action &&
        existing.resource_id === (resourceId || null)
      ) {
        mutationId = existing.mutation_id;
        return;
      }
      mutationId = makeMutationId();
      const record: EventRegistrationOutboxRecord = {
        operation_key: operationKey,
        mutation_id: mutationId,
        user_id: userId,
        event_id: eventId,
        action,
        resource_id: resourceId || null,
        created_at: new Date().toISOString(),
        status: "pending",
      };
      store.put(record);
    };
    await transactionComplete(tx);
    if (!mutationId)
      throw new Error("The Event retry key was not saved. Try again.");
    return { operationKey, mutationId };
  },

  async remove(operationKey: string): Promise<void> {
    const db = await offlineDB.getDB();
    if (!db) return;
    const tx = db.transaction("event_registration_outbox", "readwrite");
    tx.objectStore("event_registration_outbox").delete(operationKey);
    await transactionComplete(tx);
  },
};
