import type { BADGE } from "@/components/chatbot/chatbotTheme";
import type { CallLevel } from "@/lib/callingApi";

/** Transfer Team: each level's badge colour (Transfer Team, Team Structure) */
export const LEVEL_TONE: Record<CallLevel, keyof typeof BADGE> = {
  tier1: "green",
  tier2: "blue",
  tier3: "navy",
  hod: "orange",
  super_hod: "red",
  admin: "grey",
  super_admin: "amber",
};
