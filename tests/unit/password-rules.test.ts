// The set-password forms check Supabase's password requirements (lower,
// upper, digit, symbol, 10+) before sending, so people see a checklist,
// not Supabase's error. Generated passwords must pass the same rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD_RULES, PASSWORD_SYMBOLS } from "@/lib/pwned-password";
import { generateTempPassword } from "@/lib/temp-password";

const passes = (p: string) => PASSWORD_RULES.every((rule) => rule.test(p));

test("accepts a password with every character type", () => {
  assert.ok(passes("Blueprint22!"));
});

test("refuses passwords missing a type or too short", () => {
  assert.ok(!passes("blueprint22!")); // no capital
  assert.ok(!passes("BLUEPRINT22!")); // no lowercase
  assert.ok(!passes("Blueprints!!")); // no number
  assert.ok(!passes("Blueprint222")); // no symbol
  assert.ok(!passes("Blueprint 22")); // a space isn't a symbol to Supabase
  assert.ok(!passes("Bp2!short")); // 9 characters
});

test("the symbol list matches Supabase's, including the backslash", () => {
  assert.equal(PASSWORD_SYMBOLS, "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~");
});

test("the app's generated passwords pass the form's rules", () => {
  for (let i = 0; i < 1000; i++) assert.ok(passes(generateTempPassword()));
});
