import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { buildBoards } from "@/lib/leaderboard";
import { OptInToggle } from "./OptInToggle";

/**
 * The day's leaderboard (0070), reached from a class's workout. Everyone
 * who did that day's workout and opted in, across every class; first names
 * only. day_leaderboard() is what limits what's shown — members still
 * can't read each other's logs or profiles.
 */
export default async function LeaderboardPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params;
  const { supabase, user } = await requireProfile();

  const { data: session } = await supabase
    .from("sessions")
    .select("id, session_date")
    .eq("id", sessionId)
    .maybeSingle();
  if (!session) notFound();

  const [{ data: booking }, { data: optin }, { data: rows, error }] = await Promise.all([
    supabase
      .from("bookings")
      .select("status")
      .eq("session_id", sessionId)
      .eq("member_id", user.id)
      .in("status", ["booked", "attended"])
      .maybeSingle(),
    supabase
      .from("leaderboard_optins")
      .select("session_id")
      .eq("session_id", sessionId)
      .eq("member_id", user.id)
      .maybeSingle(),
    supabase.rpc("day_leaderboard", { p_date: session.session_date }),
  ]);

  const boards = buildBoards(rows ?? []);
  const day = new Date(`${session.session_date}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  });

  return (
    <main className="min-h-screen px-5 py-8 pb-24">
      <div className="max-w-2xl mx-auto">
        <Link
          href={`/sessions/${sessionId}/live`}
          className="inline-block text-xs text-blueprint-muted hover:text-blueprint-accent mb-4"
        >
          ← Back to the workout
        </Link>
        <p className="fb-eyebrow mb-1">Leaderboard · {day}</p>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-6">🏆 Today&apos;s best</h1>

        {booking ? (
          <OptInToggle sessionId={sessionId} initialOn={!!optin} />
        ) : (
          <p className="text-sm text-blueprint-muted mb-6">Book into a class this day to put your scores on the board.</p>
        )}

        {error ? (
          <p className="text-sm text-red-400">Couldn&apos;t load the leaderboard — please try again.</p>
        ) : boards.length === 0 ? (
          <p className="text-sm text-blueprint-muted">
            No one&apos;s on the board yet. Log your scores and weights in the workout, then tick the box above.
          </p>
        ) : (
          <div className="space-y-4">
            {boards.map((board) => (
              <section key={board.key} className="fb-card">
                <p className="fb-eyebrow mb-3">{board.kind === "lift" ? `Heaviest · ${board.title}` : board.title}</p>
                <ol className="space-y-1.5">
                  {board.entries.map((entry, i) => (
                    <li
                      key={i}
                      className={
                        "flex items-baseline gap-3 text-sm " +
                        (entry.isMe ? "text-blueprint-accent font-medium" : "text-blueprint-ink")
                      }
                    >
                      <span className="w-6 text-blueprint-muted font-mono">
                        {entry.rank === 1 ? "🥇" : entry.rank === 2 ? "🥈" : entry.rank === 3 ? "🥉" : entry.rank}
                      </span>
                      <span className="flex-1">{entry.isMe ? `${entry.name} (you)` : entry.name}</span>
                      <span className="font-mono">{entry.result}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
