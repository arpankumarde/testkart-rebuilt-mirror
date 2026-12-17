import { compare, hash } from "bcryptjs";
import { sql } from "kysely";
import superjson from "superjson";
import { ZodError } from "zod";
import { sendAdminPasswordChangedAlert } from "../../../helpers/adminLoginAlert";
import { revokeAdminSessions } from "../../../helpers/adminSessions";
import { db } from "../../../helpers/db";
import {
  ForbiddenError,
  getAdminServerSessionOrThrow,
  getAdminSessionId,
  NotAuthenticatedError,
  setAdminServerSession,
} from "../../../helpers/getAdminSession";
import { getClientIp } from "../../../helpers/getClientIp";
import { schema, OutputType } from "./change-password_POST.schema";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_WINDOW_MS = 15 * 60 * 1000;

function errorResponse(error: string, status: number) {
  return new Response(superjson.stringify({ error }), { status });
}

/**
 * An admin changes their own password from Profile. The browser they do it in stays signed in;
 * every other sign-in, unused reset link and connected AI app ends, as with a reset by email.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const currentSessionId = getAdminSessionId(request);
    if (admin.impersonator) {
      return errorResponse("Return to your own account to change a password.", 403);
    }
    if (!currentSessionId) {
      return errorResponse("Open the admin panel in a browser to change your password.", 400);
    }

    const input = schema.parse(superjson.parse(await request.text()));
    const now = new Date();
    // Counted apart from sign-in failures, so wrong guesses here never lock the sign-in page.
    const failureKey = `password-change:${admin.id}`;

    const outcome = await db.transaction().execute(async (trx) => {
      // Serializes attempts, so parallel guesses cannot all slip under the limit.
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${`admin-${failureKey}`}, 0))`.execute(trx);

      const recentFailures = await trx
        .selectFrom("adminLoginFailures")
        .select("attemptedAt")
        .where("email", "=", failureKey)
        .where("attemptedAt", ">", new Date(now.getTime() - LOCKOUT_WINDOW_MS))
        .limit(MAX_FAILED_ATTEMPTS)
        .execute();
      if (recentFailures.length >= MAX_FAILED_ATTEMPTS) return "locked" as const;

      const row = await trx
        .selectFrom("admins")
        .select("passwordHash")
        .where("id", "=", admin.id)
        .forUpdate()
        .executeTakeFirstOrThrow();

      if (!(await compare(input.currentPassword, row.passwordHash))) {
        await trx
          .insertInto("adminLoginFailures")
          .values({ email: failureKey, ipAddress: getClientIp(request), attemptedAt: now })
          .execute();
        return "wrong" as const;
      }
      if (input.newPassword === input.currentPassword) return "same" as const;

      // Whole seconds, because a cookie's issue time carries no milliseconds and the one
      // re-issued below must not fall before the cutoff.
      const cutoff = new Date(Math.floor(now.getTime() / 1000) * 1000);
      await trx
        .updateTable("admins")
        .set({ passwordHash: await hash(input.newPassword, 10), sessionInvalidatedAt: cutoff, updatedAt: now })
        .where("id", "=", admin.id)
        .execute();

      await revokeAdminSessions(admin.id, currentSessionId, trx);

      await trx
        .updateTable("adminPasswordResets")
        .set({ expiresAt: now })
        .where("adminId", "=", admin.id)
        .where("usedAt", "is", null)
        .where("expiresAt", ">", now)
        .execute();

      await trx
        .updateTable("mcpOauthTokens")
        .set({ revokedAt: now })
        .where("adminId", "=", admin.id)
        .where("revokedAt", "is", null)
        .execute();

      await trx.deleteFrom("adminLoginFailures").where("email", "=", failureKey).execute();
      return "changed" as const;
    });

    if (outcome === "locked") {
      return errorResponse("Too many wrong attempts. Try again in 15 minutes.", 429);
    }
    // Not a 401, which the panel reads as signed out.
    if (outcome === "wrong") return errorResponse("Your current password is not correct.", 400);
    if (outcome === "same") return errorResponse("Choose a password different from your current one.", 400);

    const response = new Response(superjson.stringify({ success: true } satisfies OutputType));
    await setAdminServerSession(response, admin, request, currentSessionId);

    // Awaited: work left running after the response is returned is cut off on this hosting.
    await sendAdminPasswordChangedAlert(admin, request, now, "profile");

    return response;
  } catch (error) {
    if (error instanceof NotAuthenticatedError) return errorResponse("Not authenticated", 401);
    if (error instanceof ForbiddenError) return errorResponse(error.message, 403);
    if (error instanceof ZodError) return errorResponse(error.errors[0]?.message ?? "Check the form and try again.", 400);
    console.error("Admin password change failed:", error);
    return errorResponse("Could not change your password. Try again in a moment.", 500);
  }
}