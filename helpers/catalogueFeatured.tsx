import { sql, type Kysely, type RawBuilder, type Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { fetchCoursesListServer } from "./fetchCoursesListServer";
import { fetchTestsListServer } from "./fetchTestsListServer";
import { fetchShopProductsListServer } from "./fetchShopProductsListServer";
import { MAX_CATALOGUE_FEATURED, type CatalogueFeaturedSection } from "./catalogueFeaturedShared";
import type { OutputType as PublicFeaturedOutput } from "../endpoints/catalogue/featured_GET.schema";
import type { CatalogueFeaturedCandidate } from "../endpoints/admin/featured-listings/picks_GET.schema";

type Executor = Kysely<DB> | Transaction<DB>;

/** The section's picked ids in display order, whether or not each item is still on sale. */
export async function loadCatalogueFeaturedIds(
  section: CatalogueFeaturedSection,
  executor: Executor = db
): Promise<number[]> {
  const rows = await executor
    .selectFrom("catalogueFeaturedItems")
    .select("itemId")
    .where("section", "=", section)
    .orderBy("position", "asc")
    .execute();
  return rows.map((row) => row.itemId);
}

export async function replaceCatalogueFeaturedIds(
  trx: Transaction<DB>,
  section: CatalogueFeaturedSection,
  itemIds: number[],
  adminId: number
): Promise<void> {
  await trx.deleteFrom("catalogueFeaturedItems").where("section", "=", section).execute();
  if (itemIds.length === 0) return;
  await trx
    .insertInto("catalogueFeaturedItems")
    .values(itemIds.map((itemId, position) => ({ section, itemId, position, updatedBy: adminId })))
    .execute();
}

function inPickOrder<T extends { id: number }>(rows: T[], ids: number[]): T[] {
  const rank = new Map(ids.map((id, index) => [id, index]));
  return rows
    .filter((row) => rank.has(row.id))
    .sort((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
}

/**
 * The Featured row for a hub, in the list endpoint's own card shape. Goes through the hub's list
 * helper, so an item that is unpublished, unlisted or deleted after it was picked simply drops out.
 */
export async function fetchCatalogueFeaturedServer<S extends CatalogueFeaturedSection>(
  section: S
): Promise<PublicFeaturedOutput<S>> {
  const ids = await loadCatalogueFeaturedIds(section);
  if (ids.length === 0) return { section, items: [] } as PublicFeaturedOutput<S>;

  const limit = MAX_CATALOGUE_FEATURED;
  let items: unknown;
  if (section === "courses") {
    const result = await fetchCoursesListServer({ limit: String(limit), sortBy: "newest" }, { ids });
    items = inPickOrder(result.courses, ids);
  } else if (section === "tests") {
    const result = await fetchTestsListServer({ limit: String(limit), sortBy: "newest" }, { ids });
    items = inPickOrder(result.tests, ids);
  } else {
    const result = await fetchShopProductsListServer({ limit, sort: "newest" }, { ids });
    items = inPickOrder(result.products, ids);
  }
  return { section, items } as PublicFeaturedOutput<S>;
}

/* Each source is aliased x, so the filters below work on all three. */
const LIVE: Record<CatalogueFeaturedSection, RawBuilder<boolean>> = {
  courses: sql<boolean>`(x.status = 'published' AND x.visibility = 'public')`,
  tests: sql<boolean>`(x.is_published = true AND x.visibility = 'public' AND x.deleted_at IS NULL
    AND NOT EXISTS (SELECT 1 FROM live_tests lt WHERE lt.mock_test_id = x.id))`,
  notes: sql<boolean>`(x.status = 'published' AND x.is_published = true AND x.visibility = 'public')`,
};

/* mock_tests has no published_at, so its newest-first order goes by created_at. */
const SOURCE: Record<
  CatalogueFeaturedSection,
  { from: RawBuilder<unknown>; thumbnail: RawBuilder<unknown>; newest: RawBuilder<unknown>; slug: string }
> = {
  courses: {
    from: sql`courses x`,
    thumbnail: sql`COALESCE(x.thumbnail_image_url, x.thumbnail_url)`,
    newest: sql`x.published_at DESC NULLS LAST, x.id DESC`,
    slug: "/course/",
  },
  tests: {
    from: sql`mock_tests x`,
    thumbnail: sql`x.thumbnail_url`,
    newest: sql`x.created_at DESC, x.id DESC`,
    slug: "/mock-test/",
  },
  notes: {
    from: sql`digital_products x`,
    thumbnail: sql`x.thumbnail_url`,
    newest: sql`x.published_at DESC NULLS LAST, x.id DESC`,
    slug: "/study-notes/",
  },
};

type CandidateRow = {
  id: number;
  title: string;
  slug: string | null;
  teacherName: string | null;
  thumbnailUrl: string | null;
  isLive: boolean;
};

/**
 * Items for the admin picker. With ids: those items in pick order, live or not, so the admin sees
 * a pick that went off sale. Otherwise: items on sale, matching search on title or teacher name.
 */
export async function loadCatalogueCandidates(
  section: CatalogueFeaturedSection,
  filter: { ids: number[] } | { search?: string; limit: number },
  executor: Executor = db
): Promise<CatalogueFeaturedCandidate[]> {
  const source = SOURCE[section];
  const live = LIVE[section];

  let where: RawBuilder<unknown>;
  let order: RawBuilder<unknown> = sql`x.id DESC`;
  let limit: number;
  if ("ids" in filter) {
    if (filter.ids.length === 0) return [];
    where = sql`x.id = ANY(${filter.ids}::int[])`;
    limit = filter.ids.length;
  } else {
    const term = filter.search?.trim();
    where = term
      ? sql`${live} AND (x.title ILIKE ${`%${term}%`} OR t.display_name ILIKE ${`%${term}%`})`
      : live;
    order = source.newest;
    limit = filter.limit;
  }

  const { rows } = await sql<CandidateRow>`
    SELECT x.id, x.title, x.slug, t.display_name AS "teacherName",
      ${source.thumbnail} AS "thumbnailUrl", ${live} AS "isLive"
    FROM ${source.from}
    JOIN teachers t ON t.id = x.teacher_id
    WHERE ${where}
    ORDER BY ${order}
    LIMIT ${limit}
  `.execute(executor);

  const mapped = rows.map((row) => ({
    id: Number(row.id),
    title: row.title,
    teacherName: row.teacherName ?? "",
    thumbnailUrl: row.thumbnailUrl ?? null,
    publicPath: row.slug ? `${source.slug}${row.slug}` : null,
    isLive: !!row.isLive,
  }));
  return "ids" in filter ? inPickOrder(mapped, filter.ids) : mapped;
}