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

test("2 matches → 3 posts + 3 video ideas (2 ready-made + 1 evergreen each)", () => {
  const drafts = fillSlots(demoProfile, [match("a"), match("b")], [], now);
  assert.equal(drafts.length, 6);
  for (const f of ["post", "video"] as const) {
    const g = drafts.filter((d) => d.format === f);
    assert.equal(g.length, 3);
    assert.equal(g.filter((d) => d.origin === "ready_made").length, 2);
    assert.equal(g.filter((d) => d.origin === "evergreen").length, 1);
  }
});

test("0 matches → 6 evergreen, photos not required", () => {
  const noPhotos = { ...demoProfile, offerings: demoProfile.offerings.map((o) => ({ ...o, photo_path: null })) };
  const drafts = fillSlots(noPhotos, [], [], now);
  assert.equal(drafts.length, 6);
  assert.ok(drafts.every((d) => d.origin === "evergreen"));
});

test("slot mix is one constant", () => {
  const drafts = fillSlots(demoProfile, [], [], now, { post: 1, video: 0 });
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].format, "post");
});

test("second run with existing dedupe keys → 0", () => {
  const first = fillSlots(demoProfile, [match("a"), match("b")], [], now);
  const existing = first.map((d) => ({ format: d.format, dedupe_key: d.dedupe_key, created_at: now.toISOString() }));
  assert.equal(fillSlots(demoProfile, [match("a"), match("b")], existing, now).length, 0);
});

test("evergreen used 3 days ago skipped", () => {
  const at = new Date(now.getTime() - 3 * 24 * 3600_000).toISOString();
  const existing = [{ format: "post" as const, dedupe_key: "post:evergreen:pho-bo", created_at: at }];
  assert.ok(!fillSlots(demoProfile, [], existing, now).some((d) => d.dedupe_key === "post:evergreen:pho-bo"));
});

test("evergreen used 8 days ago allowed", () => {
  const at = new Date(now.getTime() - 8 * 24 * 3600_000).toISOString();
  const existing = [{ format: "post" as const, dedupe_key: "post:evergreen:pho-bo", created_at: at }];
  assert.ok(fillSlots(demoProfile, [], existing, now).some((d) => d.dedupe_key === "post:evergreen:pho-bo"));
});
