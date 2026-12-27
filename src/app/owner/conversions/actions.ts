"use server";

import { revalidatePath } from "next/cache";
import { requireOwner } from "@/lib/auth";
import { FOLLOW_UP_STATUSES, type FollowUpStatus } from "@/lib/conversions";
import { extensionForLastDay } from "@/lib/programme";
import { userFacingError } from "@/lib/user-facing-error";

export type ActionResult = { error?: string };

/**
 * Owner records the "what next?" chat for one programme membership.
 * `status: null` clears it back to "not spoken yet". RLS (0037) is the
 * guard — programme_followups only has owner policies, so this runs on
 * the owner's own client, no admin client.
 */
export async function saveFollowUp(input: {
  membershipId: string;
  memberId: string;
  status: FollowUpStatus | null;
  followUpOn: string | null;
  note: string;
}): Promise<ActionResult> {
  const { supabase, user } = await requireOwner();

  if (input.status === null) {
    const { error } = await supabase.from("programme_followups").delete().eq("membership_id", input.membershipId);
    if (error) return { error: userFacingError(error) };
    revalidatePath("/owner/conversions");
    return {};
  }

  if (!FOLLOW_UP_STATUSES.includes(input.status)) {
    return { error: "Unknown follow-up status." };
  }
  if (input.status === "follow_up" && !/^\d{4}-\d{2}-\d{2}$/.test(input.followUpOn ?? "")) {
    return { error: "Pick a date to follow up on." };
  }

  const { error } = await supabase.from("programme_followups").upsert(
    {
      membership_id: input.membershipId,
      member_id: input.memberId,
      status: input.status,
      follow_up_on: input.status === "follow_up" ? input.followUpOn : null,
      note: input.note.trim() || null,
      updated_by: user.id,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "membership_id" }
  );
  if (error) return { error: userFacingError(error) };

  revalidatePath("/owner/conversions");
  return {};
}

/**
 * Owner moves the last day of one member's programme (0075). Only that
 * membership changes, never the plan. If it had already finished, it's
 * switched back on. "member_memberships: change" (0046, owner only) is
 * the guard, so this runs on the owner's own client, no admin client.
 */
export async function extendProgramme(input: { membershipId: string; newLastDay: string }): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const { data: membership, error: membershipError } = await supabase
    .from("member_memberships")
    .select("id, member_id, plan_id, status, started_at")
    .eq("id", input.membershipId)
    .maybeSingle();
  if (membershipError) return { error: userFacingError(membershipError) };
  if (!membership) return { error: "That programme can't be found. Refresh and try again." };
  if (membership.status !== "active" && membership.status !== "expired") {
    return { error: "This programme was cancelled, so it can't be extended. Give them a plan from Members instead." };
  }

  const [{ data: plan, error: planError }, { data: otherActive, error: otherError }] = await Promise.all([
    supabase.from("membership_plans").select("programme_length_days").eq("id", membership.plan_id).maybeSingle(),
    supabase
      .from("member_memberships")
      .select("id")
      .eq("member_id", membership.member_id)
      .eq("status", "active")
      .neq("id", membership.id)
      .limit(1),
  ]);
  if (planError || otherError) return { error: userFacingError(planError ?? otherError) };
  if (!plan?.programme_length_days) return { error: "This plan has no end date to extend." };
  // Switching an old programme back on would leave them with two plans.
  if (otherActive?.length) return { error: "They're already on another plan, so this one can't be extended." };

  const extension = extensionForLastDay({
    startedAt: membership.started_at,
    lengthDays: plan.programme_length_days,
    newLastDay: input.newLastDay,
  });
  if ("error" in extension) return extension;

  const { data: updated, error } = await supabase
    .from("member_memberships")
    .update({ extension_days: extension.days, status: "active" })
    .eq("id", membership.id)
    .eq("status", membership.status) // cancelled or expired since we looked: don't undo it
    .select("id");
  if (error) return { error: userFacingError(error) };
  if (!updated?.length) return { error: "Their plan just changed. Refresh and try again." };

  revalidatePath("/owner/conversions");
  return {};
}
