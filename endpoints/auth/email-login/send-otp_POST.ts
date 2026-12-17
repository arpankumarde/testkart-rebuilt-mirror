import { z } from "zod";
import superjson from "superjson";
import { schema } from "./send-otp_POST.schema";
import { db } from "../../../helpers/db";
import { allAccounts } from "../../../helpers/allAccounts";
import { sendEmail } from "../../../helpers/sendEmail";
import { escapeEmailHtml, getBrandedEmailHtml } from "../../../helpers/emailBaseTemplate";
import { getClientIp } from "../../../helpers/getClientIp";
import { checkOtpSendTurnstile } from "../../../helpers/otpSendTurnstile";
import { generateOtpCode } from "../../../helpers/otpVerifyGuard";
import { checkEmailOtpRateLimit } from "../../../helpers/otpRateLimit";
import { DISPOSABLE_EMAIL_MESSAGE, isDisposableEmail } from "../../../helpers/disposableEmail";
import { getBlockMessageForAll } from "../../../helpers/accountSuspension";
import { storeEmailBrandFor } from "../../../helpers/storeEmail";
import { storeSender } from "../../../helpers/storeEmailBrand";
import { verifyTeachAppCall } from "../../../helpers/teachAppSignature";
import { NEW_ACCOUNT_CHECK_MESSAGE } from "../../../helpers/teacherTurnstileGate";

const OTP_EXPIRATION_MINUTES = 10;

/** For an emailed code asked for with no security check (the Android app has none). */
const EMAIL_CODE_CHECK_MESSAGE =
  "To get a code by email, please sign in on testkart.in. In the app, sign in with your mobile number.";
const MAX_ATTEMPTS = 5;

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
    const { email, turnstileToken } = schema.parse(json);

    // 1. Check if a user exists with this email (optional - not required for signup)
    const accounts = await db
      .selectFrom(allAccounts(db).as("users"))
      .select(["id", "role"])
      .where("email", "=", email)
      .where("emailVerified", "=", true)
      .execute();
    const user = accounts[0];

    // 0. Turnstile challenge - the same bot check the SMS OTP routes use. A code for an address with
    // no verified account would create one, so that send needs a real token, or a TeachApp signature
    // for a teacher store's student (helpers/teacherTurnstileGate). The Expo app (no captcha) keeps
    // its app-header pass only for addresses held by student accounts alone (21 Dec 2026): the code
    // goes to the owner's inbox and cannot create an account, and teacher accounts still need a
    // Turnstile-checked send at verify, so their addresses get no app pass.
    const createsAccount = accounts.length === 0;
    const studentsOnly = !createsAccount && accounts.every((account) => account.role === "student");
    const turnstileResult = await checkOtpSendTurnstile(
      request,
      turnstileToken,
      getClientIp(request),
      createsAccount ? { strict: true, allowTeachApp: true } : { allowAppHeader: studentsOnly }
    );
    if (turnstileResult.status === "invalid") {
      if (createsAccount && !turnstileToken) {
        console.warn(`[new-account-turnstile] refused email login send for a new address (no token)`);
        return new Response(superjson.stringify({ error: NEW_ACCOUNT_CHECK_MESSAGE }), { status: 403 });
      }
      if (!turnstileToken) {
        return new Response(superjson.stringify({ error: EMAIL_CODE_CHECK_MESSAGE }), { status: 403 });
      }
      return new Response(
        superjson.stringify({ error: "Verification failed. Please try again." }),
        { status: 403 }
      );
    }

    const blockedMessage = await getBlockMessageForAll(accounts.map((account) => account.id));
    if (blockedMessage) {
      return new Response(superjson.stringify({ error: blockedMessage }), { status: 403 });
    }

    // Verifying an OTP for an unknown email creates the account, so a throwaway domain stops here.
    if (!user && isDisposableEmail(email)) {
      return new Response(superjson.stringify({ error: DISPOSABLE_EMAIL_MESSAGE }), { status: 400 });
    }

    // 2. Rate limiting: a per-address cooldown and hourly/daily caps, so
    // retries and double taps cannot fan out into a stream of emails.
    const rateLimitResult = await checkEmailOtpRateLimit(db, { email, userId: user?.id });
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

    // A live OTP that already used up its verify attempts stays locked.
    const existingOtp = await db
      .selectFrom("emailOtps")
      .select(["expiresAt", "attempts"])
      .where("email", "=", email)
      .where("verifiedAt", "is", null)
      .orderBy("createdAt", "desc")
      .executeTakeFirst();

    if (existingOtp) {
      if (new Date() < new Date(existingOtp.expiresAt) && existingOtp.attempts >= MAX_ATTEMPTS) {
        return new Response(
          superjson.stringify({
            error: "Too many attempts. Please try again later.",
          }),
          { status: 429 }
        );
      }
    }

    // 3. Generate and store new OTP
    const otpCode = generateOtpCode(6);
    const expiresAt = new Date(Date.now() + OTP_EXPIRATION_MINUTES * 60 * 1000);

    await db
      .insertInto("emailOtps")
      .values({
        userId: user?.id ?? null, // null if no user exists (for signup flow)
        email,
        otpCode, // In a real app, this should be hashed
        expiresAt,
        attempts: 0,
        sendCheck: turnstileResult.status, // helpers/teacherTurnstileGate
      })
      .execute();

    // 4. Send OTP via Email
    const store = await storeEmailBrandFor(request);
    const siteName = store?.name ?? "Testkart";
    const htmlContent = getBrandedEmailHtml({
      title: `Your ${siteName} OTP`,
      preheaderText: `This OTP expires in ${OTP_EXPIRATION_MINUTES} minutes.`,
      audience: user?.role === "student" ? "student" : "neutral",
      eyebrow: "OTP",
      tone: "blue",
      heading: "Your login OTP",
      bodyHtml: `<p style="margin:0;">Enter this OTP to log in to ${escapeEmailHtml(siteName)}. It expires in ${OTP_EXPIRATION_MINUTES} minutes.</p>`,
      codeBlock: otpCode,
      afterCtaHtml: `<p style="margin:0;">Didn't ask for this? You can ignore this email.</p>`,
      store,
    });

    const emailSent = await sendEmail({
      to: email,
      subject: `Your ${siteName} OTP: ${otpCode}`,
      html: htmlContent,
      text: `Your ${siteName} OTP is: ${otpCode}. It expires in ${OTP_EXPIRATION_MINUTES} minutes.`,
      ...storeSender(store),
    });

    if (!emailSent.success) {
      console.error(`Failed to send email OTP to ${email}`, emailSent.error);
      return new Response(
        superjson.stringify({
          error: "Failed to send OTP email. Please try again.",
        }),
        { status: 500 }
      );
    }

    return new Response(
      superjson.stringify({
        success: true,
        message: `OTP sent to ${email}`,
      })
    );
  } catch (error) {
    console.error("Error sending email OTP:", error);
    if (error instanceof z.ZodError) {
      const message = error.errors[0]?.message ?? "Please enter a valid email address.";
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