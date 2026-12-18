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

export const claimEmailRunSchema = z.object({
  limit: z.number().int().min(1).max(2000).default(100),
  /** Only people last active on their old platform on or after this date (YYYY-MM-DD). */
  activeSince: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export type ClaimEmailStatus = { waiting: number; sentBefore: number; bounced: number; stopped: string | null };
export type ClaimEmailRun = { sent: number; failed: number; stopped: string | null };

const MIN_SENT_FOR_BOUNCE_CHECK = 100;
const MAX_BOUNCE_SHARE = 0.04;
// The Resend limit of 10 a second is shared with sign-in codes, so this stays well below it.
const SEND_GAP_MS = 250;
const BOUNCE_CHECK_EVERY = 100;
// Background tasks are cut off at 15 minutes.
const TIME_BUDGET_MS = 12 * 60_000;

/** Pure so the limit can be tested: the reason to stop, or null. */
export function bounceStop(sent: number, bounced: number): string | null {
  if (sent < MIN_SENT_FOR_BOUNCE_CHECK || bounced / sent <= MAX_BOUNCE_SHARE) return null;
  return `${bounced} of ${sent} claim emails bounced, over the ${MAX_BOUNCE_SHARE * 100}% limit.`;
}

async function sendHistory() {
  return db
    .selectFrom("importedAccountClaims as claim")
    .innerJoin("students as student", "student.id", "claim.userId")
    .where("claim.emailSentAt", "is not", null)
    .select([
      sql<number>`count(*)::int`.as("sent"),
      sql<number>`(count(*) filter (where student.email_bounced_at >= claim.email_sent_at))::int`.as("bounced"),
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
    stopped: bounceStop(history.sent, history.bounced),
  };
}

/**
 * Sends the claim email to the next batch, most recently active first. Each account is emailed once. It
 * stops by itself when too many of the emails sent so far bounced, because the same domain delivers
 * sign-in codes. Slow by design: run it in the background (helpers/importedAccountClaimEmailTask).
 */
export async function sendClaimEmails(input: z.input<typeof claimEmailRunSchema>): Promise<ClaimEmailRun> {
  const { limit, activeSince } = claimEmailRunSchema.parse(input);
  const startedAt = Date.now();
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
    if (index % BOUNCE_CHECK_EVERY === 0) {
      const history = await sendHistory();
      result.stopped = bounceStop(history.sent, history.bounced);
      if (result.stopped) break;
    }
    if (Date.now() - startedAt > TIME_BUDGET_MS) {
      result.stopped = "Out of time for this batch.";
      break;
    }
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
      if (result.failed >= 5) {
        result.stopped = "Five sends failed, so the rest of the batch was left.";
        break;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, SEND_GAP_MS));
  }
  return result;
}