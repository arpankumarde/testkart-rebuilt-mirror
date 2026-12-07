import { Kysely, Transaction, sql } from "kysely";
import { db } from "./db";
import { DB } from "./schema";
import { PUBLISH_KINDS, type PublishKind } from "./planLimits";

type Executor = Kysely<DB> | Transaction<DB>;

/*
 * Counts what a teacher uses against the caps in helpers/planLimits. Always
 * pass the account owner's id (effectiveTeacherId) so a team shares one count.
 *
 * A published item counts, and so does an item waiting in the review queue
 * that is not live yet, so a teacher cannot queue past a cap. Test series
 * include live tests that are published and have not ended; courses include
 * published live courses. Trashed test series do not count.
 */

const OPEN_REVIEW = sql`cr.status in ('pending', 'senior_review')`;

function publishedCountQuery(teacherId: number, kind: PublishKind) {
  switch (kind) {
    case "testSeries":
      return sql<{ n: string }>`
        select
          (select count(*) from mock_tests m
             where m.teacher_id = ${teacherId} and m.is_published and m.deleted_at is null
               and not exists (select 1 from live_tests lt where lt.mock_test_id = m.id))
        + (select count(*) from live_tests lt
             where lt.teacher_id = ${teacherId} and lt.is_active and lt.end_time > now())
        + (select count(distinct cr.content_id) from content_reviews cr
             join mock_tests m on m.id = cr.content_id
             where cr.content_type = 'mock_test' and cr.teacher_id = ${teacherId} and ${OPEN_REVIEW}
               and not m.is_published and m.deleted_at is null)
        + (select count(distinct cr.content_id) from content_reviews cr
             join live_tests lt on lt.id = cr.content_id
             where cr.content_type = 'live_test' and cr.teacher_id = ${teacherId} and ${OPEN_REVIEW}
               and not lt.is_active)
        as n`;
    case "course":
      return sql<{ n: string }>`
        select
          (select count(*) from courses c where c.teacher_id = ${teacherId} and c.status = 'published')
        + (select count(*) from live_courses lc where lc.teacher_id = ${teacherId} and lc.status = 'published')
        + (select count(distinct cr.content_id) from content_reviews cr
             join courses c on c.id = cr.content_id
             where cr.content_type = 'course' and cr.teacher_id = ${teacherId} and ${OPEN_REVIEW}
               and c.status <> 'published')
        as n`;
    case "studyNote":
      return sql<{ n: string }>`
        select
          (select count(*) from digital_products d where d.teacher_id = ${teacherId} and d.status = 'published')
        + (select count(distinct cr.content_id) from content_reviews cr
             join digital_products d on d.id = cr.content_id
             where cr.content_type = 'digital_product' and cr.teacher_id = ${teacherId} and ${OPEN_REVIEW}
               and d.status <> 'published')
        as n`;
    case "bundle":
      return sql<{ n: string }>`
        select count(*) as n from course_bundles b where b.teacher_id = ${teacherId} and b.is_published`;
  }
}

export async function countPublished(teacherId: number, kind: PublishKind, executor: Executor = db): Promise<number> {
  const { rows } = await publishedCountQuery(teacherId, kind).execute(executor);
  return Number(rows[0]?.n ?? 0);
}

/** Codes that are switched on and have not ended. Scheduled codes count: they hold a slot. */
export async function countActivePromoCodes(teacherId: number, executor: Executor = db): Promise<number> {
  const row = await executor
    .selectFrom("promoCodes")
    .select((eb) => eb.fn.countAll<string>().as("n"))
    .where("createdByTeacherId", "=", teacherId)
    .where("isActive", "=", true)
    .where((eb) => eb.or([eb("validUntil", "is", null), eb("validUntil", ">", new Date())]))
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

/** The 1st of the current calendar month in IST, as an instant. */
export function istMonthStart(now: Date = new Date()): Date {
  const ist = new Date(now.getTime() + 330 * 60_000);
  return new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), 1) - 330 * 60_000);
}

/** Sponsored enrollments made this IST calendar month. Unpaid online_pending rows left from before the fee waiver do not count. */
export async function countSponsorshipsThisMonth(teacherId: number, executor: Executor = db, now: Date = new Date()): Promise<number> {
  const row = await executor
    .selectFrom("teacherSponsoredEnrollments")
    .select((eb) => eb.fn.countAll<string>().as("n"))
    .where("teacherId", "=", teacherId)
    .where("paymentMethod", "!=", "online_pending")
    .where("enrolledAt", ">=", istMonthStart(now))
    .executeTakeFirst();
  return Number(row?.n ?? 0);
}

export type PlanUsage = {
  published: Record<PublishKind, number>;
  activePromoCodes: number;
  sponsorshipsThisMonth: number;
};

export async function getPlanUsage(teacherId: number, executor: Executor = db): Promise<PlanUsage> {
  const [publishedCounts, activePromoCodes, sponsorshipsThisMonth] = await Promise.all([
    Promise.all(PUBLISH_KINDS.map((kind) => countPublished(teacherId, kind, executor))),
    countActivePromoCodes(teacherId, executor),
    countSponsorshipsThisMonth(teacherId, executor),
  ]);
  const published = Object.fromEntries(PUBLISH_KINDS.map((kind, i) => [kind, publishedCounts[i]])) as Record<PublishKind, number>;
  return { published, activePromoCodes, sponsorshipsThisMonth };
}