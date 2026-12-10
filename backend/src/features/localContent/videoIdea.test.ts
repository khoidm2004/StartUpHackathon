import { test } from "node:test";
import assert from "node:assert/strict";
import { videoIdeaPrompt } from "./prompts.js";
import { demoProfile } from "./testFixtures.js";
import { chosenTrend, stripTrendLine, videoIdeaProblems } from "./videoIdea.js";

const trends = [
  { label: "ASMR cooking and plating", source: "evergreen" as const },
  { label: "Hockey night", source: "youtube_fi" as const, ref: "https://www.youtube.com/watch?v=x", note: "900 views; tags: none" },
];
const good = [
  "Hook (first 3 seconds): Steam rises from a bowl.",
  "Shots:",
  "1. Close-up of the broth",
  "2. Noodles lifted with chopsticks",
  "3. A guest smiles",
  "On-screen text: Phở night",
  "Caption: Warm up at Phở Tampere.",
  "Offer: Phở bò 15,90 €",
  "Call to Action: Come by: Esimerkkikatu 5 · 11–22",
  "Length: 30 s",
  "Trend: T2",
].join("\n");

test("videoIdeaProblems: valid text → no problems; trend chosen and stripped", () => {
  assert.deepEqual(videoIdeaProblems(good, trends), []);
  assert.equal(chosenTrend(good, trends)?.label, "Hockey night");
  assert.ok(!/Trend:/.test(stripTrendLine(good)));
  assert.ok(videoIdeaProblems(good, trends.slice(0, 1)).includes("trend")); // T2 not listed
});

test("videoIdeaProblems: missing hook, 2 shots, length 90", () => {
  const bad = good
    .replace("Hook (first 3 seconds): Steam rises from a bowl.\n", "")
    .replace("3. A guest smiles\n", "")
    .replace("Length: 30 s", "Length: 90 s");
  const p = videoIdeaProblems(bad, trends);
  assert.ok(p.includes("missing Hook"));
  assert.ok(p.some((x) => x.startsWith("shots 2")));
  assert.ok(p.includes("length outside 15-60 s"));
});

test("videoIdeaPrompt: Company name, request, Trends labelled by source", () => {
  const idea = {
    offer: { offering_ids: ["pho-bo"], text: { fi: "Phở bò 15,90 €", en: "Phở bò 15,90 €" } },
    cta: { fi: "Tervetuloa", en: "Come by" },
    trigger_type: null,
    publish_at: "2026-12-10T10:00:00.000Z",
    description: "promote our pho",
  };
  const prompt = videoIdeaPrompt(demoProfile, "Phở Tampere", idea, null, "fi", trends, "2026-12-10");
  assert.match(prompt, /Business name: Phở Tampere/);
  assert.match(prompt, /promote our pho/);
  assert.match(prompt, /T1 \(evergreen\): ASMR cooking and plating/);
  assert.match(prompt, /T2 \(YouTube FI\): Hockey night/);
  assert.match(prompt, /NOT TikTok trends/);
});
