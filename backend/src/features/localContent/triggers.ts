import {
  ASSUMED_EVENT_HOURS,
  LATE_NIGHT_LOCAL_HOUR,
  LOOKAHEAD_DAYS,
} from "./localContent.config.js";
import {
  isOpenAnyTimeBetween,
  isOpenAt,
  isOpenOnDate,
  localParts,
  zonedTimeToUtc,
} from "./hours.js";
import type { BusinessProfile, LocalEvent, TriggerType, WeatherCondition } from "./localContent.types.js";

export type Match = {
  signalKey: string;
  trigger: TriggerType;
  event?: LocalEvent;
  weather?: WeatherCondition;
  publish_at: string;
  expires_at: string | null;
};

function maxDate(a: Date, b: Date): Date {
  return a.getTime() >= b.getTime() ? a : b;
}

function eventSignalKey(e: LocalEvent): string {
  return `event:${e.page_key}:${e.url}`;
}

function weatherSignalKey(w: WeatherCondition): string {
  return `weather:${w.date}`;
}

function weatherSortTime(w: WeatherCondition, tz: string): number {
  return zonedTimeToUtc(w.date, "10:00", tz).getTime();
}

export function matchTriggers(
  p: BusinessProfile,
  events: LocalEvent[],
  weather: WeatherCondition[],
  now: Date,
): Match[] {
  const tz = p.timezone;
  const matches: Match[] = [];
  const lookahead = new Date(now.getTime() + LOOKAHEAD_DAYS * 24 * 3600_000);
  const soon = new Date(now.getTime() + 3600_000);

  for (const e of events) {
    const start = new Date(e.starts_at);
    if (start < now || start > lookahead) continue;

    if (e.category === "sports") {
      const from = new Date(start.getTime() - 2 * 3600_000);
      if (!isOpenAnyTimeBetween(p.opening_hours, tz, from, start)) continue;
      const publish = maxDate(new Date(start.getTime() - 24 * 3600_000), soon);
      matches.push({
        signalKey: eventSignalKey(e),
        trigger: "pre_game",
        event: e,
        publish_at: publish.toISOString(),
        expires_at: start.toISOString(),
      });
      continue;
    }

    if (e.category === "concerts" || e.category === "festivals") {
      const end = e.ends_at
        ? new Date(e.ends_at)
        : new Date(start.getTime() + ASSUMED_EVENT_HOURS * 3600_000);
      const endParts = localParts(end, tz);
      const startParts = localParts(start, tz);
      const qualifies =
        endParts.hour >= LATE_NIGHT_LOCAL_HOUR || endParts.date > startParts.date;
      if (!qualifies) continue;
      const afterShow = new Date(end.getTime() + 30 * 60_000);
      if (!isOpenAt(p.opening_hours, tz, afterShow)) continue;
      const publish = maxDate(new Date(start.getTime() - 6 * 3600_000), soon);
      matches.push({
        signalKey: eventSignalKey(e),
        trigger: "late_night",
        event: e,
        publish_at: publish.toISOString(),
        expires_at: end.toISOString(),
      });
    }
  }

  for (const w of weather) {
    if (!isOpenOnDate(p.opening_hours, w.date, tz)) continue;
    const publish = maxDate(zonedTimeToUtc(w.date, "10:00", tz), soon);
    const nextDay = zonedTimeToUtc(w.date, "00:00", tz);
    const dayEnd = new Date(nextDay.getTime() + 24 * 3600_000);
    matches.push({
      signalKey: weatherSignalKey(w),
      trigger: "cozy_weather",
      weather: w,
      publish_at: publish.toISOString(),
      expires_at: dayEnd.toISOString(),
    });
  }

  matches.sort((a, b) => {
    const ta =
      a.event?.starts_at ??
      (a.weather ? weatherSortTime(a.weather, tz).toString() : a.publish_at);
    const tb =
      b.event?.starts_at ??
      (b.weather ? weatherSortTime(b.weather, tz).toString() : b.publish_at);
    return new Date(ta).getTime() - new Date(tb).getTime();
  });

  return matches;
}