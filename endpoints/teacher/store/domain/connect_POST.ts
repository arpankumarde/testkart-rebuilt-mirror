import superjson from "superjson";
import { schema, type OutputType } from "./connect_POST.schema";
import { db } from "../../../../helpers/db";
import {
  StoreRefusal,
  isUniqueViolation,
  loadStoreOverview,
  newDomainCode,
  requireStoreOwner,
  storeErrorResponse,
  storeForChange,
  storeJson,
} from "../../../../helpers/teacherStore";
import { cleanDomain, domainProblem } from "../../../../helpers/storeRules";

/** Saves the domain and gives it a store code. Nothing opens on it until the code is seen in its DNS. */
export async function handle(request: Request): Promise<Response> {
  try {
    const teacherId = await requireStoreOwner(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const domain = cleanDomain(input.domain);
    const problem = domainProblem(domain);
    if (problem) throw new StoreRefusal(problem, 400);
    const store = await storeForChange(teacherId, { needsPlan: true });

    const owned = await db
      .selectFrom("storeDomains")
      .select("storeId")
      .where("domain", "=", domain)
      .where("status", "!=", "pending")
      .where("storeId", "!=", store.id)
      .executeTakeFirst();
    if (owned) {
      throw new StoreRefusal("This domain is connected to another website. Contact support if it is yours.", 409);
    }

    await db.insertInto("storeDomains").values({ storeId: store.id, domain, code: newDomainCode(store.id) }).execute();
    return storeJson((await loadStoreOverview(teacherId)) satisfies OutputType, 201);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return storeJson({ error: "You already have a domain here. Remove it before you add another." }, 409);
    }
    return storeErrorResponse(error);
  }
}
