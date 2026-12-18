import { z } from "zod";
import superjson from "superjson";
import { schema, OutputType } from "./verify-otp_POST.schema";
import { db } from "../../../helpers/db";
import { assignUserSlug } from "../../../helpers/assignUserSlug";
import {
  setServerSession,
  SessionExpirationSeconds,
} from "../../../helpers/getSetServerSession";
import { addTeacherToSalesContacts } from "../../../helpers/addTeacherToSalesContacts";
import { randomUUID } from "crypto";
import { getClientIp } from "../../../helpers/getClientIp";
import { getAccountBlockMessage } from "../../../helpers/accountSuspension";
import {
  checkOtpVerifyLimit,
  claimOtpAttempt,
  recordOtpVerifyFailure,
} from "../../../helpers/otpVerifyGuard";
import { recordSignIn } from "../../../helpers/recordSignIn";
import { sendTemplateEmail } from "../../../helpers/sendTemplateEmail";
import { addContactToAudience } from "../../../helpers/resendContacts";
import {
  createAccountChoiceResponse,
  findLoginAccounts,
  resolveLogin,
  sideFromRoleParam,
} from "../../../helpers/loginAccount";
import { insertAccount, updateAccount } from "../../../helpers/accountRows";
import { claimImportedAccount } from "../../../helpers/importedAccountClaims";
import { allAccounts } from "../../../helpers/allAccounts";
import { storeEmailBrandFor } from "../../../helpers/storeEmail";
import { verifyTeachAppCall } from "../../../helpers/teachAppSignature";
import {
  newAccountCheckRefusal,
  otpSendMayCreateAccount,
  otpSendPassedTurnstile,
  teacherCheckRefusal,
} from "../../../helpers/teacherTurnstileGate";

export async function handle(request: Request) {
  try {
    // A TeachApp store call carries the student's address; verify it before reading the IP.
    await verifyTeachAppCall(request);
    const json = superjson.parse(await request.text());
    const { email, otpCode, role, supportsAccountChoice } = schema.parse(json);
    const ipAddress = getClientIp(request);

    const limitMessage = await checkOtpVerifyLimit(email, ipAddress);
    if (limitMessage) {
      return new Response(superjson.stringify({ error: limitMessage }), { status: 429 });
    }

    // 1. Find the most recent, unverified OTP for this email
    const otpRecord = await db
      .selectFrom("emailOtps")
      .selectAll()
      .where("email", "=", email)
      .where("verifiedAt", "is", null)
      .orderBy("createdAt", "desc")
      .executeTakeFirst();

    if (!otpRecord) {
      return new Response(
        superjson.stringify({ error: "Invalid OTP or request. Please try again." }),
        { status: 400 }
      );
    }

    // 2. Check for expiration
    if (new Date() > new Date(otpRecord.expiresAt)) {
      return new Response(
        superjson.stringify({ error: "OTP has expired. Please request a new one." }),
        { status: 400 }
      );
    }

    // 3. Use up an attempt before comparing, so parallel guesses share the limit
    const storedCode = await claimOtpAttempt("email", otpRecord.id);
    if (storedCode === null) {
      return new Response(
        superjson.stringify({ error: "Too many incorrect attempts. Please request a new OTP." }),
        { status: 400 }
      );
    }

    if (storedCode !== otpCode) {
      await recordOtpVerifyFailure(email, ipAddress);
      return new Response(superjson.stringify({ error: "Invalid OTP code." }), {
        status: 400,
      });
    }

    // 4. OTP is correct: find this side's account, or offer the other side's (helpers/loginAccount)
    const side = sideFromRoleParam(role);
    const resolution = resolveLogin(await findLoginAccounts({ email }, side), supportsAccountChoice ?? false);
    // Signing in to, or creating, a teacher account needs a send that passed Turnstile, and so does any
    // new account (helpers/teacherTurnstileGate). A choice can go either way (sign in to the other side's
    // account, or create one on this side through auth/account-choice), and one of the two sides is
    // always the teacher side, so a choice needs a Turnstile-checked send too.
    const reachesTeacher =
      resolution.kind === "existing"
        ? resolution.account.role === "teacher"
        : resolution.kind === "choice"
          ? true
          : side === "teacher";
    if (
      reachesTeacher &&
      !(await otpSendPassedTurnstile("email", otpRecord.id, { existingAccount: resolution.kind === "existing" }))
    ) {
      return teacherCheckRefusal("email login", "email", otpRecord.id);
    }
    if (resolution.kind === "create" && !(await otpSendMayCreateAccount("email", otpRecord.id, side))) {
      return newAccountCheckRefusal("email login", "email", otpRecord.id);
    }
    if (resolution.kind === "choice") {
      await db.updateTable("emailOtps").set({ verifiedAt: new Date() }).where("id", "=", otpRecord.id).execute();
      const choiceOutput = await createAccountChoiceResponse({
        side,
        otherAccount: resolution.otherAccount,
        identifier: { email },
        method: "email_otp",
      });
      return new Response(superjson.stringify(choiceOutput));
    }
    let user = resolution.kind === "existing" ? resolution.account : undefined;
    if (!user && side === "student") user = (await claimImportedAccount({ email }, "email_otp")) ?? undefined;

    if (user) {
      const blockedMessage = await getAccountBlockMessage(user.id);
      if (blockedMessage) {
        return new Response(superjson.stringify({ error: blockedMessage }), { status: 403 });
      }
    }

    // 5. If no user exists, create a new account (signup flow)
    const isNewUser = !user;
    if (!user) {
      // An account on this side may hold the address without having verified it (mobile sign-ups add it
      // unverified). Creating another would hit the unique email key, and signing into that account on the
      // strength of this code could hand it to whoever owns a mistyped address, so send them to mobile sign-in.
      const unverifiedHolder = await db
        .selectFrom(allAccounts(db).as("account"))
        .select("id")
        .where("email", "=", email)
        .where("role", "=", side)
        .executeTakeFirst();
      if (unverifiedHolder) {
        return new Response(
          superjson.stringify({
            error: "This email is on an account that has not verified it yet. Please sign in with your mobile number.",
          }),
          { status: 409 }
        );
      }

      const newUser = await insertAccount(db, side, {
        displayName: "User",
        email,
        emailVerified: true,
        mobileNumber: null,
        isActive: true,
      });

      const finalDisplayName = `User_${newUser.id}`;
      const avatarUrl = `https://api.dicebear.com/9.x/fun-emoji/png?seed=${newUser.id}`;

      await updateAccount(db, side, newUser.id, { displayName: finalDisplayName, avatarUrl });
      await assignUserSlug(newUser.id, finalDisplayName);

      await db
        .updateTable("emailOtps")
        .set({ userId: newUser.id })
        .where("id", "=", otpRecord.id)
        .execute();

      // Assign free plan to new teacher if applicable
      if (newUser.role === "teacher") {
        try {
          const freePlan = await db
            .selectFrom("subscriptionPlans")
            .select(["id", "durationDays"])
            .where("price", "=", "0")
            .where("isActive", "=", true)
            .executeTakeFirst();

          if (freePlan) {
            const nowTime = new Date();
            let endDate: Date | null = null;

            if (freePlan.durationDays) {
              endDate = new Date(nowTime.getTime() + freePlan.durationDays * 24 * 60 * 60 * 1000);
            }

            await db
              .insertInto("teacherSubscriptions")
              .values({
                teacherId: newUser.id,
                planId: freePlan.id,
                status: "active",
                startDate: nowTime,
                endDate: endDate,
                nextChargeDate: null,
              })
              .execute();
          } else {
            console.warn(
              `No active free plan found (price = 0) for teacher email login signup. Teacher ${newUser.id} registered without subscription.`
            );
          }
        } catch (subErr) {
          console.error("Failed to assign free plan to new teacher:", subErr);
        }
      }

      if (newUser.role === "teacher") {
        await addTeacherToSalesContacts(newUser.id);
      }

      user = {
        ...newUser,
        displayName: finalDisplayName,
        avatarUrl,
      };
    }

    // 6. Create a new session
    const now = Date.now();
    const sessionId = randomUUID();
    await db
      .insertInto("sessions")
      .values({
        id: sessionId,
        userId: user.id,
        createdAt: new Date(now),
        lastAccessed: new Date(now),
        expiresAt: new Date(now + SessionExpirationSeconds * 1000),
      })
      .execute();

    // 7. Mark OTP as verified
    await db
      .updateTable("emailOtps")
      .set({ verifiedAt: new Date(), userId: user.id })
      .where("id", "=", otpRecord.id)
      .execute();

    // 8. Set session cookie on a temp response to extract the JWT token
    const tempResponse = new Response();
    await setServerSession(tempResponse, {
      id: sessionId,
      createdAt: now,
      lastAccessed: now,
    });

    const setCookieHeader = tempResponse.headers.get("Set-Cookie") || "";
    // The cookie format is: <cookieName>=<token>; HttpOnly; ...
    const token = setCookieHeader.split("=").slice(1).join("=").split(";")[0] || "";

    await recordSignIn(request, user.id, isNewUser ? "signup" : "login", "email_otp");

    const response = new Response(
      superjson.stringify({
        user: {
          id: user.id,
          email: user.email,
          displayName: user.displayName,
          avatarUrl: user.avatarUrl,
          role: user.role === "student" ? "student" : user.role,
          mobileNumber: user.mobileNumber,
          mobileVerified: user.mobileVerified,
        },
        token,
      } satisfies OutputType)
    );

    response.headers.set("Set-Cookie", setCookieHeader);

    // New students have only a placeholder name here, so greet them generically.
    // Awaited because Floot drops work left running after the response; never throws.
    if (isNewUser && user.role === "student" && user.email) {
      const studentEmail = user.email;
      const store = await storeEmailBrandFor(request);
      const welcome = store
        ? sendTemplateEmail("welcome_store_student", studentEmail, { storeName: store.name }, { store })
        : sendTemplateEmail("welcome_student", studentEmail, { displayName: "friend", email: studentEmail });
      await Promise.all([
        welcome.then((result) => {
          if (!result.success) console.error(`Failed to send welcome email to ${studentEmail}`);
        }),
        addContactToAudience(studentEmail, "", "student", user.id)
          .then((result) => {
            if (!result.success) console.error("Failed to sync contact to Resend:", result.error);
          })
          .catch((err) => console.error("Failed to sync contact to Resend:", err)),
      ]);
    }

    return response;
  } catch (error) {
    console.error("Error verifying email OTP:", error);
    if (error instanceof z.ZodError) {
      return new Response(superjson.stringify({ error: error.errors }), {
        status: 400,
      });
    }
    const errorMessage = error instanceof Error ? error.message : "An unexpected error occurred.";
    return new Response(superjson.stringify({ error: errorMessage }), {
      status: 500,
    });
  }
}