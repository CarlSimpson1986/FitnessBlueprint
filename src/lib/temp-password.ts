import { randomInt } from "crypto";

/**
 * Generated passwords for accounts the app creates (owner's Members page,
 * the Stripe webhook, owner password resets, view-as test accounts).
 *
 * Supabase Auth's password policy requires at least one lowercase, one
 * uppercase, one digit and one symbol. Plain randomBytes().toString(
 * "base64url") often lacks a symbol or digit and was refused with "Password
 * should contain at least one character of each…" (2026-11-29). So one
 * character is guaranteed from each set, and the rest are random.
 *
 * Look-alike characters (0/O, 1/l/I) are left out because the owner may
 * read a temporary password out in person.
 */
const LOWER = "abcdefghijkmnopqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const SYMBOLS = "!@#$%&*?";
const ALL = LOWER + UPPER + DIGITS + SYMBOLS;

export const PASSWORD_CHARACTER_SETS = [LOWER, UPPER, DIGITS, SYMBOLS] as const;

function pick(set: string) {
  return set[randomInt(set.length)];
}

export function generateTempPassword(length = 14): string {
  if (length < PASSWORD_CHARACTER_SETS.length) {
    throw new Error("Password length too short to include every character set.");
  }
  const chars = PASSWORD_CHARACTER_SETS.map(pick);
  while (chars.length < length) chars.push(pick(ALL));

  // Fisher–Yates, so the guaranteed characters aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
