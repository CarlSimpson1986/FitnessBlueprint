import Link from "next/link";
import { requireOwner } from "@/lib/auth";
import { fetchClassesByCoach } from "@/lib/time-off";
import { CreateMemberForm } from "./CreateMemberForm";
import { MemberList, type MemberRow } from "./MemberList";
import { ResetPasswordButton } from "./ResetPasswordButton";
import { DeletePersonButton } from "./DeletePersonButton";
import { ResetTwoFactorButton } from "./ResetTwoFactorButton";
import { CoachAccessSwitches } from "./CoachAccessSwitches";
import { COACH_AREAS, toAreaAccess } from "@/lib/coach-permissions";

export default async function OwnerMembersPage() {
  const { supabase } = await requireOwner();

  const [{ data: members }, { data: plans }, { data: memberships }, { data: staff }] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, phone, email")
      .eq("role", "member")
      .order("full_name"),
    supabase
      .from("membership_plans")
      .select("id, name, price_pence, credit_pack_size")
      .eq("is_active", true)
      .order("name"),
    supabase.from("member_memberships").select("member_id, plan_id, status").eq("status", "active"),
    supabase
      .from("profiles")
      .select("id, full_name, email, role")
      .in("role", ["owner", "coach"])
      // View-as test accounts are managed by the switch, not by hand.
      .not("email", "like", "%.invalid")
      .order("role", { ascending: false })
      .order("full_name"),
  ]);

  const planById = new Map((plans ?? []).map((p) => [p.id, p]));

  // "Teaches" on each staff row — derived from the classes they're
  // scheduled on (src/lib/time-off.ts), not a list to maintain.
  const [classesByCoach, { data: classTypes }, { data: coachPermissions }] = await Promise.all([
    fetchClassesByCoach(supabase),
    supabase.from("session_templates").select("id, name").order("name"),
    supabase.from("coach_permissions").select("coach_id, can_view_today, can_view_programme, can_view_checkins"),
  ]);
  const permissionsByCoach = new Map((coachPermissions ?? []).map((p) => [p.coach_id, p]));
  const teaches = (personId: string) =>
    (classTypes ?? []).filter((c) => classesByCoach.get(personId)?.has(c.id)).map((c) => c.name);
  const activeMembershipByMember = new Map((memberships ?? []).map((m) => [m.member_id, m]));

  const memberRows: MemberRow[] = (members ?? []).map((member) => {
    const membership = activeMembershipByMember.get(member.id);
    const plan = membership ? planById.get(membership.plan_id) : null;
    return {
      id: member.id,
      fullName: member.full_name,
      email: member.email,
      phone: member.phone,
      planLabel: plan ? `Active: ${plan.name}` : "No active plan",
    };
  });

  return (
    <main className="min-h-screen px-6 py-16">
      <div className="max-w-3xl mx-auto">
        <Link
          href="/admin"
          className="inline-block font-mono text-xs tracking-wide text-blueprint-muted hover:text-blueprint-accent transition mb-6"
        >
          ← Admin
        </Link>
        <p className="fb-eyebrow mb-1">
          Owner
        </p>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-2">Members</h1>
        <p className="text-blueprint-muted mb-10 text-sm leading-relaxed">
          Assign a plan after payment&apos;s been taken outside the app (Stripe link, GoCardless
          mandate). Credit-pack plans grant the credits immediately.
        </p>

        <CreateMemberForm />

        <p className="fb-eyebrow mb-3">Staff ({(staff ?? []).length})</p>
        <ul className="space-y-2 mb-10">
          {(staff ?? []).map((person) => (
            <li
              key={person.id}
              className="flex items-center justify-between gap-4 border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-4 py-3"
            >
              <div>
                <p className="text-blueprint-ink font-medium">
                  {person.full_name}{" "}
                  <span className="text-[10px] font-mono uppercase tracking-wide text-blueprint-accent">
                    {person.role}
                  </span>
                </p>
                <p className="text-xs text-blueprint-muted mt-1">{person.email}</p>
                <p className="text-xs text-blueprint-muted mt-1">
                  {teaches(person.id).length ? `Teaches: ${teaches(person.id).join(", ")}` : "Not scheduled on any classes yet"}
                </p>
                {person.role === "coach" && (
                  <CoachAccessSwitches
                    coachId={person.id}
                    areas={COACH_AREAS}
                    initial={toAreaAccess(permissionsByCoach.get(person.id))}
                  />
                )}
              </div>
              <div className="flex items-center gap-2">
                <ResetPasswordButton memberId={person.id} />
                <ResetTwoFactorButton personId={person.id} name={person.full_name} />
                <DeletePersonButton personId={person.id} name={person.full_name} />
              </div>
            </li>
          ))}
        </ul>

        <MemberList members={memberRows} plans={plans ?? []} />
      </div>
    </main>
  );
}
