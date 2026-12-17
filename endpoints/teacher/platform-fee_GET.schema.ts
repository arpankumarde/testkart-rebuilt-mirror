import { z } from "zod";
import superjson from "superjson";
import type { EducationFeeAgreementView } from "../../helpers/educationFeeAgreementView";

export const schema = z.object({});

export type OutputType = {
  /** Existing base rate; a separate applicable marketplace agreement may cover eligible educational transactions. */
  platformFeePercentage: number;
  educationAgreement: EducationFeeAgreementView | null;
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
