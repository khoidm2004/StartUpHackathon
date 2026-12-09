import type { OpeningHours, Weekday } from "./localContent.types.js";

const WEEKDAY_SHORT: Record<string, Weekday> = {
  Mon: "mon",
  Tue: "tue",
  Wed: "wed",
  Thu: "thu",
  Fri: "fri",
  Sat: "sat",
  Sun: "sun",
};

const WEEKDAY_ORDER: Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const UTC_WEEKDAY: Weekday[] = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

function partsFormatter(tz: string): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: tz,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}

function parseParts(at: Date, tz: string) {
  const fmt = partsFormatter(tz);
  const bag: Record<string, string> = {};
  for (const p of fmt.formatToParts(at)) {
    if (p.type !== "literal") bag[p.type] = p.value;
  }
  const weekday = WEEKDAY_SHORT[bag.weekday];
  if (!weekday) throw new Error(`unknown weekday: ${bag.weekday}`);
  const hour = Number(bag.hour);
  const minute = Number(bag.minute);
  const date = `${bag.year}-${bag.month}-${bag.day}`;
  return { weekday, minutes: hour * 60 + minute, date, hour };
}

export function localParts(
  at: Date,
  tz: string,
): { weekday: Weekday; minutes: number; date: string; hour: number } {
  return parseParts(at, tz);
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

function slotCoversMinutes(
  slot: { opens: string; closes: string },
  minutes: number,
  onWeekday: boolean,
): boolean {
  const openM = hhmmToMinutes(slot.opens);
  const closeM = hhmmToMinutes(slot.closes);
  if (slot.closes > slot.opens) {
    return onWeekday && minutes >= openM && minutes < closeM;
  }
  if (onWeekday && minutes >= openM) return true;
  if (!onWeekday && minutes < closeM) return true;
  return false;
}

function prevWeekday(w: Weekday): Weekday {
  const i = WEEKDAY_ORDER.indexOf(w);
  return WEEKDAY_ORDER[(i + 6) % 7];
}

export function isOpenAt(h: OpeningHours, tz: string, at: Date): boolean {
  const { weekday, minutes } = localParts(at, tz);
  for (const slot of h[weekday] ?? []) {
    if (slotCoversMinutes(slot, minutes, true)) return true;
  }
  for (const slot of h[prevWeekday(weekday)] ?? []) {
    if (slot.closes <= slot.opens && slotCoversMinutes(slot, minutes, false)) return true;
  }
  return false;
}

export function isOpenAnyTimeBetween(h: OpeningHours, tz: string, from: Date, to: Date): boolean {
  const start = from.getTime();
  const end = to.getTime();
  for (let t = start; t <= end; t += 15 * 60_000) {
    if (isOpenAt(h, tz, new Date(t))) return true;
  }
  return false;
}

export function isOpenOnDate(h: OpeningHours, date: string, tz: string): boolean {
  const wd = localParts(zonedTimeToUtc(date, "12:00", tz), tz).weekday;
  return (h[wd] ?? []).length > 0;
}

export function zonedTimeToUtc(date: string, hhmm: string, tz: string): Date {
  const targetMin = hhmmToMinutes(hhmm);
  const [y, mo, da] = date.split("-").map(Number);
  const base = Date.UTC(y, mo - 1, da, 0, 0, 0);
  for (let offsetMin = -26 * 60; offsetMin <= 26 * 60; offsetMin++) {
    const candidate = new Date(base + offsetMin * 60_000);
    const p = parseParts(candidate, tz);
    if (p.date === date && p.minutes === targetMin) return candidate;
  }
  throw new Error(`zonedTimeToUtc: no match for ${date} ${hhmm} in ${tz}`);
}

function displayHour(hhmm: string): string {
  const [h, m] = hhmm.split(":").map(Number);
  if (m !== 0) return hhmm;
  return h < 10 ? String(h).padStart(2, "0") : String(h);
}

function formatHourRange(opens: string, closes: string): string {
  return `${displayHour(opens)}–${displayHour(closes)}`;
}

export function todayHoursText(
  h: OpeningHours,
  tz: string,
  now: Date,
  lang: "fi" | "en",
): string {
  const { weekday } = localParts(now, tz);
  const slots = h[weekday] ?? [];
  if (slots.length === 0) {
    return lang === "fi" ? "suljettu tänään" : "closed today";
  }
  const range = formatHourRange(slots[0].opens, slots[0].closes);
  return lang === "fi" ? `auki tänään ${range}` : `open today ${range}`;
}