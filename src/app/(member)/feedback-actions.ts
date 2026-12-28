"use server";

import { requireProfile } from "@/lib/auth";
import { FEEDBACK_QUESTIONS, type FeedbackRatings } from "@/lib/session-feedback";
import { userFacingError } from "@/lib/user-facing-error";

export type SubmitFeedbackResult = { error?: string; alreadySubmitted?: boolean };

/**
 * session_feedback has no select policy for members (see
 * supabase/migrations/0002_rls_policies.sql — deliberate, owner-only reads),
 * so prior submissions aren't checked here. "session_feedback: create"
 * (0079) only accepts a class they attended that ended under 2 hours ago.
 * The unique(session_id, member_id) constraint is the actual guard; a
 * 23505 here just means they've already rated this session, which the
 * caller treats the same as success.
 */
export async function submitFeedback(input: {
  sessionId: string;
  ratings: FeedbackRatings;
  comment: string;
}): Promise<SubmitFeedbackResult> {
  const { supabase, user } = await requireProfile();

  for (const q of FEEDBACK_QUESTIONS) {
    const rating = input.ratings[q.key];
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      return { error: "Please answer all four questions (1 to 5)." };
    }
  }

  const { data: booking, error: bookingError } = await supabase
    .from("bookings")
    .select("id")
    .eq("session_id", input.sessionId)
    .eq("member_id", user.id)
    .eq("status", "attended")
    .maybeSingle();

  if (bookingError) {
    return { error: userFacingError(bookingError) };
  }

  if (!booking) {
    return { error: "You can only rate sessions you attended." };
  }

  const { error } = await supabase.from("session_feedback").insert({
    session_id: input.sessionId,
    member_id: user.id,
    coach_rating: input.ratings.coach,
    class_rating: input.ratings.content,
    effort_rating: input.ratings.performance,
    feeling_rating: input.ratings.feeling,
    comment: input.comment.trim() || null,
  });

  if (error) {
    if (error.code === "23505") {
      return { alreadySubmitted: true };
    }
    if (error.code === "42501") {
      return { error: "Rating for this class has closed (it's open for 2 hours after it ends)." };
    }
    return { error: userFacingError(error) };
  }

  return {};
}

/**
 * "Skip": not asked again for this class, and no reminder email. RLS
 * "session_feedback_skips: create" (0079): own row, a class they attended.
 */
export async function skipFeedback(sessionId: string): Promise<{ error?: string }> {
  const { supabase, user } = await requireProfile();
  const { error } = await supabase
    .from("session_feedback_skips")
    .insert({ session_id: sessionId, member_id: user.id });

  // 23505 = already skipped. 42501 = already closed, so there's nothing left to skip.
  if (error && error.code !== "23505" && error.code !== "42501") {
    return { error: userFacingError(error) };
  }
  return {};
}
