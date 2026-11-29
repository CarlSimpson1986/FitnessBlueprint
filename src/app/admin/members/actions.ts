"use server";

import { generateTempPassword } from "@/lib/temp-password";
import { requireOwner } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { activateMembership, createAccountWithWelcome, escapeHtml } from "@/lib/accounts";
import { sendEmail } from "@/lib/email";
import { COACH_AREAS, type CoachArea } from "@/lib/coach-permissions";
import { userFacingError } from "@/lib/user-facing-error";
import { PASSWORD_RULE_SUMMARY } from "@/lib/pwned-password";

// Deliberately no revalidatePath() in these — they're called directly
// from a client startTransition (not a <form action>), and pairing that
// with revalidatePath caused the transition's pending state to hang
// client-side indefinitely on success (see sessions/actions.ts). Each
// client component calls router.refresh() itself after success instead.

export type ActionResult = { error?: string };
export type CreateAccountResult = { error?: string; password?: string; emailed?: boolean; emailError?: string };
export type ResetPasswordResult = { error?: string; password?: string };

/**
 * Fallback for when a member's email doesn't work: the owner creates the
 * account directly with a generated password, hands it over in person,
 * and the account is forced to set its own password on first login
 * (app_metadata.must_change_password, cleared in /login/set-password).
 * Magic link remains the primary flow — this exists so a broken inbox
 * never blocks someone from being able to sign in at all.
 */
export async function createMemberAccount(
  fullName: string,
  email: string,
  role: "member" | "coach" | "owner" = "member"
): Promise<CreateAccountResult> {
  await requireOwner();

  // Staff accounts (Guy, coaches) are created here too — owner-only, same
  // one-time-password + forced-change flow as members.
  if (!["member", "coach", "owner"].includes(role)) {
    return { error: "Invalid role." };
  }

  const trimmedName = fullName.trim();
  const trimmedEmail = email.trim();

  if (!trimmedName) {
    return { error: "Name is required." };
  }
  if (!trimmedEmail) {
    return { error: "Email is required." };
  }

  const { password, emailed, emailError, error } = await createAccountWithWelcome(trimmedName, trimmedEmail, role);
  if (error) return { error };
  return { password, emailed, emailError };
}

/**
 * Owner-issued password reset for an existing account whose email isn't
 * reachable (rate-limited, wrong address, etc). Same generated-password
 * + forced-change pattern as createMemberAccount. This is also how an
 * owner recovers their own account if they're signed in as one owner
 * account and need to reset another — it does NOT help if the *only*
 * owner account is completely logged out, since reaching this page
 * requires an active owner session in the first place. That case still
 * needs direct admin API access (see the one-off script pattern used to
 * bootstrap this the first time) until Brevo SMTP removes Supabase's
 * default mailer rate limit entirely.
 */
export async function resetMemberPassword(memberId: string): Promise<ResetPasswordResult> {
  const { user: owner } = await requireOwner();

  const admin = createAdminClient();
  const password = generateTempPassword();

  const { error } = await admin.auth.admin.updateUserById(memberId, {
    password,
    app_metadata: { must_change_password: true },
  });

  if (error) {
    return { error: userFacingError(error) };
  }

  // A reset signs the person out everywhere, so it's never silent (security
  // audit, 2026-10-24): recorded in password_resets (0067, service role
  // only) and the person is told by email. Neither blocks the reset.
  const { error: logError } = await admin
    .from("password_resets")
    .insert({ person_id: memberId, reset_by: owner.id });
  if (logError) console.error("resetMemberPassword: audit insert failed —", logError.message);

  const { data: person } = await admin.from("profiles").select("email, full_name").eq("id", memberId).maybeSingle();
  if (person?.email) {
    const { error: emailError } = await sendEmail({
      to: person.email,
      subject: "Your Fitness Blueprint password was reset",
      html: passwordResetNoticeHtml(person.full_name),
    });
    if (emailError) console.error("resetMemberPassword: notice email failed —", emailError);
  }

  return { password };
}

function passwordResetNoticeHtml(fullName: string) {
  const firstName = escapeHtml(fullName.split(" ")[0] ?? fullName);
  return `
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px 16px;color:#111">
  <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#2e9bf0;font-weight:700;margin:0 0 20px">Fitness Blueprint</p>
  <p style="font-size:16px;line-height:1.5">Hi ${firstName}, your Fitness Blueprint password was just reset by the gym, and you've been signed out. The gym will give you a temporary password to sign in with; you'll then choose your own, which needs ${escapeHtml(PASSWORD_RULE_SUMMARY)}.</p>
  <p style="font-size:16px;line-height:1.5">If you didn't ask for this, please tell the gym straight away.</p>
</div>`.trim();
}

/**
 * Owner manually activates a membership after payment was taken outside
 * the app (Stripe link, GoCardless mandate — no checkout integration yet).
 * Uses the admin client because credit_ledger has no insert policy for
 * anyone but the service role, by design (see 0001) — writes happen
 * exclusively server-side. requireOwner() is what actually gates this;
 * the admin client bypassing RLS is not a workaround for a blocked
 * query, it's the sanctioned path for this kind of write.
 */
export async function assignMembership(
  memberId: string,
  planId: string
): Promise<ActionResult> {
  const { user: owner } = await requireOwner();

  // A member should only ever have one active membership at a time —
  // activateMembership retires any existing one first.
  return activateMembership(createAdminClient(), { memberId, planId, createdBy: owner.id });
}

/**
 * Permanently deletes a person — their login, profile and everything
 * that cascades from it (bookings, logs, goals, check-ins, Ted chats).
 * Owner-only via requireOwner(); the admin client is needed because
 * deleting a login is an auth-admin operation and the cleanup below
 * touches other members' rows (a buddy invite this person sent).
 *
 * A handful of references to profiles don't cascade (0001/0014): those
 * that only point at this person are cleared first. Staff who still
 * coach sessions or authored shared content are refused instead — that
 * content belongs to the gym, so it has to be reassigned first.
 */
export async function deletePerson(personId: string): Promise<ActionResult> {
  const { user } = await requireOwner();
  if (personId === user.id) {
    return { error: "You can't delete your own account." };
  }

  const admin = createAdminClient();

  const [sessions, templates, knowledge, challenges, plans, notes] = await Promise.all([
    admin.from("sessions").select("id", { count: "exact", head: true }).eq("coach_id", personId),
    admin.from("workout_templates").select("id", { count: "exact", head: true }).eq("created_by", personId),
    admin.from("coach_ted_knowledge_base").select("id", { count: "exact", head: true }).eq("created_by", personId),
    admin.from("challenges").select("id", { count: "exact", head: true }).eq("created_by", personId),
    admin.from("session_plans").select("id", { count: "exact", head: true }).eq("created_by", personId),
    admin.from("session_notes").select("id", { count: "exact", head: true }).eq("coach_id", personId),
  ]);
  const blockers = [
    sessions.count ? `coaches ${sessions.count} session${sessions.count === 1 ? "" : "s"}` : "",
    templates.count ? `wrote ${templates.count} workout template${templates.count === 1 ? "" : "s"}` : "",
    knowledge.count ? "wrote Coach Ted knowledge entries" : "",
    challenges.count ? "created challenges" : "",
    plans.count ? "wrote session plans" : "",
    notes.count ? "wrote notes on members" : "",
  ].filter(Boolean);
  if (blockers.length) {
    return { error: `Can't delete yet — this person ${blockers.join(", ")}. Reassign those first.` };
  }

  // Buddy invites they sent: pending ones are withdrawn, accepted ones
  // just lose the "invited by" link. Waitlist buddy pairings are unpaired.
  const cleanup = await Promise.all([
    admin.from("bookings").delete().eq("invited_by", personId).eq("status", "invited"),
    admin.from("bookings").update({ invited_by: null }).eq("invited_by", personId),
    admin.from("waitlist_entries").update({ buddy_member_id: null }).eq("buddy_member_id", personId),
    admin.from("events").delete().eq("created_by", personId),
    admin.from("credit_ledger").update({ created_by: null }).eq("created_by", personId),
  ]);
  const cleanupError = cleanup.find((r) => r.error)?.error;
  if (cleanupError) {
    return { error: userFacingError(cleanupError) };
  }

  const { error } = await admin.auth.admin.deleteUser(personId);
  if (error) {
    return { error: userFacingError(error) };
  }
  return {};
}

/**
 * Owner-only: clears a coach's or owner's two-factor (0038) after a lost
 * or replaced phone, so they set it up again at their next sign-in. Only
 * the auth admin API can remove another user's factors. requireOwner()
 * itself needs the owner's own two-factor session, so a stolen owner
 * password can't be used to strip someone else's.
 */
export async function resetTwoFactor(personId: string): Promise<ActionResult> {
  await requireOwner();
  const admin = createAdminClient();

  const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: personId });
  if (error) {
    return { error: userFacingError(error) };
  }
  for (const factor of data?.factors ?? []) {
    const { error: deleteError } = await admin.auth.admin.mfa.deleteFactor({ id: factor.id, userId: personId });
    if (deleteError) {
      return { error: userFacingError(deleteError) };
    }
  }
  return {};
}

/**
 * Owner-only: turns one area of the coach app on or off for a coach
 * (0042). Uses the RLS-respecting client — "owner manages coach
 * permissions" is what allows the write, and staff_can_view() enforces
 * the switch on the coach's reads. No row yet = all on, so the first
 * change creates the row with the other areas left on.
 */
export async function setCoachArea(coachId: string, area: CoachArea, enabled: boolean): Promise<ActionResult> {
  const { supabase } = await requireOwner();

  const column = COACH_AREAS.find((a) => a.key === area)?.column;
  if (!column) {
    return { error: "Unknown area." };
  }

  const { data: coach } = await supabase.from("profiles").select("role").eq("id", coachId).maybeSingle();
  if (coach?.role !== "coach") {
    return { error: "Only coaches have these settings." };
  }

  const { data: existing } = await supabase
    .from("coach_permissions")
    .select("can_view_today, can_view_programme, can_view_checkins")
    .eq("coach_id", coachId)
    .maybeSingle();

  const { error } = await supabase.from("coach_permissions").upsert({
    ...(existing ?? { can_view_today: true, can_view_programme: true, can_view_checkins: true }),
    coach_id: coachId,
    [column]: enabled,
    updated_at: new Date().toISOString(),
  });
  if (error) {
    return { error: userFacingError(error) };
  }
  return {};
}
