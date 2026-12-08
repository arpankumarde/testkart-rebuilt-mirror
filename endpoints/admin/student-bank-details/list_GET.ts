import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { OutputType, schema } from "./list_GET.schema";
import superjson from "superjson";
import { ExpressionBuilder, sql } from "kysely";
import { DB } from "../../../helpers/schema";
import { adminKycImagePath } from "../../../helpers/kycImage";
import { hasAdminModule } from "../../../helpers/adminPermissions";

export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    if (!hasAdminModule(admin.permissions,["student_bank_details"])) return new Response(superjson.stringify({error:"Forbidden"}),{status:403});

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
      .selectFrom("studentBankDetails")
      .innerJoin("students", "studentBankDetails.studentId", "students.id");

    let detailsQuery = baseQuery
      .selectAll("studentBankDetails")
      .select(["students.displayName as studentName", "students.email as studentEmail"])
      .limit(limit)
      .offset(offset);

    let countQuery = baseQuery.select((eb) =>
      eb.fn.countAll<string>().as("count")
    );

    if (search) {
      const searchQuery = `%${search}%`;
      const searchFilter = (
        eb: ExpressionBuilder<DB, "studentBankDetails" | "students">
      ) =>
        eb.or([
          eb("students.displayName", "ilike", searchQuery),
          eb("students.email", "ilike", searchQuery),
        ]);
      detailsQuery = detailsQuery.where(searchFilter);
      countQuery = countQuery.where(searchFilter);
    }

    if (status !== "all") {
      detailsQuery = detailsQuery.where("studentBankDetails.verificationStatus", "=", status);
      countQuery = countQuery.where("studentBankDetails.verificationStatus", "=", status);
    }

    const direction = sortOrder === "desc" ? sql`desc nulls last` : sql`asc nulls last`;
    if (sortBy === "name") {
      detailsQuery = detailsQuery.orderBy(sql`lower(${sql.ref("students.displayName")})`, direction);
    } else if (sortBy === "bank") {
      detailsQuery = detailsQuery.orderBy(sql`lower(${sql.ref("studentBankDetails.bankName")})`, direction);
    } else if (sortBy === "status") {
      detailsQuery = detailsQuery.orderBy(sql`${sql.ref("studentBankDetails.verificationStatus")}::text`, direction);
    } else if (sortBy === "submitted") {
      detailsQuery = detailsQuery.orderBy("studentBankDetails.updatedAt", direction);
    }
    detailsQuery = detailsQuery
      .orderBy("studentBankDetails.createdAt", "desc")
      .orderBy("studentBankDetails.id", "desc");

    const [details, totalResult] = await Promise.all([
      detailsQuery.execute(),
      countQuery.executeTakeFirstOrThrow(),
    ]);

    const totalCount = parseInt(totalResult.count, 10);
    const totalPages = Math.ceil(totalCount / limit);

    const output: OutputType = {
      bankDetails: details.map(d => ({
        ...d,
        panCardImageBase64: d.panCardImageBase64 ? adminKycImagePath("student", d.id, d.panCardImageBase64, d.updatedAt) : null,
        studentName: d.studentName,
        studentEmail: d.studentEmail ?? 'N/A',
      })),
      totalCount,
      currentPage: page,
      totalPages,
    };

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching student bank details:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}