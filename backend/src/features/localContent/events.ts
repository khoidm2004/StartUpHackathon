import { SCRAPE_RENDER_TZ } from "./localContent.config.js";
import type { EventPage } from "./localContent.config.js";
import { localParts, zonedTimeToUtc } from "./hours.js";
import type { EventCategory, LocalEvent } from "./localContent.types.js";

const LIIGA_ROW_RE = /\| \d+\.\w\w (\d{1,2})\.(\d{1,2})\. \|/;

const CATEGORIES = new Set<EventCategory>(["sports", "concerts", "festivals", "other"]);

function dateInWindow(year: number, month: number, day: number, from: Date, to: Date): boolean {
  const t = Date.UTC(year, month - 1, day, 12);
  return t >= from.getTime() && t <= to.getTime();
}

function inferYear(month: number, day: number, from: Date, to: Date): number | null {
  for (const y of [from.getUTCFullYear(), to.getUTCFullYear()]) {
    if (dateInWindow(y, month, day, from, to)) return y;
  }
  return null;
}

export function trimLiigaRows(markdown: string, from: Date, to: Date): string {
  const lines = markdown.split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    const m = line.match(LIIGA_ROW_RE);
    if (!m) continue;
    const month = Number(m[2]);
    const day = Number(m[1]);
    const year = inferYear(month, day, from, to);
    if (year === null) continue;
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const at = new Date(`${iso}T12:00:00Z`);
    if (at >= from && at <= to) kept.push(line);
  }
  return kept.join("\n");
}

export function extractionPrompt(page: EventPage, text: string, from: Date, to: Date): string {
  const fromD = from.toISOString().slice(0, 10);
  const toD = to.toISOString().slice(0, 10);
  const homeHint =
    page.kind === "liiga" && "homeTeam" in page
      ? `Liiga rows: the first team is the home team; include only rows whose home team is ${page.homeTeam}.`
      : "";
  return [
    `Extract events between ${fromD} and ${toD} from this page (${page.key}).`,
    homeHint,
    `Return JSON {"events":[{"title","date":"YYYY-MM-DD","time_shown":"HH:MM","venue","category":"sports|concerts|festivals|other","url"}]}.`,
    "Copy url verbatim from a link in the text. Copy time_shown exactly as displayed (no conversion).",
    text,
  ]
    .filter(Boolean)
    .join("\n\n");
}

type RawEvent = {
  title?: unknown;
  date?: unknown;
  time_shown?: unknown;
  venue?: unknown;
  category?: unknown;
  url?: unknown;
};

function helsinkiLocalHour(startsAt: Date): number {
  return localParts(startsAt, "Europe/Helsinki").hour;
}

function localDateMarker(dateIso: string): string {
  const [, m, d] = dateIso.split("-");
  return `${Number(d)}.${Number(m)}.`;
}

export function validateExtracted(
  raw: unknown,
  page: EventPage,
  pageText: string,
  from: Date,
  to: Date,
  now: Date,
): { events: LocalEvent[]; dropped: number; suspect: boolean } {
  const obj = raw as { events?: unknown };
  if (!obj || !Array.isArray(obj.events)) {
    return { events: [], dropped: 0, suspect: false };
  }

  const tz =
    page.timesIn === "render" ? SCRAPE_RENDER_TZ : "Europe/Helsinki";
  const lookaheadEnd = new Date(now.getTime() + 14 * 24 * 3600_000);
  const fetched_at = now.toISOString();

  let dropped = 0;
  let suspect = false;
  const candidates: LocalEvent[] = [];

  for (const item of obj.events as RawEvent[]) {
    const url = item.url;
    const title = item.title;
    const date = item.date;
    const time_shown = item.time_shown;
    if (typeof url !== "string" || !pageText.includes(url)) {
      dropped++;
      continue;
    }
    if (typeof title !== "string" || !title.trim()) {
      dropped++;
      continue;
    }
    if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      dropped++;
      continue;
    }
    if (!pageText.includes(localDateMarker(date))) {
      dropped++;
      continue;
    }
    if (typeof time_shown !== "string" || !/^\d{2}:\d{2}$/.test(time_shown)) {
      dropped++;
      continue;
    }

    if (page.kind === "liiga" && "homeTeam" in page) {
      const line = pageText.split("\n").find((l) => l.includes(url));
      if (!line) {
        dropped++;
        continue;
      }
      const parts = line.split("|").map((p) => p.trim());
      const dateIdx = parts.findIndex((p) => /\d+\.\w\w \d{1,2}\.\d{1,2}\./.test(p));
      let homeOk = false;
      for (let i = dateIdx + 1; i < parts.length; i++) {
        // Live scrape often glues [Ilves](...)[ILV](...) → "IlvesILV" in one cell.
        const cell = parts[i].replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").trim();
        if (!cell || /^\d{1,2}:\d{2}$/.test(cell)) continue;
        homeOk = cell === page.homeTeam || cell.startsWith(page.homeTeam);
        break;
      }
      if (!homeOk) {
        dropped++;
        continue;
      }
    }

    let starts: Date;
    try {
      starts = zonedTimeToUtc(date, time_shown, tz);
    } catch {
      dropped++;
      continue;
    }

    if (starts < now || starts > lookaheadEnd) {
      dropped++;
      continue;
    }

    let category: EventCategory = "other";
    if (typeof item.category === "string" && CATEGORIES.has(item.category as EventCategory)) {
      category = item.category as EventCategory;
    }

    const localH = helsinkiLocalHour(starts);
    if (page.kind === "liiga" && (localH < 12 || localH > 22)) {
      suspect = true;
    }

    candidates.push({
      page_key: page.key,
      url,
      title,
      category,
      starts_at: starts.toISOString(),
      ends_at: null,
      venue_name: typeof item.venue === "string" ? item.venue : page.venue ?? null,
      fetched_at,
    });
  }

  if (suspect) {
    return { events: [], dropped: dropped + candidates.length, suspect: true };
  }

  const windowEnd = to.getTime();
  const windowStart = from.getTime();
  const kept = candidates.filter((e) => {
    const t = Date.parse(e.starts_at);
    return t >= windowStart && t <= windowEnd;
  });
  dropped += candidates.length - kept.length;

  return { events: kept, dropped, suspect: false };
}
/** Top n upcoming Events, soonest first; a repeat = same link, or same venue + start (R2.2). */
export function topEvents(events: LocalEvent[], n: number): LocalEvent[] {
  const seen = new Set<string>();
  const out: LocalEvent[] = [];
  for (const e of [...events].sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at))) {
    const slot = e.venue_name ? `${e.venue_name}|${Date.parse(e.starts_at)}` : null;
    if (seen.has(e.url) || (slot && seen.has(slot))) continue;
    seen.add(e.url);
    if (slot) seen.add(slot);
    out.push(e);
    if (out.length === n) break;
  }
  return out;
}
