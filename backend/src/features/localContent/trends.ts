import { YOUTUBE_SHORTS_MAX_SEC, YOUTUBE_TRENDS_MAX } from "./localContent.config.js";
import { fetchMostPopularFI, type YtVideo } from "./clients/youtube.js";
import { localParts } from "./hours.js";
import * as repo from "./localContent.repo.js";
import type { Trend } from "./localContent.types.js";
import { EVERGREEN_TRENDS } from "./trends.evergreen.js";

/** Shorts candidates (0 < duration ≤ 180 s), most viewed first, capped. */
export function youtubeTrends(videos: YtVideo[]): Trend[] {
  return videos
    .filter((v) => v.title && v.durationSec > 0 && v.durationSec <= YOUTUBE_SHORTS_MAX_SEC)
    .sort((a, b) => b.viewCount - a.viewCount)
    .slice(0, YOUTUBE_TRENDS_MAX)
    .map((v) => ({
      label: v.title,
      source: "youtube_fi" as const,
      ref: `https://www.youtube.com/watch?v=${encodeURIComponent(v.id)}`,
      note: `${v.viewCount} views; tags: ${v.tags.slice(0, 5).join(", ") || "none"}`,
    }));
}

/** Evergreen + YouTube FI; evergreen only when the key is missing or YouTube fails (R7.4). */
export async function buildTrends(
  key: string | undefined,
  fetchVideos: (key: string) => Promise<YtVideo[]> = fetchMostPopularFI,
): Promise<Trend[]> {
  if (!key) {
    console.warn("trends: YOUTUBE_API_KEY missing, evergreen only");
    return EVERGREEN_TRENDS;
  }
  try {
    const yt = youtubeTrends(await fetchVideos(key));
    if (yt.length === 0) console.warn("trends: no YouTube FI Shorts candidates, evergreen only");
    return [...EVERGREEN_TRENDS, ...yt];
  } catch (e) {
    console.error("trends: YouTube failed, evergreen only", e);
    return EVERGREEN_TRENDS;
  }
}

/** Today's Trends, built once per Helsinki day and cached in trend_snapshots; never throws. */
export async function getTrends(now: Date): Promise<Trend[]> {
  try {
    const day = localParts(now, "Europe/Helsinki").date;
    const cached = await repo.getTrendSnapshot(day);
    if (cached) return cached;
    const trends = await buildTrends(process.env.YOUTUBE_API_KEY || undefined);
    await repo.saveTrendSnapshot(day, trends).catch((e) => console.error("trends: snapshot save failed", e));
    return trends;
  } catch (e) {
    console.error("trends: snapshot unavailable, evergreen only", e);
    return EVERGREEN_TRENDS;
  }
}
