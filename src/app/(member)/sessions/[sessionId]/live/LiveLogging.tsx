"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatSessionDate } from "@/lib/format";
import { loadFinishedSections, saveFinishedSections } from "@/lib/finished-sections";
import {
  SEGMENT_TYPE_ACCENT,
  segmentDisplayLabel,
  type MetricType,
  type ScoreType,
  type SegmentType,
} from "@/lib/workout-content";
import { finishWorkout, logExerciseSet, savePartScore } from "./actions";

export type LiveSet = {
  id: string;
  setNumber: number;
  target: string | null;
  weightKg: number | null;
  reps: number | null;
  timeSeconds: number | null;
  distanceM: number | null;
  // Reference only, computed from the member's own logged history —
  // never auto-filled into the inputs below, they always type their own.
  lastWeightKg: number | null;
  lastReps: number | null;
  suggestedKg: number | null;
  suggestionBasis: string | null;
};

export type LiveExercise = {
  id: string;
  name: string;
  metricType: MetricType;
  eachSide: boolean;
  sets: LiveSet[];
};

export type LiveSegment = {
  id: string;
  type: SegmentType;
  label: string | null;
  /** False = warm-up / cool-down style section: listed, nothing to log (0057). */
  isScored: boolean;
  /** Set = a text-only part (0065): shown as written, nothing to log. */
  textContent: string | null;
  /** Text parts only (0066): what the member enters for the whole part. */
  scoreType: ScoreType;
  score: PartScore | null;
  exercises: LiveExercise[];
};

export type PartScore = {
  rounds: number | null;
  reps: number | null;
  timeSeconds: number | null;
  notes: string | null;
};

function isSetLogged(set: LiveSet, metricType: MetricType): boolean {
  switch (metricType) {
    case "weight_kg":
      return set.weightKg !== null;
    case "weight_kg_and_reps":
      return set.weightKg !== null && set.reps !== null;
    case "reps_only":
      return set.reps !== null;
    case "time_seconds":
      return set.timeSeconds !== null;
    case "distance_m":
      return set.distanceM !== null;
  }
}

function isExerciseComplete(exercise: LiveExercise): boolean {
  return exercise.sets.length > 0 && exercise.sets.every((s) => isSetLogged(s, exercise.metricType));
}

function isSegmentComplete(segment: LiveSegment): boolean {
  // An unscored section has nothing to log, so it's done when the member
  // taps "Finish section".
  if (!segment.isScored) return false;
  return segment.exercises.length > 0 && segment.exercises.every(isExerciseComplete);
}

/** A section with something to log that the member hasn't logged any of yet. */
function isSegmentUntouched(segment: LiveSegment): boolean {
  if (segment.textContent !== null) return segment.scoreType !== "none" && segment.score === null;
  if (!segment.isScored) return false;
  return segment.exercises.every((ex) => ex.sets.every((s) => !isSetLogged(s, ex.metricType)));
}

function numberOrNull(value: string): number | null {
  if (value.trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

type SetPatch = Partial<Pick<LiveSet, "weightKg" | "reps" | "timeSeconds" | "distanceM">>;

function SetRow({ set, metricType, onSave }: { set: LiveSet; metricType: MetricType; onSave: (patch: SetPatch) => void }) {
  const [weight, setWeight] = useState(set.weightKg?.toString() ?? "");
  const [reps, setReps] = useState(set.reps?.toString() ?? "");
  const [time, setTime] = useState(set.timeSeconds?.toString() ?? "");
  const [distance, setDistance] = useState(set.distanceM?.toString() ?? "");
  // Every save sends the whole set, not just the box that changed: the
  // save is an upsert of the full row, so sending only reps used to wipe
  // the weight typed a moment before (found 2026-12-05).
  const saveAll = () =>
    onSave({
      weightKg: numberOrNull(weight),
      reps: numberOrNull(reps),
      timeSeconds: numberOrNull(time),
      distanceM: numberOrNull(distance),
    });

  const fieldClass =
    "w-16 bg-blueprint-raised border border-blueprint-line rounded text-sm text-center text-blueprint-ink px-1 py-1.5 focus:outline-none focus:border-blueprint-accent";

  const showWeightHistory = metricType === "weight_kg" || metricType === "weight_kg_and_reps";

  return (
    <div className="space-y-0.5">
    <div className="flex items-center gap-2">
      <span className="text-xs text-blueprint-muted w-4">{set.setNumber}</span>
      {(metricType === "weight_kg" || metricType === "weight_kg_and_reps") && (
        <input
          type="number"
          inputMode="decimal"
          placeholder="kg"
          value={weight}
          onChange={(e) => setWeight(e.target.value)}
          onBlur={saveAll}
          className={fieldClass}
        />
      )}
      {(metricType === "reps_only" || metricType === "weight_kg_and_reps") && (
        <input
          type="number"
          inputMode="numeric"
          placeholder="reps"
          value={reps}
          onChange={(e) => setReps(e.target.value)}
          onBlur={saveAll}
          className={fieldClass}
        />
      )}
      {metricType === "time_seconds" && (
        <input
          type="number"
          inputMode="numeric"
          placeholder="sec"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          onBlur={saveAll}
          className={fieldClass}
        />
      )}
      {metricType === "distance_m" && (
        <input
          type="number"
          inputMode="decimal"
          placeholder="m"
          value={distance}
          onChange={(e) => setDistance(e.target.value)}
          onBlur={saveAll}
          className={fieldClass}
        />
      )}
      {set.target && <span className="text-[10px] text-blueprint-muted">target: {set.target}</span>}
    </div>
      {showWeightHistory && (set.lastWeightKg !== null || set.suggestedKg !== null) && (
        <p className="text-[10px] text-blueprint-dim pl-6">
          {set.lastWeightKg !== null && (
            <>
              Last time: {set.lastWeightKg}kg{set.lastReps !== null ? ` × ${set.lastReps}` : ""}
            </>
          )}
          {set.suggestedKg !== null && (
            <>
              {set.lastWeightKg !== null ? " · " : ""}
              <span title={set.suggestionBasis ?? undefined}>Suggested ~{set.suggestedKg}kg</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

/**
 * One score for a whole text part (0066): AMRAP rounds + reps, a time
 * (entered as minutes and seconds), or optional notes. Saves on blur,
 * like SetRow.
 */
function PartScoreBlock({
  sessionId,
  segmentId,
  scoreType,
  score,
  onSaved,
}: {
  sessionId: string;
  segmentId: string;
  scoreType: ScoreType;
  score: PartScore | null;
  /** Keeps the parent's copy current, so reopening the part shows it. */
  onSaved: (score: PartScore) => void;
}) {
  const [rounds, setRounds] = useState(score?.rounds?.toString() ?? "");
  const [reps, setReps] = useState(score?.reps?.toString() ?? "");
  const [minutes, setMinutes] = useState(score?.timeSeconds != null ? Math.floor(score.timeSeconds / 60).toString() : "");
  const [seconds, setSeconds] = useState(score?.timeSeconds != null ? (score.timeSeconds % 60).toString() : "");
  const [notes, setNotes] = useState(score?.notes ?? "");
  const [error, setError] = useState<string | null>(null);

  const fieldClass =
    "w-16 bg-blueprint-raised border border-blueprint-line rounded text-sm text-center text-blueprint-ink px-1 py-1.5 focus:outline-none focus:border-blueprint-accent";

  async function save() {
    setError(null);
    const m = numberOrNull(minutes);
    const sec = numberOrNull(seconds);
    const timeSeconds = m === null && sec === null ? null : Math.round((m ?? 0) * 60 + (sec ?? 0));
    const next: PartScore = {
      rounds: scoreType === "rounds_reps" ? numberOrNull(rounds) : null,
      reps: scoreType === "rounds_reps" ? numberOrNull(reps) : null,
      timeSeconds: scoreType === "time" && timeSeconds ? timeSeconds : null,
      notes: scoreType === "notes" ? notes : null,
    };
    onSaved(next);
    const result = await savePartScore({ sessionId, segmentId, ...next });
    if (result.error) setError("Couldn't save your score. Try again.");
  }

  return (
    <div className="space-y-1">
      <p className="text-[10px] font-mono uppercase tracking-wide text-blueprint-muted">
        {scoreType === "notes" ? "Your notes (optional)" : "Your score"}
      </p>
      {scoreType === "rounds_reps" && (
        <div className="flex items-center gap-2 text-xs text-blueprint-muted">
          <input type="number" inputMode="numeric" min={0} placeholder="rounds" value={rounds}
            onChange={(e) => setRounds(e.target.value)} onBlur={save} className={fieldClass} />
          +
          <input type="number" inputMode="numeric" min={0} placeholder="reps" value={reps}
            onChange={(e) => setReps(e.target.value)} onBlur={save} className={fieldClass} />
        </div>
      )}
      {scoreType === "time" && (
        <div className="flex items-center gap-2 text-xs text-blueprint-muted">
          <input type="number" inputMode="numeric" min={0} placeholder="min" value={minutes}
            onChange={(e) => setMinutes(e.target.value)} onBlur={save} className={fieldClass} />
          :
          <input type="number" inputMode="numeric" min={0} max={59} placeholder="sec" value={seconds}
            onChange={(e) => setSeconds(e.target.value)} onBlur={save} className={fieldClass} />
        </div>
      )}
      {scoreType === "notes" && (
        <textarea
          rows={3}
          placeholder="e.g. Z press 20kg, calves 3x20"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={save}
          className="w-full bg-blueprint-raised border border-blueprint-line rounded text-sm text-blueprint-ink px-2 py-1.5 focus:outline-none focus:border-blueprint-accent"
        />
      )}
      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}

function ExerciseBlock({
  exercise,
  onSetSave,
}: {
  exercise: LiveExercise;
  onSetSave: (setId: string, patch: SetPatch) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm text-blueprint-ink font-medium">
          {exercise.name}
          {exercise.eachSide ? " (each side)" : ""}
        </span>
        <span className="text-[10px] text-blueprint-muted">{exercise.sets.length} sets</span>
      </div>
      <div className="space-y-1">
        {exercise.sets.map((set) => (
          <SetRow
            key={set.id}
            set={set}
            metricType={exercise.metricType}
            onSave={(patch) => onSetSave(set.id, patch)}
          />
        ))}
      </div>
    </div>
  );
}

function DoneRow({ label, onEdit }: { label: string; onEdit?: () => void }) {
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-blueprint-muted">{label}</span>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="ml-auto mr-3 text-[11px] font-mono uppercase tracking-wide text-blueprint-muted hover:text-blueprint-accent"
        >
          Edit
        </button>
      )}
      <svg
        className="text-blueprint-accent"
        style={{ width: 16, height: 16 }}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M9 12l2 2 4-4" />
      </svg>
    </div>
  );
}

export function LiveLogging({
  sessionId,
  className,
  coachName,
  initialSegments,
  isOver,
  sessionDate,
  needsFinish,
}: {
  sessionId: string;
  className: string;
  coachName: string;
  initialSegments: LiveSegment[];
  /** The class has finished: show every part open, to add or fix scores. */
  isOver: boolean;
  sessionDate: string;
  /** Not marked attended yet, so finishing still has to do that. */
  needsFinish: boolean;
}) {
  const router = useRouter();
  const [segments, setSegments] = useState(initialSegments);
  const [isPending, startTransition] = useTransition();
  const [finishError, setFinishError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Sections the member moved on from with "Finish section" (not every set
  // logged), and the one they've reopened to fix — Carl/Guy, 2026-10-05.
  const [finishedIds, setFinishedIds] = useState<Set<string>>(new Set());
  const [reopenedId, setReopenedId] = useState<string | null>(null);

  useEffect(() => {
    // One-time client-only localStorage read (no SSR value exists to seed
    // this with) — the resulting extra render is intentional, not the
    // cascading-render pattern this rule otherwise guards against.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFinishedIds(loadFinishedSections(sessionId));
  }, [sessionId]);

  function finishSection(segmentId: string) {
    const next = new Set(finishedIds).add(segmentId);
    setFinishedIds(next);
    saveFinishedSections(sessionId, next);
    setReopenedId(null);
  }

  function handleSetSave(setId: string, exerciseId: string, patch: SetPatch) {
    setSegments((prev) =>
      prev.map((seg) => ({
        ...seg,
        exercises: seg.exercises.map((ex) =>
          ex.id !== exerciseId
            ? ex
            : { ...ex, sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
        ),
      }))
    );

    startTransition(async () => {
      const result = await logExerciseSet({
        sessionId,
        setId,
        exerciseId,
        weightKg: patch.weightKg ?? null,
        reps: patch.reps ?? null,
        timeSeconds: patch.timeSeconds ?? null,
        distanceM: patch.distanceM ?? null,
      });
      setSaveError(result.error ? "That last change didn't save. Tap the box and try again." : null);
    });
  }

  function handleFinish() {
    setFinishError(null);
    startTransition(async () => {
      const result = await finishWorkout(sessionId);
      if (result.error) {
        setFinishError(result.error);
        return;
      }
      router.push(`/sessions/${sessionId}/finish`);
    });
  }

  // Determine how far through the segment list the member has reached:
  // everything before the first incomplete segment renders collapsed
  // (done), that first incomplete segment renders fully, everything after
  // it is just previewed by name.
  const isDone = (s: LiveSegment) => isSegmentComplete(s) || finishedIds.has(s.id);
  const activeSegmentIndex = segments.findIndex((s) => !isDone(s));
  const reachedIndex = isOver || activeSegmentIndex === -1 ? segments.length : activeSegmentIndex;
  const allDone = reachedIndex === segments.length;

  return (
    <main className="min-h-screen px-5 py-8 pb-24">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Link
            href={isOver ? "/sessions?tab=history" : "/"}
            className="text-xs text-blueprint-muted hover:text-blueprint-accent"
          >
            {isOver ? "← History" : "← Home"}
          </Link>
          <Link
            href={`/sessions/${sessionId}/leaderboard`}
            className="text-xs text-blueprint-muted hover:text-blueprint-accent"
          >
            🏆 Leaderboard
          </Link>
        </div>
        <p className="fb-eyebrow mb-1">
          {isOver ? `${formatSessionDate(sessionDate)} · ` : ""}with {coachName}
        </p>
        <h1 className={`text-2xl font-semibold text-blueprint-ink ${isOver ? "mb-2" : "mb-6"}`}>{className}</h1>
        {isOver && (
          <p className="text-xs text-blueprint-muted mb-6">
            Add or change your weights and scores. They save as you go.
          </p>
        )}

        <div className="space-y-4">
          {segments.map((segment, segIndex) => {
            if (segIndex > reachedIndex) {
              return (
                <p key={segment.id} className="text-xs text-blueprint-dim">
                  {segmentDisplayLabel(segments, segIndex)}
                </p>
              );
            }

            const isReopened = segment.id === reopenedId;
            if (!isOver && segIndex < reachedIndex && !isReopened) {
              return (
                <div key={segment.id} className="fb-card">
                  <DoneRow
                    label={segmentDisplayLabel(segments, segIndex)}
                    onEdit={segment.isScored ? () => setReopenedId(segment.id) : undefined}
                  />
                </div>
              );
            }

            // The active part, or a finished one reopened to fix. Every
            // exercise in the part shows at once (2026-10-05): parts no
            // longer have a sets/circuit type, so members log in whatever
            // order the class runs.

            return (
              <div
                key={segment.id}
                className="rounded overflow-hidden border border-blueprint-line"
                style={{ borderTop: `3px solid ${SEGMENT_TYPE_ACCENT[segment.type]}` }}
              >
                <div className="bg-blueprint-raised/60 px-4 py-2">
                  <p className="text-xs text-blueprint-muted">
                    {segmentDisplayLabel(segments, segIndex)}
                    {segment.type === "circuit" ? " · repeat as shown · log as you go" : ""}
                  </p>
                </div>
                <div className="p-3 space-y-3">
                  {segment.textContent !== null ? (
                    <>
                      <p className="text-sm text-blueprint-ink whitespace-pre-line">{segment.textContent}</p>
                      {segment.scoreType !== "none" && (
                        <PartScoreBlock
                          sessionId={sessionId}
                          segmentId={segment.id}
                          scoreType={segment.scoreType}
                          score={segment.score}
                          onSaved={(score) =>
                            setSegments((prev) => prev.map((seg) => (seg.id === segment.id ? { ...seg, score } : seg)))
                          }
                        />
                      )}
                    </>
                  ) : !segment.isScored ? (
                    <ul className="space-y-1.5">
                      {segment.exercises.map((exercise) => (
                        <li key={exercise.id} className="text-sm text-blueprint-ink">
                          {exercise.name}
                          {exercise.eachSide ? " (each side)" : ""}
                          {exercise.sets[0]?.target && (
                            <span className="text-blueprint-muted">
                              {" "}
                              · {exercise.sets.length > 1 ? `${exercise.sets.length} x ` : ""}
                              {exercise.sets[0].target}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    segment.exercises.map((exercise) => (
                      <ExerciseBlock
                        key={exercise.id}
                        exercise={exercise}
                        onSetSave={(setId, patch) => handleSetSave(setId, exercise.id, patch)}
                      />
                    ))
                  )}
                  {!isOver && (
                    <button
                      type="button"
                      onClick={() => (isReopened ? setReopenedId(null) : finishSection(segment.id))}
                      className="w-full text-xs font-mono uppercase tracking-wide text-blueprint-ink border border-blueprint-line rounded py-2 hover:border-blueprint-accent hover:text-blueprint-accent transition"
                    >
                      {isReopened ? "Done editing" : isSegmentUntouched(segment) ? "Skip / finish section" : "Finish section"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {saveError && <p className="text-sm text-red-400 mt-4">{saveError}</p>}

        {isOver && !needsFinish ? (
          // Already marked attended, and every box saves itself.
          <Link href="/sessions?tab=history" className="fb-btn-primary block text-center mt-6">
            Done
          </Link>
        ) : allDone ? (
          <button type="button" onClick={handleFinish} disabled={isPending} className="fb-btn-primary w-full mt-6">
            {isPending ? "…" : "Finish workout"}
          </button>
        ) : (
          <button
            type="button"
            onClick={handleFinish}
            disabled={isPending}
            className="block mx-auto mt-6 text-xs text-blueprint-muted underline hover:text-blueprint-accent"
          >
            {isPending ? "…" : "End workout early"}
          </button>
        )}
        {finishError && <p className="text-sm text-red-400 mt-2">{finishError}</p>}
      </div>
    </main>
  );
}
