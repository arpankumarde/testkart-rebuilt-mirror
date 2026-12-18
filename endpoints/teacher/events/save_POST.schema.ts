import { z } from "zod";
import superjson from "superjson";
import { MAX_EVENT_LENGTH, MAX_EVENT_TITLE, MAX_EVENT_VENUE, MAX_JOIN_URL } from "../../../helpers/storeEvents";
import type { OutputType as EventOutput } from "./event_GET.schema";

/** How the details fit together is checked by eventProblem in helpers/storeEvents. */
export const schema = z.object({
  /** Null for a new event. */
  id: z.number().int().positive().nullable(),
  title: z.string().trim().min(1, "Give the event a title.").max(MAX_EVENT_TITLE, `Use a title of up to ${MAX_EVENT_TITLE} characters.`),
  content: z.string().max(MAX_EVENT_LENGTH, "This description is too long. Shorten it and try again."),
  coverKey: z.string().min(1).max(300).nullable(),
  startsAt: z.date(),
  /** Null when the teacher set no end time. */
  endsAt: z.date().nullable(),
  /** Null to close registration when the event starts. */
  registrationClosesAt: z.date().nullable(),
  isOnline: z.boolean(),
  /** Blank until the teacher has one. Kept only for an online event. */
  joinUrl: z.string().trim().max(MAX_JOIN_URL, "This joining link is too long."),
  /** Kept only for an event held in person. */
  venue: z.string().trim().max(MAX_EVENT_VENUE, `Use up to ${MAX_EVENT_VENUE} characters for the venue.`),
  /** Null for no limit. */
  capacity: z.number().int().positive().nullable(),
  amount: z.number().min(0).max(99999).refine(n=>n===0||(n>=1&&Number(n.toFixed(2))===n),"Enter a fee from ₹1 to ₹99,999."),
  published: z.boolean(),
  /** updatedAt of the version being edited, so one person cannot overwrite another's changes. Null for a new event. */
  updatedAt: z.date().nullable(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = EventOutput;

export const postTeacherEventSave = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/events/save`, {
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