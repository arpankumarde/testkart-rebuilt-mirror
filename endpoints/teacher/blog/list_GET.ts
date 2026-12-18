import type { OutputType } from "./list_GET.schema";
import { db } from "../../../helpers/db";
import { storeErrorResponse, storeJson } from "../../../helpers/teacherStore";
import { loadStoreCategories } from "../../../helpers/teacherStoreCategories";
import { loadBlogSite, postCategoryIds, requireStoreWriter } from "../../../helpers/teacherStorePosts";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreWriter(request);
    const [site, posts, categories] = await Promise.all([
      loadBlogSite(teacherId),
      db
        .selectFrom("storePosts")
        .innerJoin("stores", "stores.id", "storePosts.storeId")
        .select([
          "storePosts.id",
          "storePosts.title",
          "storePosts.slug",
          "storePosts.coverUrl",
          "storePosts.published",
          "storePosts.publishedAt",
          "storePosts.updatedAt",
          postCategoryIds.as("categoryIds"),
        ])
        .where("stores.teacherId", "=", teacherId)
        .orderBy("storePosts.published", "asc")
        .orderBy((eb) => eb.fn.coalesce("storePosts.publishedAt", "storePosts.updatedAt"), "desc")
        .execute(),
      loadStoreCategories(teacherId),
    ]);
    return storeJson({ site, posts, categories } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}