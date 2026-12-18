import superjson from "superjson";
import { sql } from "kysely";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { loadSignupDetail } from "../../../helpers/signupOriginQuery";
import { orderPlatform } from "../../../helpers/orderAttribution";
import { schema, type OutputType } from "./detail_GET.schema";

const respond = (data: unknown, status = 200) =>
  new Response(superjson.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

export async function handle(request: Request): Promise<Response> {
  try {
    await getAdminServerSessionOrThrow(request);
    const parsed = schema.safeParse({ studentId: new URL(request.url).searchParams.get("studentId") });
    if (!parsed.success) return respond({ error: "Invalid student." }, 400);
    const { studentId } = parsed.data;

    const student = await db
      .selectFrom("students")
      .select(["emailVerified", "emailBouncedAt", "mobileVerified", "whatsappNumber"])
      .select(sql<string | null>`billing_details->>'state'`.as("state"))
      .where("id", "=", studentId)
      .executeTakeFirst();
    if (!student) return respond({ error: "Student not found." }, 404);

    const [signup, session, links, google, attempts, orders, lastOrder] = await Promise.all([
      loadSignupDetail("student", studentId),
      db
        .selectFrom("sessions")
        .select((eb) => [eb.fn.max("createdAt").as("lastSignIn"), eb.fn.max("lastAccessed").as("lastActivity")])
        .where("userId", "=", studentId)
        .where("impersonatorAdminId", "is", null)
        .executeTakeFirst(),
      db.selectFrom("identityLinks").select("method").distinct().where("userId", "=", studentId).execute(),
      db
        .selectFrom("oauthAccounts")
        .select("id")
        .where("userId", "=", studentId)
        .where("provider", "=", "google")
        .limit(1)
        .executeTakeFirst(),
      db
        .selectFrom("testAttempts")
        .select((eb) => [eb.fn.countAll<string>().as("count"), eb.fn.max("startedAt").as("lastAt")])
        .where("studentId", "=", studentId)
        .executeTakeFirst(),
      db
        .selectFrom("orders")
        .select([
          sql<string>`count(*) FILTER (WHERE total_amount > 0)`.as("paid"),
          sql<string>`count(*) FILTER (WHERE total_amount = 0)`.as("free"),
          sql<string>`coalesce(sum(total_amount), 0)`.as("spent"),
          sql<Date | null>`max(created_at) FILTER (WHERE total_amount > 0)`.as("lastPaidAt"),
        ])
        .where("userId", "=", studentId)
        .where("status", "=", "completed")
        .executeTakeFirst(),
      db
        .selectFrom("orders")
        .select(["clientSource", "clientDeviceType"])
        .where("userId", "=", studentId)
        .where("clientSource", "is not", null)
        .orderBy("createdAt", "desc")
        .limit(1)
        .executeTakeFirst(),
    ]);

    const output: OutputType = {
      signup,
      contact: {
        emailVerified: student.emailVerified,
        emailBounced: student.emailBouncedAt !== null,
        mobileVerified: student.mobileVerified,
        whatsappNumber: student.whatsappNumber,
        state: student.state || null,
      },
      activity: {
        lastSignIn: session?.lastSignIn ?? null,
        lastActivity: session?.lastActivity ?? null,
        signInMethods: links.map((link) => link.method),
        googleConnected: !!google,
        testsTaken: Number(attempts?.count ?? 0),
        lastTestAt: attempts?.lastAt ?? null,
      },
      orders: {
        paid: Number(orders?.paid ?? 0),
        free: Number(orders?.free ?? 0),
        totalSpent: Number(orders?.spent ?? 0),
        lastPaidAt: orders?.lastPaidAt ?? null,
        lastPlatform: lastOrder ? orderPlatform(lastOrder.clientSource, lastOrder.clientDeviceType) : null,
      },
    };
    return respond(output);
  } catch (error) {
    console.error("Admin student detail:", error);
    return respond({ error: "Could not load the student." }, 500);
  }
}