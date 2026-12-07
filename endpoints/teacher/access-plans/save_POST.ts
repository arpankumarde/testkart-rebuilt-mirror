import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { loadContentState } from "../../../helpers/contentReviewQueue";
import { AccessPlanError, loadPlansForEditor, saveAccessPlans } from "../../../helpers/accessPlansServer";
import { schema, OutputType } from "./save_POST.schema";
import { bundleMinKind, minimumPriceError, type MinPriceKind } from "../../../helpers/minimumPrice";
import { getExpiryPlansAccess } from "../../../helpers/teacherPlanAccess";

/*
 * Saves an item's access plans: the main plan's length (its price stays in the
 * item's own price fields) and up to two more plans. Plans apply to new
 * purchases only; students who already bought keep their end dates.
 *
 * Setting plans up needs Starter or above. An item that already has plans
 * (from before the plan rule) can still be edited or cleared on any plan.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }
    const input = schema.parse(superjson.parse(await request.text()));

    const state = await loadContentState(db, input.contentType, input.contentId);
    if (!state || (user.role !== "admin" && state.teacherId !== effectiveTeacherId)) {
      return new Response(superjson.stringify({ error: "This item was not found in your account." }), { status: 404 });
    }

    const current = await loadPlansForEditor(db, input.contentType, input.contentId);

    const wantsPlans = input.mainMonths !== null || input.extras.length > 0;
    const hadPlans = current.mainMonths !== null || current.extras.length > 0;
    if (wantsPlans && !hadPlans && user.role !== "admin") {
      const access = await getExpiryPlansAccess(state.teacherId);
      if (!access.allowed) {
        return new Response(superjson.stringify({ error: access.message }), { status: 403 });
      }
    }

    if (current.mainPrice <= 0 && (input.extras.length > 0 || input.mainMonths !== null)) {
      return new Response(
        superjson.stringify({ error: "Free items are free for good. Set a price first to sell access for a period." }),
        { status: 400 }
      );
    }

    const kinds: Record<typeof input.contentType, MinPriceKind> = {
      mock_test: "test",
      course: "course",
      digital_product: "studyNote",
      course_bundle: "bundle",
    };
    let minKind = kinds[input.contentType];
    if (input.contentType === "course_bundle") {
      const courses = await db
        .selectFrom("courseBundleItems")
        .select("id")
        .where("bundleId", "=", input.contentId)
        .where("itemType", "=", "course")
        .execute();
      minKind = bundleMinKind(courses.length);
    }
    for (const plan of input.extras) {
      const floorError = minimumPriceError(minKind, plan, current.extras.find((saved) => saved.months === plan.months));
      if (floorError) {
        return new Response(superjson.stringify({ error: floorError }), { status: 400 });
      }
    }

    await db.transaction().execute((trx) => saveAccessPlans(trx, input.contentType, input.contentId, input.mainMonths, input.extras));
    console.log(`${input.contentType} ${input.contentId} access plans saved by ${user.role} ${user.id}: main ${input.mainMonths ?? "no expiry"}, ${input.extras.length} extra`);

    const output: OutputType = await loadPlansForEditor(db, input.contentType, input.contentId);
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof AccessPlanError) {
      return new Response(superjson.stringify({ error: error.message }), { status: error.status });
    }
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: error.issues[0]?.message ?? "Invalid input" }), { status: 400 });
    }
    console.error("Error saving access plans:", error);
    const message = error instanceof Error ? error.message : "An unknown error occurred";
    const status = error instanceof Error && error.name === "NotAuthenticatedError" ? 401 : 500;
    return new Response(superjson.stringify({ error: message }), { status });
  }
}
