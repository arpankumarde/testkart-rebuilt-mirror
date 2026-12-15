import { z } from "zod";
import superjson from "superjson";
import { Selectable } from "kysely";
import { SubscriptionPlans } from "../../../helpers/schema";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type AdminPlan = Selectable<SubscriptionPlans> & { activeSubscriberCount: number };
export type OutputType = AdminPlan[];

export const getAdminSubscriptionPlans = async (
  params: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/subscription-plans/list`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};