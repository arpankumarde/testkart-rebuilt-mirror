import { db } from "../../../helpers/db";
import { allAccounts } from "../../../helpers/allAccounts";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { schema, OutputType } from "./list_GET.schema";
import { cancelledByLabel } from "../../../helpers/withdrawalCancelLabel";
import superjson from "superjson";
import { sql } from "kysely";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    if (!hasAdminModule(admin.permissions, ["teacher_withdrawals"])) return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

    const url = new URL(request.url);
    const queryParams = {
      page: Number(url.searchParams.get("page") || "1"),
      limit: Number(url.searchParams.get("limit") || "20"),
      status: url.searchParams.get("status") || undefined,
      search: url.searchParams.get("search") || undefined,
      sortBy: url.searchParams.get("sortBy") || undefined,
      sortOrder: url.searchParams.get("sortOrder") || undefined,
    };

    const input = schema.parse(queryParams);
    const offset = (input.page - 1) * input.limit;

    let query = db
      .selectFrom("teacherWithdrawals")
      .innerJoin("teachers", "teacherWithdrawals.teacherId", "teachers.id")
      .leftJoin("teacherBankDetails", "teacherBankDetails.teacherId", "teachers.id")
      .leftJoin(allAccounts(db).as("canceller"), "canceller.id", "teacherWithdrawals.cancelledByUserId")
      .leftJoin("admins as cancellerAdmin", "cancellerAdmin.id", "teacherWithdrawals.cancelledByAdminId")
      .select([
        "teacherWithdrawals.id",
        "teacherWithdrawals.amount",
        "teacherWithdrawals.affiliateAmount",
        "teacherWithdrawals.status",
        "teacherWithdrawals.requestedDate",
        "teacherWithdrawals.processedDate",
        "teacherWithdrawals.transactionId",
        "teacherWithdrawals.notes",
        "teacherWithdrawals.teacherId",
        "teacherWithdrawals.balanceAtRequest",
        "teacherWithdrawals.cancelledAt",
        "teacherWithdrawals.cancelledByUserId",
        "teacherWithdrawals.cancelledByAdminId",
        "canceller.displayName as cancellerName",
        "cancellerAdmin.fullName as cancellerAdminName",
        "teachers.displayName as teacherName",
        "teachers.email as teacherEmail",
        "teacherBankDetails.verificationStatus as bankVerificationStatus",
        "teacherBankDetails.bankName as bankName",
        "teacherBankDetails.bankAccountHolderName as bankAccountHolderName",
        "teacherBankDetails.bankAccountNumber as bankAccountNumber",
        "teacherBankDetails.bankIfscCode as bankIfscCode",
        "teacherBankDetails.upiId as bankUpiId",
      ]).select(sql<boolean>`COALESCE(teacher_bank_details.verification_status = 'verified'
        AND teacher_bank_details.affiliate_adult_verified_at IS NOT NULL
        AND teacher_bank_details.affiliate_adult_verified_by IS NOT NULL
        AND (SELECT COALESCE(SUM(amount),0) FROM affiliate_reward_ledger WHERE student_id=teacher_withdrawals.teacher_id AND owner_role='teacher' AND status='credited')
          >= (SELECT COALESCE(SUM(affiliate_amount),0) FROM teacher_withdrawals t WHERE t.teacher_id=teacher_withdrawals.teacher_id AND t.status IN ('pending','completed')), false)`.as("affiliatePayoutEligible"));

    if (input.status) {
      query = query.where("teacherWithdrawals.status", "=", input.status);
    }

    if (input.search) {
      const searchLower = `%${input.search.toLowerCase()}%`;
      query = query.where((eb) =>
        eb.or([
          eb(sql`lower(teachers.display_name)`, "like", searchLower),
          eb(sql`lower(teachers.email)`, "like", searchLower),
        ])
      );
    }

    // Get total count for pagination
    const countResult = await query
      .clearSelect()
      .select(sql<string>`count(*)`.as("count"))
      .executeTakeFirst();
    
    const totalCount = Number(countResult?.count || 0);
    const totalPages = Math.ceil(totalCount / input.limit);

    // Get paginated results, newest first unless a column sort was asked for
    const direction = input.sortOrder === "desc" ? sql`desc nulls last` : sql`asc nulls last`;
    let ordered = query;
    if (input.sortBy === "name") {
      ordered = ordered.orderBy(sql`lower(${sql.ref("teachers.displayName")})`, direction);
    } else if (input.sortBy === "amount") {
      ordered = ordered.orderBy("teacherWithdrawals.amount", direction);
    } else if (input.sortBy === "balance") {
      ordered = ordered.orderBy("teacherWithdrawals.balanceAtRequest", direction);
    } else if (input.sortBy === "status") {
      ordered = ordered.orderBy(sql`${sql.ref("teacherWithdrawals.status")}::text`, direction);
    }

    const withdrawals = await ordered
      .orderBy("teacherWithdrawals.requestedDate", "desc")
      .orderBy("teacherWithdrawals.id", "desc")
      .limit(input.limit)
      .offset(offset)
      .execute();

    const output: OutputType = {
      withdrawals: withdrawals.map(({ cancellerName, cancellerAdminName, ...w }) => ({
        ...w,
        cancelledByName: cancelledByLabel(w.cancelledByUserId, cancellerName, w.cancelledByAdminId, cancellerAdminName),
        amount: Number(w.amount),
        affiliateAmount: Number(w.affiliateAmount),
        ...(w.status === "pending" && Number(w.affiliateAmount)>0 && !w.affiliatePayoutEligible ? {bankAccountNumber:null,bankIfscCode:null,bankUpiId:null,bankAccountHolderName:null,bankName:null} : {}),
        balanceAtRequest: w.balanceAtRequest === null ? null : Number(w.balanceAtRequest),
      })),
      totalCount,
      totalPages,
      currentPage: input.page,
    };

    return new Response(superjson.stringify(output));
  } catch (error) {
    console.error("Error fetching admin withdrawals:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}