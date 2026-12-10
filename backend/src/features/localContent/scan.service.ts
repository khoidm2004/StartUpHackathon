import { COST_USD, EVENT_PAGES, LOOKAHEAD_DAYS, MODELS, READY_MADE_LANGS } from "./localContent.config.js";
import { scrapeMarkdown } from "./clients/contextdev.js";
import { chatJson } from "./clients/groq.js";
import { fetchForecast } from "./clients/metno.js";
import {
  extractionPrompt,
  trimLiigaRows,
  validateExtracted,
} from "./events.js";
import { processIdea } from "./generate.service.js";
import { HttpError } from "./httpError.js";
import * as repo from "./localContent.repo.js";
import type { IdeaInsert } from "./localContent.repo.js";
import type {
  AssetKind,
  BusinessProfile,
  ContentIdea,
  Lang,
  LocalEvent,
  ScanRun,
  WeatherCondition,
} from "./localContent.types.js";
import { buildCta, buildOffer } from "./offer.js";
import { isComplete } from "./profile.schema.js";
import { fillSlots } from "./slots.js";
import { matchTriggers } from "./triggers.js";
import { getTrends } from "./trends.js";
import { toWeatherConditions } from "./weather.js";

function evergreenSeed(dedupe: string): string | undefined {
  const i = dedupe.indexOf(":evergreen:");
  return i >= 0 ? dedupe.slice(i + ":evergreen:".length) : undefined;
}

export async function createAssetsForIdea(idea: ContentIdea, languages: Lang[]): Promise<void> {
  const kind: AssetKind = idea.format === "post" ? "caption" : "brief"; // "brief" = Video Idea text (D17)
  await repo.insertAssets(
    languages.map((language) => ({
      idea_id: idea.id,
      kind,
      language,
      seq: 0,
      provider: "groq",
      model: MODELS.text,
      est_cost_usd: COST_USD.text,
    })),
  );
}

export async function refreshSignals(p: BusinessProfile): Promise<{
  events: LocalEvent[];
  weather: WeatherCondition[];
  events_per_page: Record<string, number>;
  warnings: string[];
}> {
  const now = new Date();
  const from = now;
  const to = new Date(now.getTime() + LOOKAHEAD_DAYS * 864e5);
  const warnings: string[] = [];
  const events_per_page: Record<string, number> = {};
  const allEvents: LocalEvent[] = [];
  const apiKey = process.env.CONTEXT_DEV_API_KEY || null;

  for (const page of EVENT_PAGES) {
    try {
      let md = await scrapeMarkdown(page.url, apiKey);
      if (!md) {
        warnings.push(`scrape:${page.key}:empty`);
        events_per_page[page.key] = 0;
        continue;
      }
      const pageText = md;
      if (page.kind === "liiga") md = trimLiigaRows(md, from, to) || md;
      let raw: unknown;
      try {
        raw = await chatJson(MODELS.extract, extractionPrompt(page, md, from, to));
      } catch (e) {
        warnings.push(`extract:${page.key}:${(e as Error).message.slice(0, 120)}`);
        events_per_page[page.key] = 0;
        continue;
      }
      const { events, dropped, suspect } = validateExtracted(
        raw,
        page,
        pageText,
        from,
        to,
        now,
      );
      if (suspect) warnings.push(`event_page_time_suspect:${page.key}`);
      if (dropped) warnings.push(`dropped:${page.key}:${dropped}`);
      events_per_page[page.key] = events.length;
      allEvents.push(...events);
    } catch (e) {
      warnings.push(`scrape:${page.key}:${(e as Error).message.slice(0, 120)}`);
      events_per_page[page.key] = 0;
    }
  }

  const stored = await repo.upsertEvents(allEvents);
  let weather: WeatherCondition[] = [];
  try {
    const ua =
      process.env.METNO_USER_AGENT ||
      "GEO-local-content/0.1 (demo; contact=owner@localhost)";
    const met = await fetchForecast(p.lat, p.lon, ua);
    weather = toWeatherConditions(met, p.timezone);
  } catch (e) {
    warnings.push(`weather:${(e as Error).message.slice(0, 120)}`);
  }

  return { events: stored, weather, events_per_page, warnings };
}

async function processIdeasSequentially(ids: string[]): Promise<void> {
  for (const id of ids) {
    await processIdea(id);
  }
}

export async function fillToday(companyId: string): Promise<ScanRun> {
  const profile = await repo.getProfile(companyId);
  if (!profile || !isComplete(profile)) {
    throw new HttpError(409, "profile_incomplete");
  }
  const now = new Date();
  await repo.expireIdeas(now);

  const { events, weather, events_per_page, warnings } = await refreshSignals(profile);

  const existing = await repo.existingIdeaKeys(companyId, 30);
  const matches = matchTriggers(profile, events, weather, now);
  const byKey = new Map(events.map((e) => [`${e.page_key}|${e.url}`, e]));
  const drafts = fillSlots(profile, matches, existing, now);

  const inserts: IdeaInsert[] = drafts.map((d) => {
    const match = matches.find((m) => m.signalKey === d.signalKey);
    const event =
      match?.event != null
        ? byKey.get(`${match.event.page_key}|${match.event.url}`) ?? match.event
        : null;
    const seed = evergreenSeed(d.dedupe_key);
    return {
      ...d,
      company_id: companyId,
      event_id: event?.id ?? null,
      weather: match?.weather ?? d.weather,
      offer: buildOffer(profile, d.trigger_type, seed),
      cta: {
        fi: buildCta(profile, d.trigger_type, event, now, "fi"),
        en: buildCta(profile, d.trigger_type, event, now, "en"),
      },
    };
  });

  const ideas = await repo.insertIdeas(inserts);
  const newIds: string[] = [];
  for (const idea of ideas) {
    const assets = await repo.listAssets({ idea_id: idea.id });
    if (assets.length > 0) continue;
    await createAssetsForIdea(idea, READY_MADE_LANGS);
    newIds.push(idea.id);
  }

  const scan = await repo.insertScanRun({
    company_id: companyId,
    events_per_page,
    warnings,
    ideas_created: newIds.length,
  });

  void processIdeasSequentially(newIds);
  return scan;
}

export async function runDaily(): Promise<void> {
  try {
    await getTrends(new Date()); // build today's Trend snapshot once per run (R7.1); never throws
    const profiles = await repo.listCompleteProfiles();
    for (const p of profiles) {
      try {
        await fillToday(p.company_id);
      } catch (e) {
        console.error("runDaily", p.company_id, e);
      }
    }
  } catch (e) {
    console.error("runDaily", e);
  }
}
