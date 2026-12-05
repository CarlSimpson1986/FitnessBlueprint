import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";

/**
 * Monthly check-in (monthly_checkins, 0069) and who gets which check-in.
 *
 * Guy (spec, 2026-12): weekly for members on a fixed-length programme
 * (6-week, 21-day — any plan with programme_length_days), monthly for
 * everyone else. The monthly one opens on the 1st and stays open through
 * the 7th, UK time; the quick version is one tap on a mood, the longer
 * one adds the five questions below.
 */

type Supabase = SupabaseClient<Database>;

export const MONTHLY_OPEN_DAYS = 7;

export const MOODS = [
  { value: 1, emoji: "😞", label: "Not great" },
  { value: 2, emoji: "😐", label: "Okay" },
  { value: 3, emoji: "🙂", label: "Good" },
] as const;

/** The five longer-form questions. Reword here — the form, staff page and Ted all read this list. */
export const MONTHLY_QUESTIONS = [
  { key: "training", question: "How's your training going?", placeholder: "Feeling stronger, fitter, stuck…" },
  { key: "went_well", question: "What's gone well this month?", placeholder: "Big or small — it counts" },
  { key: "been_hard", question: "What's been hard?", placeholder: "Work, sleep, motivation…" },
  { key: "niggles", question: "Any niggles or injuries?", placeholder: "Anything your coach should know about" },
  { key: "from_coach", question: "Anything you'd like from your coach?", placeholder: "More of something, less of something…" },
] as const;

export type MonthlyAnswerKey = (typeof MONTHLY_QUESTIONS)[number]["key"];

function londonDateKey(now: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(now);
}

/** The month (its 1st, YYYY-MM-01) whose check-in is open right now, or null after the 7th. */
export function openCheckinMonth(now: Date = new Date()): string | null {
  const key = londonDateKey(now);
  return Number(key.slice(8, 10)) <= MONTHLY_OPEN_DAYS ? `${key.slice(0, 7)}-01` : null;
}

/** "December 2026" for a month_of key. */
export function monthLabel(monthOf: string) {
  return new Date(`${monthOf}T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Shift a month_of key by whole months. */
export function shiftMonth(monthOf: string, months: number) {
  const d = new Date(`${monthOf}T12:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months, 1);
  return d.toISOString().slice(0, 10);
}

/**
 * Of the given members (or all, if none given), those with an active
 * membership on a fixed-length programme — they check in weekly; anyone
 * else monthly. Reads member_memberships, so callers need a client that
 * can see those rows: the member themselves, staff, or the cron's admin
 * client ("member_memberships: read", 0046).
 */
export async function programmeMemberIds(supabase: Supabase, memberIds?: string[]): Promise<Set<string>> {
  const { data: plans } = await supabase
    .from("membership_plans")
    .select("id")
    .not("programme_length_days", "is", null);
  const planIds = (plans ?? []).map((p) => p.id);
  if (!planIds.length || (memberIds && !memberIds.length)) return new Set();

  let query = supabase.from("member_memberships").select("member_id").eq("status", "active").in("plan_id", planIds);
  if (memberIds) query = query.in("member_id", memberIds);
  const { data } = await query;
  return new Set((data ?? []).map((m) => m.member_id));
}

/** Which check-in this member does. */
export async function checkinCadence(supabase: Supabase, memberId: string): Promise<"weekly" | "monthly"> {
  return (await programmeMemberIds(supabase, [memberId])).has(memberId) ? "weekly" : "monthly";
}
