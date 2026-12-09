/**
 * Smoke: scrape liiga-ilves + Groq extract (Task 7 done-when).
 * Run from worktree root: node --env-file=.env scripts/smoke-liiga-extract.mjs
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

// Prefer compiled JS if present
let scrapeMarkdown, chatJson, trimLiigaRows, extractionPrompt, validateExtracted, EVENT_PAGES, MODELS;
try {
  ({ scrapeMarkdown } = await import("../dist/features/localContent/clients/contextdev.js"));
  ({ chatJson } = await import("../dist/features/localContent/clients/groq.js"));
  ({ trimLiigaRows, extractionPrompt, validateExtracted } = await import(
    "../dist/features/localContent/events.js"
  ));
  ({ EVENT_PAGES, MODELS } = await import("../dist/features/localContent/localContent.config.js"));
} catch (e) {
  console.error("Build first: pnpm run build", e.message);
  process.exit(1);
}

const page = EVENT_PAGES.find((p) => p.key === "liiga-ilves");
if (!page) throw new Error("liiga-ilves missing");

const now = new Date();
const from = now;
const to = new Date(now.getTime() + 14 * 864e5);

const apiKey = process.env.CONTEXT_DEV_API_KEY || null;
console.log("scraping", page.url);
const md = await scrapeMarkdown(page.url, apiKey);
console.log("markdown chars", md.length);

const trimmed = trimLiigaRows(md, from, to);
console.log("trimmed lines", trimmed.split("\n").filter(Boolean).length);

const prompt = extractionPrompt(page, trimmed || md, from, to);
const raw = await chatJson(MODELS.extract, prompt);
const { events, dropped, suspect } = validateExtracted(raw, page, md, from, to, now);

console.log(
  JSON.stringify(
    {
      dropped,
      suspect,
      count: events.length,
      events: events.map((e) => ({
        title: e.title,
        starts_at: e.starts_at,
        venue: e.venue,
        url: e.url,
      })),
    },
    null,
    2,
  ),
);

if (events.length < 1) {
  console.error("FAIL: expected at least one home game");
  process.exit(1);
}
console.log("OK");
