import Image from "next/image";
import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { openCheckinWeek } from "@/lib/weekly-checkin";
import { checkinCadence, monthLabel, openCheckinMonth } from "@/lib/monthly-checkin";
import { HealthLocked } from "@/components/HealthLocked";
import { CheckinForm } from "./CheckinForm";
import { MonthlyCheckinForm } from "./MonthlyCheckinForm";

function Done({ firstName, next }: { firstName: string; next: string }) {
  return (
    <div className="fb-card flex items-start gap-3">
      <Image src="/coach-ted.png" alt="" width={32} height={32} className="rounded-full object-cover shrink-0" />
      <div>
        <p className="text-sm text-blueprint-ink mb-2">
          Checked in — thanks, {firstName}. Your coach can see it now. {next}
        </p>
        <Link href="/" className="text-xs text-blueprint-accent">
          Back to home →
        </Link>
      </div>
    </div>
  );
}

/**
 * The member's check-in with Ted: weekly (Sunday–Wednesday) on a 6-week
 * or 21-day programme, monthly (1st–7th) otherwise — src/lib/monthly-checkin.ts.
 */
export default async function CheckinPage() {
  const { supabase, user, profile } = await requireProfile();
  const firstName = profile.full_name.split(" ")[0] ?? "there";
  const cadence = await checkinCadence(supabase, user.id);

  if (cadence === "monthly") {
    const monthOf = openCheckinMonth();
    const { data: existing } = monthOf
      ? await supabase.from("monthly_checkins").select("id").eq("member_id", user.id).eq("month_of", monthOf).maybeSingle()
      : { data: null };

    return (
      <main className="min-h-screen px-5 py-8 pb-24">
        <div className="max-w-md mx-auto">
          <p className="fb-eyebrow mb-1">Monthly check-in</p>
          <h1 className="text-2xl font-semibold text-blueprint-ink mb-6">How&apos;s it going?</h1>
          {!profile.health_consent ? (
            <HealthLocked />
          ) : !monthOf ? (
            <p className="text-sm text-blueprint-muted">
              Your next check-in opens on the 1st of the month — Ted will remind you on the home page and by email.
            </p>
          ) : existing ? (
            <Done firstName={firstName} next="See you next month." />
          ) : (
            <MonthlyCheckinForm firstName={firstName} month={monthLabel(monthOf).split(" ")[0]!} />
          )}
        </div>
      </main>
    );
  }

  const weekOf = openCheckinWeek();
  const [{ data: existing }, { data: lastWeight }] = await Promise.all([
    weekOf
      ? supabase.from("weekly_checkins").select("id").eq("member_id", user.id).eq("week_of", weekOf).maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("body_metrics")
      .select("weight_kg")
      .eq("member_id", user.id)
      .not("weight_kg", "is", null)
      .order("recorded_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return (
    <main className="min-h-screen px-5 py-8 pb-24">
      <div className="max-w-md mx-auto">
        <p className="fb-eyebrow mb-1">Weekly check-in</p>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-6">How was your week?</h1>

        {!profile.health_consent ? (
          <HealthLocked />
        ) : !weekOf ? (
          <p className="text-sm text-blueprint-muted">
            Check-ins open on Sunday — Ted will remind you on the home page and by email.
          </p>
        ) : existing ? (
          <Done firstName={firstName} next="Same time next Sunday." />
        ) : (
          <CheckinForm
            firstName={firstName}
            lastWeightKg={lastWeight?.weight_kg ?? null}
            askWeight={profile.track_body_metrics}
          />
        )}
      </div>
    </main>
  );
}
