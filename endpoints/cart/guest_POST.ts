import superjson from "superjson";
import { ZodError } from "zod";
import { db } from "../../helpers/db";
import { buildCartQuote, SPIN_COUPON_NEEDS_SIGN_IN, VISITOR_ID } from "../../helpers/cartQuoteServer";
import { loadGuestCart } from "../../helpers/guestCartServer";
import type { ChosenRef } from "../../helpers/cartCouponStackServer";
import { schema, type OutputType } from "./guest_POST.schema";

/** A Spin & Win coupon has one owner, so a visitor has to sign in before it can be checked. */
async function isSpinCoupon(chosen: ChosenRef): Promise<boolean> {
  const row = await db
    .selectFrom("spinCoupons")
    .innerJoin("promoCodes", "promoCodes.id", "spinCoupons.promoCodeId")
    .select("spinCoupons.id")
    .where((eb) =>
      chosen.promoCodeId ? eb("promoCodes.id", "=", chosen.promoCodeId) : eb("promoCodes.code", "=", chosen.code ?? "")
    )
    .executeTakeFirst();
  return !!row;
}

/**
 * A signed-out visitor's cart: the items they picked, priced with teacher
 * offers and the coupon they chose. Public and read-only. Paying still needs a
 * student account, and checkout prices everything again for that account.
 */
export async function handle(request: Request) {
  try {
    const input = schema.parse(superjson.parse(await request.text()));
    const chosen: ChosenRef | null = input.promoCodeId
      ? { promoCodeId: input.promoCodeId }
      : input.code
        ? { code: input.code }
        : null;

    const { items, lines, unavailable } = await loadGuestCart(input.items);
    const quote = await buildCartQuote({ userId: VISITOR_ID, lines, chosen });
    if (chosen && quote.chosenError && (await isSpinCoupon(chosen))) {
      quote.chosenError = SPIN_COUPON_NEEDS_SIGN_IN;
    }

    return new Response(
      superjson.stringify({
        items,
        autoCoupon: quote.autoOffers[0] ?? null,
        autoCoupons: quote.autoOffers,
        quote,
        unavailable,
      } satisfies OutputType)
    );
  } catch (error) {
    if (error instanceof ZodError) {
      return new Response(superjson.stringify({ error: "Invalid input" }), { status: 400 });
    }
    console.error("Failed to price a visitor's cart:", error);
    return new Response(superjson.stringify({ error: "Could not load your cart. Please try again." }), { status: 500 });
  }
}