// Conversion percentages on /owner/conversions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { conversionStats } from "@/lib/conversion-stats";
import type { ProgrammeRow } from "@/lib/conversions";

const row = (over: Partial<ProgrammeRow>): ProgrammeRow => ({
  membershipId: "m", memberId: "p", name: "N", email: "n@example.com", phone: null, planName: "21-Day",
  lastDay: "2026-12-01", extensionDays: 0, canExtend: true, daysSinceEnd: 5, converted: false, followUp: null, ...over,
});

test("rate is converted out of everyone with an outcome, not those mid-programme", () => {
  const { overall } = conversionStats([
    row({ converted: true }),
    row({}),
    row({}),
    row({ daysSinceEnd: 0 }), // last day today: still in progress
    row({ daysSinceEnd: -4 }),
  ]);
  assert.deepEqual(overall, { converted: 1, notConverted: 2, decided: 3, inProgress: 2, percent: 33 });
});

test("moving onto a plan early counts straight away", () => {
  assert.equal(conversionStats([row({ converted: true, daysSinceEnd: -10 })]).overall.percent, 100);
});

test("no outcome yet gives no rate rather than 0%", () => {
  assert.equal(conversionStats([row({ daysSinceEnd: -4 })]).overall.percent, null);
  assert.equal(conversionStats([]).overall.percent, null);
});

test("splits by programme; leaves out .invalid accounts but keeps beta testers", () => {
  const { overall, byProgramme } = conversionStats([
    row({ planName: "6-Week", converted: true }),
    row({ name: "Sam TEST" }),
    row({ email: "test-member@fitnessblueprints.invalid", converted: true }),
  ]);
  assert.equal(overall.decided, 2);
  assert.deepEqual(byProgramme.map((p) => [p.name, p.percent]), [["21-Day", 0], ["6-Week", 100]]);
});
