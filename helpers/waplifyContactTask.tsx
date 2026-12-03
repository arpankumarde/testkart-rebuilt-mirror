import { syncWaplifyContact } from "./syncWaplifyContact";

/** Background task queued by queueWaplifyContactSync. */
export async function waplifyContactTask(payload: { userId: number }): Promise<void> {
  await syncWaplifyContact(payload.userId);
}
