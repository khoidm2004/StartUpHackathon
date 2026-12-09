import { test } from "node:test";
import assert from "node:assert/strict";
import { matchTriggers } from "./triggers.js";
import { demoProfile } from "./testFixtures.js";

const now = new Date("2026-12-10T10:00:00.000Z");

test("pre_game sports match when open before puck drop", () => {
  const events = [
    {
      page_key: "liiga-tappara",
      url: "https://liiga.fi/en/game/x",
      title: "Tappara – KalPa",
      category: "sports" as const,
      starts_at: "2026-12-18T17:30:00.000Z",
      ends_at: null,
      venue_name: "Nokia Arena",
      fetched_at: now.toISOString(),
    },
  ];
  const m = matchTriggers(demoProfile, events, [], now);
  assert.equal(m.length, 1);
  assert.equal(m[0].trigger, "pre_game");
});

test("cozy weather when cold and open", () => {
  const weather = [{ date: "2026-12-11", min_temp_c: -8, precip_mm: 0 }];
  const m = matchTriggers(demoProfile, [], weather, now);
  assert.equal(m[0].trigger, "cozy_weather");
  assert.equal(m[0].publish_at, "2026-12-11T08:00:00.000Z");
});