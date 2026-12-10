import type { Format, Lang, TriggerType } from "./localContent.types.js";

export const LOOKAHEAD_DAYS = 14;
export const SLOTS: Record<Format, number> = { post: 3, video: 3 }; // daily Ready-made caps, filled in key order (D4)
export const READY_MADE_LANGS: Lang[] = ["fi", "en"]; // D16
export const TOP_EVENTS = 5;
export const DAILY_GENERATIONS = 3; // per client IP per Helsinki day (D11)
export const YOUTUBE_TIMEOUT_MS = 10_000, YOUTUBE_SHORTS_MAX_SEC = 180, YOUTUBE_TRENDS_MAX = 10; // D19
export const EVERGREEN_TTL_DAYS = 7;
export const COLD_MIN_C = -5,
  RAIN_MM = 2,
  LATE_NIGHT_LOCAL_HOUR = 21,
  ASSUMED_EVENT_HOURS = 3;
export const CAPTION_MAX_CHARS = 600, VIDEO_IDEA_MAX_CHARS = 1500, DESCRIPTION_MAX_CHARS = 500;
export const SCRAPE_RENDER_TZ = "America/New_York"; // observed 2026-12-09 (research.md §9); Task 0 may change it
export const EVENT_PAGES = [
  {
    key: "liiga-ilves",
    url: "https://liiga.fi/en/schedule/?joukkue=ilves",
    kind: "liiga",
    homeTeam: "Ilves",
    venue: "Nokia Arena",
    timesIn: "render",
  },
  {
    key: "liiga-tappara",
    url: "https://liiga.fi/en/schedule/?joukkue=tappara",
    kind: "liiga",
    homeTeam: "Tappara",
    venue: "Nokia Arena",
    timesIn: "render",
  },
  {
    key: "nokia-arena",
    url: "https://nokiaarena.fi/en/events/",
    kind: "venue",
    venue: "Nokia Arena",
    timesIn: "local",
  },
  {
    key: "tampere-talo",
    url: "https://www.tampere-talo.fi/en/event-calendar/",
    kind: "venue",
    venue: "Tampere-talo",
    timesIn: "local",
  },
] as const;
export const MODELS = { extract: "openai/gpt-oss-20b", text: "openai/gpt-oss-120b" };
export const COST_USD = { text: 0 };
export const PREFERRED_TAGS: Record<TriggerType, string[]> = {
  pre_game: ["combo", "game-day"],
  late_night: ["late-night", "share"],
  cozy_weather: ["comfort", "hot"],
};

export type EventPage = (typeof EVENT_PAGES)[number];