import { z } from "zod";
import superjson from "superjson";
import { schema } from "./send-otp_POST.schema";
import { db } from "../../../helpers/db";
import { allAccounts } from "../../../helpers/allAccounts";
import { sendSMS } from "../../../helpers/sendSMS";
import { getClientIp } from "../../../helpers/getClientIp";
import { checkOtpRateLimit } from "../../../helpers/otpRateLimit";
import { checkOtpSendTurnstile } from "../../../helpers/otpSendTurnstile";
import { generateOtpCode } from "../../../helpers/otpVerifyGuard";
import { getBlockMessageForAll } from "../../../helpers/accountSuspension";
import { verifyTeachAppCall } from "../../../helpers/teachAppSignature";

const OTP_EXPIRATION_MINUTES = 10;

export async function handle(request: Request) {
  try {
    // A TeachApp store call carries the student's address; verify it before reading the IP.
    await verifyTeachAppCall(request);
    let json: unknown;
    try {
      json = superjson.parse(await request.text());
    } catch {
      return new Response(superjson.stringify({ error: "Invalid request." }), { status: 400 });
    }
    const { mobileNumber, turnstileToken } = schema.parse(json);
    const ipAddress = getClientIp(request);

    // 0. Turnstile challenge — the primary defense against the automated
    // SMS-pumping abuse (large rotating pool of numbers/IPs that stayed
    // under the per-number/per-IP caps below). No-ops if
    // TURNSTILE_SECRET_KEY isn't configured yet. The mobile app skips it
    // (see helpers/otpSendTurnstile.tsx).
    const turnstileResult = await checkOtpSendTurnstile(request, turnstileToken, ipAddress);
    if (turnstileResult.status === "invalid") {
      return new Response(
        superjson.stringify({ error: "Verification failed. Please try again." }),
        { status: 403 }
      );
    }

    // 1. Check if a user exists with this mobile number (optional - not required for signup)
    const accounts = await db
      .selectFrom(allAccounts(db).as("users"))
      .select("id")
      .where("mobileNumber", "=", mobileNumber)
      .where("mobileVerified", "=", true)
      .execute();
    const user = accounts[0];

    // Every account on this number is suspended or banned: no SMS, the sign-in would be refused anyway.
    const blockedMessage = await getBlockMessageForAll(accounts.map((account) => account.id));
    if (blockedMessage) {
      return new Response(superjson.stringify({ error: blockedMessage }), { status: 403 });
    }

    // 2. Rate limiting: per-number cooldown/caps and per-IP caps. Every send
    // that clears this check triggers a real, billed SMS, so this is the
    // primary defense against OTP-pumping abuse.
    const rateLimitResult = await checkOtpRateLimit(db, { mobileNumber, ipAddress });
    if (!rateLimitResult.allowed) {
      return new Response(
        superjson.stringify({
          error: rateLimitResult.message,
          retryAfterSeconds: rateLimitResult.retryAfterSeconds,
        }),
        {
          status: 429,
          headers: rateLimitResult.retryAfterSeconds
            ? { "Retry-After": String(rateLimitResult.retryAfterSeconds) }
            : undefined,
        }
      );
    }

    // 3. Generate and store new OTP
    const otpCode = generateOtpCode(4);
    const expiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60 * 1000);

    await db
      .insertInto("mobileOtps")
      .values({
        userId: user?.id ?? null, // null if no user exists (for signup flow)
        mobileNumber,
        otpCode, // In a real app, this should be hashed
        expiresAt,
        attempts: 0,
        ipAddress,
        sendCheck: turnstileResult.status, // helpers/teacherTurnstileGate
      })
      .execute();

    // 4. Send OTP via SMS
    const smsSent = await sendSMS(mobileNumber, otpCode);

    if (!smsSent) {
      console.error(`Failed to send OTP to ${mobileNumber}`);
      return new Response(
        superjson.stringify({
          error: "Failed to send OTP. Please try again.",
        }),
        { status: 500 }
      );
    }

    return new Response(
      superjson.stringify({
        success: true,
        message: `OTP sent to ${mobileNumber}`,
      })
    );
  } catch (error) {
    console.error("Error sending OTP:", error);
    if (error instanceof z.ZodError) {
      const message = error.errors[0]?.message ?? "Please enter a valid 10-digit mobile number.";
      return new Response(superjson.stringify({ error: message }), {
        status: 400,
      });
    }
    return new Response(
      superjson.stringify({ error: "We couldn't send the OTP right now. Please try again." }),
      { status: 500 }
    );
  }
}