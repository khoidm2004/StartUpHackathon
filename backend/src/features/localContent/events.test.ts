import { test } from "node:test";
import assert from "node:assert/strict";
import { EVENT_PAGES } from "./localContent.config.js";
import { topEvents, trimLiigaRows, validateExtracted } from "./events.js";

const ILVES_PAGE = EVENT_PAGES[0];
const GAME_URL =
  "https://liiga.fi/en/game/2027/2701539/events?koti=ilves&vieras=hpk&paiva=15122026";
const AWAY_URL =
  "https://liiga.fi/en/game/2027/2701540/events?koti=kookoo&vieras=ilves&paiva=17122026";
const TAPPARA_URL =
  "https://liiga.fi/en/game/2027/2701550/events?koti=tappara&vieras=kalpa&paiva=18122026";

const PAGE_TEXT = [
  `| 33.ti 15.12. | [Ilves](x) | Ilves | 11:30 | HPK | x | [Gamecenter](${GAME_URL}) |`,
  `| 35.to 17.12. | [Ilves](x) | Ilves | 11:30 | KooKoo | x | [Gamecenter](${AWAY_URL.replace("kookoo&vieras=ilves", "ilves&vieras=kookoo").replace("17122026", "17122026")}) |`,
].join("\n");

const awayLine = `| 1.ma 17.12. | [KooKoo](x) | KooKoo | 11:30 | Ilves | x | [Gamecenter](${AWAY_URL}) |`;

const now = new Date("2026-12-10T10:00:00.000Z");
const from = new Date("2026-12-09T00:00:00.000Z");
const to = new Date("2026-12-24T00:00:00.000Z");

test("Ilves 15.12 11:30 → UTC", () => {
  const raw = {
    events: [
      {
        title: "Ilves – HPK",
        date: "2026-12-15",
        time_shown: "11:30",
        venue: "Nokia Arena",
        category: "sports",
        url: GAME_URL,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, PAGE_TEXT, from, to, now);
  assert.equal(r.events[0]?.starts_at, "2026-12-15T16:30:00.000Z");
  assert.equal(r.suspect, false);
});

test("Ilves 17.12 11:30 → UTC", () => {
  const url =
    "https://liiga.fi/en/game/2027/2701541/events?koti=ilves&vieras=kookoo&paiva=17122026";
  const text = `| 35.to 17.12. | Ilves | 11:30 | [Gamecenter](${url}) |`;
  const raw = {
    events: [
      {
        title: "Ilves – KooKoo",
        date: "2026-12-17",
        time_shown: "11:30",
        category: "sports",
        url,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, text, from, to, now);
  assert.equal(r.events[0]?.starts_at, "2026-12-17T16:30:00.000Z");
});

test("Tappara 18.12 12:30 → UTC", () => {
  const tappara = EVENT_PAGES[1];
  const text = `| 36.pe 18.12. | Tappara | 12:30 | [Gamecenter](${TAPPARA_URL}) |`;
  const raw = {
    events: [
      {
        title: "Tappara – KalPa",
        date: "2026-12-18",
        time_shown: "12:30",
        category: "sports",
        url: TAPPARA_URL,
      },
    ],
  };
  const r = validateExtracted(raw, tappara, text, from, to, now);
  assert.equal(r.events[0]?.starts_at, "2026-12-18T17:30:00.000Z");
});

test("glued markdown [Ilves][ILV] still counts as home", () => {
  const url =
    "https://liiga.fi/en/game/2027/2701539/events?koti=ilves&vieras=hpk&paiva=15122026";
  const text = `| 33.ti 15.12. | [Ilves](https://liiga.fi/en/teams/ilves)[ILV](https://liiga.fi/en/teams/ilves) | Ilves | 11:30 | HPK | [Gamecenter](${url}) |`;
  const raw = {
    events: [
      {
        title: "Ilves vs HPK",
        date: "2026-12-15",
        time_shown: "11:30",
        category: "sports",
        url,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, text, from, to, now);
  assert.equal(r.events.length, 1);
  assert.equal(r.events[0]?.starts_at, "2026-12-15T16:30:00.000Z");
});

test("away row dropped", () => {
  const raw = {
    events: [
      {
        title: "KooKoo – Ilves",
        date: "2026-12-17",
        time_shown: "11:30",
        category: "sports",
        url: AWAY_URL,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, awayLine, from, to, now);
  assert.equal(r.events.length, 0);
});

test("invented url dropped", () => {
  const raw = {
    events: [
      {
        title: "X",
        date: "2026-12-15",
        time_shown: "11:30",
        category: "sports",
        url: "https://example.com/nope",
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, PAGE_TEXT, from, to, now);
  assert.equal(r.events.length, 0);
});

test("time_shown 04:00 suspect", () => {
  const url = "https://liiga.fi/en/game/2027/2701999/events?koti=ilves&vieras=hifk&paiva=15122026";
  const text = `| 33.ti 15.12. | Ilves | 04:00 | [Gamecenter](${url}) |`;
  const raw = {
    events: [
      {
        title: "Ilves – HIFK",
        date: "2026-12-15",
        time_shown: "04:00",
        category: "sports",
        url,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, text, from, to, now);
  assert.equal(r.suspect, true);
  assert.equal(r.events.length, 0);
});

test("far future date dropped", () => {
  const url = "https://liiga.fi/en/game/2027/2702999/events?koti=ilves&vieras=hifk&paiva=30012027";
  const text = `| 1.pe 30.1. | Ilves | 11:30 | [Gamecenter](${url}) |`;
  const raw = {
    events: [
      {
        title: "Future",
        date: "2027-01-30",
        time_shown: "11:30",
        category: "sports",
        url,
      },
    ],
  };
  const r = validateExtracted(raw, ILVES_PAGE, text, from, to, now);
  assert.equal(r.events.length, 0);
});

test("trimLiigaRows keeps in-window rows", () => {
  const md = "| 33.ti 15.12. | row |\n| 40.pe 30.1. | out |";
  const out = trimLiigaRows(md, from, to);
  assert.match(out, /15\.12\./);
  assert.doesNotMatch(out, /30\.1\./);
});

test("topEvents: soonest first, deduplicated, capped", () => {
  const ev = (url: string, starts_at: string, venue_name: string | null = "Nokia Arena") => ({
    page_key: "x", url, title: url, category: "sports" as const, starts_at, ends_at: null, venue_name,
    fetched_at: "2026-12-10T00:00:00.000Z",
  });
  const list = [
    ev("c", "2026-12-14T17:00:00.000Z"),
    ev("a", "2026-12-12T17:00:00.000Z"),
    ev("a", "2026-12-12T17:00:00.000Z"), // same link (derby on both Liiga pages)
    ev("a-arena", "2026-12-12T17:00:00.000Z"), // same venue + start (Nokia Arena page)
    ev("b", "2026-12-13T17:00:00.000Z", "Tampere-talo"),
    ev("d", "2026-12-15T17:00:00.000Z", null),
    ev("e", "2026-12-16T17:00:00.000Z", null),
    ev("f", "2026-12-17T17:00:00.000Z"),
  ];
  assert.deepEqual(topEvents(list, 5).map((e) => e.url), ["a", "b", "c", "d", "e"]);
  assert.equal(topEvents([], 5).length, 0);
});
