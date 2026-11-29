/**
 * Leaked-password check for the set/change password forms (2026-10-24).
 * Supabase's own HaveIBeenPwned check needs the Pro plan, so the app does
 * the same thing in the browser with HIBP's k-anonymity API: the password
 * is SHA-1 hashed locally and only the first 5 hex characters of the hash
 * are sent; the matching suffixes come back and are compared here. The
 * password itself never leaves the device.
 *
 * Fails open: if HIBP can't be reached, the password is allowed rather
 * than locking someone out of setting one. Needs api.pwnedpasswords.com
 * in the CSP's connect-src (src/proxy.ts).
 */

export const MIN_PASSWORD_LENGTH = 10;

/**
 * Supabase Auth's "Password requirements" for this project are lowercase,
 * uppercase, digits and symbols (Supabase's recommended setting, kept on
 * deliberately, 2026-11-29). Checked here first so people see a plain
 * checklist instead of Supabase's long error. SYMBOLS is exactly the set
 * Supabase accepts; a space or a £ doesn't count.
 */
export const PASSWORD_SYMBOLS = "!@#$%^&*()_+-=[]{};'\\:\"|<>?,./`~";

export const PASSWORD_RULES = [
  { label: `At least ${MIN_PASSWORD_LENGTH} characters`, test: (p: string) => p.length >= MIN_PASSWORD_LENGTH },
  { label: "A lowercase letter", test: (p: string) => /[a-z]/.test(p) },
  { label: "A capital letter", test: (p: string) => /[A-Z]/.test(p) },
  { label: "A number", test: (p: string) => /[0-9]/.test(p) },
  { label: "A symbol, like ! ? # or @", test: (p: string) => [...p].some((c) => PASSWORD_SYMBOLS.includes(c)) },
] as const;

/** One line for emails and hints. */
export const PASSWORD_RULE_SUMMARY = `at least ${MIN_PASSWORD_LENGTH} characters, with a lowercase letter, a capital letter, a number and a symbol (like ! ? # or @)`;

/** How many times this password appears in known breaches (0 = not found, or HIBP unreachable). */
export async function pwnedCount(password: string): Promise<number> {
  try {
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(password));
    const hash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase();
    const prefix = hash.slice(0, 5);
    const suffix = hash.slice(5);

    // Add-Padding: the response size doesn't hint at which prefix was asked for.
    const res = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true" },
    });
    if (!res.ok) return 0;

    for (const line of (await res.text()).split("\n")) {
      const [candidate, count] = line.trim().split(":");
      if (candidate === suffix) return Number(count) || 0;
    }
    return 0;
  } catch {
    return 0;
  }
}

/** The error to show for a new password, or null if it's fine. */
export async function newPasswordProblem(password: string, confirmPassword: string): Promise<string | null> {
  if (PASSWORD_RULES.some((rule) => !rule.test(password))) {
    return `Your password needs ${PASSWORD_RULE_SUMMARY}.`;
  }
  if (password !== confirmPassword) {
    return "Passwords don't match.";
  }
  if ((await pwnedCount(password)) > 0) {
    return "That password has appeared in a known data breach, so it's easy to guess. Please choose a different one.";
  }
  return null;
}
