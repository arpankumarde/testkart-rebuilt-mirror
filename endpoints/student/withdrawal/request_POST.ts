import { db } from "../../../helpers/db";
import { getServerUserSession } from "../../../helpers/getServerUserSession";
import { schema, OutputType } from "./request_POST.schema";
import superjson from "superjson";
import { sendAdminNotification } from "../../../helpers/sendAdminNotification";
import { sendTemplateEmail } from "../../../helpers/sendTemplateEmail";
import { getStudentAvailableBalance } from "../../../helpers/getStudentAvailableBalance";
import { lockWallet } from "../../../helpers/walletLock";
import { setWithdrawalActor, withdrawalUserActor } from "../../../helpers/withdrawalCancelServer";
import {
  assertNoWithdrawalToday,
  WithdrawalDailyLimitError,
  withdrawalDailyLimitResponse,
} from "../../../helpers/withdrawalDailyLimitServer";

export async function handle(request: Request): Promise<Response> {
  try {
    const { user, impersonatorAdminId } = await getServerUserSession(request);

    if (user.role !== "student") {
      return new Response(
        superjson.stringify({ error: "Only students can request withdrawals" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const input = schema.parse(json);

    if (input.amount < 50) {
      return new Response(
        superjson.stringify({ error: "Minimum withdrawal amount is ₹50" }),
        { status: 400 }
      );
    }

    // Check bank details
    const bankDetails = await db
      .selectFrom("studentBankDetails")
      .where("studentId", "=", user.id)
      .where("verificationStatus", "=", "verified")
      .where("payoutEligibility", "=", "adult_verified")
      .where("payoutReviewedAt", "is not", null)
      .where("payoutReviewedBy", "is not", null)
      .select("id")
      .executeTakeFirst();

    if (!bankDetails) {
      return new Response(
        superjson.stringify({ error: "Withdrawals require verified bank details and manual adult eligibility approval." }),
        { status: 400 }
      );
    }

    // The balance check and the insert share the wallet lock with wallet
    // purchases, so parallel requests cannot all pass against one balance or
    // the one-request-per-day limit.
    const newWithdrawal = await db.transaction().execute(async (trx) => {
      await setWithdrawalActor(trx, withdrawalUserActor(user.id, impersonatorAdminId));
      await lockWallet(trx, user.id);
      const eligible = await trx.selectFrom("studentBankDetails").select("id")
        .where("studentId","=",user.id).where("verificationStatus","=","verified")
        .where("payoutEligibility","=","adult_verified").where("payoutReviewedAt","is not",null)
        .where("payoutReviewedBy","is not",null).forUpdate().executeTakeFirst();
      if (!eligible) throw new Error("Payout eligibility is not verified.");
      await assertNoWithdrawalToday(trx, { table: "studentWithdrawals", studentId: user.id });

      const pendingWithdrawal = await trx
        .selectFrom("studentWithdrawals")
        .where("studentId", "=", user.id)
        .where("status", "=", "pending")
        .select("id")
        .executeTakeFirst();

      if (pendingWithdrawal) {
        throw new Error("You already have a pending withdrawal request.");
      }

      // Shared formula - see getStudentAvailableBalance.tsx
      const { availableBalance } = await getStudentAvailableBalance(user.id, trx);

      if (input.amount > availableBalance) {
        throw new Error(`Insufficient balance. Available to withdraw: ₹${availableBalance.toFixed(2)}`);
      }

      return trx
        .insertInto("studentWithdrawals")
        .values({
          studentId: user.id,
          amount: input.amount.toString(),
          status: "pending",
          requestedDate: new Date(),
          notes: input.notes,
        })
        .returningAll()
        .executeTakeFirstOrThrow();
    });

    // Awaited: Floot refuses work left running after the response, so an
    // un-awaited send that reads its template first is silently dropped.
    await sendAdminNotification("student_withdrawal", {
      userName: user.displayName,
      userEmail: user.email,
      userId: user.id,
      amount: input.amount,
    });

    // Send confirmation email to student
    if (user.email) {
      await sendTemplateEmail("student_withdrawal_requested", user.email, {
        displayName: user.displayName,
        amount: input.amount.toFixed(2),
      }).catch((emailError) => console.error("Error sending student withdrawal email:", emailError));
    }

    const output: OutputType = {
      ...newWithdrawal,
      amount: Number(newWithdrawal.amount),
    };

    return new Response(superjson.stringify(output), { status: 201 });
  } catch (error) {
    if (error instanceof WithdrawalDailyLimitError) {
      return withdrawalDailyLimitResponse(error);
    }
    console.error("Error requesting student withdrawal:", error);
    return new Response(
      superjson.stringify({ error: error instanceof Error ? error.message : "Unknown error" }),
      { status: 400 }
    );
  }
}
