import Link from "next/link";
import { requireCoachArea } from "@/lib/coach-permissions";
import { addDaysToKey, ukToday } from "@/lib/booking-window";
import { formatSessionDate, formatSessionTime } from "@/lib/format";
import { MemberWorkoutPreview } from "@/components/MemberWorkoutPreview";
import { loadSessionWorkout } from "@/lib/session-workout";
import { SessionRoster } from "./SessionRoster";
import { UpcomingClass } from "./UpcomingClass";

/** Today plus the next six days. */
const DAYS_SHOWN = 7;

/**
 * "Upcoming" to coaches (was Today — live feedback, 2026-12): today's
 * classes in full to run and mark, then who's booked on for the rest of
 * the week. The URL and the can_view_today switch keep their names.
 */
export default async function UpcomingPage() {
  const { supabase, profile } = await requireCoachArea("today");

  const today = ukToday();

  // Coaches only see the sessions THEY'RE taking — this is for running
  // their own classes (mark attendance, see who's coming), not a
  // scheduling overview, so another coach's class isn't relevant (that's
  // the programme calendar). Owner still sees every session, same as
  // every other page in this app that gives the owner full visibility.
  let query = supabase
    .from("sessions")
    .select("id, session_date, start_time, template_id, coach_id, capacity")
    .eq("status", "scheduled")
    .gte("session_date", today)
    .lte("session_date", addDaysToKey(today, DAYS_SHOWN - 1));

  if (profile.role === "coach") {
    query = query.eq("coach_id", profile.id);
  }

  const { data: sessions } = await query.order("session_date").order("start_time");

  const sessionRows = sessions ?? [];
  const todayRows = sessionRows.filter((s) => s.session_date === today);
  const laterRows = sessionRows.filter((s) => s.session_date > today);
  const laterByDate = new Map<string, typeof laterRows>();
  for (const session of laterRows) {
    laterByDate.set(session.session_date, [...(laterByDate.get(session.session_date) ?? []), session]);
  }
  const templateIds = [...new Set(sessionRows.map((s) => s.template_id))];
  const coachIds = [...new Set(sessionRows.map((s) => s.coach_id))];

  const [{ data: templates }, { data: coaches }, { data: spots }] = await Promise.all([
    supabase
      .from("session_templates")
      .select("id, name")
      .in("id", templateIds.length > 0 ? templateIds : [""]),
    supabase
      .from("profiles")
      .select("id, full_name")
      .in("id", coachIds.length > 0 ? coachIds : [""]),
    // Members and their guests, the same count members see on the Schedule.
    supabase.rpc("session_spots_taken", { p_session_ids: laterRows.map((s) => s.id) }),
  ]);

  const takenBySession = new Map((spots ?? []).map((s) => [s.session_id, Number(s.spots_taken)]));

  const templateNameById = new Map((templates ?? []).map((t) => [t.id, t.name]));
  const workouts = await Promise.all(
    todayRows.map(async (s) => [s.id, await loadSessionWorkout(supabase, s.id)] as const),
  );
  const workoutBySession = new Map(workouts);
  const coachNameById = new Map((coaches ?? []).map((c) => [c.id, c.full_name]));

  return (
    <main className="min-h-screen px-6 py-16">
      <div className="max-w-2xl mx-auto">
        <Link
          href="/admin"
          className="inline-block font-mono text-xs tracking-wide text-blueprint-muted hover:text-blueprint-accent transition mb-6"
        >
          ← Admin
        </Link>
        <p className="fb-eyebrow mb-1">Coach</p>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-2">Upcoming</h1>
        <p className="text-blueprint-muted mb-10 text-sm leading-relaxed">
          Run today&apos;s classes, and see who&apos;s booked on to{" "}
          {profile.role === "coach" ? "your classes" : "every class"} over the next week.
        </p>

        <p className="fb-eyebrow mb-3">Today · {formatSessionDate(today)}</p>

        {todayRows.length === 0 ? (
          <p className="text-blueprint-muted text-sm">
            {profile.role === "coach" ? "You're not taking any sessions today." : "No sessions scheduled today."}
          </p>
        ) : (
          <ul className="space-y-4">
            {todayRows.map((session) => (
              <li key={session.id} className="border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded">
                <div className="px-4 py-3">
                  <p className="text-blueprint-ink font-medium">
                    {formatSessionTime(session.start_time)} — {templateNameById.get(session.template_id) ?? "Session"}
                  </p>
                  <p className="text-xs text-blueprint-muted mt-1">
                    {coachNameById.get(session.coach_id) ?? "Coach TBC"}
                  </p>
                </div>
                <SessionRoster sessionId={session.id}>
                  {/* The session plan, as members see it — below the roster, per the spec's Today screen. */}
                  <details className="border-t border-blueprint-line/60 px-4 py-3">
                    <summary className="cursor-pointer text-xs font-mono uppercase tracking-wide text-blueprint-muted hover:text-blueprint-accent">
                      {(workoutBySession.get(session.id) ?? []).length > 0 ? "Workout" : "Workout — none added yet"}
                    </summary>
                    {(workoutBySession.get(session.id) ?? []).length > 0 && (
                      <div className="mt-3">
                        <MemberWorkoutPreview
                          title={templateNameById.get(session.template_id) ?? "Session"}
                          segments={workoutBySession.get(session.id) ?? []}
                          showCoachNotes
                        />
                      </div>
                    )}
                  </details>
                </SessionRoster>
              </li>
            ))}
          </ul>
        )}

        {[...laterByDate.entries()].map(([date, daySessions]) => (
          <section key={date} className="mt-10">
            <p className="fb-eyebrow mb-3">{formatSessionDate(date)}</p>
            <div className="space-y-2">
              {daySessions.map((session) => (
                <UpcomingClass
                  key={session.id}
                  sessionId={session.id}
                  title={`${formatSessionTime(session.start_time)} — ${templateNameById.get(session.template_id) ?? "Session"}`}
                  coachName={coachNameById.get(session.coach_id) ?? "Coach TBC"}
                  taken={takenBySession.get(session.id) ?? 0}
                  capacity={session.capacity}
                />
              ))}
            </div>
          </section>
        ))}
        {laterRows.length === 0 && (
          <p className="text-blueprint-muted text-sm mt-10">
            {profile.role === "coach" ? "You've no more classes in the next week." : "No more classes in the next week."}
          </p>
        )}
      </div>
    </main>
  );
}
