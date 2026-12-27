/**
 * When a fixed-length programme (6-week, 21-day: any plan with
 * programme_length_days) finishes. Same rule as book_session(),
 * accept_booking_invite() and join_waitlist() (0075), so change both
 * together: start (UK date) + plan length + the member's own extension - 1.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

/** Same limit as the check on member_memberships.extension_days (0075). */
export const MAX_EXTENSION_DAYS = 365;

export function ukDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(date);
}

export function addDays(dateKey: string, days: number) {
  return new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

export function daysBetween(fromKey: string, toKey: string) {
  return Math.round((Date.parse(`${toKey}T00:00:00Z`) - Date.parse(`${fromKey}T00:00:00Z`)) / DAY_MS);
}

/** A real YYYY-MM-DD date (not 2027-02-31). */
export function isDateKey(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && addDays(value, 0) === value;
}

/** The last day they can train, inclusive. */
export function programmeLastDay(startedAt: string, lengthDays: number, extensionDays: number) {
  return addDays(ukDateKey(new Date(startedAt)), lengthDays + extensionDays - 1);
}

/**
 * Days of extension that make the programme finish on newLastDay. Working
 * from the date, not "add N", means saving twice can't add the time twice.
 */
export function extensionForLastDay(
  input: { startedAt: string; lengthDays: number; newLastDay: string },
  today = new Date()
): { days: number } | { error: string } {
  if (!isDateKey(input.newLastDay)) return { error: "Pick the new last day." };
  if (input.newLastDay < ukDateKey(today)) return { error: "The new last day can't be in the past." };
  const days = daysBetween(programmeLastDay(input.startedAt, input.lengthDays, 0), input.newLastDay);
  if (days < 0) return { error: "That's earlier than the programme's normal last day." };
  if (days > MAX_EXTENSION_DAYS) return { error: "That's more than a year extra. Pick an earlier date." };
  return { days };
}
