import { randomInt } from "crypto";
import { Kysely, sql, Transaction } from "kysely";
import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "./db";
import { getServerUserSession } from "./getServerUserSession";
import { DB } from "./schema";
import { STORE_RENAME_EVERY_DAYS, domainTarget, storeHost, storeNameProblem, suggestStoreName } from "./storeRules";
import type { StoreDomainStatus, TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";

type Executor = Transaction<DB> | Kysely<DB>;

const DAY_MS = 24 * 60 * 60 * 1000;

export const STORE_PLAN_MESSAGE = "Your own website is included with Business. Existing legacy Individual entitlements are retained.";
export const STORE_SUSPENDED_MESSAGE = "Your website is suspended. Contact Testkart support to change it.";

/** A refusal the teacher can act on; sent with its own message and status. */
export class StoreRefusal extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** The signed-in teacher's id. Team managers are refused: the website belongs to the owner. */
export async function requireStoreOwner(request: Request): Promise<number> {
  const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);
  if (user.role !== "teacher") throw new StoreRefusal("Only teachers can manage a website.", 403);
  if (teacherRole === "manager") throw new StoreRefusal("Only account owners can manage the website.", 403);
  return effectiveTeacherId;
}

/**
 * Whether the teacher's plan includes a website: Individual or Business, inside its period or past it
 * with live autopay for up to 30 days. Must match lookupSql in TeachApp's lib/store-resolve.ts, which
 * decides whether the site opens. getTeacherPlanBaseName is stricter: it has no autopay grace.
 */
export async function hasStorePlan(teacherId: number, executor: Executor = db): Promise<boolean> {
  const { rows } = await sql<{ eligible: boolean }>`
    select (p.name ilike '%business%' or (p.catalog_version = 1 and p.name ilike '%individual%')) as eligible
    from teacher_subscriptions ts
    join subscription_plans p on p.id = ts.plan_id
    where ts.teacher_id = ${teacherId} and ts.status = 'active'
      and (ts.end_date is null or ts.end_date >= now()
        or (ts.mandate_id is not null and ts.mandate_status = 'active'
          and coalesce(ts.auto_renew, false)
          and coalesce(ts.payment_method, '') <> 'admin_trial'
          and ts.end_date > now() - interval '30 days'))
    order by ts.created_at desc
    limit 1`.execute(executor);
  return rows[0]?.eligible === true;
}

/** Why this teacher cannot have the name, or null when it is theirs to take. */
export async function storeNameRefusal(name: string, teacherId: number, executor: Executor = db): Promise<string | null> {
  const problem = storeNameProblem(name);
  if (problem) return problem;
  const { rows } = await sql<{ store: boolean; held: boolean; slug: boolean }>`
    select
      exists(select 1 from stores where handle = ${name} and teacher_id <> ${teacherId}) as store,
      exists(select 1 from store_handle_history h join stores s on s.id = h.store_id
        where h.handle = ${name} and h.held_until > now() and s.teacher_id <> ${teacherId}) as held,
      exists(select 1 from teachers where replace(slug, '_', '-') = ${name} and id <> ${teacherId}) as slug`.execute(executor);
  const taken = rows[0];
  if (taken?.store || taken?.held) return "This name is taken. Try another.";
  if (taken?.slug) return "This name matches another teacher's profile link. Try another.";
  return null;
}

/** When the store may next be renamed, or null when it may be now. */
export function nextRenameAt(handleChangedAt: Date | string | null, now: Date = new Date()): Date | null {
  if (!handleChangedAt) return null;
  const next = new Date(new Date(handleChangedAt).getTime() + STORE_RENAME_EVERY_DAYS * DAY_MS);
  return next > now ? next : null;
}

const CODE_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

export function newDomainCode(storeId: number): string {
  let suffix = "";
  for (let i = 0; i < 6; i++) suffix += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return `s${storeId}-${suffix}`;
}

/** The teacher's store for a change, or a refusal when there is none, it is suspended or the plan has ended. */
export async function storeForChange(teacherId: number, options: { needsPlan: boolean }) {
  const store = await db.selectFrom("stores").selectAll().where("teacherId", "=", teacherId).executeTakeFirst();
  if (!store) throw new StoreRefusal("Create your website first.", 404);
  if (store.status !== "active") throw new StoreRefusal(STORE_SUSPENDED_MESSAGE, 403);
  if (options.needsPlan && !(await hasStorePlan(teacherId))) throw new StoreRefusal(STORE_PLAN_MESSAGE, 403);
  return store;
}

/** Everything TeachApp's Overview and Domain pages need. */
export async function loadStoreOverview(teacherId: number): Promise<TeacherStoreOverview> {
  const [eligible, store, teacher] = await Promise.all([
    hasStorePlan(teacherId),
    db.selectFrom("stores").selectAll().where("teacherId", "=", teacherId).executeTakeFirst(),
    db.selectFrom("teachers").select("slug").where("id", "=", teacherId).executeTakeFirst(),
  ]);
  if (!store) {
    const suggested = suggestStoreName(teacher?.slug);
    const free = suggested && eligible ? (await storeNameRefusal(suggested, teacherId)) === null : false;
    return { eligible, suggestedName: free ? suggested : "", store: null, domain: null };
  }

  const domain = await db.selectFrom("storeDomains").selectAll().where("storeId", "=", store.id).executeTakeFirst();
  const down = Boolean(domain?.downAt);
  const connected = domain?.status === "connected" && !down;
  const state =
    store.status !== "active"
      ? "suspended"
      : !eligible
        ? "plan_ended"
        : connected || store.subdomainEnabled
          ? "live"
          : "off";
  return {
    eligible,
    suggestedName: "",
    store: {
      handle: store.handle,
      host: connected ? `www.${domain.domain}` : storeHost(store.handle),
      subdomainEnabled: store.subdomainEnabled,
      state,
      nextRenameAt: nextRenameAt(store.handleChangedAt),
    },
    domain: domain
      ? {
          domain: domain.domain,
          target: domainTarget(domain.code),
          status: domain.status as StoreDomainStatus,
          down,
          problem: domain.problem,
          checkedAt: domain.checkedAt,
        }
      : null,
  };
}

export const isUniqueViolation = (error: unknown): boolean => (error as { code?: string } | null)?.code === "23505";

export const storeJson = (data: unknown, status = 200) => new Response(superjson.stringify(data), { status });

/** The answer for anything a store endpoint threw. Unexpected errors are logged, not shown. */
export function storeErrorResponse(error: unknown): Response {
  if (error instanceof StoreRefusal) return storeJson({ error: error.message }, error.status);
  if (error instanceof ZodError) {
    return storeJson({ error: error.issues[0]?.message ?? "Check the form and try again." }, 400);
  }
  if (error instanceof Error && error.name === "NotAuthenticatedError") return storeJson({ error: error.message }, 401);
  console.error("Store request failed:", error);
  return storeJson({ error: "Something went wrong. Please try again." }, 500);
}
