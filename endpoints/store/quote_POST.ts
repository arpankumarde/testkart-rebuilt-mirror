import superjson from "superjson";
import { orderItemDiscount } from "../../helpers/cartCouponStackServer";
import { db } from "../../helpers/db";
import { isSoloKind, storeBasketProblem, storeLineKey } from "../../helpers/storeCheckoutPricing";
import { loadStoreItems, loadStorePublicCodes, quoteStoreCheckout, requireStoreStudent } from "../../helpers/storeCheckoutServer";
import { storeErrorResponse, storeJson, StoreRefusal } from "../../helpers/teacherStore";
import { schema, type OutputType } from "./quote_POST.schema";

/** Prices a TeachApp store cart, or a single item, for its checkout page. Reads only. */
export async function handle(request: Request) {
  try {
    const { user, store } = await requireStoreStudent(request);
    const input = schema.parse(superjson.parse(await request.text()));
    const basketProblem = storeBasketProblem(input.items);
    if (basketProblem) throw new StoreRefusal(basketProblem, 400);

    const items = await loadStoreItems(db, { store, userId: user.id, items: input.items });
    const buyable = items.filter((item) => item.problem === null);
    const priced = await quoteStoreCheckout({ store, userId: user.id, items: buyable, code: input.code || null });
    const publicCodes = await loadStorePublicCodes(store.teacherId, buyable);
    const applied = new Set(priced.autoOffers.map((o) => o.code));

    return storeJson({
      items: items.map((item) => ({
        kind: item.kind,
        id: item.id,
        planId: item.planId,
        price: item.price,
        discount: item.problem
          ? 0
          : isSoloKind(item.kind)
            ? priced.discountAmount
            : Number(orderItemDiscount(priced, storeLineKey(item)).discountAmount),
        problem: item.problem,
      })),
      subtotal: priced.subtotal,
      offers: priced.autoOffers.map((o) => ({ code: o.code, amount: o.discountAmount })),
      code: priced.chosen ? { code: priced.chosen.code, amount: priced.chosen.discountAmount } : null,
      codeError: priced.chosenError,
      codeNotNeeded: priced.chosenAlreadyAuto,
      discount: priced.discountAmount,
      total: priced.payable,
      publicCodes: publicCodes.filter((c) => !applied.has(c.code)).map(({ id: _id, ...c }) => c),
    } satisfies OutputType);
  } catch (error) {
    return storeErrorResponse(error);
  }
}