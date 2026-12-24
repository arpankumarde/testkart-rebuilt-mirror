import { createHash } from "crypto";
import type { Kysely } from "kysely";
import { db } from "./db";
import type { DB } from "./schema";
import { PAYU_MODE } from "./_publicConfigs";
import { sanitizePayuText } from "./sanitizePayuText";
import type { CheckoutGateway } from "./checkoutGateway";
import { getOrderClientInfo } from "./orderClientInfo";
import { liveBookingPath } from "./liveBookingRoutes";
import { liveCoursePath } from "./liveCourseRules";
import { cycleForOrder } from "./livePackages";
import type { PayuLiveFields } from "./liveCheckout";
import { verifiedTeachAppCall } from "./teachAppSignature";

/*
 * Which gateway takes live class payments (1:1 trials, packages and their renewals, live courses),
 * set in admin Settings (platform_settings "checkout_gateway_live"). A missing or unknown value
 * means Cashfree, which live classes always used before. On the website Cashfree opens as its
 * popup and PayU takes the whole tab to its page and back through /_api/payment/payu/callback.
 * The mobile app only knows Cashfree's live class checkout, so it keeps Cashfree whatever is set.
 * A teacher's TeachApp store always gets PayU, because Cashfree's checkout opens only on addresses
 * registered with Cashfree, and brings the student back to its own page.
 */

export const LIVE_GATEWAY_SETTING = "checkout_gateway_live";
const SITE_ORIGIN = "https://testkart.in";

export async function getConfiguredLiveGateway(): Promise<CheckoutGateway> {
  const row = await db.selectFrom("platformSettings").select("settingValue").where("settingKey", "=", LIVE_GATEWAY_SETTING).executeTakeFirst();
  return row?.settingValue === "payu" ? "payu" : "cashfree";
}

/**
 * Besides stores, only a request clearly from a browser gets PayU; every app build (old ones included)
 * and any unknown client keeps Cashfree. For a store, run verifyTeachAppCall first.
 */
export async function liveGatewayFor(request: Request): Promise<CheckoutGateway> {
  if (verifiedTeachAppCall(request)?.storeId) return "payu";
  if (getOrderClientInfo(request).clientSource !== "web") return "cashfree";
  return getConfiguredLiveGateway();
}

export function assertPayuConfigured(): { key: string; salt: string } {
  const key = process.env.PAYU_MERCHANT_KEY;
  const salt = process.env.PAYU_MERCHANT_SALT;
  if (!key || !salt) throw new Error("Payment gateway is not configured.");
  return { key, salt };
}

const istToday = (offsetYears = 0) => {
  const d = new Date(Date.now() + 330 * 60000);
  d.setUTCFullYear(d.getUTCFullYear() + offsetYears);
  return d.toISOString().slice(0, 10);
};

/**
 * PayU's hosted checkout form for a pending live class order; the browser posts it through
 * /_api/payment/payu/redirect. With `mandate` the payment also registers a PayU autopay mandate
 * (ADHOC: debits of any amount up to maxAmount, each announced by a pre-debit notice), as teacher
 * plans do; PayU then offers only methods that support autopay.
 */
export function buildPayuLiveFields(args: {
  txnid: string;
  amount: number;
  productInfo: string;
  user: { displayName?: string | null; email?: string | null; mobileNumber?: string | null };
  mandate?: { maxAmount: number };
}): PayuLiveFields {
  const { key, salt } = assertPayuConfigured();
  const amount = args.amount.toFixed(2);
  const productinfo = sanitizePayuText(args.productInfo).slice(0, 100);
  const firstname = sanitizePayuText(args.user.displayName || "Student");
  const phone = (args.user.mobileNumber ?? "").replace(/\D/g, "").slice(-10);
  const email = args.user.email ?? `${phone || "student"}@mail.testkart.in`;
  const siDetails = args.mandate
    ? JSON.stringify({
        billingAmount: args.mandate.maxAmount.toFixed(2),
        billingCycle: "ADHOC",
        billingInterval: 1,
        paymentStartDate: istToday(),
        paymentEndDate: istToday(5),
        billingCurrency: "INR",
      })
    : null;
  // PayU hashes si_details only under api_version 7.
  const hash = createHash("sha512")
    .update(`${key}|${args.txnid}|${amount}|${productinfo}|${firstname}|${email}|||||||||||${siDetails ? `${siDetails}|` : ""}${salt}`)
    .digest("hex");
  return {
    ...(siDetails ? { si: "1", si_details: siDetails, api_version: "7" } : {}),
    key,
    txnid: args.txnid,
    amount,
    productinfo,
    firstname,
    email,
    phone: phone.length === 10 ? phone : "9999999999",
    surl: `${SITE_ORIGIN}/_api/payment/payu/callback`,
    furl: `${SITE_ORIGIN}/_api/payment/payu/callback`,
    hash,
    payuUrl: PAYU_MODE !== "production" ? "https://test.payu.in/_payment" : "https://secure.payu.in/_payment",
  };
}

/**
 * Where the PayU callback sends the student after paying for a live class order, or null when the
 * order is not one. The page there reads order_id (or package) and confirms the payment.
 */
export async function liveOrderReturnUrl(orderId: number, exec: Kysely<DB> = db): Promise<string | null> {
  const item = await exec
    .selectFrom("orderItems")
    .leftJoin("teachers", "teachers.id", "orderItems.mentorshipTeacherId")
    .leftJoin("liveCourses", "liveCourses.id", "orderItems.liveCourseId")
    .select(["orderItems.mentorshipTeacherId", "orderItems.liveCourseId", "teachers.slug as teacherSlug", "liveCourses.slug as courseSlug"])
    .where("orderItems.orderId", "=", orderId)
    .where((eb) => eb.or([eb("orderItems.mentorshipTeacherId", "is not", null), eb("orderItems.liveCourseId", "is not", null)]))
    .executeTakeFirst();
  if (item?.mentorshipTeacherId) {
    return `${SITE_ORIGIN}${liveBookingPath({ slug: item.teacherSlug })}?order_id=${orderId}&gateway=payu`;
  }
  if (item?.liveCourseId && item.courseSlug) {
    return `${SITE_ORIGIN}${liveCoursePath(item.courseSlug)}?order_id=${orderId}&gateway=payu`;
  }

  const cycle = await cycleForOrder(exec, orderId);
  if (!cycle) return null;
  const pkg = await exec
    .selectFrom("livePackageCycles")
    .innerJoin("livePackages", "livePackages.id", "livePackageCycles.packageId")
    .innerJoin("teachers", "teachers.id", "livePackages.teacherId")
    .select(["livePackageCycles.cycleNumber", "livePackageCycles.orderId", "livePackages.id as packageId", "teachers.slug"])
    .where("livePackageCycles.id", "=", cycle.id)
    .executeTakeFirst();
  if (pkg && pkg.cycleNumber === 1 && pkg.orderId === orderId) {
    return `${SITE_ORIGIN}${liveBookingPath({ slug: pkg.slug })}?package=${pkg.packageId}&gateway=payu_package`;
  }
  return `${SITE_ORIGIN}/student/live-teaching?order_id=${orderId}&gateway=payu`;
}
