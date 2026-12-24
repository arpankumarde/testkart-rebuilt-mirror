import type { Kysely, Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { getLiveLessonMarketplaceFee } from "./fixedPriceEducationMarketplaceFee";
import { getOwnWebsiteFee } from "./ownWebsiteFee";
import { openStore, type StoreRef } from "./storeCheckoutServer";
import { verifyTeachAppCall } from "./teachAppSignature";
import { StoreRefusal } from "./teacherStore";

/*
 * Live classes (1:1 trials and packages, live courses) sold on a teacher's TeachApp store. Such an
 * order carries the store's id, is paid through PayU (helpers/liveGateway) and takes the teacher's
 * own website rate where they have one. A package keeps the store it was bought on for every renewal.
 */

type Executor = Kysely<DB> | Transaction<DB>;

/** The store a live class checkout comes from, null on Testkart's own site and app. Call it before reading the body. */
export async function liveSaleStore(request: Request): Promise<StoreRef | null> {
  const call = await verifyTeachAppCall(request);
  return call?.storeId ? openStore(call.storeId) : null;
}

/** A store only sells its own teacher's classes. */
export function assertSoldOnStore(store: StoreRef | null, teacherId: number): void {
  if (store && store.teacherId !== teacherId) throw new StoreRefusal("These classes are not sold on this website.", 403);
}

export async function liveSaleFee(teacherId: number, storeId: number | null, query: Executor = db): Promise<number> {
  const websiteFee = storeId === null ? null : await getOwnWebsiteFee(teacherId, query);
  return websiteFee ?? getLiveLessonMarketplaceFee(teacherId, query);
}

/** The store a package was bought on: the one on its first payment. */
export async function livePackageStoreId(packageId: string, query: Executor = db): Promise<number | null> {
  const row = await query
    .selectFrom("livePackageCycles")
    .innerJoin("orders", "orders.id", "livePackageCycles.orderId")
    .select("orders.storeId")
    .where("livePackageCycles.packageId", "=", packageId)
    .where("livePackageCycles.cycleNumber", "=", 1)
    .executeTakeFirst();
  return row?.storeId ?? null;
}

/** The store a 1:1 class was bought on, through the order that paid for it. */
export async function liveBookingStoreId(bookingId: string, query: Executor = db): Promise<number | null> {
  const row = await query
    .selectFrom("mentorshipBookings")
    .innerJoin("orders", "orders.id", "mentorshipBookings.orderId")
    .select("orders.storeId")
    .where("mentorshipBookings.id", "=", bookingId)
    .executeTakeFirst();
  return row?.storeId ?? null;
}