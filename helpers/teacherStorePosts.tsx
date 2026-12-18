import { sql } from "kysely";
import { db } from "./db";
import { getServerUserSession } from "./getServerUserSession";
import { getObjectUrl } from "./r2Client";
import { deleteOwnedR2Files, isUploadIssuedTo } from "./r2FileOwnership";
import { freePostSlug, hasPostContent, MAX_POSTS, STORE_FILE_FOLDER } from "./storePosts";
import { loadStoreOverview, StoreRefusal } from "./teacherStore";
import type { BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import type { BlogPost } from "../endpoints/teacher/blog/post_GET.schema";
import type { InputType as PostInput } from "../endpoints/teacher/blog/save_POST.schema";

/** The ids of a post's categories, for queries on store_posts. */
export const postCategoryIds = sql<number[]>`coalesce(
  (select json_agg(l.category_id order by l.category_id) from store_post_category_links l where l.post_id = store_posts.id),
  '[]'::json)`;

/** The academy's teacher id for blog work. Team managers write posts too, unlike the rest of TeachApp. */
export async function requireStoreWriter(request: Request): Promise<number> {
  const { user, effectiveTeacherId } = await getServerUserSession(request);
  if (user.role !== "teacher") throw new StoreRefusal("Only teachers can manage a website.", 403);
  return effectiveTeacherId;
}

/** Where the posts show and whether they can be changed. */
export async function loadBlogSite(teacherId: number): Promise<BlogSite> {
  const { eligible, store } = await loadStoreOverview(teacherId);
  return {
    state: store?.state ?? "none",
    url: store?.state === "live" ? `https://${store.host}` : null,
    canChange: eligible && store !== null && store.state !== "suspended",
    eligible,
  };
}

export async function loadStorePost(teacherId: number, id: number): Promise<BlogPost> {
  const post = await db
    .selectFrom("storePosts")
    .innerJoin("stores", "stores.id", "storePosts.storeId")
    .select([
      "storePosts.id",
      "storePosts.title",
      "storePosts.slug",
      "storePosts.excerpt",
      "storePosts.content",
      "storePosts.coverUrl",
      "storePosts.coverKey",
      "storePosts.published",
      "storePosts.publishedAt",
      "storePosts.updatedAt",
      postCategoryIds.as("categoryIds"),
    ])
    .where("storePosts.id", "=", id)
    .where("stores.teacherId", "=", teacherId)
    .executeTakeFirst();
  if (!post) throw new StoreRefusal("This post was deleted.", 404);
  return post;
}

/** Creates or changes one post and returns its id. The store row is locked, so the limit and addresses hold. */
export async function saveStorePost(storeId: number, teacherId: number, input: PostInput): Promise<number> {
  if (input.published && !hasPostContent(input.content)) throw new StoreRefusal("Write the post before you publish it.", 400);

  const { id, replacedCover } = await db.transaction().execute(async (trx) => {
    await trx.selectFrom("stores").select("id").where("id", "=", storeId).forUpdate().execute();
    const others = await trx.selectFrom("storePosts").select(["id", "slug"]).where("storeId", "=", storeId).execute();
    const existing =
      input.id === null
        ? null
        : await trx.selectFrom("storePosts").selectAll().where("storeId", "=", storeId).where("id", "=", input.id).executeTakeFirst();

    if (existing === undefined) throw new StoreRefusal("This post was deleted.", 404);
    if (existing && existing.updatedAt.getTime() !== input.updatedAt?.getTime()) {
      throw new StoreRefusal("Someone changed this post after you opened it. Copy your text, then reload the page.", 409);
    }
    if (!existing && others.length >= MAX_POSTS) {
      throw new StoreRefusal(`You can keep up to ${MAX_POSTS} posts. Delete one to add another.`, 409);
    }

    const keepCover = existing !== null && existing.coverKey === input.coverKey;
    if (input.coverKey && !keepCover) {
      const isImage = input.coverKey.startsWith(`${STORE_FILE_FOLDER}/`) && !input.coverKey.endsWith(".pdf");
      const ours = isImage && (await isUploadIssuedTo(input.coverKey, teacherId, trx));
      if (!ours) throw new StoreRefusal("Upload the cover image again.", 400);
    }

    const now = new Date();
    const values = {
      title: input.title,
      excerpt: input.excerpt,
      content: input.content,
      coverKey: input.coverKey,
      coverUrl: input.coverKey ? await getObjectUrl(input.coverKey) : null,
      published: input.published,
      // The date and the address are fixed the first time a post goes live, so shared links keep working.
      publishedAt: existing?.publishedAt ?? (input.published ? now : null),
      slug: existing?.publishedAt
        ? existing.slug
        : freePostSlug(
            input.slug,
            input.title,
            others.filter((post) => post.id !== input.id).map((post) => post.slug)
          ),
      updatedAt: now,
    };

    const saveCategories = async (postId: number) => {
      // An editor opened before categories existed does not send them.
      if (!input.categoryIds) return;
      await trx.deleteFrom("storePostCategoryLinks").where("postId", "=", postId).execute();
      if (input.categoryIds.length === 0) return;
      // Only this store's own, and without any deleted since the editor was opened.
      const categories = await trx
        .selectFrom("storePostCategories")
        .select("id")
        .where("storeId", "=", storeId)
        .where("id", "in", input.categoryIds)
        .execute();
      if (categories.length === 0) return;
      await trx
        .insertInto("storePostCategoryLinks")
        .values(categories.map((category) => ({ postId, categoryId: category.id })))
        .execute();
    };

    if (existing) {
      await trx.updateTable("storePosts").set(values).where("id", "=", existing.id).execute();
      await saveCategories(existing.id);
      return { id: existing.id, replacedCover: keepCover ? null : existing.coverKey };
    }
    const created = await trx.insertInto("storePosts").values({ storeId, ...values }).returning("id").executeTakeFirstOrThrow();
    await saveCategories(created.id);
    return { id: created.id, replacedCover: null };
  });

  await deleteOwnedR2Files(teacherId, [replacedCover]);
  return id;
}

export async function removeStorePost(storeId: number, teacherId: number, id: number): Promise<void> {
  const removed = await db
    .deleteFrom("storePosts")
    .where("storeId", "=", storeId)
    .where("id", "=", id)
    .returning("coverKey")
    .executeTakeFirst();
  await deleteOwnedR2Files(teacherId, [removed?.coverKey]);
}