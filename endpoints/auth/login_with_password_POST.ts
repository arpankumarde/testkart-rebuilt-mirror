// adapt this to your database schema
import { db } from "../../helpers/db";
import { allAccounts } from "../../helpers/allAccounts";
import { sql } from "kysely";
import { schema } from "./login_with_password_POST.schema";
import { compare } from "bcryptjs";
import { randomBytes } from "crypto";
import {
  setServerSession,
  SessionExpirationSeconds,
} from "../../helpers/getSetServerSession";
import { User } from "../../helpers/User";
import { getAccountBlockMessage } from "../../helpers/accountSuspension";
import { recordSignIn } from "../../helpers/recordSignIn";
import { createAccountChoiceResponse, sideFromRoleParam } from "../../helpers/loginAccount";
import { verifyTurnstileToken } from "../../helpers/verifyTurnstileToken";
import { getTrustedClientIp } from "../../helpers/trustedClientIp";

// Configuration constants
const RATE_LIMIT_CONFIG = {
  maxFailedAttempts: 5,
  lockoutWindowMinutes: 15,
  lockoutDurationMinutes: 15,
  cleanupProbability: 0.1,
} as const;

// Helper function to safely convert union type to Date
function safeToDate(
  value: string | number | bigint | null | undefined
): Date | null {
  if (value === null || value === undefined) {
    return null;
  }

  if (typeof value === "bigint") {
    // Convert bigint to number (assuming it's a timestamp in milliseconds)
    return new Date(Number(value));
  }

  return new Date(value);
}

export async function handle(request: Request) {
  try {
    const json = await request.json();
    const { email, password, role, supportsAccountChoice, turnstileToken } = schema.parse(json);
    const side = sideFromRoleParam(role);

    // Normalize email to lowercase for consistent handling
    const normalizedEmail = email.toLowerCase();

    // Password sign-in to a teacher account needs a valid Turnstile token (helpers/teacherTurnstileGate).
    // Checked before the password, so it reveals nothing a failed sign-in wouldn't.
    const teacherAccount =
      side === "teacher" ||
      (await db
        .selectFrom("teachers")
        .select("id")
        .where(sql`LOWER(email)`, "=", normalizedEmail)
        .executeTakeFirst()) !== undefined;
    if (teacherAccount) {
      const check = await verifyTurnstileToken(turnstileToken, getTrustedClientIp(request));
      if (check.status !== "valid") {
        console.warn(`[teacher-turnstile] refused password login: ${check.status}`);
        return Response.json(
          { message: "Please complete the security check and try again." },
          { status: 403 }
        );
      }
    }
    const now = new Date();
    const windowStart = new Date(
      now.getTime() - RATE_LIMIT_CONFIG.lockoutWindowMinutes * 60 * 1000
    );

    // Start transaction for atomic rate limiting and session creation
    const result = await db.transaction().execute(async (trx) => {
      // Use PostgreSQL advisory lock to serialize access per email
      // This prevents concurrent processing of the same email address
      // The lock is automatically released when the transaction ends
      await sql`SELECT pg_advisory_xact_lock(hashtextextended(${normalizedEmail},0))`.execute(
        trx
      );

      // Get rate limiting info efficiently - use COUNT and MAX instead of SELECT *
      const rateLimitQuery = await trx
        .selectFrom("loginAttempts")
        .select([
          trx.fn.countAll<number>().as("failedCount"),
          trx.fn.max(trx.dynamic.ref("attemptedAt")).as("lastFailedAt"),
        ])
        .where("email", "=", normalizedEmail)
        .where("success", "=", false)
        .where("attemptedAt", ">=", windowStart)
        .where("attemptedAt", "is not", null) // Ensure null safety
        .executeTakeFirst();

      const { failedCount = 0, lastFailedAt = null } = rateLimitQuery || {};
      const safeLastFailedAt = safeToDate(lastFailedAt);

      // Check if user is locked out
      if (
        rateLimitQuery &&
        failedCount >= RATE_LIMIT_CONFIG.maxFailedAttempts &&
        safeLastFailedAt
      ) {
        const lockoutEnd = new Date(
          safeLastFailedAt.getTime() +
            RATE_LIMIT_CONFIG.lockoutDurationMinutes * 60 * 1000
        );

        if (now < lockoutEnd) {
          const remainingMinutes = Math.ceil(
            (lockoutEnd.getTime() - now.getTime()) / (60 * 1000)
          );
          // DO NOT log blocked attempts to prevent extending lockout indefinitely
          return {
            type: "rate_limited" as const,
            remainingMinutes,
          };
        }
      }

      // Find the account by email (normalized), preferring this side's (helpers/loginAccount)
      const userResults = await trx
        .selectFrom(allAccounts(trx).as("users"))
        .innerJoin("userPasswords", "users.id", "userPasswords.userId")
        .select([
          "users.id",
          "users.email",
          "users.displayName",
          "users.avatarUrl",
          "users.role",
          "users.emailVerified",
          "users.mobileNumber",
          "users.mobileVerified",
          "userPasswords.passwordHash",
        ])
        .where(sql`LOWER(users.email)`, "=", normalizedEmail)
        .orderBy("users.id", "asc")
        .execute();
      const sameSideUser = userResults.find((u) => u.role === side);

      if (userResults.length === 0) {
        // Log failed attempt for non-existent user
        await trx
          .insertInto("loginAttempts")
          .values({
            email: normalizedEmail,
            attemptedAt: now,
            success: false,
          })
          .execute();

        return {
          type: "auth_failed" as const,
        };
      }

      const user = sameSideUser ?? userResults[0];

      // Verify password
      const passwordValid = await compare(password, user.passwordHash);
      if (!passwordValid) {
        // Log failed attempt for invalid password
        await trx
          .insertInto("loginAttempts")
          .values({
            email: normalizedEmail,
            attemptedAt: now,
            success: false,
          })
          .execute();

        return {
          type: "auth_failed" as const,
        };
      }

      const blockedMessage = await getAccountBlockMessage(user.id, trx);
      if (blockedMessage) {
        return { type: "blocked" as const, message: blockedMessage };
      }

      // Only the other side has an account: offer the choice instead of signing in. A password proves
      // the account, not its email, so this needs a verified email.
      if (!sameSideUser && supportsAccountChoice && user.emailVerified && user.email && user.role !== "admin") {
        await trx
          .deleteFrom("loginAttempts")
          .where("email", "=", normalizedEmail)
          .where("success", "=", false)
          .execute();
        return { type: "choice" as const, user };
      }

      // Password is valid - log successful attempt
      await trx
        .insertInto("loginAttempts")
        .values({
          email: normalizedEmail,
          attemptedAt: now,
          success: true,
        })
        .execute();

      // Create session inside the same transaction to ensure atomicity
      const sessionId = randomBytes(32).toString("hex");
      const expiresAt = new Date(
        now.getTime() + SessionExpirationSeconds * 1000
      );

      await trx
        .insertInto("sessions")
        .values({
          id: sessionId,
          userId: user.id,
          createdAt: now,
          lastAccessed: now,
          expiresAt: expiresAt,
        })
        .execute();

      // Reset failed attempts counter by deleting previous failed attempts
      // This preserves audit trail of successful logins
      await trx
        .deleteFrom("loginAttempts")
        .where("email", "=", normalizedEmail)
        .where("success", "=", false)
        .execute();

      return {
        type: "success" as const,
        user,
        sessionId,
        sessionCreatedAt: now,
      };
    });

    // Clean up old login attempts periodically
    // Run cleanup outside transaction to prevent extending transaction time and potential deadlocks
    if (Math.random() < RATE_LIMIT_CONFIG.cleanupProbability) {
      const cleanupBefore = new Date(
        now.getTime() - RATE_LIMIT_CONFIG.lockoutWindowMinutes * 60 * 1000
      );
      try {
        const deleteResult = await db
          .deleteFrom("loginAttempts")
          .where("attemptedAt", "<", cleanupBefore)
          .where("attemptedAt", "is not", null)
          .executeTakeFirst();
      } catch {
        // Don't fail the login if cleanup fails
      }
    }

    // Handle different transaction results
    if (result.type === "rate_limited") {
      return Response.json(
        {
          message: `Too many failed login attempts. Account locked for ${result.remainingMinutes} more minutes.`,
        },
        { status: 429 }
      );
    }

    if (result.type === "auth_failed") {
      return Response.json(
        { message: "Invalid email or password" },
        { status: 401 }
      );
    }

    if (result.type === "blocked") {
      return Response.json({ message: result.message }, { status: 403 });
    }

    if (result.type === "choice") {
      const choiceOutput = await createAccountChoiceResponse({
        side,
        otherAccount: {
          id: result.user.id,
          email: result.user.email,
          displayName: result.user.displayName,
          role: result.user.role,
          avatarUrl: result.user.avatarUrl,
          mobileNumber: result.user.mobileNumber,
          mobileVerified: result.user.mobileVerified,
        },
        identifier: { email: normalizedEmail },
        method: "password",
      });
      return Response.json(choiceOutput);
    }

    // Success case - session was already created in transaction
    const user = result.user;

    // Create response with user data (excluding sensitive information)
    // Map database role to User type role (default 'user' to 'student')
        const userRole: User["role"] = user.role;

    const userData: User = {
      id: user.id,
      email: user.email,
      avatarUrl: user.avatarUrl,
      displayName: user.displayName,
      role: userRole,
    };

    const response = Response.json({
      user: userData,
    });

    // Set session cookie
    await setServerSession(response, {
      id: result.sessionId,
      createdAt: result.sessionCreatedAt.getTime(),
      lastAccessed: result.sessionCreatedAt.getTime(),
    });

    await recordSignIn(request, user.id, "login", "password");

    return response;
  } catch (error) {
    return Response.json({ message: "Authentication failed" }, { status: 400 });
  }
}
