import { z } from "zod";
import superjson from "superjson";
import { schema, OutputType } from "./send-otp_POST.schema";
import { db } from "../../../helpers/db";
import { allAccounts } from "../../../helpers/allAccounts";
import { sendEmail } from "../../../helpers/sendEmail";
import { getBrandedEmailHtml } from "../../../helpers/emailBaseTemplate";
import { getClientIp } from "../../../helpers/getClientIp";
import { checkOtpSendTurnstile } from "../../../helpers/otpSendTurnstile";
import { generateOtpCode } from "../../../helpers/otpVerifyGuard";
import { NEW_ACCOUNT_CHECK_MESSAGE } from "../../../helpers/teacherTurnstileGate";
import { verifyTeachAppCall } from "../../../helpers/teachAppSignature";
import { checkTeacherSecondContact } from "../../../helpers/teacherSignupContact";
import { DISPOSABLE_EMAIL_MESSAGE, isDisposableEmail } from "../../../helpers/disposableEmail";

const OTP_EXPIRATION_MINUTES = 10;
const MAX_SEND_ATTEMPTS_PER_HOUR = 5;

export async function handle(request: Request): Promise<Response> {
  try {
    // A TeachApp store call carries the student's address; verify it before reading the body or IP.
    await verifyTeachAppCall(request);
    const json = superjson.parse(await request.text());
    const { email, role, mobileNumber, turnstileToken } = schema.parse(json);

    // 0. Turnstile challenge - the same bot check the SMS OTP routes use.
    // No-ops if TURNSTILE_SECRET_KEY isn't configured. The mobile app skips it
    // (see helpers/otpSendTurnstile.tsx).
    // Every email sign-up needs a real token: the app header can be copied (helpers/teacherTurnstileGate).
    // A student sign-up TeachApp's server signed still passes.
    const turnstileResult = await checkOtpSendTurnstile(
      request,
      turnstileToken,
      getClientIp(request),
      { strict: true, allowTeachApp: role === "student" }
    );
    if (turnstileResult.status === "invalid") {
      if (!turnstileToken) {
        console.warn(`[new-account-turnstile] refused email sign-up send (${role}, no token)`);
        return new Response(superjson.stringify({ error: NEW_ACCOUNT_CHECK_MESSAGE }), { status: 403 });
      }
      return new Response(
        superjson.stringify({ error: "Verification failed. Please try again." }),
        { status: 403 }
      );
    }

    // 1. Check if user already exists
    const existingUser = await db
      .selectFrom(allAccounts(db).as("users"))
      .select("id")
      .where("email", "=", email)
      .executeTakeFirst();

    if (existingUser) {
      return new Response(
        superjson.stringify({
          error: "An account with this email address already exists.",
        }),
        { status: 409 }
      );
    }

    if (isDisposableEmail(email)) {
      return new Response(superjson.stringify({ error: DISPOSABLE_EMAIL_MESSAGE }), { status: 400 });
    }

    const contactError = await checkTeacherSecondContact(role, "mobileNumber", mobileNumber);
    if (contactError) {
      return new Response(superjson.stringify({ error: contactError }), { status: 400 });
    }

    // 2. Rate limiting: Check how many OTPs were sent in the last hour
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    const { count } = await db
      .selectFrom("emailOtps")
      .select(db.fn.count("id").as("count"))
      .where("email", "=", email)
      .where("createdAt", ">", oneHourAgo)
      .executeTakeFirstOrThrow();

    if (Number(count) >= MAX_SEND_ATTEMPTS_PER_HOUR) {
      return new Response(
        superjson.stringify({
          error: "Too many OTP requests. Please try again later.",
        }),
        { status: 429 }
      );
    }

    // 3. Generate and store OTP
    const otpCode = generateOtpCode(6);
    const expiresAt = new Date(
      Date.now() + OTP_EXPIRATION_MINUTES * 60 * 1000
    );

    await db
      .insertInto("emailOtps")
      .values({
        email,
        otpCode,
        expiresAt,
        userId: null, // Null for signup
        sendCheck: turnstileResult.status, // helpers/teacherTurnstileGate
      })
      .execute();

    // 4. Send OTP via Email
    const htmlContent = getBrandedEmailHtml({
      title: "Your Testkart OTP",
      preheaderText: `This OTP expires in ${OTP_EXPIRATION_MINUTES} minutes.`,
      audience: role === "student" ? "student" : "neutral",
      eyebrow: "OTP",
      tone: "blue",
      heading: "Your sign-up OTP",
      bodyHtml: `<p style="margin:0;">Enter this OTP to finish signing up for Testkart. It expires in ${OTP_EXPIRATION_MINUTES} minutes.</p>`,
      codeBlock: otpCode,
      afterCtaHtml: `<p style="margin:0;">Didn't ask for this? You can ignore this email.</p>`,
    });

    const emailSent = await sendEmail({
      to: email,
      subject: `Your Testkart OTP: ${otpCode}`,
      html: htmlContent,
      text: `Your Testkart OTP is: ${otpCode}. It expires in ${OTP_EXPIRATION_MINUTES} minutes.`,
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
        message: "OTP sent successfully.",
      } satisfies OutputType)
    );
  } catch (error) {
    console.error("Error in send-email-otp endpoint:", error);
    if (error instanceof z.ZodError) {
      return new Response(superjson.stringify({ error: error.errors }), {
        status: 400,
      });
    }
    const errorMessage =
      error instanceof Error ? error.message : "An unknown error occurred.";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}