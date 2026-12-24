import type { Kysely, Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { alreadyOwnedMessage, loadAccessStates, loadExtraPlans } from "./accessPlansServer";
import type { AccessPlanKind } from "./accessPlans";
import type { StackedCoupons, StackPromo } from "./cartCouponStack";
import { autoOfferLines, toStackPromo } from "./cartCouponStackServer";
import { loadCartAutoCandidates, lockPromoCode } from "./courseCouponOffersServer";
import { courseEffectivePrice } from "./coursePricing";
import { productEffectivePrice } from "./digitalProductPricing";
import { getServerUserSession } from "./getServerUserSession";
import { liveTestEffectivePrice } from "./liveTestPricing";
import { liveTestRegistrationDeadline } from "./liveTestRegistration";
import { promoCodeAppliesToItem } from "./promoCodeEligibility";
import { HELD_ORDER_STATUSES, promoCodeUsesSql } from "./promoCodeUsage";
import {
  onStorePlan,
  priceStoreLines,
  STORE_CODE_INVALID,
  STORE_PROMO_ITEM,
  toStackLines,
  type StoreItemKind,
  type StoreLine,
} from "./storeCheckoutPricing";
import { isStudentAccount, STUDENT_ACCOUNT_REQUIRED } from "./studentAccountRequired";
import { verifyTeachAppCall } from "./teachAppSignature";
import { StoreRefusal } from "./teacherStore";

type Executor = Kysely<DB> | Transaction<DB>;

export type StoreRef = { id: number; teacherId: number };

/** No account has this id, so a visitor owns nothing and has used no code. Only for reads: never store it. */
const VISITOR_ID = 0;

/** The store behind a signed TeachApp call. */
async function signedStoreId(request: Request): Promise<number> {
  const call = await verifyTeachAppCall(request);
  if (!call?.storeId) throw new StoreRefusal("This checkout only works from a teacher's store.", 403);
  return call.storeId;
}

export async function openStore(storeId: number): Promise<StoreRef> {
  const store = await db.selectFrom("stores").select(["id", "teacherId", "status"]).where("id", "=", storeId).executeTakeFirst();
  if (!store || store.status !== "active") throw new StoreRefusal("This store is not open right now.", 403);
  return { id: store.id, teacherId: store.teacherId };
}

/** The store and student behind a signed TeachApp call. Call it before reading the body. */
export async function requireStoreStudent(request: Request) {
  const storeId = await signedStoreId(request);
  const { user } = await getServerUserSession(request);
  if (!isStudentAccount(user)) throw new StoreRefusal(STUDENT_ACCOUNT_REQUIRED, 403);
  return { user, store: await openStore(storeId) };
}

/**
 * Who a store quote is for: the signed-in student, or a visitor when the signed call carries no session at
 * all. An ended session is still refused, so TeachApp knows to ask for a new one. Quotes only: checkout
 * needs requireStoreStudent.
 */
export async function storeQuoteFor(request: Request): Promise<{ userId: number; store: StoreRef }> {
  if (request.headers.get("authorization") || request.headers.get("cookie")) {
    const { user, store } = await requireStoreStudent(request);
    return { userId: user.id, store };
  }
  return { userId: VISITOR_ID, store: await openStore(await signedStoreId(request)) };
}

export type StoreItem = StoreLine & {
  title: string;
  /** The access plan the student picked; null for the main plan. */
  planId: number | null;
  accessMonths: number | null;
  /** The test an order item records: the item itself for a test, the paper behind a live test. */
  mockTestId: number | null;
  /** Why the item cannot be bought right now, for the student. */
  problem: string | null;
};

const GONE = "This is no longer on sale.";
const FREE = "This is free. Get it from its own page.";

type Found = Pick<StoreItem, "id" | "title" | "price" | "accessMonths" | "mockTestId"> & { problem?: string | null };

const ACCESS: Record<Exclude<StoreItemKind, "live">, { kind: AccessPlanKind; noun: string }> = {
  test: { kind: "mock_test", noun: "test series" },
  course: { kind: "course", noun: "course" },
  notes: { kind: "digital_product", noun: "study note" },
  bundle: { kind: "course_bundle", noun: "bundle" },
};

async function findLive(executor: Executor, teacherId: number, userId: number, ids: number[]): Promise<Found[]> {
  const rows = await executor.selectFrom("liveTests").selectAll().where("id", "in", ids).where("teacherId", "=", teacherId).execute();
  const enrolled = await executor
    .selectFrom("liveTestEnrollments")
    .select("liveTestId")
    .where("studentId", "=", userId)
    .where("liveTestId", "in", ids)
    .execute();
  const now = new Date();
  return rows.map((row) => {
    const deadline = liveTestRegistrationDeadline(row);
    const problem = enrolled.some((e) => e.liveTestId === row.id)
      ? "You already have this live test."
      : !row.isActive
        ? GONE
        : row.endTime && new Date(row.endTime) < now
          ? "This live test has ended."
          : deadline && deadline < now
            ? "Registration for this live test has closed."
            : row.enrolledCount >= row.maxSeats
              ? "All seats for this live test are taken."
              : null;
    return {
      id: row.id,
      title: row.title,
      price: liveTestEffectivePrice(row.price, row.discountPrice),
      accessMonths: null,
      mockTestId: row.mockTestId,
      problem,
    };
  });
}

async function findItems(executor: Executor, teacherId: number, userId: number, kind: StoreItemKind, ids: number[]): Promise<Found[]> {
  if (kind === "live") return findLive(executor, teacherId, userId, ids);
  if (kind === "test") {
    const rows = await executor
      .selectFrom("mockTests")
      .select(["id", "title", "price", "discountPrice", "accessMonths"])
      .where("id", "in", ids)
      .where("teacherId", "=", teacherId)
      .where("isPublished", "=", true)
      .where("deletedAt", "is", null)
      // The paper behind a live test is not sold by itself.
      .where((eb) => eb.not(eb.exists(eb.selectFrom("liveTests").select("liveTests.id").whereRef("liveTests.mockTestId", "=", "mockTests.id"))))
      .execute();
    return rows.map((r) => ({ id: r.id, title: r.title, price: Number(r.discountPrice ?? r.price) || 0, accessMonths: r.accessMonths, mockTestId: r.id }));
  }
  if (kind === "bundle") {
    const rows = await executor
      .selectFrom("courseBundles")
      .select(["id", "title", "price", "accessMonths"])
      .where("id", "in", ids)
      .where("teacherId", "=", teacherId)
      .where("isPublished", "=", true)
      .execute();
    return rows.map((r) => ({ id: r.id, title: r.title, price: Number(r.price) || 0, accessMonths: r.accessMonths, mockTestId: null }));
  }
  const table = kind === "course" ? "courses" : "digitalProducts";
  const rows = await executor
    .selectFrom(table)
    .select(["id", "title", "price", "discountPrice", "accessMonths"])
    .where("id", "in", ids)
    .where("teacherId", "=", teacherId)
    .where("status", "=", "published")
    .execute();
  const priceOf = kind === "course" ? courseEffectivePrice : productEffectivePrice;
  return rows.map((r) => ({ id: r.id, title: r.title, price: priceOf(r.price, r.discountPrice), accessMonths: r.accessMonths, mockTestId: null }));
}

/** The asked items in order, each on the access plan asked for. Anything not sold by this store's teacher reads as gone. */
export async function loadStoreItems(
  executor: Executor,
  input: { store: StoreRef; userId: number; items: { kind: StoreItemKind; id: number; planId?: number | null }[] }
): Promise<StoreItem[]> {
  const { store, userId, items } = input;
  const found = new Map<string, StoreItem>();
  for (const kind of new Set(items.map((i) => i.kind))) {
    const asked = items.filter((i) => i.kind === kind);
    const ids = asked.map((i) => i.id);
    const planIds = new Map(asked.map((i) => [i.id, i.planId ?? null]));
    const rows = await findItems(executor, store.teacherId, userId, kind, ids);
    const access = kind === "live" ? null : ACCESS[kind];
    const states = access ? await loadAccessStates(executor, access.kind, userId, ids) : null;
    const plans = access ? await loadExtraPlans(executor, access.kind, asked.filter((i) => i.planId).map((i) => i.id)) : null;
    for (const row of rows) {
      const state = states?.get(row.id);
      const owned = access && state ? alreadyOwnedMessage(state, access.noun) : null;
      const problem = row.problem ?? owned ?? (row.price > 0 ? null : FREE);
      const item = { ...row, kind, teacherId: store.teacherId, problem };
      found.set(`${kind}:${row.id}`, onStorePlan(item, planIds.get(row.id) ?? null, plans?.get(row.id) ?? []));
    }
  }
  return items.map(
    (item) =>
      found.get(`${item.kind}:${item.id}`) ?? {
        ...item,
        planId: item.planId ?? null,
        teacherId: store.teacherId,
        title: "",
        price: 0,
        accessMonths: null,
        mockTestId: null,
        problem: GONE,
      }
  );
}

/**
 * Uses that count against a code's limits. This student's own unfinished checkouts on this store are
 * left out, because a new checkout cancels them.
 */
async function countUses(executor: Executor, promoCodeId: number, store: StoreRef, userId: number, onlyThisStudent: boolean): Promise<number> {
  let query = executor
    .selectFrom("promoCodeUsages")
    .leftJoin("orders", "orders.id", "promoCodeUsages.orderId")
    .select((eb) => eb.fn.countAll<string>().as("count"))
    .where("promoCodeUsages.promoCodeId", "=", promoCodeId)
    .where((eb) =>
      eb.or([
        eb("promoCodeUsages.orderId", "is", null),
        eb.and([
          eb("orders.status", "in", [...HELD_ORDER_STATUSES]),
          eb.or([
            eb("orders.status", "!=", "pending"),
            eb("orders.userId", "!=", userId),
            eb("orders.storeId", "is", null),
            eb("orders.storeId", "!=", store.id),
          ]),
        ]),
      ])
    );
  if (onlyThisStudent) query = query.where("promoCodeUsages.userId", "=", userId);
  const row = await query.executeTakeFirst();
  return Number(row?.count ?? 0);
}

/**
 * The store teacher's own code by its text, checked for dates and limits. Any other code, a Testkart one
 * included, gets the same answer as a mistyped one. With `trx` the code is locked until commit.
 */
async function loadStoreCode(
  executor: Executor,
  input: { code: string; store: StoreRef; userId: number; trx?: Transaction<DB> }
): Promise<StackPromo> {
  const find = () =>
    executor
      .selectFrom("promoCodes")
      .selectAll()
      .where("code", "=", input.code.trim().toUpperCase())
      .where("createdByTeacherId", "=", input.store.teacherId)
      .where((eb) => eb.not(eb.exists(eb.selectFrom("spinCoupons").select("spinCoupons.id").whereRef("spinCoupons.promoCodeId", "=", "promoCodes.id"))))
      .executeTakeFirst();
  let row = await find();
  if (row && input.trx) {
    await lockPromoCode(input.trx, row.id);
    row = await find();
  }
  if (!row) throw new StoreRefusal(STORE_CODE_INVALID, 409);
  const now = new Date();
  if (!row.isActive) throw new StoreRefusal("This code is no longer active.", 409);
  if (row.validFrom > now) throw new StoreRefusal("This code has not started yet.", 409);
  if (row.validUntil && row.validUntil < now) throw new StoreRefusal("This code has expired.", 409);
  if (row.usageLimit !== null && (await countUses(executor, row.id, input.store, input.userId, false)) >= row.usageLimit) {
    throw new StoreRefusal("This code has been used up.", 409);
  }
  if (row.perUserLimit !== null && (await countUses(executor, row.id, input.store, input.userId, true)) >= row.perUserLimit) {
    throw new StoreRefusal("You have already used this code.", 409);
  }
  return toStackPromo(row);
}

type PriceInput = { store: StoreRef; userId: number; items: StoreItem[]; code: string | null };

/** Prices a store checkout inside its transaction. Throws a StoreRefusal when the code cannot be used. */
export async function priceStoreCheckout(trx: Transaction<DB>, input: PriceInput): Promise<StackedCoupons> {
  const { store, userId, items } = input;
  const code = input.code ? await loadStoreCode(trx, { code: input.code, store, userId, trx }) : null;
  const autoCandidates = await loadCartAutoCandidates({ userId, lines: autoOfferLines(toStackLines(items)), trx });
  const priced = priceStoreLines({ teacherId: store.teacherId, lines: items, autoCandidates, code });
  if (priced.chosenError && !priced.chosenAlreadyAuto) throw new StoreRefusal(priced.chosenError, 409);
  return priced;
}

/** The same pricing for the checkout page. Nothing is written or locked; a code problem comes back as chosenError. */
export async function quoteStoreCheckout(input: PriceInput): Promise<StackedCoupons> {
  const { store, userId, items } = input;
  let code: StackPromo | null = null;
  let codeError: string | null = null;
  if (input.code) {
    try {
      code = await loadStoreCode(db, { code: input.code, store, userId });
    } catch (error) {
      if (!(error instanceof StoreRefusal)) throw error;
      codeError = error.message;
    }
  }
  const autoCandidates = await loadCartAutoCandidates({ userId, lines: autoOfferLines(toStackLines(items)) });
  const priced = priceStoreLines({ teacherId: store.teacherId, lines: items, autoCandidates, code });
  return codeError ? { ...priced, chosenError: codeError } : priced;
}

/** Codes the teacher shows publicly that cover at least one of these items and still have uses left. */
export async function loadStorePublicCodes(teacherId: number, items: StoreItem[]) {
  if (items.length === 0) return [];
  const now = new Date();
  const rows = await db
    .selectFrom("promoCodes")
    .selectAll()
    .select(promoCodeUsesSql().as("usesHeld"))
    .where("createdByTeacherId", "=", teacherId)
    .where("isPublic", "=", true)
    .where("isActive", "=", true)
    .where("validFrom", "<=", now)
    .where((eb) => eb.or([eb("validUntil", "is", null), eb("validUntil", ">", now)]))
    .orderBy("createdAt", "desc")
    .execute();
  return rows
    .filter((row) => row.usageLimit === null || Number(row.usesHeld) < row.usageLimit)
    .filter((row) => items.some((item) => promoCodeAppliesToItem(row, STORE_PROMO_ITEM[item.kind], item.id)))
    .slice(0, 5)
    .map((row) => {
      const { id, code, discountType, discountValue, minPurchaseAmount, maxDiscountAmount } = toStackPromo(row);
      return { id, code, discountType, discountValue, minPurchaseAmount, maxDiscountAmount };
    });
}