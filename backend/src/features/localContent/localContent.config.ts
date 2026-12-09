import type { Format, TriggerType } from "./localContent.types.js";

export const LOOKAHEAD_DAYS = 14;
export const SLOTS: Record<Format, number> = { video: 2, post: 2, brief: 2 }; // fill order: video, post, brief
export const EVERGREEN_TTL_DAYS = 7;
export const COLD_MIN_C = -5,
  RAIN_MM = 2,
  LATE_NIGHT_LOCAL_HOUR = 21,
  ASSUMED_EVENT_HOURS = 3;
export const CAPTION_MAX_CHARS = 600,
  DESCRIPTION_MAX_CHARS = 500,
  PHOTO_MAX_BYTES = 5_242_880;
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
export const MODELS = {
  extract: "openai/gpt-oss-20b",
  text: "openai/gpt-oss-120b",
  clip: "wan2.2-ti2v-5b",
  music: "music_v1",
};
export const COST_USD = { text: 0, clipVerda: 0.11, clipFal: 0.15, musicPer30s: 0.075 }; // ~2 min/clip on RTX PRO 6000 @ ~$3.15/h (Task 0.6)
/** ComfyUI API-format node ids from workflows/wan22_ti2v5b_i2v.api.json (Task 0.6). */
export const COMFY_NODES = {
  image: "56",
  positive: "6",
  seed: "3",
  length: "55",
  width: "55",
  height: "55",
} as const;
export const CLIP_DEFAULTS = {
  width: 704,
  height: 1280,
  length: 121,
} as const;
export const FILM = {
  width: 720,
  height: 1280,
  fps: 30,
  segmentSeconds: 5,
  endCardSeconds: 5,
  musicFadeSeconds: 2,
};
export const CLIP_POLL_MS = 10_000,
  CLIP_MAX_WAIT_MS = 900_000;
export const PREFERRED_TAGS: Record<TriggerType, string[]> = {
  pre_game: ["combo", "game-day"],
  late_night: ["late-night", "share"],
  cozy_weather: ["comfort", "hot"],
};

export type EventPage = (typeof EVENT_PAGES)[number];