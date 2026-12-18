import { sendClaimEmails } from "./importedAccountClaimEmail";

/** Background task queued by emailImportedAccountClaims (helpers/flootAppExports). */
export async function importedAccountClaimEmailTask(payload: { limit: number; activeSince?: string }): Promise<void> {
  const result = await sendClaimEmails(payload);
  console.log(`[account-claim] sent ${result.sent}, failed ${result.failed}${result.stopped ? `, stopped: ${result.stopped}` : ""}`);
}