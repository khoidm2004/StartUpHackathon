import { test } from "node:test";
import assert from "node:assert/strict";
import { nextReset, quotaDay } from "./quota.js";

test("quota day and reset follow Helsinki midnight (winter and summer)", () => {
  assert.equal(quotaDay(new Date("2026-12-10T21:30:00Z")), "2026-12-10");
  assert.equal(quotaDay(new Date("2026-12-10T22:30:00Z")), "2026-12-11");
  assert.equal(nextReset(new Date("2026-12-10T21:30:00Z")).toISOString(), "2026-12-10T22:00:00.000Z");
  assert.equal(nextReset(new Date("2026-12-10T22:30:00Z")).toISOString(), "2026-12-11T22:00:00.000Z");
  assert.equal(nextReset(new Date("2026-07-01T10:00:00Z")).toISOString(), "2026-07-01T21:00:00.000Z");
});
