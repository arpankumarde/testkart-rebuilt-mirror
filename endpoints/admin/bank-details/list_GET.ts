import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { OutputType, schema } from "./list_GET.schema";
import superjson from "superjson";
import { ExpressionBuilder, sql } from "kysely";
import { DB } from "../../../helpers/schema";
import { hasAdminModule } from "../../../helpers/adminPermissions";
import { adminKycImagePath } from "../../../helpers/kycImage";
import { getKycChecksForDetails } from "../../../helpers/verifyTeacherKyc";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin=await getAdminServerSessionOrThrow(request);
    if(!hasAdminModule(admin.permissions,["teacher_bank_details"]))return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

    const url = new URL(request.url);
    const params = Object.fromEntries(url.searchParams.entries());
    
    // Manually convert page and limit to numbers for zod parsing
    if (params.page) params.page = Number(params.page) as any;
    if (params.limit) params.limit = Number(params.limit) as any;

    const {
      search = "",
      page = 1,
      limit = 20,
      status = "all",
      sortBy,
      sortOrder,
    } = schema.parse(params);

    const offset = (page - 1) * limit;

    const baseQuery = db
      .selectFrom("teacherBankDetails")
      .innerJoin("teachers", "teacherBankDetails.teacherId", "teachers.id");

    let detailsQuery = baseQuery
      .selectAll("teacherBankDetails")
      .select(["teachers.displayName as teacherName", "teachers.email as teacherEmail"])
      .limit(limit)
      .offset(offset);

    let countQuery = baseQuery.select((eb) =>
      eb.fn.countAll<string>().as("count")
    );

    if (search) {
      const searchQuery = `%${search}%`;
      const searchFilter = (
        eb: ExpressionBuilder<DB, "teacherBankDetails" | "teachers">
      ) =>
        eb.or([
          eb("teachers.displayName", "ilike", searchQuery),
          eb("teachers.email", "ilike", searchQuery),
        ]);
      detailsQuery = detailsQuery.where(searchFilter);
      countQuery = countQuery.where(searchFilter);
    }

    if (status !== "all") {
      detailsQuery = detailsQuery.where("teacherBankDetails.verificationStatus", "=", status);
      countQuery = countQuery.where("teacherBankDetails.verificationStatus", "=", status);
    }

    const direction = sortOrder === "desc" ? sql`desc nulls last` : sql`asc nulls last`;
    if (sortBy === "name") {
      detailsQuery = detailsQuery.orderBy(sql`lower(${sql.ref("teachers.displayName")})`, direction);
    } else if (sortBy === "bank") {
      detailsQuery = detailsQuery.orderBy(sql`lower(${sql.ref("teacherBankDetails.bankName")})`, direction);
    } else if (sortBy === "status") {
      detailsQuery = detailsQuery.orderBy(sql`${sql.ref("teacherBankDetails.verificationStatus")}::text`, direction);
    } else if (sortBy === "submitted") {
      detailsQuery = detailsQuery.orderBy("teacherBankDetails.updatedAt", direction);
    }
    detailsQuery = detailsQuery
      .orderBy("teacherBankDetails.updatedAt", "desc")
      .orderBy("teacherBankDetails.id", "desc");

    const [details, totalResult] = await Promise.all([
      detailsQuery.execute(),
      countQuery.executeTakeFirstOrThrow(),
    ]);

    const totalCount = parseInt(totalResult.count, 10);
    const totalPages = Math.ceil(totalCount / limit);

    let kycChecks: Awaited<ReturnType<typeof getKycChecksForDetails>>;
    try {
      kycChecks = await getKycChecksForDetails(details);
    } catch (error) {
      console.error("Could not load teacher KYC checks:", error instanceof Error ? error.name : "UnknownError");
      kycChecks = new Map();
    }

    const output: OutputType = {
      bankDetails: details.map(d => ({
        ...d,
        panCardImageBase64: adminKycImagePath("teacher", d.id, d.panCardImageBase64, d.updatedAt),
        teacherName: d.teacherName,
        teacherEmail: d.teacherEmail ?? 'N/A',
        kycChecks: kycChecks.get(d.teacherId) ?? { pan: null, bank: null },
      })),
      totalCount,
      currentPage: page,
      totalPages,
    };

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching teacher bank details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}