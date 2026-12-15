import { z } from "zod";
import superjson from "superjson";
import type { OutputType as CampaignView } from "./campaign_GET.schema";
import { SPIN_GAMES } from "../../helpers/spinWinRules";

export const schema = z.object({
  game: z.enum(SPIN_GAMES).default("wheel"),
});

export type InputType = z.input<typeof schema>;

/** The game's campaign running now as the visitor sees it, or null when none is live. */
export type OutputType = {
  active: CampaignView | null;
  /** Set for teachers and admins, who get no campaign whether or not one is live. */
  studentsOnly?: boolean;
};

export const getSpinWinActive = async (params: InputType = {}, init?: RequestInit): Promise<OutputType> => {
  const { game } = schema.parse(params);
  const result = await fetch(`/_api/spin-win/active${game === "wheel" ? "" : `?game=${game}`}`, {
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
