import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({submissionId:z.number().int().positive().optional()});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  success: boolean;
  syncedCount: number;
};

export const postSyncSalesContacts = async (
  body: InputType = {},
  init?: RequestInit
): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/sales/contacts/sync`, {
    method: "POST",
    body: superjson.stringify(body),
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