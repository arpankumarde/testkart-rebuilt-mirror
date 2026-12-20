import { sql } from "kysely";
import type { OutputType } from "./list_GET.schema";
import { db } from "../../../helpers/db";
import { savedPostTypes } from "../../../helpers/storePosts";
import { publishDueStorePosts } from "../../../helpers/storePostTimer";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadBlogSite, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const store = await db.selectFrom("stores").select(["id", "settings"]).where("teacherId", "=", teacherId).executeTakeFirst();
    // The timer has normally done this already.
    if (store) await publishDueStorePosts(store.id);
    const [site, posts] = await Promise.all([
      loadBlogSite(teacherId),
      db
        .selectFrom("storePosts")
        .innerJoin("stores", "stores.id", "storePosts.storeId")
        .select([
          "storePosts.id",
          "storePosts.type",
          "storePosts.title",
          "storePosts.slug",
          "storePosts.coverUrl",
          "storePosts.coverAlt",
          "storePosts.published",
          "storePosts.publishedAt",
          "storePosts.publishAt",
          "storePosts.updatedAt",
          "storePosts.tags",
          sql<string>`coalesce(nullif(store_posts.excerpt, ''), left(trim(regexp_replace(left(store_posts.content, 2000), '(<[^>]*>|&nbsp;|\\s)+', ' ', 'g')), 200))`.as(
            "summary"
          ),
        ])
        .where("stores.teacherId", "=", teacherId)
        .orderBy("storePosts.published", "asc")
        .orderBy((eb) => eb.fn.coalesce("storePosts.publishedAt", "storePosts.updatedAt"), "desc")
        .execute(),
    ]);
    return storeJson({ site, posts, categories: [], ownTypes: savedPostTypes(store?.settings) } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}