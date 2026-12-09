import { test } from "node:test";
import assert from "node:assert/strict";
import { isComplete, parseProfile } from "./profile.schema.js";
import { demoProfile } from "./testFixtures.js";

test("demo profile ok", () => {
  const r = parseProfile(demoProfile);
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(isComplete(r.profile), true);
});

test("lat 91 fails", () => {
  const r = parseProfile({ ...demoProfile, lat: 91 });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.lat);
});

test("languages empty fails", () => {
  const r = parseProfile({ ...demoProfile, languages: [] });
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors.languages);
});

test("photo_source_url ftp fails", () => {
  const copy = structuredClone(demoProfile);
  copy.offerings[0].photo_source_url = "ftp://x";
  const r = parseProfile(copy);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.errors["offerings.0.photo_source_url"]);
});

test("salon profile ok", () => {
  const r = parseProfile({
    ...demoProfile,
    business_type: "Salon",
    offerings: [
      {
        id: "haircut",
        name: "Haircut",
        category: "service",
        price_eur: 35,
        tags: [],
        photo_path: null,
        photo_source_url: null,
      },
    ],
  });
  assert.equal(r.ok, true);
  if (r.ok) assert.equal(r.profile.business_type, "salon");
});