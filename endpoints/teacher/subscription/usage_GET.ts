import superjson from "superjson";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../../helpers/getSetServerSession";
import { hasLimitOverrides } from "../../../helpers/planLimits";
import { getPlanUsage } from "../../../helpers/planUsage";
import { getTeacherLimits } from "../../../helpers/teacherPlanAccess";
import { checkAiQuestionQuota } from "../../../helpers/aiQuestionQuota";
import type { OutputType } from "./usage_GET.schema";

/** The owner's plan limits next to what the account uses now, for the meters on Fees & billing. */
export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }

    const [{ planBaseName, limits, overrides, baseLimits }, usage, ai] = await Promise.all([
      getTeacherLimits(effectiveTeacherId),
      getPlanUsage(effectiveTeacherId),
      checkAiQuestionQuota(effectiveTeacherId, 0),
    ]);

    const output: OutputType = {
      planBaseName,
      limits,
      baseLimits,
      customLimits: hasLimitOverrides(overrides),
      usage: { ...usage, aiQuestionsToday: ai.usedToday },
    };
    return new Response(superjson.stringify(output));
  } catch (error) {
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    console.error("Error loading plan usage:", error);
    return new Response(superjson.stringify({ error: "Could not load your plan usage." }), { status: 500 });
  }
}