import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { CHECKOUT_GATEWAY_SETTINGS } from "../../../helpers/checkoutGateway";
import { getCashfreeConfig } from "../../../helpers/cashfree";
import { LIVE_GATEWAY_SETTING } from "../../../helpers/liveGateway";
import { schema, type OutputType } from "./payment-gateway_POST.schema";

/** Switches which gateway takes student one-time payments on the website or in the app, or live class payments on the website. Takes effect on the next checkout. */
export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const { platform, gateway } = schema.parse(superjson.parse(await request.text()));

    if (gateway === "cashfree") getCashfreeConfig();
    if (gateway === "payu" && (!process.env.PAYU_MERCHANT_KEY || !process.env.PAYU_MERCHANT_SALT)) {
      throw new Error("PayU is not configured, so it cannot take payments.");
    }

    const settingKey = platform === "live" ? LIVE_GATEWAY_SETTING : CHECKOUT_GATEWAY_SETTINGS[platform];
    await db
      .insertInto("platformSettings")
      .values({ settingKey, settingValue: gateway, updatedByAdminId: admin.id })
      .onConflict((oc) => oc.column("settingKey").doUpdateSet({ settingValue: gateway, updatedByAdminId: admin.id, updatedAt: new Date() }))
      .execute();
    console.log(`[PaymentGateway] ${admin.fullName} set ${platform === "live" ? "live class" : platform} student checkout to ${gateway}`);

    return new Response(superjson.stringify({ success: true } satisfies OutputType));
  } catch (error) {
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed to update settings" }), { status: 400 });
  }
}
