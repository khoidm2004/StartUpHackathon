import type { Trend } from "./localContent.types.js";

/** Version-controlled short-video formats and Finnish hooks (D19); always offered, also when YouTube fails. */
export const EVERGREEN_TRENDS: Trend[] = [
  "POV: you walk into the restaurant",
  "Day in the life of the kitchen",
  "ASMR cooking and plating",
  "Before / after: raw ingredients to finished dish",
  "What €X gets you (only real menu prices)",
  "Behind the kitchen: prep",
  "Rate the dish",
  "Ingredient origin story",
  "Tutorial: phở broth",
  "Tutorial: fresh rolls (gỏi cuốn)",
  "Seasonal hook: dark Finnish winter (Nov–Feb)",
  "Seasonal hook: Joulu / Christmas (December)",
  "Seasonal hook: Vappu (late April – 1 May)",
  "Seasonal hook: student life (Sep–May)",
  "Local hook: a Tampere event today",
].map((label) => ({ label, source: "evergreen" as const }));
