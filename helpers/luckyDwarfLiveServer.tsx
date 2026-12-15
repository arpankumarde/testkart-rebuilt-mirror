import { loadActiveCampaign } from "./spinWinViewer";

/** Whether a lucky dwarf campaign is running now, for the cached homepage data. */
export const isLuckyDwarfLive = async (): Promise<boolean> => (await loadActiveCampaign("dwarfs")) !== undefined;
