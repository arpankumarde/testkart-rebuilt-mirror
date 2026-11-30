import { z } from "zod";
import superjson from "superjson";
import type { AutopilotChannelStats } from "../../../helpers/autopilotChannelStats";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Dates are YYYY-MM-DD");

/** An IST date range, both days included, at most 366 days long. */
export const schema = z
  .object({ from: day, to: day })
  .refine((value) => !Number.isNaN(Date.parse(value.from)) && !Number.isNaN(Date.parse(value.to)), "Pick valid dates")
  .refine((value) => value.from <= value.to, "The start date must be on or before the end date")
  .refine((value) => (Date.parse(value.to) - Date.parse(value.from)) / 86400000 <= 366, "Pick a range of a year or less");

export type InputType = z.infer<typeof schema>;

export type OutputType = AutopilotChannelStats;

export const getAdminAutopilotChannelStats = async (params: InputType, init?: RequestInit): Promise<OutputType> => {
  const search = new URLSearchParams({ from: params.from, to: params.to });
  const result = await fetch(`/_api/admin/autopilot/channel-stats?${search.toString()}`, {
    method: "GET",
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in (body as object)) {
    throw new Error((body as { error?: string }).error ?? "Could not load the channel figures");
  }
  return body as OutputType;
};