import { YOUTUBE_TIMEOUT_MS } from "../localContent.config.js";
import { readVendorError } from "./httpError.js";

export type YtVideo = { id: string; title: string; tags: string[]; viewCount: number; durationSec: number };

/** ISO 8601 duration (PT1M30S, P0D) → seconds; NaN if unparsable. */
export function parseIsoDuration(iso: string): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  if (!m || iso === "P" || iso.endsWith("T")) return NaN;
  const [, d, h, min, sec] = m.map((x) => Number(x ?? 0));
  return d * 86400 + h * 3600 + min * 60 + sec;
}

/** Most-popular videos in Finland: all categories, then 26 (Howto & Style) and 24 (Entertainment); each call isolated. */
export async function fetchMostPopularFI(key: string): Promise<YtVideo[]> {
  const out = new Map<string, YtVideo>();
  for (const category of [null, "26", "24"]) {
    try {
      const q = new URLSearchParams({
        part: "snippet,contentDetails,statistics",
        chart: "mostPopular",
        regionCode: "FI",
        maxResults: "50",
        key,
      });
      if (category) q.set("videoCategoryId", category);
      const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${q}`, {
        signal: AbortSignal.timeout(YOUTUBE_TIMEOUT_MS),
      });
      if (!res.ok) throw await readVendorError("youtube", res);
      const data = (await res.json()) as {
        items?: Array<{
          id: string;
          snippet?: { title?: string; tags?: string[] };
          contentDetails?: { duration?: string };
          statistics?: { viewCount?: string };
        }>;
      };
      for (const it of data.items ?? []) {
        out.set(it.id, {
          id: it.id,
          title: it.snippet?.title ?? "",
          tags: it.snippet?.tags ?? [],
          viewCount: Number(it.statistics?.viewCount ?? 0),
          durationSec: parseIsoDuration(it.contentDetails?.duration ?? ""),
        });
      }
    } catch (e) {
      console.error("youtube mostPopular", category ?? "all", (e as Error).message); // never log the URL: it holds the key
    }
  }
  return [...out.values()];
}
