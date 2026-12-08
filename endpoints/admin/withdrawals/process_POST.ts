import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./process_POST.schema";
import superjson from "superjson";
import { sendEmail } from "../../../helpers/sendEmail";
import { withdrawalProcessed } from "../../../helpers/emailTemplates";
import { getTeacherAvailableBalance } from "../../../helpers/getTeacherAvailableBalance";
import { getTeacherAffiliatePayoutBalance } from "../../../helpers/getTeacherAffiliatePayoutBalance";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { lockWallet } from "../../../helpers/walletLock";
import { setWithdrawalActor } from "../../../helpers/withdrawalCancelServer";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    if (!hasAdminModule(admin.permissions, ["teacher_withdrawals"])) return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    const result = await db.transaction().execute(async (trx) => {
      await setWithdrawalActor(trx, { userId: null, adminId: admin.id, source: "admin" });
      // Row lock so two admins can't process the same request at once
      const withdrawal = await trx
        .selectFrom("teacherWithdrawals")
        .where("id", "=", input.withdrawalId)
        .selectAll()
        .forUpdate()
        .executeTakeFirst();

      if (!withdrawal) {
        return { status: 404, error: "Withdrawal request not found" } as const;
      }

      if (withdrawal.status !== "pending") {
        return { status: 400, error: `Cannot process withdrawal with status '${withdrawal.status}'` } as const;
      }

      if (input.action === "approve") {
        await lockWallet(trx, withdrawal.teacherId);
        // This request is still pending, so the balance already has it
        // subtracted: a negative raw balance means it is no longer covered.
        const { rawBalance } = await getTeacherAvailableBalance(withdrawal.teacherId, trx);
        const affiliateAmount = Number(withdrawal.affiliateAmount);
        if (Number(withdrawal.amount) - affiliateAmount > 0 && rawBalance < 0) {
          return {
            status: 400,
            error: `The teacher's balance no longer covers this withdrawal. It is short by ₹${(-rawBalance).toFixed(2)}.`,
          } as const;
        }
        if (affiliateAmount > 0) {
          const affiliate = await getTeacherAffiliatePayoutBalance(withdrawal.teacherId, trx, true);
          if (!affiliate.eligible || affiliate.raw < 0) return {status:400,error:"Affiliate payout is on hold: verified adult bank details and sufficient credited commissions are required."} as const;
        }

        const updated = await trx
          .updateTable("teacherWithdrawals")
          .set({
            status: "completed",
            processedDate: new Date(),
            transactionId: input.transactionId,
            notes: input.notes ? input.notes : withdrawal.notes, // Update notes if provided, else keep existing
          })
          .where("id", "=", input.withdrawalId)
          .returningAll()
          .executeTakeFirstOrThrow();
        return { updated };
      }

      // Reject
      const updated = await trx
        .updateTable("teacherWithdrawals")
        .set({
          status: "failed", // Using 'failed' for rejected requests as per schema enum
          processedDate: new Date(),
          notes: input.notes ? `${withdrawal.notes ? withdrawal.notes + '\n' : ''}Rejection Reason: ${input.notes}` : withdrawal.notes,
        })
        .where("id", "=", input.withdrawalId)
        .returningAll()
        .executeTakeFirstOrThrow();
      return { updated };
    });

    if ("error" in result) {
      return new Response(superjson.stringify({ error: result.error }), { status: result.status });
    }

    const updatedWithdrawal = result.updated;

    const output: OutputType = {
      ...updatedWithdrawal,
      amount: Number(updatedWithdrawal.amount),
    };

    // Send withdrawal processed email (non-blocking)
    const teacher = await db
      .selectFrom("teachers")
      .where("id", "=", updatedWithdrawal.teacherId)
      .select(["email", "displayName"])
      .executeTakeFirst();

    if (teacher?.email) {
      try {
        const emailTemplate = withdrawalProcessed(
          teacher.displayName,
          Number(updatedWithdrawal.amount),
          updatedWithdrawal.status
        );
        const emailResult = await sendEmail({
          to: teacher.email,
          subject: emailTemplate.subject,
          html: emailTemplate.html,
          text: emailTemplate.text,
        });
        if (emailResult.success) {
          console.log(`Withdrawal processed email sent to ${teacher.email}`);
        } else {
          console.error(`Failed to send withdrawal processed email:`, emailResult.error);
        }
      } catch (emailError) {
        console.error(`Error sending withdrawal processed email:`, emailError);
      }
    }

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error processing withdrawal:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}
