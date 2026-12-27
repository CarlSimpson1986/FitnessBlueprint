// Programme end dates and extensions (0075).
import { test } from "node:test";
import assert from "node:assert/strict";
import { extensionForLastDay, isDateKey, programmeLastDay } from "@/lib/programme";

const startedAt = "2026-12-07T10:00:00Z";
const today = new Date("2026-12-27T12:00:00Z");
const extend = (newLastDay: string, now = today) => extensionForLastDay({ startedAt, lengthDays: 21, newLastDay }, now);

test("21 days counts the start day; an extension adds to it", () => {
  assert.equal(programmeLastDay(startedAt, 21, 0), "2026-12-27");
  assert.equal(programmeLastDay(startedAt, 21, 10), "2027-01-06");
});

test("starts on the UK date, and isn't thrown by the clocks changing", () => {
  // 23:30 UTC on 30 Jun is 1 Jul in the UK.
  assert.equal(programmeLastDay("2026-06-30T23:30:00Z", 21, 0), "2026-07-21");
  assert.equal(programmeLastDay("2026-10-20T09:00:00Z", 21, 7), "2026-11-16");
});

test("picking a last day gives total extra days, not extra on top", () => {
  assert.deepEqual(extend("2027-01-06"), { days: 10 });
  assert.deepEqual(extend("2026-12-27"), { days: 0 });
});

test("a finished programme can be extended from its original end", () => {
  assert.deepEqual(extend("2027-01-10", new Date("2027-01-03T12:00:00Z")), { days: 14 });
});

test("refuses the past, before the normal end, over a year, and nonsense", () => {
  assert.ok("error" in extend("2026-12-26"));
  assert.ok("error" in extend("2026-12-20", new Date("2026-12-10T12:00:00Z")));
  assert.ok("error" in extend("2028-01-01"));
  assert.ok("error" in extend(""));
  assert.equal(isDateKey("2027-02-31"), false);
});
