import { z } from "zod";
import superjson from "superjson";
import type { CashfreeCheckoutSession } from "../../helpers/cashfreeCheckout";

export const schema = z.object({
  bundleId: z.number().int().positive(),
  promoCode: z.string().optional(), // Note: promo code logic is not implemented in this version
  /** Pay part of a paid bundle with Tcoins. */
  useTcoins: z.boolean().optional(),
});

export type InputType = z.infer<typeof schema>;

type PayUForm = {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  phone: string;
  surl: string;
  furl: string;
  hash: string;
  payuUrl: string;
};

export type OutputType = {
  success: true;
  isFree: boolean;
  /** PayU's form fields; post them with postPaymentPayuRedirect. */
  paymentData?: PayUForm;
  /** Set instead of paymentData when Cashfree takes payments and the client supports it (startCashfreeOrderPopup). */
  cashfree?: CashfreeCheckoutSession;
};

export const postBundlesPurchase = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/bundles/purchase`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(
      await result.text()
    );
    throw new Error(errorObject.error);
  }

  return superjson.parse<OutputType>(await result.text());
};