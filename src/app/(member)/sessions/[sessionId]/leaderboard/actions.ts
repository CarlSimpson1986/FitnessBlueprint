"use server";

import { revalidatePath } from "next/cache";
import { requireProfile } from "@/lib/auth";
import { userFacingError } from "@/lib/user-facing-error";

/**
 * Opt in / out of the day's leaderboard for one class (0070).
 * "leaderboard_optins: create" only allows the member's own row, and only
 * for a class they're booked into or attended; "...: delete" own row only.
 */
export async function setLeaderboardOptIn(sessionId: string, on: boolean): Promise<{ error?: string }> {
  const { supabase, user } = await requireProfile();
  const { error } = on
    ? await supabase.from("leaderboard_optins").upsert(
        { session_id: sessionId, member_id: user.id },
        { onConflict: "session_id,member_id", ignoreDuplicates: true }
      )
    : await supabase.from("leaderboard_optins").delete().eq("session_id", sessionId).eq("member_id", user.id);
  if (error) {
    return { error: userFacingError(error, "Couldn't change that — are you booked into this class?") };
  }
  revalidatePath(`/sessions/${sessionId}/leaderboard`);
  return {};
}
