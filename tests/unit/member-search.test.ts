import assert from "node:assert/strict";
import { test } from "node:test";
import { memberMatches } from "@/lib/member-search";

const zoe = { fullName: "Zoë O'Brien", email: "zoe.b@example.com", phone: "+44 7700 900123", planLabel: "Active: Unlimited" };

test("empty search shows everyone", () => {
  assert.ok(memberMatches(zoe, "   "));
});

test("matches name in any order, case and accents ignored", () => {
  assert.ok(memberMatches(zoe, "zoe"));
  assert.ok(memberMatches(zoe, "BRIEN zo"));
  assert.ok(!memberMatches(zoe, "zoe smith"));
});

test("matches email and plan", () => {
  assert.ok(memberMatches(zoe, "zoe.b@"));
  assert.ok(memberMatches(zoe, "unlimited"));
});

test("matches phone however it's typed", () => {
  assert.ok(memberMatches(zoe, "07700 900123"));
  assert.ok(memberMatches(zoe, "+447700900"));
  assert.ok(memberMatches(zoe, "900123"));
  assert.ok(!memberMatches(zoe, "07711"));
  assert.ok(!memberMatches({ ...zoe, phone: null }, "07700"));
});
