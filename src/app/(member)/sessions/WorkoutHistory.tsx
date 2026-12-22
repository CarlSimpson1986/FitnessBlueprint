import Link from "next/link";
import { formatSessionDate, formatSessionTime } from "@/lib/format";

export type HistoryItem = {
  sessionId: string;
  sessionDate: string;
  startTime: string;
  className: string;
  coachName: string;
};

/**
 * Classes the member has done, newest first, grouped by month (the latest
 * open). Each opens the workout to see, add or fix weights and scores —
 * members asked for this because a class vanished from the app as soon as
 * it finished (live feedback, 2026-12).
 */
export function WorkoutHistory({ items }: { items: HistoryItem[] }) {
  if (items.length === 0) {
    return <p className="text-blueprint-muted text-sm">Classes you&apos;ve done will show up here.</p>;
  }

  const months = new Map<string, HistoryItem[]>();
  for (const item of items) {
    const key = item.sessionDate.slice(0, 7);
    months.set(key, [...(months.get(key) ?? []), item]);
  }

  return (
    <div className="space-y-6">
      <p className="text-xs text-blueprint-muted">
        Tap a class to see the workout, or to add or change your weights and scores.
      </p>
      {[...months.entries()].map(([month, classes], index) => (
        <details key={month} open={index === 0}>
          <summary className="fb-eyebrow cursor-pointer mb-2">
            {new Date(`${month}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long", year: "numeric" })} ·{" "}
            {classes.length} {classes.length === 1 ? "class" : "classes"}
          </summary>
          <ul className="space-y-2">
            {classes.map((item) => (
              <li key={item.sessionId}>
                <Link
                  href={`/sessions/${item.sessionId}/live`}
                  className="fb-card flex items-center justify-between gap-4 hover:border-blueprint-accent transition"
                >
                  <span>
                    <span className="block text-blueprint-ink font-medium">{item.className}</span>
                    <span className="block text-xs text-blueprint-muted mt-1">
                      {formatSessionDate(item.sessionDate)} · {formatSessionTime(item.startTime)} · {item.coachName}
                    </span>
                  </span>
                  <span className="text-xs text-blueprint-accent whitespace-nowrap">View / edit →</span>
                </Link>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}
