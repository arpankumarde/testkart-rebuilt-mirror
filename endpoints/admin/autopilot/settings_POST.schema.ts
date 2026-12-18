import { z } from "zod";
import superjson from "superjson";
import { AUTOPILOT_AI_PROVIDERS, type AutopilotAiProvider } from "../../../helpers/aiModels";

/**
 * What an admin may change: the switches (the whole autopilot, shadow, AI, each channel) and the Tcoin offers (on or
 * off, daily limits, how long the coins last). Message caps, costs and the holdout salt change by migration.
 */
export const schema = z.object({
  enabled: z.boolean().optional(),
  shadow: z.boolean().optional(),
  aiProvider: z.enum(AUTOPILOT_AI_PROVIDERS).optional(),
  /** Per playbook key, merged over the saved values. */
  tcoinExpiryDays: z.record(z.string().regex(/^[a-z_]{1,40}$/), z.number().int().min(1).max(365)).optional(),
  /** Per playbook key, merged over the saved values. dailyLimit null: only the shared daily limit applies. */
  tcoinOffers: z
    .record(
      z.string().regex(/^[a-z_]{1,40}$/),
      z.object({ enabled: z.boolean(), dailyLimit: z.number().int().min(0).max(100000).nullable() })
    )
    .optional(),
  /** The most Tcoins all playbooks together may give in one day. */
  dailyTcoinLimit: z.number().int().min(0).max(100000).optional(),
  /** Per channel, merged over the saved values. */
  channels: z
    .object({ email: z.boolean().optional(), whatsapp: z.boolean().optional(), push: z.boolean().optional() })
    .optional(),
});

export type InputType = z.infer<typeof schema>;

export type OutputType = {
  enabled: boolean;
  shadow: boolean;
  aiProvider: AutopilotAiProvider;
  channels: { email: boolean; whatsapp: boolean; push: boolean };
};

export const postAdminAutopilotSettings = async (body: InputType, init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/admin/autopilot/settings`, {
    method: "POST",
    body: superjson.stringify(body),
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const parsed = superjson.parse<OutputType | { error: string }>(await result.text());
  if (!result.ok || "error" in (parsed as object)) {
    throw new Error((parsed as { error?: string }).error ?? "Could not save the autopilot settings");
  }
  return parsed as OutputType;
};