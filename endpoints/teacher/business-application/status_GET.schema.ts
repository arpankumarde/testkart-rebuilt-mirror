import { z } from "zod";
import superjson from "superjson";
import type { BusinessApplicationStatus } from "../../../helpers/businessApplication";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  application: {
    id: number;
    status: BusinessApplicationStatus;
    createdAt: Date;
    offer: {
      id: number;
      name: string;
      price: number;
      durationDays: number;
      billingCycle: string;
      platformFeePercentage: number;
    } | null;
  } | null;
};

export const getTeacherBusinessApplicationStatus = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/business-application/status`, {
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