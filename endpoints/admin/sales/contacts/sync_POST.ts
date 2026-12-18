import { db } from "../../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../../helpers/getAdminSession";
import { OutputType, schema } from "./sync_POST.schema";
import superjson from "superjson";
import { sql } from "kysely";
import { linkEnquiry,syncEnquiries } from "../../../../helpers/linkSalesEnquiry";

export async function handle(request: Request): Promise<Response> {
  try {
    // 1. Check admin session
    await getAdminServerSessionOrThrow(request);

    const text = await request.text();
    const json = text ? superjson.parse(text) : {};
    const {submissionId} = schema.parse(json);
    if(submissionId){
      const syncedCount = await linkEnquiry("contact",submissionId);
      return new Response(superjson.stringify({success:true,syncedCount}),{headers:{"Content-Type":"application/json"}});
    }

    // 2 & 3. Insert teachers who don't have a matching row into sales_contacts
    const result = await db
      .insertInto("salesContacts")
      .columns(["userId", "stage"])
      .expression((eb) =>
        eb
          .selectFrom("teachers")
          .leftJoin("salesContacts", "teachers.id", "salesContacts.userId")
          .select(["teachers.id as userId", sql<"new">`'new'`.as("stage")])
          .where("salesContacts.id", "is", null)
      )
      .onConflict(oc=>oc.column("userId").doNothing())
      .executeTakeFirst();

    // 4. Return success and synced count
    const syncedCount = Number(result.numInsertedOrUpdatedRows ?? 0) + await syncEnquiries();

    return new Response(
      superjson.stringify({
        success: true,
        syncedCount,
      } satisfies OutputType),
      { headers: { "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error syncing sales contacts:", error);
    return new Response(
      superjson.stringify({
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      {
        status:
          error instanceof Error && error.message.includes("Access denied")
            ? 403
            : 400,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
}