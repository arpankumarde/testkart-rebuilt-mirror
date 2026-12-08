import { db } from "../../../../helpers/db";
import { getServerUserSession } from "../../../../helpers/getServerUserSession";
import { schema, OutputType } from "./create-mandate_POST.schema";
import superjson from "superjson";
import { createHash } from "crypto";
import { PAYU_MODE } from "../../../../helpers/_publicConfigs";
import { NotAuthenticatedError } from "../../../../helpers/getSetServerSession";
import { newMandateTxnid } from "../../../../helpers/teacherMandate";
import { introOfferPriceForTeacher } from "../../../../helpers/teacherIntroOffer";
import { validatePromoCodeForPlan, applyPromoDiscount, computePromoDiscountAmount } from "../../../../helpers/subscriptionPromoCodes";
import { getOrderClientInfo } from "../../../../helpers/orderClientInfo";
import { mandateLimit, mandateSchedule, planBillingCycle } from "../../../../helpers/subscriptionCycle";
import { findPurchasablePlan } from "../../../../helpers/purchasablePlan";

// The mandate's dates in IST. The server runs on UTC, so between 00:00 and 05:30 IST its date is
// still yesterday, and PayU hides UPI for a mandate whose start date has passed.
function istDate(offsetYears = 0): string {
  const d = new Date(Date.now() + 330 * 60000);
  d.setUTCFullYear(d.getUTCFullYear() + offsetYears);
  return d.toISOString().slice(0, 10);
}

export async function handle(request: Request) {
  try {
    const baseUrl = "https://testkart.in";
    const { user, teacherRole } = await getServerUserSession(request);
    if (user.role !== "teacher" && user.role !== "admin") {
      return new Response(
        superjson.stringify({ error: "Unauthorized access. Only teachers can create mandates." }),
        { status: 403 }
      );
    }
    if (teacherRole === "manager") {
      return new Response(
        superjson.stringify({ error: "Only account owners can access this feature" }),
        { status: 403 }
      );
    }

    const json = superjson.parse(await request.text());
    const { planId, promoCode } = schema.parse(json);

    const PAYU_MERCHANT_KEY = process.env.PAYU_MERCHANT_KEY;
    const PAYU_MERCHANT_SALT = process.env.PAYU_MERCHANT_SALT;

    if (!PAYU_MERCHANT_KEY || !PAYU_MERCHANT_SALT) {
      console.error("PayU merchant key or salt is not configured.");
      throw new Error("Payment gateway is not configured. Please contact support.");
    }

    const responsePayload = await db.transaction().execute(async (trx) => {
      const plan = await findPurchasablePlan(trx, planId, user.id);

      if (!plan) {
        throw new Error("The selected subscription plan is not available.");
      }

      await trx
        .updateTable("subscriptionTransactions")
        .set({ status: "failed" })
        .where("teacherId", "=", user.id)
        .where("status", "=", "pending")
        .execute();

      const txnid = newMandateTxnid();
      const fullPrice = parseFloat(plan.price).toFixed(2);
      const mandateAmount = mandateLimit(plan).toFixed(2);
      const schedule = mandateSchedule(planBillingCycle(plan));

      // The intro offer wins and never stacks: when it applies, a promo code
      // sent with the request is ignored, so it is neither validated nor redeemed.
      const introPrice = await introOfferPriceForTeacher(plan, user.id, trx);
      const introAmount = introPrice !== null && introPrice < Number(plan.price) ? introPrice.toFixed(2) : null;
      const promo = promoCode && introAmount === null
        ? await validatePromoCodeForPlan(trx, promoCode, plan.id, user.id)
        : null;

      if (promo) {
        const discountAmount = computePromoDiscountAmount(Number(plan.price), promo);
        const discountedAmount = applyPromoDiscount(Number(plan.price), promo).toFixed(2);

        await trx
          .insertInto("subscriptionTransactions")
          .values({
            teacherId: user.id,
            planId: plan.id,
            amount: discountedAmount,
            status: "pending",
            paymentMethod: "payu_recurring",
            transactionId: txnid,
            promoCodeId: promo.id,
            discountAmount: String(discountAmount),
            notes: `Promo ${promo.code}: ₹${discountAmount} off this cycle${promo.recurringScope === "every_month" ? ", every renewal" : ""}`,
            ...getOrderClientInfo(request),
          })
          .execute();

        const productInfo = `Mandate for ${plan.name}`.substring(0, 100).replace(/\|/g, " ");
        const firstname = (user.displayName || "Teacher").replace(/\|/g, " ");
        const email = user.email || `${user.mobileNumber}@mail.testkart.in`;

        const siDetails = {
          billingAmount: mandateAmount,
          billingCycle: schedule.billingCycle,
          billingInterval: schedule.billingInterval,
          paymentStartDate: istDate(),
          paymentEndDate: istDate(5),
          billingCurrency: "INR",
        };
        const siDetailsJson = JSON.stringify(siDetails);

        const hashString = `${PAYU_MERCHANT_KEY}|${txnid}|${discountedAmount}|${productInfo}|${firstname}|${email}|||||||||||${siDetailsJson}|${PAYU_MERCHANT_SALT}`;
        const hash = createHash("sha512").update(hashString).digest("hex");

        const payuUrl =
          PAYU_MODE !== "production"
            ? "https://test.payu.in/_payment"
            : "https://secure.payu.in/_payment";

        return {
          key: PAYU_MERCHANT_KEY,
          txnid,
          amount: discountedAmount,
          productinfo: productInfo,
          firstname,
          email,
          phone: user.mobileNumber || "9999999999",
          surl: `${baseUrl}/_api/payment/payu/recurring/mandate-callback`,
          furl: `${baseUrl}/_api/payment/payu/recurring/mandate-callback`,
          hash,
          payuUrl,
          si: "1",
          si_details: siDetailsJson,
          api_version: "7",
        } satisfies OutputType;
      }

      // An intro sign-up is charged the plan's intro price for its first month; the
      // mandate is still authorized up to the plan's mandate limit, so the renewal
      // job charges the full price when the month ends.
      const amount = introAmount ?? fullPrice;

      await trx
        .insertInto("subscriptionTransactions")
        .values({
          teacherId: user.id,
          planId: plan.id,
          amount,
          status: "pending",
          paymentMethod: "payu_recurring",
          transactionId: txnid,
          ...(introAmount !== null ? { notes: `Intro offer: first cycle at ₹${amount}, renews at ₹${fullPrice}` } : {}),
          ...getOrderClientInfo(request),
        })
        .execute();

      const productInfo = `Mandate for ${plan.name}`.substring(0, 100).replace(/\|/g, " ");
      const firstname = (user.displayName || "Teacher").replace(/\|/g, " ");
      const email = user.email || `${user.mobileNumber}@mail.testkart.in`;

      const siDetails = {
        // The plan's mandate limit (at least its price): the most PayU may
        // collect in one debit on later cycles, whatever today's charge is.
        billingAmount: mandateAmount,
        billingCycle: schedule.billingCycle,
        billingInterval: schedule.billingInterval,
        paymentStartDate: istDate(),
        paymentEndDate: istDate(5), // 5 years for flexibility
        billingCurrency: "INR",
      };

      const siDetailsJson = JSON.stringify(siDetails);

      // PayU hashes si_details only under api_version 7; without it the request fails the hash check.
      const hashString = `${PAYU_MERCHANT_KEY}|${txnid}|${amount}|${productInfo}|${firstname}|${email}|||||||||||${siDetailsJson}|${PAYU_MERCHANT_SALT}`;
      const hash = createHash("sha512").update(hashString).digest("hex");

      const payuUrl =
        PAYU_MODE !== "production"
          ? "https://test.payu.in/_payment"
          : "https://secure.payu.in/_payment";

      return {
        key: PAYU_MERCHANT_KEY,
        txnid,
        amount,
        productinfo: productInfo,
        firstname,
        email,
        phone: user.mobileNumber || "9999999999",
        surl: `${baseUrl}/_api/payment/payu/recurring/mandate-callback`,
        furl: `${baseUrl}/_api/payment/payu/recurring/mandate-callback`,
        hash,
        payuUrl,
        si: "1",
        si_details: siDetailsJson,
        api_version: "7",
      } satisfies OutputType;
    });

    return new Response(superjson.stringify(responsePayload));
  } catch (error) {
    console.error("Failed to create mandate:", error);
    if (error instanceof NotAuthenticatedError) {
      return new Response(
        superjson.stringify({ error: "You must be logged in to create a mandate." }),
        { status: 401 }
      );
    }
    const errorMessage =
      error instanceof Error ? error.message : "An unexpected error occurred";
    return new Response(
      superjson.stringify({
        error: "Failed to initiate mandate creation.",
        details: errorMessage,
      }),
      { status: 400 }
    );
  }
}