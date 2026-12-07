import { db } from "../../../../helpers/db";
import { getServerUserSession } from "../../../../helpers/getServerUserSession";
import { refreshMandateBeforeRenewal } from "../../../../helpers/teacherMandate";
import { OutputType } from "./status_GET.schema";
import superjson from "superjson";
import { NotAuthenticatedError } from "../../../../helpers/getSetServerSession";

const readMandate = (teacherId: number) =>
  db
    .selectFrom("teacherSubscriptions")
    .where("teacherId", "=", teacherId)
    .where("status", "=", "active")
    .where("mandateId", "is not", null)
    .orderBy("createdAt", "desc")
    .select(["id", "mandateId", "mandateStatus", "mandatePaymentMode", "nextChargeDate", "mandateMaxAmount"])
    .executeTakeFirst();

export async function handle(request: Request) {
  try {
    const { effectiveTeacherId, teacherRole } = await getServerUserSession(request);

    // Block managers from owner-only features
    if (teacherRole === 'manager') {
      return new Response(superjson.stringify({ error: "Only account owners can access this feature" }), { status: 403 });
    }

    let mandate = await readMandate(effectiveTeacherId);

    // The payer can revoke or pause the mandate in their UPI or bank app, and PayU sends no notice of it.
    if (mandate?.mandateId && (mandate.mandateStatus === "active" || mandate.mandateStatus === "paused")) {
      try {
        await refreshMandateBeforeRenewal({
          id: mandate.id,
          mandateId: mandate.mandateId,
          mandateStatus: mandate.mandateStatus,
          mandatePaymentMode: mandate.mandatePaymentMode,
        });
        mandate = await readMandate(effectiveTeacherId);
      } catch (err) {
        console.error(`[mandate/status] Checking mandate ${mandate?.mandateId} at PayU failed:`, err);
      }
    }

    const output: OutputType = mandate
      ? {
          mandateId: mandate.mandateId,
          mandateStatus: mandate.mandateStatus,
          nextChargeDate: mandate.nextChargeDate,
          mandateMaxAmount: mandate.mandateMaxAmount,
        }
      : null;

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error fetching mandate status:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(superjson.stringify({ error: error.message }), {
        status: 401,
      });
    }
    return new Response(
      superjson.stringify({ error: "Failed to fetch mandate status." }),
      { status: 500 }
    );
  }
}
