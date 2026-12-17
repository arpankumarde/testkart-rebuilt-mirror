import { db } from "./db";
import type { StoreEmailBrand } from "./storeEmailBrand";
import { STORE_MAIL_DOMAIN, storeHost } from "./storeRules";
import { verifiedTeachAppCall } from "./teachAppSignature";
import { savedStoreContact } from "./teacherStorePages";
import { hasStorePlan } from "./teacherStore";

const TESTKART_SUPPORT = "support@testkart.in";

/**
 * Who a student email about this store comes from, or null when the store is closed: its links
 * would lead nowhere, so the email goes out as Testkart's. Never throws, for the same reason.
 */
export async function loadStoreEmailBrand(
  storeId: number | null | undefined,
  options: { knownOpen?: boolean } = {}
): Promise<StoreEmailBrand | null> {
  if (!storeId) return null;
  try {
    const row = await db
      .selectFrom("stores")
      .innerJoin("teachers", "teachers.id", "stores.teacherId")
      .leftJoin("storeDomains", (join) =>
        join
          .onRef("storeDomains.storeId", "=", "stores.id")
          .on("storeDomains.status", "=", "connected")
          .on("storeDomains.downAt", "is", null)
      )
      .select([
        "stores.handle",
        "stores.status",
        "stores.subdomainEnabled",
        "stores.settings",
        "stores.teacherId",
        "teachers.displayName",
        "teachers.academyName",
        "teachers.publicEmail",
        "storeDomains.domain",
      ])
      .where("stores.id", "=", storeId)
      .executeTakeFirst();
    if (!row) return null;
    if (!options.knownOpen) {
      const open = row.status === "active" && (row.domain !== null || row.subdomainEnabled);
      if (!open || !(await hasStorePlan(row.teacherId))) return null;
    }

    // The address on the store's Contact page. The teacher's sign-in email is never used.
    const { contact, saved } = savedStoreContact(row.settings);
    const support = (saved ? contact.supportEmail : row.publicEmail)?.trim();
    return {
      name: row.academyName || row.displayName,
      host: row.domain ? `www.${row.domain}` : storeHost(row.handle),
      supportEmail: support || TESTKART_SUPPORT,
      fromAddress: `${row.handle}@${STORE_MAIL_DOMAIN}`,
    };
  } catch (error) {
    console.error(`Could not load the email details of store ${storeId}:`, error);
    return null;
  }
}

/** The store a signed call came from; run verifyTeachAppCall first. A store that is calling is open. */
export const storeEmailBrandFor = (request: Request): Promise<StoreEmailBrand | null> =>
  loadStoreEmailBrand(verifiedTeachAppCall(request)?.storeId, { knownOpen: true });

/** Brands for a list of students who may each have come from a different store, loaded once per store. */
export async function loadStoreEmailBrands(storeIds: (number | null)[]): Promise<Map<number | null, StoreEmailBrand | null>> {
  const unique = [...new Set(storeIds)].filter((id): id is number => id !== null);
  return new Map(await Promise.all(unique.map(async (id) => [id, await loadStoreEmailBrand(id)] as const)));
}
