import { sql } from "kysely";
import { db } from "./db";
import { moveTypeLinks, savedAppearance, type AppearanceInput, type StoreContents } from "./storeAppearance";
import { FIXED_PAGE_TITLES, isFixedStorePage } from "./storePages";
import {
  allPostTypes,
  isReservedTypeSlug,
  MAX_OWN_POST_TYPES,
  MAX_POST_TYPE_NAME,
  MAX_POST_TYPE_SLUG,
  savedPostTypes,
  toPostSlug,
  type StorePostType,
} from "./storePosts";
import { refreshStoreAddresses } from "./teachAppRequest";
import { StoreRefusal } from "./teacherStore";
import { freeTypeAddress, moveTypePosts } from "./teacherStorePosts";
import type { StoreAppearanceInfo } from "../endpoints/teacher/store/appearance_GET.schema";

/** Shows a change to the store's own settings at once: TeachApp keeps them by address. */
export async function refreshStoreSettings(store: { id: number; handle: string }): Promise<void> {
  const domain = await db.selectFrom("storeDomains").select("domain").where("storeId", "=", store.id).executeTakeFirst();
  await refreshStoreAddresses({ handles: [store.handle], domains: domain ? [domain.domain] : [] });
}

/**
 * What the website has to show. The product rules mirror loadProfile in TeachApp's lib/catalog-queries.ts,
 * so the editor marks a link as empty exactly when the website leaves it out. Live tests are part of the
 * website's test series page.
 */
async function loadStoreContents(teacherId: number, storeId: number, ownTypes: StorePostType[]): Promise<StoreContents> {
  const [products, types, pages] = await Promise.all([
    sql<{ kind: string; free: boolean }>`
      select 'courses' as kind, bool_or(price = 0) as free from courses
        where teacher_id = ${teacherId} and status = 'published' and visibility = 'public' having count(*) > 0
      union all
      select 'study-notes', bool_or(price = 0) from digital_products
        where teacher_id = ${teacherId} and status = 'published' and visibility = 'public' having count(*) > 0
      union all
      select 'test-series', bool_or(case when l.id is null then m.price = 0 or m.discount_price = 0 else l.price = 0 end)
        from mock_tests m left join live_tests l on l.mock_test_id = m.id and l.is_active
        where m.teacher_id = ${teacherId} and m.deleted_at is null
          and case when l.id is null then m.is_published and m.visibility = 'public'
            else l.visibility = 'public' and l.end_time > now() end
        having count(*) > 0
      union all
      select 'bundles', bool_or(price = 0) from course_bundles
        where teacher_id = ${teacherId} and is_published and visibility = 'public' having count(*) > 0
      union all
      select 'live-courses', false from live_courses c
        where c.teacher_id = ${teacherId} and c.status = 'published'
          and (c.registration_deadline is null or c.registration_deadline > now())
          and exists (select 1 from group_lessons g
            where g.live_course_id = c.id and g.status = 'scheduled' and g.start_time > now())
        having count(*) > 0
      union all
      select 'one-on-one', false from teachers
        where id = ${teacherId} and live_teaching_status = 'approved' and mentorship_enabled having count(*) > 0
      union all
      select 'events', false from store_events where store_id = ${storeId} and published having count(*) > 0`.execute(db),
    db
      .selectFrom("storePosts")
      .select(["type", sql<boolean>`bool_or(published)`.as("hasPosts")])
      .where("storeId", "=", storeId)
      .groupBy("type")
      .execute(),
    db
      .selectFrom("storePolicies")
      .select(["kind", "title"])
      .where("storeId", "=", storeId)
      .where("published", "=", true)
      .orderBy("createdAt")
      .execute(),
  ]);
  const has = (kind: string) => products.rows.some((row) => row.kind === kind);
  return {
    sections: {
      courses: has("courses"),
      "test-series": has("test-series"),
      "study-notes": has("study-notes"),
      bundles: has("bundles"),
      "live-courses": has("live-courses"),
      "one-on-one": has("one-on-one"),
      free: products.rows.some((row) => row.free),
      events: has("events"),
    },
    types: allPostTypes(
      ownTypes,
      types.map((row) => row.type)
    ).map((type) => ({ ...type, hasPosts: types.some((row) => row.type === type.slug && row.hasPosts) })),
    pages: pages.map(({ kind, title }) =>
      isFixedStorePage(kind)
        ? { kind, title: FIXED_PAGE_TITLES[kind], href: `/${kind}` }
        : { kind, title: title ?? kind, href: `/legal/${kind}` }
    ),
  };
}

export async function loadStoreAppearance(teacherId: number): Promise<StoreAppearanceInfo> {
  const store = await db.selectFrom("stores").select(["id", "branding", "settings"]).where("teacherId", "=", teacherId).executeTakeFirst();
  if (!store) throw new StoreRefusal("Create your website first.", 404);
  return {
    ...savedAppearance(store.branding),
    contents: await loadStoreContents(teacherId, store.id, savedPostTypes(store.settings)),
  };
}

/** Changes only the parts given, so the theme and anything else kept in stores.branding stays. */
export async function saveStoreAppearance(storeId: number, input: AppearanceInput): Promise<void> {
  const parts = Object.fromEntries(Object.entries(input).filter(([, part]) => part !== undefined));
  if (Object.keys(parts).length === 0) return;
  await db
    .updateTable("stores")
    .set({ branding: sql`branding || ${JSON.stringify(parts)}::text::jsonb`, updatedAt: new Date() })
    .where("id", "=", storeId)
    .execute();
}

/** Adds a type, or changes one's name and slug. A new slug takes its posts, menu links and old addresses along. */
export async function saveOwnPostType(
  storeId: number,
  input: { slug: string | null; name: string; address?: string }
): Promise<StorePostType> {
  const name = input.name.trim().slice(0, MAX_POST_TYPE_NAME);
  return db.transaction().execute(async (trx) => {
    const store = await trx.selectFrom("stores").select(["settings", "branding"]).where("id", "=", storeId).forUpdate().executeTakeFirstOrThrow();
    const own = savedPostTypes(store.settings);
    const used = await trx.selectFrom("storePosts").select("type").distinct().where("storeId", "=", storeId).execute();
    const known = allPostTypes(
      own,
      used.map((row) => row.type)
    );
    if (known.some((type) => type.slug !== input.slug && type.name.toLowerCase() === name.toLowerCase())) {
      throw new StoreRefusal("You already have a content type with this name.", 409);
    }
    if (input.slug !== null && !known.some((type) => type.slug === input.slug)) {
      throw new StoreRefusal("This content type was deleted.", 404);
    }
    if (input.slug === null && own.length >= MAX_OWN_POST_TYPES) {
      throw new StoreRefusal(`You can add up to ${MAX_OWN_POST_TYPES} content types. Delete one to add another.`, 409);
    }

    const slug = input.slug !== null && input.address === undefined ? input.slug : toPostSlug(input.address || name, MAX_POST_TYPE_SLUG);
    if (slug !== input.slug) {
      if (!slug) throw new StoreRefusal("Give the content type a slug in English letters and numbers.", 400);
      if (isReservedTypeSlug(slug)) throw new StoreRefusal(`Your website already uses /${slug}. Choose another slug.`, 409);
      if (known.some((type) => type.slug === slug)) throw new StoreRefusal(`You already have a content type at /${slug}.`, 409);
      if (input.slug === null) await freeTypeAddress(trx, storeId, slug);
      else await moveTypePosts(trx, storeId, input.slug, slug);
    }
    const type = { slug, name, label: name };
    // Changing an older type saves it among the teacher's own.
    const next = own.some((one) => one.slug === input.slug)
      ? own.map((one) => (one.slug === input.slug ? type : one))
      : input.slug === null
        ? [...own, type]
        : [type, ...own];
    const links = input.slug !== null && slug !== input.slug ? moveTypeLinks(store.branding, input.slug, slug) : {};
    await trx
      .updateTable("stores")
      .set({
        settings: sql`settings || jsonb_build_object('postTypes', ${JSON.stringify(next.map(({ slug, name }) => ({ slug, name })))}::text::jsonb)`,
        branding: sql`branding || ${JSON.stringify(links)}::text::jsonb`,
        updatedAt: new Date(),
      })
      .where("id", "=", storeId)
      .execute();
    return type;
  });
}

/** Only a type without posts can go, so no post is ever left without one. */
export async function removeOwnPostType(storeId: number, slug: string): Promise<void> {
  await db.transaction().execute(async (trx) => {
    const store = await trx.selectFrom("stores").select("settings").where("id", "=", storeId).forUpdate().executeTakeFirstOrThrow();
    const used = await trx.selectFrom("storePosts").select("id").where("storeId", "=", storeId).where("type", "=", slug).limit(1).executeTakeFirst();
    if (used) throw new StoreRefusal("Posts still use this content type. Move them to another type first.", 409);
    const next = savedPostTypes(store.settings).filter((type) => type.slug !== slug);
    await trx
      .updateTable("stores")
      .set({
        settings: sql`settings || jsonb_build_object('postTypes', ${JSON.stringify(next.map(({ slug, name }) => ({ slug, name })))}::text::jsonb)`,
        updatedAt: new Date(),
      })
      .where("id", "=", storeId)
      .execute();
  });
}
