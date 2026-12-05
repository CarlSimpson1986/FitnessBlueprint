import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database.types";
import { MONTHLY_QUESTIONS, MOODS, monthLabel, programmeMemberIds, shiftMonth } from "@/lib/monthly-checkin";
import { CheckinViewSwitch } from "./CheckinViewSwitch";

function currentMonthKey() {
  return `${new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date()).slice(0, 7)}-01`;
}

/**
 * Monthly check-ins (monthly_checkins, 0069) for one month, on the staff
 * Check-ins page (?view=monthly). The caller has already passed
 * requireCoachArea("checkins"); "monthly_checkins: read" decides whose
 * rows come back. "Not checked in" lists active members not on a
 * programme — the people asked monthly.
 */
export async function MonthlyCheckins({ supabase, month }: { supabase: SupabaseClient<Database>; month?: string }) {
  const latest = currentMonthKey();
  const monthOf = month && /^\d{4}-\d{2}-01$/.test(month) && month <= latest ? month : latest;

  const [{ data: checkins }, { data: members }, { data: activeRows }, onProgramme] = await Promise.all([
    supabase
      .from("monthly_checkins")
      .select("member_id, mood, training, went_well, been_hard, niggles, from_coach, created_at")
      .eq("month_of", monthOf)
      .order("created_at", { ascending: false }),
    supabase.from("profiles").select("id, full_name, health_consent").eq("role", "member").order("full_name"),
    supabase.from("member_memberships").select("member_id").eq("status", "active"),
    programmeMemberIds(supabase),
  ]);

  const nameById = new Map((members ?? []).map((m) => [m.id, m.full_name]));
  const doneIds = new Set((checkins ?? []).map((c) => c.member_id));
  const activeIds = new Set((activeRows ?? []).map((r) => r.member_id));
  // 0043: members who said no to health info can't check in, so aren't "not yet".
  const notYet = (members ?? []).filter(
    (m) => activeIds.has(m.id) && !onProgramme.has(m.id) && !doneIds.has(m.id) && m.health_consent !== false
  );
  const moodOf = (n: number) => MOODS.find((m) => m.value === n);

  return (
    <main className="min-h-screen px-6 py-16">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/admin"
          className="inline-block font-mono text-xs tracking-wide text-blueprint-muted hover:text-blueprint-accent transition mb-6"
        >
          ← Admin
        </Link>
        <CheckinViewSwitch active="monthly" />
        <p className="fb-eyebrow mb-1">Monthly check-ins · members not on a programme</p>
        <div className="flex items-center justify-between gap-3 mb-8">
          <h1 className="text-2xl font-semibold text-blueprint-ink">{monthLabel(monthOf)}</h1>
          <div className="flex gap-2 shrink-0">
            <Link
              href={`/admin/check-ins?view=monthly&month=${shiftMonth(monthOf, -1)}`}
              className="text-xs font-mono text-blueprint-muted hover:text-blueprint-accent border border-blueprint-line rounded px-2 py-1"
            >
              ←
            </Link>
            {monthOf < latest && (
              <Link
                href={`/admin/check-ins?view=monthly&month=${shiftMonth(monthOf, 1)}`}
                className="text-xs font-mono text-blueprint-muted hover:text-blueprint-accent border border-blueprint-line rounded px-2 py-1"
              >
                →
              </Link>
            )}
          </div>
        </div>

        <p className="fb-eyebrow mb-3">Checked in ({(checkins ?? []).length})</p>
        {(checkins ?? []).length === 0 ? (
          <p className="text-sm text-blueprint-muted mb-8">No check-ins yet for this month.</p>
        ) : (
          <ul className="space-y-3 mb-10">
            {(checkins ?? []).map((c) => {
              const mood = moodOf(c.mood);
              return (
                <li key={c.member_id} className="fb-card">
                  <div className="flex items-baseline justify-between gap-3 mb-2">
                    <p className="text-blueprint-ink font-medium">{nameById.get(c.member_id) ?? "Member"}</p>
                    <p className={"text-sm " + (c.mood === 1 ? "text-red-400" : "text-blueprint-muted")}>
                      {mood?.emoji} {mood?.label}
                    </p>
                  </div>
                  {MONTHLY_QUESTIONS.map(({ key, question }) =>
                    c[key] ? (
                      <p
                        key={key}
                        className={
                          key === "from_coach"
                            ? "text-sm text-amber-300 mt-2 border-l-2 border-amber-300/60 pl-2"
                            : "text-sm text-blueprint-ink mt-1"
                        }
                      >
                        <span className={key === "from_coach" ? "" : "text-blueprint-muted"}>{question}</span> {c[key]}
                      </p>
                    ) : null
                  )}
                </li>
              );
            })}
          </ul>
        )}

        <p className="fb-eyebrow mb-3">Not checked in ({notYet.length})</p>
        {notYet.length === 0 ? (
          <p className="text-sm text-blueprint-muted">Everyone&apos;s checked in.</p>
        ) : (
          <p className="text-sm text-blueprint-muted leading-relaxed">{notYet.map((m) => m.full_name).join(" · ")}</p>
        )}
      </div>
    </main>
  );
}
