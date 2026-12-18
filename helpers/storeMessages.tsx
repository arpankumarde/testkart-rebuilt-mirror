import { sql } from "kysely";
import { db } from "./db";
import type { SubmissionClientInfo } from "./submissionClientInfo";
import { StoreRefusal } from "./teacherStore";

/*
 * Limits on the Contact page form. Turnstile cannot run on teachers' own domains, so these are what
 * stops a script from filling a teacher's inbox. A coaching centre's students can share one IP.
 */
const PER_IP_HOUR = 5;
const PER_IP_DAY = 15;
const PER_STORE_DAY = 100;

type Message = { name: string; email: string; phone: string; message: string };

/** Keeps the message and returns its id, or refuses when too many came from this address or to this store. */
export async function saveStoreMessage(storeId: number, clientIp: string, input: Message, client: SubmissionClientInfo): Promise<number> {
  return db.transaction().execute(async (trx) => {
    // Held to the end of the transaction, so parallel sends cannot all pass the count.
    await sql`select pg_advisory_xact_lock(hashtext('store_messages'))`.execute(trx);
    const { rows } = await sql<{ ipHour: number; ipDay: number; storeDay: number }>`
      select
        count(*) filter (where client_ip = ${clientIp} and created_at > now() - interval '1 hour')::int as "ipHour",
        count(*) filter (where client_ip = ${clientIp})::int as "ipDay",
        count(*) filter (where store_id = ${storeId})::int as "storeDay"
      from store_messages
      where created_at > now() - interval '1 day' and (client_ip = ${clientIp} or store_id = ${storeId})`.execute(trx);
    const counts = rows[0];
    if (counts && (counts.ipHour >= PER_IP_HOUR || counts.ipDay >= PER_IP_DAY || counts.storeDay >= PER_STORE_DAY)) {
      throw new StoreRefusal("Too many messages have been sent. Please try again later.", 429);
    }
    const row = await trx
      .insertInto("storeMessages")
      .values({ ...client, storeId, clientIp, name: input.name, email: input.email, phone: input.phone || null, message: input.message })
      .returning("id")
      .executeTakeFirstOrThrow();
    return row.id;
  });
}
