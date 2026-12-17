import { getServerUserSession } from "../../helpers/getServerUserSession";
import { NotAuthenticatedError } from "../../helpers/getSetServerSession";
import { getTeacherPlatformFee } from "../../helpers/getTeacherPlatformFee";
import { getEducationFeeAgreementView } from "../../helpers/educationFeeAgreementView";
import { OutputType } from "./platform-fee_GET.schema";
import superjson from "superjson";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, effectiveTeacherId } = await getServerUserSession(request);

    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(superjson.stringify({ error: "Unauthorized" }), { status: 403 });
    }

    const [platformFeePercentage, educationAgreement] = await Promise.all([getTeacherPlatformFee(effectiveTeacherId), getEducationFeeAgreementView(effectiveTeacherId)]);
    const output: OutputType = { platformFeePercentage, educationAgreement };
    return new Response(superjson.stringify(output), { headers: { "Cache-Control": "no-store", "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Error fetching platform fee:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), { status: 401 });
    }
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "An unknown error occurred" }),
      { status: 400 }
    );
  }
}
