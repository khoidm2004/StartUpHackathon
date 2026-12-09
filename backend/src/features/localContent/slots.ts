import { EVERGREEN_TTL_DAYS, SLOTS } from "./localContent.config.js";
import { localParts } from "./hours.js";
import type { BusinessProfile, Format, Origin, TriggerType, WeatherCondition } from "./localContent.types.js";
import type { Match } from "./triggers.js";

export type Draft = {
  format: Format;
  origin: Origin;
  trigger_type: TriggerType | null;
  signalKey: string;
  dedupe_key: string;
  publish_at: string;
  expires_at: string | null;
  event_id: string | null;
  weather: WeatherCondition | null;
};

const FORMAT_ORDER: Format[] = ["video", "post", "brief"];

type Existing = { format: Format; dedupe_key: string; created_at: string };

function isDedupeBlocked(existing: Existing[], dedupe: string, now: Date): boolean {
  const rows = existing.filter((e) => e.dedupe_key === dedupe);
  if (rows.length === 0) return false;
  if (!dedupe.includes(":evergreen:")) return true;
  const latest = Math.max(...rows.map((r) => new Date(r.created_at).getTime()));
  const ageDays = (now.getTime() - latest) / (24 * 3600_000);
  return ageDays < EVERGREEN_TTL_DAYS;
}

function sameLocalDay(a: Date, b: Date, tz: string): boolean {
  return localParts(a, tz).date === localParts(b, tz).date;
}

function ideasTodayForFormat(
  existing: Existing[],
  format: Format,
  now: Date,
  tz: string,
): number {
  return existing.filter(
    (e) => e.format === format && sameLocalDay(new Date(e.created_at), now, tz),
  ).length;
}

function lastEvergreenUse(existing: Existing[], offeringId: string): number {
  const suffix = `:evergreen:${offeringId}`;
  let latest = 0;
  for (const e of existing) {
    if (e.dedupe_key.endsWith(suffix)) {
      const t = new Date(e.created_at).getTime();
      if (t > latest) latest = t;
    }
  }
  return latest;
}

/** Lower = pick sooner for rotation (stale or never-used last). */
function evergreenPickOrder(
  existing: Existing[],
  offeringId: string,
  now: Date,
): number {
  const last = lastEvergreenUse(existing, offeringId);
  if (last === 0) return Number.MAX_SAFE_INTEGER;
  const ageDays = (now.getTime() - last) / (24 * 3600_000);
  if (ageDays >= EVERGREEN_TTL_DAYS) return last;
  return last + 1; // used inside TTL; deprioritised vs eligible (blocked earlier)
}

export function fillSlots(
  p: BusinessProfile,
  matches: Match[],
  existing: Existing[],
  now: Date,
): Draft[] {
  const drafts: Draft[] = [];
  const tz = p.timezone;

  for (const format of FORMAT_ORDER) {
    const cap = SLOTS[format];
    const alreadyToday = ideasTodayForFormat(existing, format, now, tz);
    if (alreadyToday >= cap) continue;

    let filled = 0;
    const slotsLeft = cap - alreadyToday;

    for (const m of matches) {
      if (filled >= slotsLeft) break;
      const dedupe = `${format}:${m.signalKey}`;
      if (isDedupeBlocked(existing, dedupe, now)) continue;
      drafts.push({
        format,
        origin: "ready_made",
        trigger_type: m.trigger,
        signalKey: m.signalKey,
        dedupe_key: dedupe,
        publish_at: m.publish_at,
        expires_at: m.expires_at,
        event_id: null,
        weather: m.weather ?? null,
      });
      filled++;
    }

    const withPhoto = p.offerings.filter((o) => o.photo_path !== null);
    const pool =
      format === "brief"
        ? [...p.offerings]
        : withPhoto.length > 0
          ? withPhoto
          : [...p.offerings];

    pool.sort(
      (a, b) =>
        evergreenPickOrder(existing, a.id, now) - evergreenPickOrder(existing, b.id, now),
    );

    let evergreenFilled = 0;
    const evergreenCap = slotsLeft - filled;
    for (const offering of pool) {
      if (evergreenFilled >= evergreenCap) break;
      const dedupe = `${format}:evergreen:${offering.id}`;
      if (isDedupeBlocked(existing, dedupe, now)) continue;
      drafts.push({
        format,
        origin: "evergreen",
        trigger_type: null,
        signalKey: `evergreen:${offering.id}`,
        dedupe_key: dedupe,
        publish_at: now.toISOString(),
        expires_at: new Date(now.getTime() + EVERGREEN_TTL_DAYS * 24 * 3600_000).toISOString(),
        event_id: null,
        weather: null,
      });
      evergreenFilled++;
    }
  }

  return drafts;
}