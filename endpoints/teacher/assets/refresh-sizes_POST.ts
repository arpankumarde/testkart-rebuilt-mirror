import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { getR2ObjectSize } from "../../../helpers/r2Client";
import { schema, type OutputType } from "./refresh-sizes_POST.schema";

const reply = (data: unknown, status = 200) => new Response(superjson.stringify(data), {status});

/** Bounded, teacher-triggered maintenance: metadata only, never downloads or deletes files. */
export async function handle(request: Request): Promise<Response> {
  try {
    const {user,effectiveTeacherId} = await getServerUserSession(request);
    if (user.role !== "teacher") return reply({error:"Only teachers have an asset library."},403);
    const parsed = schema.safeParse(superjson.parse(await request.text()));
    if (!parsed.success) return reply({error:"Invalid scan cursor."},400);
    const rows = await db.selectFrom("teacherAssets").select(["id","key"])
      .where("teacherId","=",effectiveTeacherId).where("sizeBytes","is",null)
      .where("id",">",parsed.data.afterId).orderBy("id","asc").limit(10).execute();
    let updated = 0;
    // Small batches avoid expensive full-library scans. Skip inaccessible objects.
    for (let i=0; i<rows.length; i+=5) {
      const results = await Promise.all(rows.slice(i,i+5).map(async row => {
        const bytes = await getR2ObjectSize(row.key);
        if (bytes === null) return 0;
        const result = await db.updateTable("teacherAssets").set({sizeBytes:bytes})
          .where("id","=",row.id).where("teacherId","=",effectiveTeacherId).where("sizeBytes","is",null).executeTakeFirst();
        return Number(result.numUpdatedRows);
      }));
      updated += results.reduce((sum,n)=>sum+n,0);
    }
    const output: OutputType = {scanned:rows.length,updated,nextAfterId:rows.length === 10 ? rows[rows.length-1].id : 0};
    return reply(output);
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return reply({error:"Not authenticated"},401);
    console.error("Asset size refresh failed",error);
    return reply({error:"Could not check library file sizes."},500);
  }
}
