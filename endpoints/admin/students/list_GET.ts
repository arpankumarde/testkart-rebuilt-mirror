import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { schema, OutputType } from "./list_GET.schema";
import superjson from "superjson";
import { sql } from "kysely";
import { getAccountStatus } from "../../../helpers/accountStatus";
import { loadSignupOrigins, signupChannelIs } from "../../../helpers/signupOriginQuery";

function getStudentSortExpression(sortBy: string) {
  switch (sortBy) {
    case "name":
      return "students.displayName" as const;
    case "email":
      return "students.email" as const;
    case "createdAt":
      return "students.createdAt" as const;
    case "enrolledTestsCount":
      return sql`"enrolled_tests_count"`;
    case "totalSpent":
      return sql`"total_spent"`;
    default:
      return "students.createdAt" as const;
  }
}

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);

    const url = new URL(request.url);
    const search = url.searchParams.get("search") || "";
    const page = parseInt(url.searchParams.get("page") || "1", 10);
    const limit = parseInt(url.searchParams.get("limit") || "20", 10);
    const offset = (page - 1) * limit;
    const sortBy = url.searchParams.get("sortBy") || "createdAt";
    const sortOrder = (url.searchParams.get("sortOrder") || "desc") as "asc" | "desc";
    const signupChannel = schema.shape.signupChannel.parse(url.searchParams.get("signupChannel") ?? undefined);

    let baseQuery = db.selectFrom("students");
    if (signupChannel) baseQuery = baseQuery.where(signupChannelIs("student", signupChannel));

    let studentsQuery = baseQuery
      .selectAll("students")
      .select([
        sql<string>`(
          SELECT COUNT(DISTINCT oi.mock_test_id)
          FROM order_items oi
          JOIN orders o ON oi.order_id = o.id
          WHERE o.user_id = students.id AND o.status = 'completed'
        )`.as("enrolledTestsCount"),
        sql<string>`(
          SELECT COALESCE(SUM(o.total_amount), 0)
          FROM orders o
          WHERE o.user_id = students.id AND o.status = 'completed'
        )`.as("totalSpent"),
      ])
      .orderBy(getStudentSortExpression(sortBy), sortOrder)
      // Id tie-breaker so tied rows (e.g. 0 tests, 0 spent) never repeat across pages.
      .orderBy("students.id", sortOrder)
      .limit(limit)
      .offset(offset);

    let countQuery = baseQuery.select((eb) =>
      eb.fn.countAll<string>().as("count")
    );

    if (search) {
      const searchQuery = `%${search}%`;
            studentsQuery = studentsQuery.where((eb) =>
        eb.or([
          eb("students.displayName", "ilike", searchQuery),
          eb("students.email", "ilike", searchQuery),
          eb("students.mobileNumber", "ilike", searchQuery),
        ])
      );
      countQuery = countQuery.where((eb) =>
        eb.or([
          eb("students.displayName", "ilike", searchQuery),
          eb("students.email", "ilike", searchQuery),
          eb("students.mobileNumber", "ilike", searchQuery),
        ])
      );
    }

    

    const [students, totalResult] = await Promise.all([
      studentsQuery.execute(),
      countQuery.executeTakeFirstOrThrow(),
    ]);

    const totalCount = parseInt(totalResult.count, 10);
    const totalPages = Math.ceil(totalCount / limit);
    const signups = await loadSignupOrigins("student", students.map((s) => s.id));

    const output: OutputType = {
      students: students.map((s) => ({
        id: s.id,
        fullName: s.displayName,
        email: s.email ?? "N/A",
        mobileNumber: s.mobileNumber,
        createdAt: s.createdAt,
        isActive: s.isActive,
        accountStatus: getAccountStatus(s),
        suspendedUntil: s.suspendedUntil,
        suspensionReason: s.suspensionReason,
        suspendedAt: s.suspendedAt,
        suspendedBy: s.suspendedBy,
        enrolledTestsCount: parseInt(s.enrolledTestsCount as any, 10),
        totalSpent: parseFloat(s.totalSpent as any),
        signup: signups.get(s.id) ?? null,
      })),
      totalCount,
      currentPage: page,
      totalPages,
    };

    return new Response(superjson.stringify(output), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Error fetching students list:", error);
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}