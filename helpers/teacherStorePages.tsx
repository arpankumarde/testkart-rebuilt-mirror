import { sql } from "kysely";
import { db } from "./db";
import {
  EMPTY_STORE_CONTACT,
  FIXED_PAGE_TITLES,
  FIXED_STORE_PAGES,
  hasPageText,
  isFixedStorePage,
  listInWords,
  MAX_OWN_PAGES,
  missingForPublishing,
  ownPageKind,
  placeholdersLeft,
  type StoreContact,
} from "./storePages";
import { savedStoreTheme, type StoreTheme } from "./storeTheme";
import { savedStoreTracking, type StoreTracking } from "./storeTracking";
import { loadStoreOverview, StoreRefusal } from "./teacherStore";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";

type SavedContact = { contact: StoreContact; saved: boolean };

/** The contact details in stores.settings, or none when the teacher has not saved any. */
export function savedStoreContact(settings: unknown): SavedContact {
  const raw = (settings as { contact?: unknown } | null)?.contact;
  if (!raw || typeof raw !== "object") return { contact: EMPTY_STORE_CONTACT, saved: false };
  const contact = { ...EMPTY_STORE_CONTACT };
  for (const key of Object.keys(contact) as (keyof StoreContact)[]) {
    const value = (raw as Record<string, unknown>)[key];
    if (typeof value === "string") contact[key] = value;
  }
  return { contact, saved: true };
}

/** Theme, contact details, tracking and legal pages for the TeachApp pages. Until details are saved, the profile's are suggested. */
export async function loadStoreInfo(teacherId: number): Promise<StoreInfo> {
  const [overview, store, teacher] = await Promise.all([
    loadStoreOverview(teacherId),
    db.selectFrom("stores").select(["id", "settings", "branding"]).where("teacherId", "=", teacherId).executeTakeFirst(),
    db
      .selectFrom("teachers")
      .select(["displayName", "academyName", "publicEmail", "publicPhone", "whatsappNumber"])
      .where("id", "=", teacherId)
      .executeTakeFirstOrThrow(),
  ]);
  if (!store || !overview.store) throw new StoreRefusal("Create your website first.", 404);

  const rows = await db.selectFrom("storePolicies").selectAll().where("storeId", "=", store.id).orderBy("createdAt").execute();
  const byKind = new Map(rows.map((row) => [row.kind, row]));
  const { contact, saved } = savedStoreContact(store.settings);
  const storeName = teacher.academyName || teacher.displayName;

  return {
    storeName,
    url: overview.store.state === "live" ? `https://${overview.store.host}` : null,
    canChange: overview.eligible && overview.store.state !== "suspended",
    theme: savedStoreTheme(store.branding),
    contactSaved: saved,
    contact: saved
      ? contact
      : {
          ...contact,
          supportEmail: teacher.publicEmail ?? "",
          supportPhone: teacher.publicPhone ?? "",
          supportWhatsapp: teacher.whatsappNumber ?? "",
          businessName: teacher.academyName ?? "",
        },
    tracking: savedStoreTracking(store.settings),
    pages: [
      ...FIXED_STORE_PAGES.map((kind) => {
        const row = byKind.get(kind);
        return {
          kind,
          title: FIXED_PAGE_TITLES[kind],
          content: row?.content ?? null,
          published: row?.published ?? false,
          updatedAt: row?.updatedAt ?? null,
        };
      }),
      ...rows
        .filter((row) => !isFixedStorePage(row.kind))
        .map((row) => ({
          kind: row.kind,
          title: row.title ?? row.kind,
          content: row.content,
          published: row.published,
          updatedAt: row.updatedAt,
        })),
    ],
  };
}

export async function saveStoreContact(storeId: number, contact: StoreContact): Promise<void> {
  await db.transaction().execute(async (trx) => {
    await trx.selectFrom("stores").select("id").where("id", "=", storeId).forUpdate().execute();
    const missing = missingForPublishing(contact);
    if (missing.length > 0) {
      const published = await trx
        .selectFrom("storePolicies")
        .select("kind")
        .where("storeId", "=", storeId)
        .where("published", "=", true)
        .limit(1)
        .executeTakeFirst();
      if (published) {
        throw new StoreRefusal(`Your published legal pages need ${listInWords(missing)}. Unpublish them first to remove this.`, 409);
      }
    }
    await trx
      .updateTable("stores")
      .set({
        settings: sql`settings || jsonb_build_object('contact', ${JSON.stringify(contact)}::text::jsonb)`,
        updatedAt: new Date(),
      })
      .where("id", "=", storeId)
      .execute();
  });
}

export async function saveStoreTracking(storeId: number, tracking: StoreTracking): Promise<void> {
  const connected = Object.fromEntries(Object.entries(tracking).filter(([, id]) => id));
  await db
    .updateTable("stores")
    .set({
      settings: sql`settings || jsonb_build_object('tracking', ${JSON.stringify(connected)}::text::jsonb)`,
      updatedAt: new Date(),
    })
    .where("id", "=", storeId)
    .execute();
}

type PageInput = { kind: string | null; title: string; content: string; published: boolean };

/** Changes only the theme, so anything else kept in stores.branding stays. */
export async function saveStoreTheme(storeId: number, theme: StoreTheme): Promise<void> {
  await db
    .updateTable("stores")
    .set({
      branding: sql`branding || jsonb_build_object('theme', ${theme}::text)`,
      updatedAt: new Date(),
    })
    .where("id", "=", storeId)
    .execute();
}

/** Creates or changes one page and returns its kind. The store row is locked, so limits and addresses hold. */
export async function saveStorePage(storeId: number, input: PageInput): Promise<string> {
  return db.transaction().execute(async (trx) => {
    const store = await trx.selectFrom("stores").select("settings").where("id", "=", storeId).forUpdate().executeTakeFirstOrThrow();
    const pages = await trx.selectFrom("storePolicies").selectAll().where("storeId", "=", storeId).execute();

    if (input.published) {
      const missing = missingForPublishing(savedStoreContact(store.settings).contact);
      if (missing.length > 0) {
        throw new StoreRefusal(`Add ${listInWords(missing)} under Contact details before you publish.`, 409);
      }
      if (!hasPageText(input.content)) throw new StoreRefusal("Write the page before you publish it.", 400);
      const left = placeholdersLeft(input.content);
      if (left.length > 0) throw new StoreRefusal(`Replace ${listInWords(left)} before you publish.`, 400);
    }

    const fixed = input.kind !== null && isFixedStorePage(input.kind);
    const existing = pages.find((page) => page.kind === input.kind);
    if (!fixed) {
      if (!input.title) throw new StoreRefusal("Give the page a title.", 400);
      if (input.kind !== null && !existing) throw new StoreRefusal("This page was deleted.", 404);
    }

    const title = fixed ? null : input.title;
    if (existing) {
      const changed = existing.content !== input.content || existing.title !== title || (input.published && !existing.published);
      await trx
        .updateTable("storePolicies")
        .set({ title, content: input.content, published: input.published, ...(changed ? { updatedAt: new Date() } : {}) })
        .where("storeId", "=", storeId)
        .where("kind", "=", existing.kind)
        .execute();
      return existing.kind;
    }

    const own = pages.filter((page) => !isFixedStorePage(page.kind));
    if (!fixed && own.length >= MAX_OWN_PAGES) {
      throw new StoreRefusal(`You can add up to ${MAX_OWN_PAGES} pages of your own. Delete one to add another.`, 409);
    }
    const kind = input.kind ?? ownPageKind(input.title, pages.map((page) => page.kind));
    await trx.insertInto("storePolicies").values({ storeId, kind, title, content: input.content, published: input.published }).execute();
    return kind;
  });
}
