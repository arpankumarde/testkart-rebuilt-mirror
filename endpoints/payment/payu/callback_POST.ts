import { db } from "../../../helpers/db";
import { normalizePaymentMode } from "../../../helpers/orderAttribution";
import { schema } from "./callback_POST.schema";
import { createHash } from "crypto";
import crypto from "crypto";
import { sql } from "kysely";
import { SignJWT } from "jose";
import { ensureOrderCompletionSideEffects } from "../../../helpers/ensureOrderCompletionSideEffects";
import { Session, setServerSession, SessionExpirationSeconds } from "../../../helpers/getSetServerSession";
import { sendEmail } from "../../../helpers/sendEmail";
import { emailTemplatesExtra } from "../../../helpers/emailTemplatesExtra";
import { serializeForInlineScript } from "../../../helpers/serializeForInlineScript";
import { extractPayUFailure, isPayUCancellation, type PaymentFailureColumns } from "../../../helpers/extractPayUFailure";
import { paymentFailureReason } from "../../../helpers/paymentFailureReason";
import { findLiveTestSlug } from "../../../helpers/findLiveTestSlug";
import { liveTestPath } from "../../../helpers/liveTestRoutes";
import { PAY_LINK_UDF } from "../../../helpers/payLinkServer";
import { findAttemptOrderId, recordReplacedAttemptAnswer } from "../../../helpers/orderPaymentAttempts";
import { isLiveOrderRef } from "../../../helpers/liveOrderRefs";
import { liveOrderReturnUrl } from "../../../helpers/liveGateway";
import { refundUnfulfilledLiveOrder } from "../../../helpers/liveCourseServer";
import { registerPayuPackageMandate } from "../../../helpers/livePackages";
import { loadStoreOverview } from "../../../helpers/teacherStore";

function isDeepLink(url: string): boolean {
  return url.includes("://") && !url.startsWith("http://") && !url.startsWith("https://");
}

async function createMobileSession(userId: number, now: Date): Promise<string> {
  const sessionId = crypto.randomUUID();
  const sessionExpiresAt = new Date(now.getTime() + SessionExpirationSeconds * 1000);
  await db
    .insertInto("sessions")
    .values({
      id: sessionId,
      userId,
      expiresAt: sessionExpiresAt,
      createdAt: now,
      lastAccessed: now,
    })
    .execute();
  return sessionId;
}

async function generateMobileJwt(sessionId: string, now: Date): Promise<string> {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) throw new Error("JWT_SECRET not configured");
  const encoder = new TextEncoder();
  return new SignJWT({
    id: sessionId,
    createdAt: now.getTime(),
    lastAccessed: now.getTime(),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(encoder.encode(jwtSecret));
}

/**
 * Helper to fetch the most recent non-expired session for a given user.
 * Returns null if no valid session exists.
 */
async function fetchUserSession(userId: number): Promise<Session | null> {
  try {
    const sessionRecord = await db
      .selectFrom("sessions")
      .selectAll()
      .where("userId", "=", userId)
      .where("expiresAt", ">", new Date())
      .orderBy("lastAccessed", "desc")
      .executeTakeFirst();

    if (sessionRecord && sessionRecord.createdAt && sessionRecord.lastAccessed) {
      return {
        id: sessionRecord.id,
        createdAt: new Date(sessionRecord.createdAt).getTime(),
        lastAccessed: new Date(sessionRecord.lastAccessed).getTime(),
        passwordChangeRequired: false,
        impersonatorAdminId: sessionRecord.impersonatorAdminId ?? undefined,
      };
    }
    return null;
  } catch (error) {
    console.error("[PayU Callback] Failed to fetch user session:", error);
    return null;
  }
}

/**
 * A checkout replaced by a newer one is already cancelled when PayU answers for it. Keep that late answer
 * (a cancel, a failure, or money PayU captured) as the order's reason instead of dropping it.
 */
async function recordReplacedOrderReason(txnid: string, columns: PaymentFailureColumns): Promise<void> {
  try {
    await db
      .updateTable("orders")
      .set(columns)
      .where("paymentTransactionId", "=", txnid)
      .where("status", "=", "cancelled")
      .where("paymentGatewayStatus", "is", null)
      .execute();
  } catch (error) {
    console.error(`[PayU Callback] Could not record the reason for replaced order txnid ${txnid}:`, error);
  }
}

export async function handle(request: Request) {
  const baseUrl = "https://testkart.in";
  const PAYU_MERCHANT_KEY = process.env.PAYU_MERCHANT_KEY;
  const PAYU_MERCHANT_SALT = process.env.PAYU_MERCHANT_SALT;

  // Fast-fail on configuration errors
  if (!PAYU_MERCHANT_KEY || !PAYU_MERCHANT_SALT) {
    console.error("[PayU Callback] PayU merchant key or salt not configured");
    return createHtmlResponse({
      status: 'failed',
      txnid: '',
      redirectUrl: `${baseUrl}/cart?error=payment_config`,
    });
  }

  try {
    const formData = await request.formData();
    const data = Object.fromEntries(formData.entries());
    const validatedData = schema.parse(data);

    const {
      status,
      unmappedstatus,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      hash: receivedHash,
      udf1,
      udf2,
      udf3,
      udf4,
      udf5,
      additionalCharges,
    } = validatedData;

    // Build hash string according to PayU documentation
    const hashString = additionalCharges && additionalCharges.trim() !== ""
      ? `${additionalCharges}|${PAYU_MERCHANT_SALT}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${PAYU_MERCHANT_KEY}`
      : `${PAYU_MERCHANT_SALT}|${status}||||||${udf5}|${udf4}|${udf3}|${udf2}|${udf1}|${email}|${firstname}|${productinfo}|${amount}|${txnid}|${PAYU_MERCHANT_KEY}`;
    
    const calculatedHash = createHash("sha512").update(hashString).digest("hex");

    // Fast-fail on invalid hash
    if (calculatedHash.toLowerCase() !== receivedHash.toLowerCase()) {
      console.error(`[PayU Callback] Hash mismatch for txnid ${txnid}`);
      return createHtmlResponse({
        status: 'failed',
        txnid: '', // hash failed, so txnid is unverified input
        redirectUrl: `${baseUrl}/cart?error=invalid_hash`,
      });
    }

    // A signed form payment has no cart or product enrolment. Resolve the receipt
    // through the saved order, never through a client-supplied return URL.
    if(txnid.startsWith("form-")){
      const receipt=await db.selectFrom("orders as o").innerJoin("teachFormResponses as r","r.orderId","o.id")
        .leftJoin("teachForms as f","f.id","r.formId")
        .select(["o.id","o.totalAmount","r.id as responseId","r.formId","r.amount as expected","f.teacherId"])
        .where("o.paymentTransactionId","=",txnid).where("o.paymentMethod","=","payu").executeTakeFirst();
      if(!receipt||Number(amount)!==Number(receipt.totalAmount)||Number(amount)!==Number(receipt.expected)){
        return new Response("Payment details did not match.",{status:400});
      }
      const ok=status==="success";
      const cancelled=isPayUCancellation({status,unmappedstatus});
      if(ok||cancelled||status==="failure"||status==="failed"){
        await db.updateTable("orders").set(ok?{
          status:"completed",paidAt:new Date(),paymentMode:normalizePaymentMode(validatedData.mode)
        }:{status:cancelled?"cancelled":"failed",...extractPayUFailure(validatedData)})
          .where("id","=",receipt.id).where("status","in",ok?["pending","cancelled","failed"]:["pending"])
          .where("refundedAt","is",null).execute();
      }
      // The form lives on the teacher's website, which has its own payment return and does not follow this.
      const host=receipt.teacherId?(await loadStoreOverview(receipt.teacherId).catch(()=>null))?.store?.host:null;
      return Response.redirect(host?"https://"+host+"/forms/"+receipt.formId+"?receipt="+receipt.responseId:baseUrl,303);
    }
    // PayU's reason fields are not covered by the response hash; only the hashed status decides the outcome.
    const failureColumns = extractPayUFailure(validatedData);
    // A payment link (helpers/payLinkServer): someone else paid for the student, so never sign this browser in as them.
    const payLink = udf2 === PAY_LINK_UDF;
    const payStatusUrl = (state: string) => `${baseUrl}/pay-status?status=${state}`;
    // A live class order (website only): no cart to clear, and the student goes back to the class page, which confirms the payment.
    const liveOrder = isLiveOrderRef(txnid);
    const liveReturn = async (orderId: number, fallback: string) =>
      (liveOrder ? await liveOrderReturnUrl(orderId).catch(() => null) : null) ?? fallback;
    // A package's first PayU payment also sets up its autopay mandate; recorded before the package starts.
    const recordPackageMandate = async (orderId: number) => {
      if (!txnid.startsWith("lpk-") || status !== "success") return;
      await registerPayuPackageMandate(orderId, {
        mihpayid: validatedData.mihpayid,
        mode: validatedData.mode,
        siFlag: data.IsStandingInstructionSet,
      }).catch((error) => console.error(`[PayU Callback] Could not record the package mandate of order ${orderId}:`, error));
    };

    // Handle cancellation (Cancel or Back pressed on the PayU page)
    if (isPayUCancellation({ status, unmappedstatus })) {
      const existingOrder = await db
        .updateTable("orders")
        .set({ status: "cancelled", ...failureColumns, paymentMode: normalizePaymentMode(validatedData.mode) })
        .where("paymentTransactionId", "=", txnid)
        .where("status", "=", "pending")
        .returning(["id", "userId"])
        .executeTakeFirst();
      
      if (!existingOrder) {
        await recordReplacedOrderReason(txnid, failureColumns);
        const replacedOrderId = await recordReplacedAttemptAnswer(txnid, failureColumns, false);
        return createHtmlResponse({
          status: 'failed',
          txnid,
          redirectUrl: replacedOrderId !== null ? `${baseUrl}/order/${replacedOrderId}` : `${baseUrl}/cart?error=order_not_found`,
        });
      }

      // Fetch session to preserve user login
      const userSession = payLink ? null : await fetchUserSession(existingOrder.userId);
      // A retried order goes back to its order page, where Retry Payment is, not to the cart.
      const retriedOrder = (await findAttemptOrderId(txnid)) !== null;

      // Deep link flow: redirect to mobile app with cancelled status
      if (udf1 && isDeepLink(udf1)) {
        const deepLinkUrl = new URL(udf1);
        deepLinkUrl.searchParams.set("status", "cancelled");
        deepLinkUrl.searchParams.set("order_id", String(existingOrder.id));
        const response = new Response("Redirecting...", {
          status: 302,
          headers: { Location: deepLinkUrl.toString() },
        });
        if (userSession) {
          await setServerSession(response, userSession);
        }
        return response;
      }

      return createHtmlResponse({
        status: 'cancelled',
        txnid,
        redirectUrl: payLink
          ? payStatusUrl("cancelled")
          : retriedOrder
            ? `${baseUrl}/order/${existingOrder.id}`
            : await liveReturn(existingOrder.id, `${baseUrl}/cart?cancelled=true&order_id=${existingOrder.id}`),
        session: userSession ?? undefined,
      });
    }

    // Determine new status
    const newStatus: "completed" | "failed" = status === "success" ? "completed" : "failed";

    // Single transaction for all database operations
    const result = await db.transaction().execute(async (trx) => {
      // Atomic order claim - only update if status is still 'pending'
      const claimedOrder = await trx
        .updateTable("orders")
        .set(
          newStatus === "failed"
            ? { status: newStatus, ...failureColumns, paymentMode: normalizePaymentMode(validatedData.mode) }
            : {
                status: newStatus,
                paymentMode: normalizePaymentMode(validatedData.mode),
                ...(liveOrder && validatedData.mihpayid ? { gatewayPaymentId: validatedData.mihpayid, paidAt: new Date() } : {}),
              }
        )
        .where("paymentTransactionId", "=", txnid)
        .where("status", "=", "pending")
        .returningAll()
        .executeTakeFirst();

      if (!claimedOrder) {
        return null;
      }

      // Fetch order items once
      const orderItems = await trx
        .selectFrom("orderItems")
        .select(["mockTestId", "courseId", "digitalProductId", "orderId"])
        .where("orderId", "=", claimedOrder.id)
        .execute();

      const mockTestIds = orderItems
        .filter(item => item.mockTestId !== null)
        .map(item => item.mockTestId!);
      
      const courseItems = orderItems
        .filter(item => item.courseId !== null)
        .map(item => item.courseId!);
      
      const digitalProductItems = orderItems
        .filter(item => item.digitalProductId !== null)
        .map(item => item.digitalProductId!);

      // Check for live test early (needed for enrollment even if payment fails to be idempotent)
      let liveTestId: number | null = null;
      if (mockTestIds.length > 0) {
        const liveTest = await trx
          .selectFrom("liveTests")
          .select("id")
          .where("mockTestId", "in", mockTestIds)
          .executeTakeFirst();
        liveTestId = liveTest?.id ?? null;
      }

      // For successful payments, run cleanup and enrollments
      if (status === "success") {
        await Promise.all([
          // An order from a teacher's TeachApp store was paid from that store's cart, not this one.
          liveOrder || claimedOrder.storeId !== null
            ? Promise.resolve()
            : trx
                .deleteFrom("cartItems")
                .where("userId", "=", claimedOrder.userId)
                .execute(),
          mockTestIds.length > 0
            ? trx
                .updateTable("mockTests")
                .set({ studentsEnrolled: sql`students_enrolled + 1` })
                .where("id", "in", mockTestIds)
                .execute()
            : Promise.resolve(),
          courseItems.length > 0
            ? trx
                .insertInto("courseEnrollments")
                .values(
                  courseItems.map(courseId => ({
                    studentId: claimedOrder.userId,
                    courseId: courseId,
                    enrolledAt: new Date(),
                  }))
                )
                .onConflict((oc) =>
                  oc.columns(["studentId", "courseId"]).doNothing()
                )
                .execute()
            : Promise.resolve(),
          digitalProductItems.length > 0
            ? trx
                .insertInto("digitalProductPurchases")
                .values(
                  digitalProductItems.map(productId => ({
                    studentId: claimedOrder.userId,
                    productId: productId,
                    orderId: claimedOrder.id,
                    purchasedAt: new Date(),
                  }))
                )
                .onConflict((oc) =>
                  oc.columns(["studentId", "productId"]).doNothing()
                )
                .execute()
            : Promise.resolve(),
          digitalProductItems.length > 0
            ? trx
                .updateTable("digitalProducts")
                .set((eb) => ({
                  totalPurchases: eb("totalPurchases", "+", 1),
                }))
                .where("id", "in", digitalProductItems)
                .execute()
            : Promise.resolve(),
          mockTestIds.length > 0
            ? trx
                .insertInto("mockTestEnrollments")
                .values(
                  mockTestIds.map(mockTestId => ({
                    studentId: claimedOrder.userId,
                    mockTestId,
                    orderId: claimedOrder.id,
                    enrolledAt: new Date(),
                  }))
                )
                .onConflict((oc) =>
                  oc.columns(["mockTestId", "studentId"]).doNothing()
                )
                .execute()
            : Promise.resolve(),
        ]);

        // Bundle enrollment handling
        if (claimedOrder.bundleId !== null) {
          console.log(`[PayU Callback] Processing bundle enrollment for bundle ${claimedOrder.bundleId}, user ${claimedOrder.userId}`);

          await trx
            .insertInto("bundleEnrollments")
            .values({
              studentId: claimedOrder.userId,
              bundleId: claimedOrder.bundleId,
              orderId: claimedOrder.id,
              enrolledAt: new Date(),
            })
            .onConflict((oc) =>
              oc.columns(["studentId", "bundleId"]).doNothing()
            )
            .execute();

          // Fetch bundle items and create individual enrollments
          const bundleItems = await trx
            .selectFrom("courseBundleItems")
            .select(["itemType", "mockTestId", "courseId", "digitalProductId"])
            .where("bundleId", "=", claimedOrder.bundleId)
            .execute();

          const bundleMockTestIds = bundleItems
            .filter(item => item.itemType === "test" && item.mockTestId !== null)
            .map(item => item.mockTestId!);
          const bundleCourseIds = bundleItems
            .filter(item => item.itemType === "course" && item.courseId !== null)
            .map(item => item.courseId!);
          const bundleDigitalProductIds = bundleItems
            .filter(item => item.itemType === "digital_product" && item.digitalProductId !== null)
            .map(item => item.digitalProductId!);

          await Promise.all([
            bundleMockTestIds.length > 0
              ? trx
                  .insertInto("mockTestEnrollments")
                  .values(
                    bundleMockTestIds.map(mockTestId => ({
                      studentId: claimedOrder.userId,
                      mockTestId,
                      orderId: claimedOrder.id,
                      enrolledAt: new Date(),
                    }))
                  )
                  .onConflict((oc) =>
                    oc.columns(["mockTestId", "studentId"]).doNothing()
                  )
                  .execute()
              : Promise.resolve(),
            bundleMockTestIds.length > 0
              ? trx
                  .updateTable("mockTests")
                  .set({ studentsEnrolled: sql`students_enrolled + 1` })
                  .where("id", "in", bundleMockTestIds)
                  .execute()
              : Promise.resolve(),
            bundleCourseIds.length > 0
              ? trx
                  .insertInto("courseEnrollments")
                  .values(
                    bundleCourseIds.map(courseId => ({
                      studentId: claimedOrder.userId,
                      courseId,
                      enrolledAt: new Date(),
                    }))
                  )
                  .onConflict((oc) =>
                    oc.columns(["studentId", "courseId"]).doNothing()
                  )
                  .execute()
              : Promise.resolve(),
            bundleDigitalProductIds.length > 0
              ? trx
                  .insertInto("digitalProductPurchases")
                  .values(
                    bundleDigitalProductIds.map(productId => ({
                      studentId: claimedOrder.userId,
                      productId,
                      orderId: claimedOrder.id,
                      purchasedAt: new Date(),
                    }))
                  )
                  .onConflict((oc) =>
                    oc.columns(["studentId", "productId"]).doNothing()
                  )
                  .execute()
              : Promise.resolve(),
            bundleDigitalProductIds.length > 0
              ? trx
                  .updateTable("digitalProducts")
                  .set((eb) => ({
                    totalPurchases: eb("totalPurchases", "+", 1),
                  }))
                  .where("id", "in", bundleDigitalProductIds)
                  .execute()
              : Promise.resolve(),
          ]);

          console.log(`[PayU Callback] Bundle enrollment completed for bundle ${claimedOrder.bundleId}, user ${claimedOrder.userId} (${bundleMockTestIds.length} tests, ${bundleCourseIds.length} courses, ${bundleDigitalProductIds.length} digital products)`);
        }

        // Server-side live test enrollment (idempotent)
        if (liveTestId !== null) {
          const existingEnrollment = await trx
            .selectFrom("liveTestEnrollments")
            .select("id")
            .where("studentId", "=", claimedOrder.userId)
            .where("liveTestId", "=", liveTestId)
            .executeTakeFirst();

          if (!existingEnrollment) {
            console.log(`[PayU Callback] Creating live test enrollment for user ${claimedOrder.userId} in live test ${liveTestId}`);
            await trx
              .insertInto("liveTestEnrollments")
              .values({
                studentId: claimedOrder.userId,
                liveTestId: liveTestId,
                paymentOrderId: claimedOrder.id,
              })
              .execute();

            await trx
              .updateTable("liveTests")
              .set({ enrolledCount: sql`enrolled_count + 1` })
              .where("id", "=", liveTestId)
              .execute();

            console.log(`[PayU Callback] Live test enrollment created for user ${claimedOrder.userId} in live test ${liveTestId}`);
          } else {
            console.log(`[PayU Callback] Live test enrollment already exists for user ${claimedOrder.userId} in live test ${liveTestId}`);
          }
        }
      }

      // Fetch student details for potential failure email (needed outside transaction)
      const studentForEmail = await trx
        .selectFrom("students")
        .select(["email", "displayName"])
        .where("id", "=", claimedOrder.userId)
        .executeTakeFirst();

      return { claimedOrder, liveTestId, studentForEmail: studentForEmail ?? null };
    });

    // Handle race condition - order already processed
    if (!result) {
      const existingOrder = await db
        .selectFrom("orders")
        .select(["id", "status", "userId"])
        .where("paymentTransactionId", "=", txnid)
        .executeTakeFirst();

      if (existingOrder) {
        if (existingOrder.status === "cancelled") {
          await recordReplacedOrderReason(txnid, failureColumns);
        }

        // If order is completed, ensure all side effects exist
        if (existingOrder.status === 'completed') {
          console.log(`[PayU Callback] Order ${existingOrder.id} already completed, ensuring side effects exist`);
          await ensureOrderCompletionSideEffects(existingOrder.id);
        }

        await recordPackageMandate(existingOrder.id);
        // Money PayU took for a live class order we already closed goes back in full.
        if (liveOrder && status === "success" && (existingOrder.status === "cancelled" || existingOrder.status === "failed")) {
          await refundUnfulfilledLiveOrder({
            orderId: existingOrder.id,
            reason: `Paid after the order was ${existingOrder.status}.`,
            amount: Number(amount),
          }).catch((error) => console.error(`[PayU Callback] Late live payment refund for order ${existingOrder.id} failed:`, error));
        }
        
        // Fetch session to preserve user login
        const userSession = payLink ? null : await fetchUserSession(existingOrder.userId);
        
        return createHtmlResponse({
          status: existingOrder.status === 'completed' ? 'success' : 'failed',
          txnid,
          redirectUrl: payLink
            ? payStatusUrl(existingOrder.status === "completed" ? "success" : "failed")
            : await liveReturn(existingOrder.id, `${baseUrl}/order/${existingOrder.id}`),
          session: userSession ?? undefined,
        });
      }

      // An attempt a retry has replaced: the order now carries a newer txnid.
      const replacedOrderId = await recordReplacedAttemptAnswer(txnid, failureColumns, status === "success");
      if (replacedOrderId !== null) {
        const replacedOrder = await db
          .selectFrom("orders")
          .select(["id", "userId"])
          .where("id", "=", replacedOrderId)
          .executeTakeFirst();
        const userSession = replacedOrder && !payLink ? await fetchUserSession(replacedOrder.userId) : null;
        return createHtmlResponse({
          status: 'failed',
          txnid,
          redirectUrl: `${baseUrl}/order/${replacedOrderId}`,
          session: userSession ?? undefined,
        });
      }

      return createHtmlResponse({
        status: 'failed',
        txnid,
        redirectUrl: `${baseUrl}/cart?error=order_not_found`,
      });
    }

    const { claimedOrder, liveTestId, studentForEmail } = result;

    if (status === "success") {
      await recordPackageMandate(claimedOrder.id);
      // Run side effects (emails, etc.) for successful payment
      await ensureOrderCompletionSideEffects(claimedOrder.id).catch((error) => {
        console.error(`[PayU Callback] Failed to run side effects for order ${claimedOrder.id}:`, error);
      });
    }

    // Fetch user session for cookie preservation using helper
    const userSession = payLink ? null : await fetchUserSession(claimedOrder.userId);

    // Handle redirects based on result
    if (status === "success") {
      // Deep link flow: create a session, generate JWT, and redirect to mobile app
      if (udf1 && isDeepLink(udf1)) {
        const now = new Date();
        const sessionId = await createMobileSession(claimedOrder.userId, now);
        const jwtToken = await generateMobileJwt(sessionId, now);
        const deepLinkUrl = new URL(udf1);
        deepLinkUrl.searchParams.set("status", "success");
        deepLinkUrl.searchParams.set("order_id", String(claimedOrder.id));
        deepLinkUrl.searchParams.set("txnid", txnid);
        deepLinkUrl.searchParams.set("token", jwtToken);
        const response = new Response("Redirecting...", {
          status: 302,
          headers: { Location: deepLinkUrl.toString() },
        });
        if (userSession) {
          await setServerSession(response, userSession);
        }
        console.log(`[PayU Callback] Deep link success redirect for order ${claimedOrder.id} to ${udf1}`);
        return response;
      }

      if (payLink) {
        return createHtmlResponse({ status: 'success', txnid, redirectUrl: payStatusUrl("success") });
      }

      if (liveOrder) {
        return createHtmlResponse({
          status: 'success',
          txnid,
          redirectUrl: await liveReturn(claimedOrder.id, `${baseUrl}/student/live-teaching`),
          session: userSession ?? undefined,
        });
      }

      // Priority 1: Live tests - enrollment is now done server-side, redirect with params for UI feedback
      if (liveTestId) {
        const liveTestSlug = await findLiveTestSlug(liveTestId).catch(() => null);
        const liveTestUrl = liveTestSlug ? liveTestPath(liveTestSlug) : `/mock-test/live/${liveTestId}`;
        return createHtmlResponse({
          status: 'success',
          txnid,
          redirectUrl: `${baseUrl}${liveTestUrl}?status=success&order_id=${claimedOrder.id}&txnid=${txnid}`,
          session: userSession ?? undefined,
        });
      }

      // Priority 2: Default to dashboard
      return createHtmlResponse({
        status: 'success',
        txnid,
        redirectUrl: `${baseUrl}/student/dashboard?order_id=${claimedOrder.id}&txnid=${txnid}`,
        session: userSession ?? undefined,
      });
    } else {
      const failureReason = paymentFailureReason.describe(failureColumns)?.reason;

      // Payment failed - send failure email (its retry link is for cart orders; live class pages offer their own retry).
      // None for an order on a TeachApp store: the student sees the failure there and has no Testkart cart to go to.
      if (!payLink && !liveOrder && claimedOrder.storeId === null && studentForEmail?.email) {
        const failureEmail = emailTemplatesExtra.paymentFailed(
          studentForEmail.displayName,
          claimedOrder.id,
          Number(claimedOrder.totalAmount)
        );
        try {
          const emailResult = await sendEmail({
            to: studentForEmail.email,
            subject: failureEmail.subject,
            html: failureEmail.html,
            text: failureEmail.text,
          });
          if (emailResult.success) {
            console.log(`[PayU Callback] Payment failure email sent for order ${claimedOrder.id}`);
          } else {
            console.error(`[PayU Callback] Failed to send payment failure email for order ${claimedOrder.id}:`, emailResult.error);
          }
        } catch (err) {
          console.error(`[PayU Callback] Exception sending payment failure email for order ${claimedOrder.id}:`, err);
        }
      }

      // Deep link flow: redirect to mobile app with failed status
      if (udf1 && isDeepLink(udf1)) {
        const deepLinkUrl = new URL(udf1);
        deepLinkUrl.searchParams.set("status", "failed");
        deepLinkUrl.searchParams.set("order_id", String(claimedOrder.id));
        if (failureReason) {
          deepLinkUrl.searchParams.set("reason", failureReason);
        }
        const response = new Response("Redirecting...", {
          status: 302,
          headers: { Location: deepLinkUrl.toString() },
        });
        if (userSession) {
          await setServerSession(response, userSession);
        }
        console.log(`[PayU Callback] Deep link failed redirect for order ${claimedOrder.id} to ${udf1}`);
        return response;
      }

      // Payment failed - preserve session cookie. A retried order goes back to its order page.
      const retriedOrder = !payLink && (await findAttemptOrderId(txnid)) !== null;
      return createHtmlResponse({
        status: 'failed',
        txnid,
        redirectUrl: payLink
          ? `${payStatusUrl("failed")}${failureReason ? `&reason=${failureReason}` : ""}`
          : retriedOrder
            ? `${baseUrl}/order/${claimedOrder.id}`
            : await liveReturn(claimedOrder.id, `${baseUrl}/cart?status=failed&order_id=${claimedOrder.id}${failureReason ? `&reason=${failureReason}` : ""}`),
        session: userSession ?? undefined,
      });
    }
  } catch (error) {
    if (error instanceof Error) {
      console.error("[PayU Callback] Processing failed:", error.message);
    }
    return createHtmlResponse({
      status: 'failed',
      txnid: '',
      redirectUrl: `${baseUrl}/cart?error=processing_failed`,
    });
  }
}

async function createHtmlResponse(params: {
  status: 'success' | 'failed' | 'cancelled';
  txnid: string;
  redirectUrl: string;
  session?: Session;
}): Promise<Response> {
  const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Payment Processing</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      background: hsl(220 20% 98%);
    }
    .container {
      text-align: center;
      padding: 2rem;
    }
    .spinner {
      width: 50px;
      height: 50px;
      border: 4px solid hsl(220 15% 90%);
      border-top-color: hsl(20 100% 70%);
      border-radius: 50%;
      animation: spin 1s linear infinite;
      margin: 0 auto 1rem;
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .message {
      color: hsl(220 10% 20%);
      font-size: 1.1rem;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="spinner"></div>
    <div class="message">Processing payment...</div>
  </div>
  <script>
    (function() {
      const status = ${serializeForInlineScript(params.status)};
      const txnid = ${serializeForInlineScript(params.txnid)};
      const redirectUrl = ${serializeForInlineScript(params.redirectUrl)};
      
      // Check if we're in a popup window
      if (window.opener && !window.opener.closed) {
        // We're in a popup - send message to parent and close
        try {
          window.opener.postMessage({
            type: 'payu_payment_complete',
            status: status,
            txnid: txnid
          }, '*');
          
          // Give the parent a moment to receive the message
          setTimeout(function() {
            window.close();
          }, 500);
        } catch (e) {
          console.error('Failed to communicate with parent window:', e);
          // Fallback to redirect if message fails
          window.location.href = redirectUrl;
        }
      } else {
        // Not in a popup - redirect as before
        window.location.href = redirectUrl;
      }
    })();
  </script>
</body>
</html>
`;

  const response = new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
    },
  });

  // Set session cookie if provided to preserve user login
  if (params.session) {
    await setServerSession(response, params.session);
  }

  return response;
}