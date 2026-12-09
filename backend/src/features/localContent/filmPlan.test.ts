import { test } from "node:test";
import assert from "node:assert/strict";
import { planFilm } from "./filmPlan.js";

const photos = ["a.jpg", "b.jpg"];

test("30s plan structure", () => {
  const segs = planFilm(30, photos);
  const clips = segs.filter((s) => s.type === "clip");
  const pics = segs.filter((s) => s.type === "photo");
  assert.equal(clips.length, 3);
  assert.equal(pics.length, 2);
  assert.equal(segs[segs.length - 1].type, "endcard");
  assert.equal(segs.reduce((n, s) => n + s.seconds, 0), 30);
});

test("60s has 6 clips", () => {
  const segs = planFilm(60, photos);
  assert.equal(segs.filter((s) => s.type === "clip").length, 6);
  assert.equal(segs.reduce((n, s) => n + s.seconds, 0), 60);
});

test("90s has 9 clips", () => {
  const segs = planFilm(90, photos);
  assert.equal(segs.filter((s) => s.type === "clip").length, 9);
  assert.equal(segs.reduce((n, s) => n + s.seconds, 0), 90);
});