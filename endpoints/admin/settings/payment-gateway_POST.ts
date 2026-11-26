import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import { CHECKOUT_GATEWAY_SETTING } from "../../../helpers/checkoutGateway";
import { getCashfreeConfig } from "../../../helpers/cashfree";
import { schema, type OutputType } from "./payment-gateway_POST.schema";

/** Switches which gateway takes student one-time payments. Takes effect on the next checkout. */
export async function handle(request: Request) {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const { gateway } = schema.parse(superjson.parse(await request.text()));

    if (gateway === "cashfree") getCashfreeConfig();
    if (gateway === "payu" && (!process.env.PAYU_MERCHANT_KEY || !process.env.PAYU_MERCHANT_SALT)) {
      throw new Error("PayU is not configured, so it cannot take payments.");
    }

    await db
      .insertInto("platformSettings")
      .values({ settingKey: CHECKOUT_GATEWAY_SETTING, settingValue: gateway, updatedByAdminId: admin.id })
      .onConflict((oc) => oc.column("settingKey").doUpdateSet({ settingValue: gateway, updatedByAdminId: admin.id, updatedAt: new Date() }))
      .execute();
    console.log(`[PaymentGateway] ${admin.fullName} set student checkout to ${gateway}`);

    return new Response(superjson.stringify({ success: true } satisfies OutputType));
  } catch (error) {
    return new Response(superjson.stringify({ error: error instanceof Error ? error.message : "Failed to update settings" }), { status: 400 });
  }
}
