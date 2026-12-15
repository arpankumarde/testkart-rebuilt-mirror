import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type OutputType = {
  /** The fee percentage applied to this teacher's sales right now (same rule as real sales). */
  platformFeePercentage: number;
};

export const getTeacherPlatformFeeRate = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/platform-fee`, {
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
