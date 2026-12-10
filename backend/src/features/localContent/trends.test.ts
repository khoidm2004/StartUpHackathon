import { test } from "node:test";
import assert from "node:assert/strict";
import { parseIsoDuration } from "./clients/youtube.js";
import { buildTrends, youtubeTrends } from "./trends.js";
import { EVERGREEN_TRENDS } from "./trends.evergreen.js";

const v = (id: string, durationSec: number, viewCount = 1) => ({ id, title: `t-${id}`, tags: ["a"], viewCount, durationSec });

test("parseIsoDuration", () => {
  assert.equal(parseIsoDuration("PT59S"), 59);
  assert.equal(parseIsoDuration("PT1M30S"), 90);
  assert.equal(parseIsoDuration("PT3M"), 180);
  assert.equal(parseIsoDuration("PT3M1S"), 181);
  assert.equal(parseIsoDuration("PT1H"), 3600);
  assert.equal(parseIsoDuration("P0D"), 0);
  assert.ok(Number.isNaN(parseIsoDuration("")));
  assert.ok(Number.isNaN(parseIsoDuration("PT")));
});

test("youtubeTrends keeps 0 < duration ≤ 180 s, most viewed first", () => {
  const out = youtubeTrends([v("a", 180, 5), v("b", 181, 99), v("c", 0), v("d", Number.NaN), v("e", 30, 50)]);
  assert.deepEqual(out.map((t) => t.label), ["t-e", "t-a"]);
  assert.ok(out.every((t) => t.source === "youtube_fi" && t.ref?.startsWith("https://www.youtube.com/watch?v=")));
});

test("buildTrends falls back to evergreen when the key is missing or the fetch throws", async () => {
  assert.deepEqual(await buildTrends(undefined), EVERGREEN_TRENDS);
  assert.deepEqual(await buildTrends("k", async () => { throw new Error("boom"); }), EVERGREEN_TRENDS);
  const mixed = await buildTrends("k", async () => [v("s", 45), v("l", 600)]);
  assert.equal(mixed.length, EVERGREEN_TRENDS.length + 1);
  assert.equal(mixed.at(-1)?.source, "youtube_fi");
});
