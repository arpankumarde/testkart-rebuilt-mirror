import superjson from "superjson";
import { sql } from "kysely";
import { schema, type OutputType } from "./rename_POST.schema";
import { db } from "../../../helpers/db";
import {
  StoreRefusal,
  isUniqueViolation,
  loadStoreOverview,
  nextRenameAt,
  requireStoreOwner,
  storeErrorResponse,
  storeForChange,
  storeJson,
  storeNameRefusal,
} from "../../../helpers/teacherStore";
import { STORE_OLD_NAME_HELD_DAYS, STORE_RENAME_EVERY_DAYS } from "../../../helpers/storeRules";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const { name } = schema.parse(superjson.parse(await request.text()));
    const { id: storeId } = await storeForChange(teacherId, { needsPlan: true });

    const oldName = await db.transaction().execute(async (trx) => {
      const store = await trx
        .selectFrom("stores")
        .select(["handle", "handleChangedAt"])
        .where("id", "=", storeId)
        .forUpdate()
        .executeTakeFirstOrThrow();
      if (store.handle === name) throw new StoreRefusal("That is already your website's name.", 400);

      const held = await trx
        .selectFrom("storeHandleHistory")
        .select("id")
        .where("handle", "=", name)
        .where("storeId", "=", storeId)
        .where("heldUntil", ">", sql<Date>`now()`)
        .executeTakeFirst();
      // Going back to a name still held for this store is always allowed.
      if (!held && nextRenameAt(store.handleChangedAt)) {
        throw new StoreRefusal(`You can change the name once every ${STORE_RENAME_EVERY_DAYS} days.`, 403);
      }
      const refusal = await storeNameRefusal(name, teacherId, trx);
      if (refusal) throw new StoreRefusal(refusal, 409);

      await trx.deleteFrom("storeHandleHistory").where("handle", "=", name).execute();
      const heldUntil = sql<Date>`now() + make_interval(days => ${sql.lit(STORE_OLD_NAME_HELD_DAYS)})`;
      await trx
        .insertInto("storeHandleHistory")
        .values({ storeId, handle: store.handle, heldUntil })
        .onConflict((oc) => oc.column("handle").doUpdateSet({ storeId, heldUntil }))
        .execute();
      await trx
        .updateTable("stores")
        .set({ handle: name, handleChangedAt: sql<Date>`now()`, updatedAt: sql<Date>`now()` })
        .where("id", "=", storeId)
        .execute();
      return store.handle;
    });

    await refreshStoreAddresses({ handles: [oldName, name] });
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType);
  } catch (error) {
    if (isUniqueViolation(error)) return storeJson({ error: "This name was just taken. Try another." }, 409);
    return storeErrorResponse(error);
  }
}
