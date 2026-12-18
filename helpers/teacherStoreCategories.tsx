import { db } from "./db";
import { freePostSlug, MAX_CATEGORIES } from "./storePosts";
import { StoreRefusal } from "./teacherStore";
import type { BlogCategory } from "../endpoints/teacher/blog/list_GET.schema";
import type { InputType as CategoryInput } from "../endpoints/teacher/blog/save-category_POST.schema";

export const loadStoreCategories = (teacherId: number): Promise<BlogCategory[]> =>
  db
    .selectFrom("storePostCategories")
    .innerJoin("stores", "stores.id", "storePostCategories.storeId")
    .select(["storePostCategories.id", "storePostCategories.name"])
    .where("stores.teacherId", "=", teacherId)
    .orderBy("storePostCategories.name")
    .execute();

/** Creates or renames a category. The store row is locked, so the limit, names and addresses hold. */
export async function saveStoreCategory(storeId: number, input: CategoryInput): Promise<BlogCategory> {
  return db.transaction().execute(async (trx) => {
    await trx.selectFrom("stores").select("id").where("id", "=", storeId).forUpdate().execute();
    const all = await trx.selectFrom("storePostCategories").select(["id", "name", "slug"]).where("storeId", "=", storeId).execute();

    if (all.some((category) => category.id !== input.id && category.name.toLowerCase() === input.name.toLowerCase())) {
      throw new StoreRefusal("You already have a category with this name.", 409);
    }
    if (input.id !== null) {
      if (!all.some((category) => category.id === input.id)) throw new StoreRefusal("This category was deleted.", 404);
      // The address stays, so shared links keep working.
      await trx.updateTable("storePostCategories").set({ name: input.name }).where("id", "=", input.id).execute();
      return { id: input.id, name: input.name };
    }
    if (all.length >= MAX_CATEGORIES) {
      throw new StoreRefusal(`You can keep up to ${MAX_CATEGORIES} categories. Delete one to add another.`, 409);
    }
    return trx
      .insertInto("storePostCategories")
      .values({ storeId, name: input.name, slug: freePostSlug(input.name, "category", all.map((category) => category.slug)) })
      .returning(["id", "name"])
      .executeTakeFirstOrThrow();
  });
}

/** Its posts stay and only lose the category. */
export async function removeStoreCategory(storeId: number, id: number): Promise<void> {
  await db.deleteFrom("storePostCategories").where("storeId", "=", storeId).where("id", "=", id).execute();
}