import { cancelQueuedTask, queueTask } from "@floot/queueTask";
import { sql } from "kysely";
import { z } from "zod";
import { db } from "./db";
import { escapeEmailHtml, getBrandedEmailHtml } from "./emailBaseTemplate";
import { unsubscribeHeaders, unsubscribePageUrl } from "./emailUnsubscribe";
import { sendEmail } from "./sendEmail";
import { loadStoreEmailBrand } from "./storeEmail";
import { storeSender, type StoreEmailBrand } from "./storeEmailBrand";

/** The teacher's store each import belongs to, and the name its students signed up under. */
const CLAIM_SOURCES: Record<string, { storeId: number; formerName: string }> = {
  odisha_jobs_teachapp: { storeId: 3, formerName: "OdishaMockTest" },
};

/**
 * Comes from the teacher's store and never names Testkart, which these students have not heard of. The
 * button opens the store's sign-in page: a correct code there claims the account.
 */
export function buildClaimEmail(params: {
  displayName: string;
  formerName: string;
  store: StoreEmailBrand;
  unsubscribeUrl: string;
}): { subject: string; html: string; text: string } {
  const { formerName, store } = params;
  const name = /^User_\d+$/.test(params.displayName) ? "" : ` ${params.displayName}`;
  const signInUrl = `https://${store.host}/login`;
  const intro = `You signed up on ${formerName}, which is now ${store.name}. Your account has moved to our new website.`;
  const action = "To claim it, sign in with this email or the mobile number you signed up with. We will send you a one-time code.";
  const subject = `${formerName} is now ${store.name}: claim your account`;
  return {
    subject,
    html: getBrandedEmailHtml({
      title: subject,
      preheaderText: "Sign in once to claim your account.",
      audience: "student",
      eyebrow: `${escapeEmailHtml(formerName)} is now ${escapeEmailHtml(store.name)}`,
      tone: "sage",
      heading: "Claim your account",
      bodyHtml: `<p style="margin:0 0 14px;">Hi${escapeEmailHtml(name)},</p><p style="margin:0 0 14px;">${escapeEmailHtml(intro)}</p><p style="margin:0;">${action}</p>`,
      ctaLabel: "Claim my account",
      ctaUrl: signInUrl,
      afterCtaHtml: `<p style="margin:0;">Did not sign up? Ignore this email and nothing happens, or <a href="${params.unsubscribeUrl}" style="color:#555D6D;">unsubscribe</a>.</p>`,
      store,
    }),
    text: `Hi${name},\n\n${intro}\n\n${action}\n\n${signInUrl}\n\nDid not sign up? Ignore this email and nothing happens.\n\nUnsubscribe: ${params.unsubscribeUrl}`,
  };
}

const MAX_PER_HOUR = 60;

export const claimEmailRunSchema = z
  .object({
    limit: z.number().int().min(1).max(600).default(100),
    /** Only people last active on their old platform on or after this date (YYYY-MM-DD). */
    activeSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    /** Hours to spread the batch over. */
    hours: z.number().min(0.5).max(12).default(5),
  })
  .refine(({ limit, hours }) => limit <= hours * MAX_PER_HOUR, `At most ${MAX_PER_HOUR} emails an hour.`);

/** What a running batch carries between wakes. Progress is read from the database, so a repeated wake is safe. */
export type ClaimEmailPlan = {
  /** Claim emails sent in total, earlier batches included, when this batch is done. */
  target: number;
  endAt: string;
  /** Failed sends on record when the batch started. */
  failedBefore: number;
  activeSince?: string;
};

export type ClaimEmailStatus = {
  waiting: number;
  sentBefore: number;
  bounced: number;
  bouncedAtOnce: number;
  stopped: string | null;
};
export type ClaimEmailRun = { sent: number; failed: number; stopped: string | null };

const TIMER_KEY = "claim-emails";
const MIN_SENT_FOR_BOUNCE_CHECK = 100;
const MAX_AT_ONCE_SHARE = 0.04;
const MAX_BOUNCE_SHARE = 0.08;
const MAX_FAILED = 5;
// A timer needs at least a minute, and a wake with three emails is over before the next one starts.
const MIN_WAKE_GAP_MS = 90_000;
const MAX_PER_WAKE = 3;
const LATE_LIMIT_MS = 60 * 60_000;

type SendHistory = { sent: number; bounced: number; bouncedAtOnce: number };

/**
 * Pure so the limits can be tested: the reason to stop, or null. A bounce within the hour is a wrong
 * address. A later one is an inbox that stayed full or unreachable through every retry, so it gets more room.
 */
export function bounceStop({ sent, bounced, bouncedAtOnce }: SendHistory): string | null {
  if (sent < MIN_SENT_FOR_BOUNCE_CHECK) return null;
  if (bouncedAtOnce / sent > MAX_AT_ONCE_SHARE) {
    return `${bouncedAtOnce} of ${sent} claim emails bounced at once, over the ${MAX_AT_ONCE_SHARE * 100}% limit.`;
  }
  if (bounced / sent > MAX_BOUNCE_SHARE) {
    return `${bounced} of ${sent} claim emails bounced, over the ${MAX_BOUNCE_SHARE * 100}% limit.`;
  }
  return null;
}

/** The uneven wait before the next few emails, with a longer break now and then, so the rest fits in msLeft. */
export function nextWakeGap(remaining: number, msLeft: number, random: () => number = Math.random): number {
  const wakesLeft = Math.max(1, remaining / ((1 + MAX_PER_WAKE) / 2));
  const average = Math.max(0, msLeft) / wakesLeft;
  const factor = random() < 0.15 ? 1.5 + random() * 1.5 : 0.3 + random() * 0.9;
  return Math.round(Math.max(MIN_WAKE_GAP_MS + random() * 30_000, average * factor));
}

async function sendHistory(): Promise<SendHistory & { failed: number }> {
  return db
    .selectFrom("importedAccountClaims as claim")
    .innerJoin("students as student", "student.id", "claim.userId")
    .where((eb) => eb.or([eb("claim.emailSentAt", "is not", null), eb("claim.emailError", "is not", null)]))
    .select([
      sql<number>`(count(claim.email_sent_at))::int`.as("sent"),
      sql<number>`(count(*) filter (where student.email_bounced_at >= claim.email_sent_at))::int`.as("bounced"),
      sql<number>`(count(*) filter (where student.email_bounced_at >= claim.email_sent_at and student.email_bounced_at < claim.email_sent_at + interval '1 hour'))::int`.as(
        "bouncedAtOnce"
      ),
      sql<number>`(count(claim.email_error))::int`.as("failed"),
    ])
    .executeTakeFirstOrThrow();
}

/** Unclaimed accounts not emailed yet. Unsubscribed, suspended and bounced ones are left out. */
function claimEmailQueue(activeSince: string | undefined) {
  let queue = db
    .selectFrom("importedAccountClaims as claim")
    .innerJoin("students as student", "student.id", "claim.userId")
    .where("claim.claimedAt", "is", null)
    .where("claim.emailSentAt", "is", null)
    .where("claim.emailError", "is", null)
    .where("student.emailVerified", "=", false)
    .where("student.mobileVerified", "=", false)
    .where("student.isActive", "=", true)
    .where("student.email", "is not", null)
    .where("student.emailBouncedAt", "is", null)
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("emailUnsubscribes as unsubscribe")
            .select("unsubscribe.userId")
            .whereRef("unsubscribe.userId", "=", "student.id")
            .where("unsubscribe.list", "=", "student_marketing")
        )
      )
    );
  if (activeSince) queue = queue.where(sql<boolean>`claim.last_active_on >= ${activeSince}::date`);
  return queue;
}

export async function claimEmailStatus(activeSince?: string): Promise<ClaimEmailStatus> {
  const history = await sendHistory();
  const { waiting } = await claimEmailQueue(activeSince)
    .select(sql<number>`count(*)::int`.as("waiting"))
    .executeTakeFirstOrThrow();
  return {
    waiting,
    sentBefore: history.sent,
    bounced: history.bounced,
    bouncedAtOnce: history.bouncedAtOnce,
    stopped: bounceStop(history),
  };
}

async function queueNextWake(plan: ClaimEmailPlan, delayMs: number): Promise<void> {
  await queueTask("importedAccountClaimEmailTask", plan, { delayMs, key: TIMER_KEY, retries: 2 });
}

/** Ends the running batch. Emails already sent stay counted, so a later batch goes on from there. */
export async function stopClaimEmails(): Promise<void> {
  await cancelQueuedTask({ key: TIMER_KEY });
}

/** Starts a batch spread over the given hours. One batch runs at a time: starting again replaces it. */
export async function startClaimEmails(
  input: z.input<typeof claimEmailRunSchema>
): Promise<ClaimEmailStatus & { queued: number; endAt: string | null }> {
  const { limit, activeSince, hours } = claimEmailRunSchema.parse(input);
  const status = await claimEmailStatus(activeSince);
  if (status.stopped || status.waiting === 0) return { ...status, queued: 0, endAt: null };
  const queued = Math.min(limit, status.waiting);
  const endAt = new Date(Date.now() + hours * 60 * 60_000).toISOString();
  const { failed } = await sendHistory();
  await queueNextWake({ target: status.sentBefore + queued, endAt, failedBefore: failed, activeSince }, MIN_WAKE_GAP_MS);
  return { ...status, queued, endAt };
}

/**
 * One wake of a running batch: one to three emails, then an uneven wait. It ends by itself when the batch
 * is done or when too many emails bounced or failed, because the same account delivers sign-in codes.
 */
export async function continueClaimEmails(plan: ClaimEmailPlan): Promise<ClaimEmailRun & { remaining: number }> {
  const history = await sendHistory();
  const remaining = Math.max(0, plan.target - history.sent);
  const msLeft = new Date(plan.endAt).getTime() - Date.now();
  let stopped = bounceStop(history);
  if (history.failed - plan.failedBefore >= MAX_FAILED) stopped = `${MAX_FAILED} sends failed.`;
  if (msLeft < -LATE_LIMIT_MS) stopped = "The batch ran an hour past its end time.";
  if (remaining === 0 || stopped) return { sent: 0, failed: 0, stopped, remaining };

  const count = Math.min(remaining, 1 + Math.floor(Math.random() * MAX_PER_WAKE));
  // Queued before sending, so a crash while sending cannot end the batch.
  if (remaining > count) await queueNextWake(plan, nextWakeGap(remaining - count, msLeft));
  const result = await sendClaimEmails(count, plan.activeSince);
  if (result.sent + result.failed === 0) await stopClaimEmails();
  return { ...result, remaining: remaining - result.sent };
}

/** Emails the next few accounts, most recently active first. Each account is emailed once. */
async function sendClaimEmails(limit: number, activeSince: string | undefined): Promise<ClaimEmailRun> {
  const result: ClaimEmailRun = { sent: 0, failed: 0, stopped: null };

  const accounts = await claimEmailQueue(activeSince)
    .select(["student.id", "student.email", "student.displayName", "claim.source"])
    .orderBy(sql`claim.last_active_on desc nulls last`)
    .orderBy("student.id", "desc")
    .limit(limit)
    .execute();

  const senders = new Map<string, { formerName: string; store: StoreEmailBrand }>();
  for (const source of new Set(accounts.map((account) => account.source))) {
    const from = CLAIM_SOURCES[source];
    const store = from ? await loadStoreEmailBrand(from.storeId) : null;
    // Without the store the email would go out as Testkart's, so nothing is sent at all.
    if (!store) return { ...result, stopped: `The store for ${source} is closed or could not be loaded.` };
    senders.set(source, { formerName: from.formerName, store });
  }

  for (const [index, account] of accounts.entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 4_000 + Math.random() * 16_000));
    const sender = senders.get(account.source);
    if (!account.email || !sender) continue;
    // Taken before the send, so two runs at once never email the same person.
    const taken = await db
      .updateTable("importedAccountClaims")
      .set({ emailSentAt: new Date() })
      .where("userId", "=", account.id)
      .where("emailSentAt", "is", null)
      .where("claimedAt", "is", null)
      .executeTakeFirst();
    if (Number(taken.numUpdatedRows) === 0) continue;

    const outcome = await sendEmail({
      to: account.email,
      ...buildClaimEmail({
        displayName: account.displayName,
        ...sender,
        unsubscribeUrl: unsubscribePageUrl(account.id, "student_marketing"),
      }),
      ...storeSender(sender.store),
      headers: unsubscribeHeaders(account.id, "student_marketing"),
      tags: [{ name: "type", value: "account_claim" }],
      idempotencyKey: `account-claim-${account.id}`,
    });
    if (outcome.success) {
      result.sent++;
    } else {
      result.failed++;
      const reason = outcome.error instanceof Error ? outcome.error.message : JSON.stringify(outcome.error);
      await db
        .updateTable("importedAccountClaims")
        .set({ emailSentAt: null, emailError: String(reason).slice(0, 300) })
        .where("userId", "=", account.id)
        .execute();
    }
  }
  return result;
}