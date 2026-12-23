import { continueClaimEmails, type ClaimEmailPlan } from "./importedAccountClaimEmail";

/** Background task: one wake of a claim email batch, which queues the next one itself. */
export async function importedAccountClaimEmailTask(plan: ClaimEmailPlan): Promise<void> {
  const result = await continueClaimEmails(plan);
  console.log(
    `[account-claim] sent ${result.sent}, failed ${result.failed}, remaining ${result.remaining}${result.stopped ? `, stopped: ${result.stopped}` : ""}`
  );
}