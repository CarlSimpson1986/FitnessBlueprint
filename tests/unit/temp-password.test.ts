// Generated passwords must pass Supabase Auth's policy (one lowercase,
// uppercase, digit and symbol) or account creation is refused (2026-11-29).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PASSWORD_CHARACTER_SETS, generateTempPassword } from "@/lib/temp-password";

test("every generated password has a character from each required set", () => {
  for (let i = 0; i < 2000; i++) {
    const password = generateTempPassword();
    assert.equal(password.length, 14);
    for (const set of PASSWORD_CHARACTER_SETS) {
      assert.ok([...password].some((c) => set.includes(c)), `${password} is missing one of ${set}`);
    }
  }
});

test("longer passwords keep the guarantee", () => {
  const password = generateTempPassword(32);
  assert.equal(password.length, 32);
  for (const set of PASSWORD_CHARACTER_SETS) {
    assert.ok([...password].some((c) => set.includes(c)));
  }
});

test("too-short lengths are refused", () => {
  assert.throws(() => generateTempPassword(3));
});
