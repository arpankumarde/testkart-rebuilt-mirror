import { sql, type Transaction } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { getServerUserSession } from "./getServerUserSession";
import { getObjectUrl } from "./r2Client";
import { deleteOwnedR2Files, isUploadIssuedTo } from "./r2FileOwnership";
import {
  allPostTypes,
  DEFAULT_POST_TYPE,
  freePostSlug,
  hasPostContent,
  MAX_POSTS,
  savedPostTypes,
  STORE_FILE_FOLDER,
  storePostPath,
  toPostSlug,
} from "./storePosts";
import { loadStoreOverview, StoreRefusal } from "./teacherStore";
import type { BlogSite } from "../endpoints/teacher/blog/list_GET.schema";
import type { BlogPost } from "../endpoints/teacher/blog/post_GET.schema";
import type { InputType as PostInput } from "../endpoints/teacher/blog/save_POST.schema";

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
      "storePosts.type",
      "storePosts.title",
      "storePosts.slug",
      "storePosts.excerpt",
      "storePosts.content",
      "storePosts.coverUrl",
      "storePosts.coverAlt",
      "storePosts.coverKey",
      "storePosts.published",
      "storePosts.publishedAt",
      "storePosts.publishAt",
      "storePosts.updatedAt",
      "storePosts.tags",
      "storePosts.seoTitle",
      "storePosts.seoDescription",
    ])
    .where("storePosts.id", "=", id)
    .where("stores.teacherId", "=", teacherId)
    .executeTakeFirst();
  if (!post) throw new StoreRefusal("This post was deleted.", 404);
  return post;
}

const REDIRECT_YEARS = 10;

function redirectExpiry(): Date {
  const expiresAt = new Date();
  expiresAt.setFullYear(expiresAt.getFullYear() + REDIRECT_YEARS);
  return expiresAt;
}

/** Links to the post's earlier address, and to any address that already led there, go to the new one. */
async function keepOldAddress(trx: Transaction<DB>, storeId: number, from: string, to: string) {
  await trx.updateTable("storeRedirects").set({ toPath: to }).where("storeId", "=", storeId).where("toPath", "=", from).execute();
  const expiresAt = redirectExpiry();
  await trx
    .insertInto("storeRedirects")
    .values({ storeId, fromPath: from, toPath: to, expiresAt })
    .onConflict((conflict) => conflict.columns(["storeId", "fromPath"]).doUpdateSet({ toPath: to, expiresAt }))
    .execute();
}

/** The website follows redirects first, so an old one from a type's address would hide its page. */
export async function freeTypeAddress(trx: Transaction<DB>, storeId: number, slug: string) {
  await trx.deleteFrom("storeRedirects").where("storeId", "=", storeId).where("fromPath", "=", `/${slug}`).execute();
}

/** Moves a type's posts to its new slug. Links to its page and to every post that has been live lead to the new addresses. */
export async function moveTypePosts(trx: Transaction<DB>, storeId: number, from: string, to: string) {
  const posts = await trx
    .updateTable("storePosts")
    .set({ type: to })
    .where("storeId", "=", storeId)
    .where("type", "=", from)
    .returning(["slug", "publishedAt"])
    .execute();
  const moves = [
    { from: `/${from}`, to: `/${to}`, live: true },
    ...posts.map((post) => ({ from: storePostPath(post.slug, from), to: storePostPath(post.slug, to), live: post.publishedAt !== null })),
  ];
  await trx
    .deleteFrom("storeRedirects")
    .where("storeId", "=", storeId)
    .where(
      "fromPath",
      "in",
      moves.map((move) => move.to)
    )
    .execute();
  const list = sql.join(moves.map((move) => sql`(${move.from}::text, ${move.to}::text)`));
  await sql`update store_redirects r set to_path = m.new_path from (values ${list}) as m(old_path, new_path)
    where r.store_id = ${storeId} and r.to_path = m.old_path`.execute(trx);
  const expiresAt = redirectExpiry();
  await trx
    .insertInto("storeRedirects")
    .values(moves.filter((move) => move.live).map((move) => ({ storeId, fromPath: move.from, toPath: move.to, expiresAt })))
    .onConflict((conflict) =>
      conflict.columns(["storeId", "fromPath"]).doUpdateSet((eb) => ({ toPath: eb.ref("excluded.toPath"), expiresAt }))
    )
    .execute();
}

/** Creates or changes one post. The store row is locked, so the limit and addresses hold. */
export async function saveStorePost(
  storeId: number,
  teacherId: number,
  input: PostInput
): Promise<{ id: number; scheduleChanged: boolean }> {
  if (input.publishAt && !input.published && input.publishAt.getTime() <= Date.now()) {
    throw new StoreRefusal("Choose a time in the future to schedule this post.", 400);
  }

  const { id, replacedCover, scheduleChanged } = await db.transaction().execute(async (trx) => {
    const store = await trx.selectFrom("stores").select("settings").where("id", "=", storeId).forUpdate().executeTakeFirstOrThrow();
    const others = await trx.selectFrom("storePosts").select(["id", "slug", "type"]).where("storeId", "=", storeId).execute();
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

    const publishAt = input.published ? null : input.publishAt === undefined ? (existing?.publishAt ?? null) : input.publishAt;
    if ((input.published || publishAt) && !hasPostContent(input.content)) {
      throw new StoreRefusal(input.published ? "Write the post before you publish it." : "Write the post before you schedule it.", 400);
    }
    const type = input.type ?? existing?.type;
    if (!type) throw new StoreRefusal("Choose a content type for this post.", 400);
    const types = allPostTypes(
      savedPostTypes(store.settings),
      others.map((post) => post.type)
    );
    if (type !== existing?.type && !types.some((known) => known.slug === type)) {
      if (existing || type !== DEFAULT_POST_TYPE) throw new StoreRefusal("This content type was deleted. Choose another.", 400);
      await freeTypeAddress(trx, storeId, type);
    }

    const keepCover = existing !== null && existing.coverKey === input.coverKey;
    if (input.coverKey && !keepCover) {
      const isImage = input.coverKey.startsWith(`${STORE_FILE_FOLDER}/`) && !input.coverKey.endsWith(".pdf");
      const ours = isImage && (await isUploadIssuedTo(input.coverKey, teacherId, trx));
      if (!ours) throw new StoreRefusal("Upload the cover image again.", 400);
    }

    const now = new Date();
    const taken = others.filter((post) => post.id !== input.id).map((post) => post.slug);
    const hasBeenLive = existing !== null && existing.publishedAt !== null;
    const wanted = toPostSlug(input.slug);
    const values = {
      type,
      title: input.title,
      excerpt: input.excerpt,
      content: input.content,
      coverKey: input.coverKey,
      coverUrl: input.coverKey ? await getObjectUrl(input.coverKey) : null,
      coverAlt: input.coverAlt ?? existing?.coverAlt ?? "",
      tags: input.tags ?? existing?.tags ?? [],
      seoTitle: input.seoTitle ?? existing?.seoTitle ?? "",
      seoDescription: input.seoDescription ?? existing?.seoDescription ?? "",
      published: input.published,
      publishAt,
      // The date stays the one it first went live.
      publishedAt: existing?.publishedAt ?? (input.published ? now : null),
      // A post that has been live keeps its address unless the teacher asks for another.
      slug: hasBeenLive && (!wanted || wanted === existing.slug) ? existing.slug : freePostSlug(wanted, input.title, taken),
      updatedAt: now,
    };

    const path = storePostPath(values.slug, type);
    // The website follows redirects first, so an old one from this address would hide the post.
    await trx.deleteFrom("storeRedirects").where("storeId", "=", storeId).where("fromPath", "=", path).execute();
    if (hasBeenLive) {
      const oldPath = storePostPath(existing.slug, existing.type);
      if (oldPath !== path) await keepOldAddress(trx, storeId, oldPath, path);
    }
    const scheduleChanged = (existing?.publishAt?.getTime() ?? null) !== (publishAt?.getTime() ?? null);

    if (existing) {
      await trx.updateTable("storePosts").set(values).where("id", "=", existing.id).execute();
      return { id: existing.id, replacedCover: keepCover ? null : existing.coverKey, scheduleChanged };
    }
    const created = await trx.insertInto("storePosts").values({ storeId, ...values }).returning("id").executeTakeFirstOrThrow();
    return { id: created.id, replacedCover: null, scheduleChanged };
  });

  await deleteOwnedR2Files(teacherId, [replacedCover]);
  return { id, scheduleChanged };
}

/** Returns whether the post was waiting to be published. */
export async function removeStorePost(storeId: number, teacherId: number, id: number): Promise<boolean> {
  const removed = await db
    .deleteFrom("storePosts")
    .where("storeId", "=", storeId)
    .where("id", "=", id)
    .returning(["coverKey", "publishAt"])
    .executeTakeFirst();
  await deleteOwnedR2Files(teacherId, [removed?.coverKey]);
  return Boolean(removed?.publishAt);
}