import { test } from "node:test";
import assert from "node:assert/strict";
import { findUnknownPrices } from "./priceCheck.js";
import { demoProfile } from "./testFixtures.js";

const offerings = demoProfile.offerings;

test("known prices pass", () => {
  assert.deepEqual(findUnknownPrices("13,90 €", offerings), []);
  assert.deepEqual(findUnknownPrices("€15.90", offerings), []);
  assert.deepEqual(findUnknownPrices("14,5 €", offerings), []);
});

test("unknown price flagged", () => {
  assert.deepEqual(findUnknownPrices("only 12,50 €!", offerings), ["12,50 €"]);
});

test("non-price text ignored", () => {
  assert.deepEqual(findUnknownPrices("save 20 %", offerings), []);
  assert.deepEqual(findUnknownPrices("", offerings), []);
});