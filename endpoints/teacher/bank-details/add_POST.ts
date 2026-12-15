import { toVerifiedBankSubmission, type OutputType } from "./add_POST.schema";
import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import superjson from "superjson";
import { ZodError } from "zod";
import { sql, type Insertable } from "kysely";
import type { TeacherBankDetails } from "../../../helpers/schema";
import { sendAdminNotification } from "../../../helpers/sendAdminNotification";
import { sendTemplateEmail } from "../../../helpers/sendTemplateEmail";
import { verifyTeacherKyc } from "../../../helpers/verifyTeacherKyc";
import { kycImageUrl, resolveKycImage } from "../../../helpers/kycImage";

export async function handle(request: Request) {
  try {
    const { user, effectiveTeacherId, teacherRole } = await getServerUserSession(request);

    if (teacherRole === "manager") {
      return new Response(superjson.stringify({ error: "Only account owners can access this feature" }), { status: 403 });
    }

    if (user.role !== "teacher") {
      return new Response(
        superjson.stringify({ error: "Only teachers can add bank details." }),
        { status: 403 }
      );
    }

    const validatedInput = toVerifiedBankSubmission(superjson.parse(await request.text()));

    const existing = await db
      .selectFrom("teacherBankDetails")
      .select("panCardImageBase64")
      .where("teacherId", "=", effectiveTeacherId)
      .executeTakeFirst();

    const panCardImage = await resolveKycImage(
      "teacher",
      effectiveTeacherId,
      validatedInput.panCardImageBase64,
      existing?.panCardImageBase64
    );
    if (!panCardImage) {
      return new Response(
        superjson.stringify({ error: "The PAN card image could not be read. Please upload it again." }),
        { status: 400 }
      );
    }

    // Provider requests must finish before opening the write transaction.
    const check = await verifyTeacherKyc({
      teacherId: effectiveTeacherId,
      holderName: validatedInput.bankAccountHolderName,
      panNumber: validatedInput.panNumber,
      bankAccountNumber: validatedInput.bankAccountNumber,
      bankIfscCode: validatedInput.bankIfscCode,
    });

    if (check.result === "invalid" || check.result === "limited") {
      return new Response(
        superjson.stringify({ error: check.message }),
        { status: check.result === "invalid" ? 422 : 429 }
      );
    }

    const { result, previouslyVerified } = await db.transaction().execute(async (trx) => {
      // Serialise first submissions as well as updates: a missing row cannot be
      // protected by SELECT FOR UPDATE alone.
      await sql`SELECT pg_advisory_xact_lock(hashtext('teacher_bank_details'), ${effectiveTeacherId}::int)`.execute(trx);
      const current = await trx
        .selectFrom("teacherBankDetails")
        .selectAll()
        .where("teacherId", "=", effectiveTeacherId)
        .forUpdate()
        .executeTakeFirst();

      const manualReviewRequired = !!current?.manualReviewRequired ||
        (current?.verificationStatus === "verified" && current.panNumber !== validatedInput.panNumber);
      const verificationStatus = check.result === "verified" && !manualReviewRequired
        ? "verified"
        : "pending";
      const now = new Date();

      const newDetails: Insertable<TeacherBankDetails> = {
        ...validatedInput,
        panCardImageBase64: panCardImage,
        teacherId: effectiveTeacherId,
        manualReviewRequired,
        verificationStatus,
        invoiceIdentityVerifiedAt: null,
        affiliateAdultVerifiedAt: null,
        affiliateAdultVerifiedBy: null,
        rejectionReason: null,
        updatedAt: now,
      };

      const result = await trx
        .insertInto("teacherBankDetails")
        .values(newDetails)
        .onConflict((oc) =>
          oc.column("teacherId").doUpdateSet({
            ...validatedInput,
            panCardImageBase64: panCardImage,
            manualReviewRequired,
            verificationStatus,
            invoiceIdentityVerifiedAt: null,
            affiliateAdultVerifiedAt: null,
            affiliateAdultVerifiedBy: null,
            rejectionReason: null,
            updatedAt: now,
          })
        )
        .returningAll()
        .executeTakeFirstOrThrow();

      return { result, previouslyVerified: current?.verificationStatus === "verified" };
    });

    await sendAdminNotification("teacher_verification", {
      userName: user.displayName,
      userEmail: user.email,
      userId: user.id,
    });

    if (result.verificationStatus === "verified" && !previouslyVerified && user.email) {
      try {
        await sendTemplateEmail("bank_details_verified", user.email, {
          displayName: user.displayName,
        });
      } catch (error) {
        console.error("Could not send teacher bank verification email:", error instanceof Error ? error.name : "UnknownError");
      }
    }

    const output: OutputType = {
      ...result,
      panCardImageBase64: await kycImageUrl(result.panCardImageBase64),
    };
    return new Response(superjson.stringify(output));
    } catch (error) {
    if (error instanceof ZodError) {
      console.error("Invalid teacher bank details submission:", error.issues.map((issue) => issue.path.join(".")).join(", "));
      return new Response(superjson.stringify({ error: error.message }), { status: 400 });
    }
    // Database and provider errors can contain submitted identity values.
    console.error("Error adding/updating teacher bank details:", error instanceof Error ? error.name : "UnknownError");
    return new Response(
      superjson.stringify({ error: "Could not save bank details. Please try again." }),
      { status: 500 }
    );
  }
}