import { z } from "zod";
import superjson from "superjson";
import type { BlogSite } from "../blog/list_GET.schema";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type StoreEventSummary = {
  id: number;
  title: string;
  slug: string;
  coverUrl: string | null;
  startsAt: Date;
  endsAt: Date | null;
  registrationClosesAt: Date | null;
  isOnline: boolean;
  venue: string | null;
  /** Null when there is no limit. */
  amount?: number;
  formId?: string | null;
  capacity: number | null;
  published: boolean;
  updatedAt: Date;
  /** How many students registered. */
  registrations: number;
};

/** Latest start first. */
export type OutputType = { site: BlogSite; events: StoreEventSummary[] };

export const getTeacherEventsList = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/events/list`, {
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