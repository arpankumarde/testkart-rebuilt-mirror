import { schema, OutputType } from "./verify_POST.schema";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { sendTemplateEmail } from "../../../helpers/sendTemplateEmail";
import superjson from "superjson";
import { sql } from "kysely";
import { hasCompleteTeacherBankVerification } from "../../../helpers/verifiedInvoiceIdentity";

export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    if (!hasAdminModule(admin.permissions, ["teacher_bank_details"])) return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    const { teacherId, status, rejectionReason } = validatedInput;

    const current=await db.selectFrom("teacherBankDetails").selectAll().where("teacherId","=",teacherId).executeTakeFirstOrThrow();
    if(validatedInput.expectedUpdatedAt && new Date(current.updatedAt).toISOString()!==validatedInput.expectedUpdatedAt) throw new Error("Details changed. Refresh and review again.");
    if(status==="verified" && !hasCompleteTeacherBankVerification(current)) throw new Error("The teacher must resubmit complete bank and billing details before verification. Check the legal name, PAN document, bank account, registered address, state and GSTIN if applicable.");
    const updatedRecord = await db
      .updateTable("teacherBankDetails")
      .set({
        verificationStatus: status,
        manualReviewRequired: status === "rejected",
        invoiceIdentityVerifiedAt: status==="verified" ? (current.invoiceIdentityVerifiedAt ?? new Date()) : null,
        affiliateAdultVerifiedAt: status === "verified" && validatedInput.affiliateAdultVerified === true ? new Date() : null,
        affiliateAdultVerifiedBy: status === "verified" && validatedInput.affiliateAdultVerified === true ? admin.id : null,
        rejectionReason: status === "rejected" ? rejectionReason : null,
        updatedAt: new Date(),
      })
      .where("teacherId", "=", teacherId)
      // JS dates drop microseconds, so compare at the precision we read.
      .where(sql<Date>`date_trunc('milliseconds', updated_at)`, "=", current.updatedAt)
      .returningAll()
    .executeTakeFirstOrThrow();

    // Send email notification
    if (updatedRecord) {
      try {
        const teacher = await db.selectFrom("teachers")
          .select(["email", "displayName"])
          .where("id", "=", teacherId)
          .executeTakeFirst();
          
        if (teacher?.email) {
          if (status === "verified" && current.verificationStatus !== "verified") {
            await sendTemplateEmail("bank_details_verified", teacher.email, { displayName: teacher.displayName });
          } else if (status === "rejected") {
            await sendTemplateEmail("bank_details_rejected", teacher.email, {
              displayName: teacher.displayName,
              reason: rejectionReason || "No reason provided",
            });
          }
        }
      } catch (emailError) {
        console.error("Error sending teacher bank details email:", emailError);
      }
    }

   return new Response(superjson.stringify(updatedRecord satisfies OutputType));
  } catch (error) {
    console.error("Error verifying teacher bank details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 400,
    });
  }
}