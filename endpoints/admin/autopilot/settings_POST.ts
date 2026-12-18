import { randomBytes } from "crypto";
import superjson from "superjson";
import { db } from "../../../helpers/db";
import { getAdminServerSessionOrThrow } from "../../../helpers/getAdminSession";
import {
  AUTOPILOT_SETTINGS_KEY,
  getAutopilotSettings,
  normalizeAutopilotSettings,
} from "../../../helpers/getAutopilotSettings";
import { schema, OutputType } from "./settings_POST.schema";
import { getClaudeApiKey } from "../../../helpers/claudeText";

/**
 * Admin (autopilot module): the kill switch, shadow mode, each channel's switch,
 * the AI provider for the autopilot's own AI (DeepSeek, Claude or Floot AI), and the
 * Tcoin offers: on or off and a daily limit per playbook, the limit they share, and how
 * many days the coins last. The holdout salt
 * is created once, the first time settings are saved, and never changed here,
 * so holdout membership stays fixed for the life of the autopilot.
 */
export async function handle(request: Request): Promise<Response> {
  try {
    const admin = await getAdminServerSessionOrThrow(request);
    const input = schema.parse(superjson.parse(await request.text()));
    if (input.aiProvider === "claude" && !getClaudeApiKey()) {
      return new Response(superjson.stringify({ error: "Add the Claude API key before switching to Claude" }), { status: 400 });
    }

    const current = await getAutopilotSettings();
    const next = normalizeAutopilotSettings({
      ...current,
      holdoutSalt: current.holdoutSalt || randomBytes(16).toString("hex"),
      ...(input.enabled !== undefined ? { enabled: input.enabled } : {}),
      ...(input.shadow !== undefined ? { shadow: input.shadow } : {}),
      ...(input.aiProvider !== undefined ? { aiProvider: input.aiProvider } : {}),
      ...(input.tcoinExpiryDays !== undefined ? { tcoinExpiryDays: { ...current.tcoinExpiryDays, ...input.tcoinExpiryDays } } : {}),
      ...(input.tcoinOffers !== undefined ? { tcoinOffers: { ...current.tcoinOffers, ...input.tcoinOffers } } : {}),
      ...(input.dailyTcoinLimit !== undefined ? { dailyOfferBudgetRupees: input.dailyTcoinLimit } : {}),
      ...(input.channels !== undefined
        ? {
            channels: {
              ...current.channels,
              ...Object.fromEntries(Object.entries(input.channels).filter(([, value]) => typeof value === "boolean")),
            },
          }
        : {}),
    });

    const value = JSON.stringify(next);
    const updated = await db
      .updateTable("platformSettings")
      .set({ settingValue: value })
      .where("settingKey", "=", AUTOPILOT_SETTINGS_KEY)
      .returning("id")
      .executeTakeFirst();
    if (!updated) {
      await db.insertInto("platformSettings").values({ settingKey: AUTOPILOT_SETTINGS_KEY, settingValue: value }).execute();
    }

    console.log(
      `Autopilot settings changed by admin ${admin.id}: enabled=${next.enabled} shadow=${next.shadow} ai=${next.aiProvider} ` +
        `email=${next.channels.email} whatsapp=${next.channels.whatsapp} push=${next.channels.push} ` +
        `tcoinsPerDay=${next.dailyOfferBudgetRupees} tcoinOffers=${JSON.stringify(next.tcoinOffers)}`
    );
    return new Response(
      superjson.stringify({
        enabled: next.enabled,
        shadow: next.shadow,
        aiProvider: next.aiProvider,
        channels: next.channels,
      } satisfies OutputType)
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not save the autopilot settings";
    const status = /authenticat/i.test(message) ? 401 : /access/i.test(message) ? 403 : 400;
    return new Response(superjson.stringify({ error: message }), { status });
  }
}