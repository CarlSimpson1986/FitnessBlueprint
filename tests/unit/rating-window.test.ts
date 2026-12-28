import assert from "node:assert/strict";
import { test } from "node:test";
import { isRatingOpen, ratingClosesAt } from "@/lib/session-feedback";

test("closes 2 hours after the class ends (winter)", () => {
  const s = { session_date: "2026-12-29", start_time: "18:00:00", duration_minutes: 60 };
  assert.equal(new Date(ratingClosesAt(s)).toISOString(), "2026-12-29T21:00:00.000Z");
  assert.ok(isRatingOpen(s, Date.parse("2026-12-29T20:59:00Z")));
  assert.ok(!isRatingOpen(s, Date.parse("2026-12-29T21:00:00Z")));
});

test("uses UK time in summer, and can run past midnight", () => {
  const s = { session_date: "2027-07-01", start_time: "21:30:00", duration_minutes: 45 };
  assert.equal(new Date(ratingClosesAt(s)).toISOString(), "2027-07-01T23:15:00.000Z");
});
