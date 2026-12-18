import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type BillingDetails = {
  name: string;
  email: string;
  phone: string;
  address: string;
  lineOne?:string; lineTwo?:string; city?:string; pinCode?:string;
  /** One of INDIAN_STATES. Missing or null on details saved before the state was collected. */
  state?: string | null;
  /** Always "India" when a state is stored. */
  country?: string | null;
  gstin: string | null;
};

export type OutputType = {
  billingDetails: BillingDetails | null;
  invoiceReady?:boolean;
  invoiceProfileRequired?:boolean;
  bankApproved?:boolean;
};

export const getBillingDetails = async (
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/account/billing-details`, {
    method: "GET",
    ...init,
    headers: {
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
