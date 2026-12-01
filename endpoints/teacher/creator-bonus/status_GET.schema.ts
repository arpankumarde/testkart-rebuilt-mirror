import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type OutputType = { active: boolean };

/** Whether the Creator Bonus is on. The browser keeps the answer for 24 hours. */
export const getTeacherCreatorBonusStatus = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/creator-bonus/status`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};