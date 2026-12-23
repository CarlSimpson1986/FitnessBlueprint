"use server";

import { requireProfile } from "@/lib/auth";
import { openCheckinWeek } from "@/lib/weekly-checkin";
import { MONTHLY_QUESTIONS, openCheckinMonth, type MonthlyAnswerKey } from "@/lib/monthly-checkin";
import { userFacingError } from "@/lib/user-facing-error";

export type ActionResult = { error?: string };

export type WeeklyCheckinInput = {
  weightKg: number | null;
  energy: number;
  sleep: number;
  nutrition: number;
  win: string;
  struggle: string;
  workaround: string;
  nextWeekAction: string;
  noteForCoach: string;
};

const isRating = (n: number) => Number.isInteger(n) && n >= 1 && n <= 5;

/**
 * Saves this week's check-in for the signed-in member. RLS ("members submit
 * own weekly checkins", 0028) scopes the write to their own row; a weight,
 * if given, also goes into body_metrics ("members log own body metrics",
 * 0017) so Progress charts pick it up.
 */
export async function submitWeeklyCheckin(
  rawInput: WeeklyCheckinInput
): Promise<ActionResult & { weightNotCharted?: boolean }> {
  const { supabase, user, profile } = await requireProfile();

  // Health consent and the body-measurements opt-out (0043) are enforced in
  // RLS too; dropping the weight here just stops it failing the whole check-in.
  if (!profile.health_consent) {
    return { error: "Turn on health tracking to check in." };
  }
  const input = profile.track_body_metrics ? rawInput : { ...rawInput, weightKg: null };

  const weekOf = openCheckinWeek();
  if (!weekOf) {
    return { error: "Check-ins open on Sunday — come back then." };
  }
  if (!isRating(input.energy) || !isRating(input.sleep) || !isRating(input.nutrition)) {
    return { error: "Rate energy, sleep and nutrition from 1 to 5." };
  }
  if (input.weightKg !== null && (!Number.isFinite(input.weightKg) || input.weightKg <= 20 || input.weightKg > 350)) {
    return { error: "That weight doesn't look right — check the number (in kg)." };
  }

  const { error } = await supabase.from("weekly_checkins").insert({
    member_id: user.id,
    week_of: weekOf,
    weight_kg: input.weightKg,
    energy: input.energy,
    sleep: input.sleep,
    nutrition: input.nutrition,
    win: input.win.trim() || null,
    struggle: input.struggle.trim() || null,
    // Only meaningful with something in the way to get round.
    workaround: (input.struggle.trim() && input.workaround.trim()) || null,
    next_week_action: input.nextWeekAction.trim() || null,
    note_for_coach: input.noteForCoach.trim() || null,
  });

  if (error) {
    return {
      error: error.code === "23505" ? "You've already checked in this week — nice." : userFacingError(error),
    };
  }

  if (input.weightKg !== null) {
    // RLS (0043) refuses this if they've opted out of body measurements.
    const { error: metricsError } = await supabase
      .from("body_metrics")
      .insert({ member_id: user.id, weight_kg: input.weightKg });
    if (metricsError) {
      // The check-in itself is saved, so this isn't an `error`: sending again
      // would only say "already checked in". The form points them to Progress.
      console.error("Check-in weight not copied to body_metrics:", metricsError.code, metricsError.message);
      return { weightNotCharted: true };
    }
  }

  return {};
}

export type MonthlyCheckinInput = {
  mood: number;
  answers: Partial<Record<MonthlyAnswerKey, string>>;
};

/**
 * Saves this month's check-in (monthly_checkins, 0069) for the signed-in
 * member: a mood, and the five answers if they chose the longer version.
 * "monthly_checkins: create" (0069) limits the write to their own row and
 * to members who've said yes to health info; this just gives a plain
 * message first.
 */
export async function submitMonthlyCheckin(input: MonthlyCheckinInput): Promise<ActionResult> {
  const { supabase, user, profile } = await requireProfile();

  if (!profile.health_consent) {
    return { error: "Turn on health tracking to check in." };
  }
  const monthOf = openCheckinMonth();
  if (!monthOf) {
    return { error: "Monthly check-ins open on the 1st — come back then." };
  }
  if (![1, 2, 3].includes(input.mood)) {
    return { error: "Pick how you're feeling to send." };
  }

  const answers = Object.fromEntries(
    MONTHLY_QUESTIONS.map(({ key }) => [key, (input.answers[key] ?? "").trim().slice(0, 1000) || null])
  ) as Record<MonthlyAnswerKey, string | null>;

  const { error } = await supabase.from("monthly_checkins").insert({
    member_id: user.id,
    month_of: monthOf,
    mood: input.mood,
    ...answers,
  });

  if (error) {
    return {
      error: error.code === "23505" ? "You've already checked in this month — thanks." : userFacingError(error),
    };
  }
  return {};
}
