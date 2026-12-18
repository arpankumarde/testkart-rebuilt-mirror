import { z } from "zod";
import superjson from "superjson";
import type { StoreEvent } from "./event_GET.schema";

export const schema = z.object({ id: z.coerce.number().int().positive() });

export type InputType = z.infer<typeof schema>;

/** What the student wrote on the registration form. */
export type EventRegistration = { amount?:number;orderId?:number|null; id: number; name: string; email: string; phone: string; createdAt: Date };

/** Newest first. */
export type OutputType = { event: StoreEvent; registrations: EventRegistration[];review?:{orderId:number;name:string;amount:string}[] };

export const getTeacherEventRegistrations = async (query: InputType, init?: RequestInit): Promise<OutputType> => {
  const params = new URLSearchParams({ id: String(query.id) });
  const result = await fetch(`/_api/teacher/events/registrations?${params.toString()}`, {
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