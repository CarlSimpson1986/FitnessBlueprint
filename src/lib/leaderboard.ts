import type { Database } from "@/types/database.types";

/**
 * The day's leaderboard (0070): turns day_leaderboard() rows into ranked
 * boards. Conditioning parts rank most rounds + reps first (AMRAP) or
 * fastest first (for time); lifts rank heaviest first, more reps breaking
 * a tie. Rows are already opted-in only and first names only.
 */

export type LeaderboardRow = Database["public"]["Functions"]["day_leaderboard"]["Returns"][number];

export type BoardEntry = { rank: number; name: string; isMe: boolean; result: string };
export type Board = { key: string; title: string; kind: "score" | "lift"; entries: BoardEntry[] };

export function formatTime(seconds: number) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

/** Bigger is better: AMRAPs and lifts score positive, times negative. */
function value(row: LeaderboardRow): number {
  if (row.kind === "lift") return (row.weight_kg ?? 0) * 1000 + (row.reps ?? 0);
  if (row.score_type === "time") return -(row.time_seconds ?? Infinity);
  return (row.rounds ?? 0) * 1000 + (row.reps ?? 0);
}

function describe(row: LeaderboardRow): string {
  if (row.kind === "lift") {
    const kg = `${Number(row.weight_kg)}kg`;
    return row.reps ? `${kg} × ${row.reps}` : kg;
  }
  if (row.score_type === "time") return formatTime(row.time_seconds ?? 0);
  const rounds = row.rounds ?? 0;
  const reps = row.reps ?? 0;
  return reps ? `${rounds} rounds + ${reps}` : `${rounds} rounds`;
}

export function buildBoards(rows: LeaderboardRow[]): Board[] {
  const groups = new Map<string, { title: string; kind: "score" | "lift"; rows: LeaderboardRow[] }>();
  for (const row of rows) {
    const group = groups.get(row.board_key) ?? { title: row.board_title, kind: row.kind as "score" | "lift", rows: [] };
    group.rows.push(row);
    groups.set(row.board_key, group);
  }

  const boards: Board[] = [];
  for (const [key, group] of groups) {
    // One row per member per board already (best only — 0070).
    const sorted = [...group.rows].sort((a, b) => value(b) - value(a));
    boards.push({
      key,
      title: group.title,
      kind: group.kind,
      // Equal results share a rank (1, 2, 2, 4).
      entries: sorted.map((row) => ({
        rank: sorted.findIndex((other) => value(other) === value(row)) + 1,
        name: row.first_name,
        isMe: row.is_me,
        result: describe(row),
      })),
    });
  }
  // Conditioning first, then lifts; each alphabetical.
  return boards.sort((a, b) => (a.kind === b.kind ? a.title.localeCompare(b.title) : a.kind === "score" ? -1 : 1));
}
