import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isOpenAt,
  todayHoursText,
  zonedTimeToUtc,
} from "./hours.js";
import { demoProfile } from "./testFixtures.js";

const h = demoProfile.opening_hours;
const tz = demoProfile.timezone;

test("Friday evening open", () => {
  assert.equal(isOpenAt(h, tz, new Date("2026-12-18T17:30:00.000Z")), true);
});

test("Saturday late night carry-over open", () => {
  assert.equal(isOpenAt(h, tz, new Date("2026-12-19T23:30:00.000Z")), true);
});

test("Sunday after close", () => {
  assert.equal(isOpenAt(h, tz, new Date("2026-12-20T19:30:00.000Z")), false);
});

test("summer DST Friday late open", () => {
  assert.equal(isOpenAt(h, tz, new Date("2027-06-04T20:00:00.000Z")), true);
});

test("zonedTimeToUtc winter Helsinki", () => {
  assert.equal(
    zonedTimeToUtc("2026-12-11", "10:00", tz).toISOString(),
    "2026-12-11T08:00:00.000Z",
  );
});

test("zonedTimeToUtc summer Helsinki", () => {
  assert.equal(
    zonedTimeToUtc("2027-06-04", "10:00", tz).toISOString(),
    "2027-06-04T07:00:00.000Z",
  );
});

test("todayHoursText Finnish weekday", () => {
  const thu = new Date("2026-12-10T10:00:00.000Z");
  assert.equal(todayHoursText(h, tz, thu, "fi"), "auki tänään 11–22");
});

test("todayHoursText English Friday late close", () => {
  const fri = new Date("2026-12-11T10:00:00.000Z");
  assert.equal(todayHoursText(h, tz, fri, "en"), "open today 11–02");
});

test("todayHoursText closed day", () => {
  const closed = { ...h, wed: [] };
  const wed = new Date("2026-12-09T10:00:00.000Z");
  assert.equal(todayHoursText(closed, tz, wed, "fi"), "suljettu tänään");
  assert.equal(todayHoursText(closed, tz, wed, "en"), "closed today");
});