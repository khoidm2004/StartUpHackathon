import { test } from "node:test";
import assert from "node:assert/strict";
import { fillSlots } from "./slots.js";
import type { Match } from "./triggers.js";
import { demoProfile } from "./testFixtures.js";

const now = new Date("2026-12-10T10:00:00.000Z");

function match(key: string): Match {
  return {
    signalKey: key,
    trigger: "pre_game",
    publish_at: "2026-12-14T16:30:00.000Z",
    expires_at: "2026-12-15T16:30:00.000Z",
    event: {
      page_key: "liiga-ilves",
      url: `https://liiga.fi/en/game/${key}`,
      title: "Game",
      category: "sports",
      starts_at: "2026-12-15T16:30:00.000Z",
      ends_at: null,
      venue_name: "Nokia Arena",
      fetched_at: now.toISOString(),
    },
  };
}

test("2 matches → 6 ready-made ideas", () => {
  const drafts = fillSlots(demoProfile, [match("a"), match("b")], [], now);
  assert.equal(drafts.length, 6);
  assert.equal(drafts.filter((d) => d.format === "video").length, 2);
  assert.equal(drafts.filter((d) => d.format === "post").length, 2);
  assert.equal(drafts.filter((d) => d.format === "brief").length, 2);
  assert.ok(drafts.every((d) => d.origin === "ready_made"));
});

test("0 matches → 6 evergreen with photos for post/video", () => {
  const drafts = fillSlots(demoProfile, [], [], now);
  assert.equal(drafts.length, 6);
  const posts = drafts.filter((d) => d.format === "post");
  assert.ok(posts.every((d) => d.dedupe_key.includes("pho-bo") || d.dedupe_key.includes("banh-mi") || d.dedupe_key.includes("pre-game-combo") || d.dedupe_key.includes("bun-cha")));
});

test("second run with existing dedupe keys → 0", () => {
  const first = fillSlots(demoProfile, [match("a"), match("b")], [], now);
  const existing = first.map((d) => ({
    format: d.format,
    dedupe_key: d.dedupe_key,
    created_at: now.toISOString(),
  }));
  const second = fillSlots(demoProfile, [match("a"), match("b")], existing, now);
  assert.equal(second.length, 0);
});

test("evergreen used 3 days ago skipped", () => {
  const threeDaysAgo = new Date(now.getTime() - 3 * 24 * 3600_000).toISOString();
  const existing = [
    {
      format: "video" as const,
      dedupe_key: "video:evergreen:pho-bo",
      created_at: threeDaysAgo,
    },
  ];
  const drafts = fillSlots(demoProfile, [], existing, now);
  assert.ok(!drafts.some((d) => d.dedupe_key === "video:evergreen:pho-bo"));
});

test("evergreen used 8 days ago allowed", () => {
  const eightDaysAgo = new Date(now.getTime() - 8 * 24 * 3600_000).toISOString();
  const existing = [
    {
      format: "video" as const,
      dedupe_key: "video:evergreen:pho-bo",
      created_at: eightDaysAgo,
    },
  ];
  const drafts = fillSlots(demoProfile, [], existing, now);
  assert.ok(drafts.some((d) => d.dedupe_key === "video:evergreen:pho-bo"));
});