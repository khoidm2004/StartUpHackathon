import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCta, buildOffer } from "./offer.js";
import { demoProfile } from "./testFixtures.js";

test("pre_game offer picks combo with price text", () => {
  const offer = buildOffer(demoProfile, "pre_game");
  assert.deepEqual(offer.offering_ids, ["pre-game-combo"]);
  assert.match(offer.text.en, /13,90 €/);
});

test("CTA contains address and today hours", () => {
  const now = new Date("2026-12-10T10:00:00.000Z");
  const en = buildCta(demoProfile, "pre_game", null, now, "en");
  assert.match(en, /Esimerkkikatu 5/);
  assert.match(en, /open today 11–22/);
});