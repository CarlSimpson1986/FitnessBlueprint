// Leaderboard ranking (0070): AMRAPs most first, for time fastest first,
// lifts heaviest first with reps breaking a tie; equal results share a rank.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBoards, formatTime, type LeaderboardRow } from "@/lib/leaderboard";

const base = { board_title: "Finisher", score_type: null, is_me: false, rounds: null, reps: null, time_seconds: null, weight_kg: null };
const row = (r: Partial<LeaderboardRow> & { first_name: string }): LeaderboardRow => ({ ...base, kind: "score", board_key: "k", ...r });

test("AMRAP: more rounds wins, then extra reps", () => {
  const [board] = buildBoards([
    row({ first_name: "A", score_type: "rounds_reps", rounds: 5, reps: 3 }),
    row({ first_name: "B", score_type: "rounds_reps", rounds: 6, reps: 0 }),
    row({ first_name: "C", score_type: "rounds_reps", rounds: 5, reps: 10 }),
  ]);
  assert.deepEqual(board!.entries.map((e) => [e.rank, e.name, e.result]), [
    [1, "B", "6 rounds"],
    [2, "C", "5 rounds + 10"],
    [3, "A", "5 rounds + 3"],
  ]);
});

test("for time: fastest first, ties share a rank", () => {
  const [board] = buildBoards([
    row({ first_name: "A", score_type: "time", time_seconds: 400 }),
    row({ first_name: "B", score_type: "time", time_seconds: 365 }),
    row({ first_name: "C", score_type: "time", time_seconds: 400 }),
    row({ first_name: "D", score_type: "time", time_seconds: 500 }),
  ]);
  assert.deepEqual(board!.entries.map((e) => [e.rank, e.result]), [
    [1, "6:05"],
    [2, "6:40"],
    [2, "6:40"],
    [4, "8:20"],
  ]);
});

test("lifts: heaviest first, more reps at the same weight wins; scores listed before lifts", () => {
  const boards = buildBoards([
    row({ first_name: "A", kind: "lift", board_key: "sq", board_title: "Back squat", weight_kg: 80, reps: 5 }),
    row({ first_name: "B", kind: "lift", board_key: "sq", board_title: "Back squat", weight_kg: 80, reps: 8 }),
    row({ first_name: "C", kind: "lift", board_key: "sq", board_title: "Back squat", weight_kg: 100, reps: null }),
    row({ first_name: "A", score_type: "time", time_seconds: 300 }),
  ]);
  assert.deepEqual(boards.map((b) => b.kind), ["score", "lift"]);
  assert.deepEqual(boards[1]!.entries.map((e) => [e.name, e.result]), [
    ["C", "100kg"],
    ["B", "80kg × 8"],
    ["A", "80kg × 5"],
  ]);
});

test("formatTime pads seconds", () => {
  assert.equal(formatTime(65), "1:05");
  assert.equal(formatTime(600), "10:00");
});
