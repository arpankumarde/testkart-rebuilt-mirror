import { schema, OutputType } from "./verify_POST.schema";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { sendTemplateEmail } from "../../../helpers/sendTemplateEmail";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import superjson from "superjson";

export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    if (!hasAdminModule(admin.permissions, ["student_bank_details"])) return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

    const json = superjson.parse(await request.text());
    const validatedInput = schema.parse(json);

    const { bankDetailsId, action, rejectionReason, payoutEligibility } = validatedInput;
    const status = action === "reject" ? "rejected" : payoutEligibility === "minor_guardian_reviewed" || payoutEligibility === "minor_guardian_unverified" ? "pending" : "verified";

    const updatedRecord = await db
      .updateTable("studentBankDetails")
      .set({
        verificationStatus: status,
        payoutEligibility: action === "verify" ? payoutEligibility ?? "unreviewed" : "unreviewed",
        payoutReviewedAt: new Date(),
        payoutReviewedBy: admin.id,
        rejectionReason: status === "rejected" ? rejectionReason : null,
        updatedAt: new Date(),
      })
      .where("id", "=", bankDetailsId)
      .$if(action === "verify" && payoutEligibility === "adult_verified", qb=>qb.where("ageDeclaration","!=","minor").where("bankAccountNumber","is not",null).where("panCardImageBase64","is not",null))
      .$if(action === "verify" && payoutEligibility === "unreviewed", qb=>qb.where("ageDeclaration","!=","minor"))
      .returningAll()
    .executeTakeFirstOrThrow();

    // Send email notification
    if (updatedRecord) {
      try {
        const student = await db
          .selectFrom("students")
          .select(["email", "displayName"])
          .where("id", "=", updatedRecord.studentId)
          .executeTakeFirst();

        if (student?.email) {
          if (status === "verified" && payoutEligibility === "adult_verified") {
            await sendTemplateEmail("student_bank_details_verified", student.email, { displayName: student.displayName });
          } else if (status === "rejected") {
            await sendTemplateEmail("student_bank_details_rejected", student.email, {
              displayName: student.displayName,
              reason: rejectionReason || "No reason provided",
            });
          }
        }
      } catch (emailError) {
        console.error("Error sending student bank details email:", emailError);
      }
    }

   return new Response(superjson.stringify(updatedRecord satisfies OutputType));
  } catch (error) {
    console.error("Error verifying student bank details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 400,
    });
  }
}