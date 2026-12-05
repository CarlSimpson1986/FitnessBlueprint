// Monthly check-in window (0069): open the 1st-7th of each UK month.
// Vercel runs in UTC, so the edges around UK midnight are what matter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MONTHLY_QUESTIONS, monthLabel, openCheckinMonth, shiftMonth } from "@/lib/monthly-checkin";

test("open on the 1st and the 7th, closed on the 8th and the 31st", () => {
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 11, 1, 9))), "2026-12-01");
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 11, 7, 21))), "2026-12-01");
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 11, 8, 9))), null);
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 11, 31, 9))), null);
});

test("follows UK dates, not UTC, in summer", () => {
  // 23:30 UTC on 30 Jun is 00:30 on 1 Jul in the UK: already open.
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 5, 30, 23, 30))), "2026-07-01");
  // 23:30 UTC on 7 Jul is 00:30 on 8 Jul in the UK: already closed.
  assert.equal(openCheckinMonth(new Date(Date.UTC(2026, 6, 7, 23, 30))), null);
});

test("shiftMonth crosses year ends both ways", () => {
  assert.equal(shiftMonth("2026-12-01", 1), "2027-01-01");
  assert.equal(shiftMonth("2027-01-01", -1), "2026-12-01");
  assert.equal(shiftMonth("2026-03-01", -1), "2026-02-01");
});

test("monthLabel names the month", () => {
  assert.equal(monthLabel("2026-12-01"), "December 2026");
});

test("the longer check-in has exactly five questions", () => {
  assert.equal(MONTHLY_QUESTIONS.length, 5);
});
