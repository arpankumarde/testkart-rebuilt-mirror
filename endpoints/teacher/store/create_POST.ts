import superjson from "superjson";
import { schema, type OutputType } from "./create_POST.schema";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import {
  STORE_PLAN_MESSAGE,
  StoreRefusal,
  hasStorePlan,
  isUniqueViolation,
  loadStoreOverview,
  requireStoreOwner,
  storeErrorResponse,
  storeJson,
  storeNameRefusal,
} from "../../../helpers/teacherStore";
import { refreshStoreAddresses } from "../../../helpers/teachAppRequest";

export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const { name } = schema.parse(superjson.parse(await request.text()));
    if (!(await hasStorePlan(teacherId))) throw new StoreRefusal(STORE_PLAN_MESSAGE, 403);

    await db.transaction().execute(async (trx) => {
      const refusal = await storeNameRefusal(name, teacherId, trx);
      if (refusal) throw new StoreRefusal(refusal, 409);
      // A name whose hold has ended is free, but its old row would still redirect if the clock moved.
      await trx.deleteFrom("storeHandleHistory").where("handle", "=", name).where("heldUntil", "<=", sql<Date>`now()`).execute();
      await trx.insertInto("stores").values({ teacherId, handle: name }).execute();
    });

    await refreshStoreAddresses({ handles: [name] });
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType, 201);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return storeJson({ error: "This name was just taken, or you already have a website. Reload the page and try again." }, 409);
    }
    return storeErrorResponse(error);
  }
}
