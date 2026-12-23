"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RATING_LABELS } from "@/lib/weekly-checkin";
import { submitWeeklyCheckin } from "./actions";

type RatingKey = keyof typeof RATING_LABELS;

const RATING_QUESTIONS: { key: RatingKey; question: string }[] = [
  { key: "energy", question: "How was your energy this week?" },
  { key: "sleep", question: "How did you sleep?" },
  { key: "nutrition", question: "How was your nutrition?" },
];

const textareaClass =
  "w-full bg-blueprint-raised border border-blueprint-line rounded-lg px-4 py-3 text-sm text-blueprint-ink placeholder:text-blueprint-muted focus:outline-none focus:border-blueprint-accent";

export function CheckinForm({
  firstName,
  lastWeightKg,
  askWeight,
}: {
  firstName: string;
  lastWeightKg: number | null;
  /** False when the member has opted out of body measurements (0043). */
  askWeight: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [weightNotCharted, setWeightNotCharted] = useState(false);
  const [weight, setWeight] = useState("");
  const [ratings, setRatings] = useState<Record<RatingKey, number | null>>({
    energy: null,
    sleep: null,
    nutrition: null,
  });
  const [win, setWin] = useState("");
  const [struggle, setStruggle] = useState("");
  const [workaround, setWorkaround] = useState("");
  const [nextWeekAction, setNextWeekAction] = useState("");
  const [note, setNote] = useState("");

  const allRated = Object.values(ratings).every((r) => r !== null);

  function handleSubmit() {
    if (!allRated) return;
    setError(null);
    // "82,5" and "82kg" are what people actually type.
    const weightText = weight.trim().replace(",", ".").replace(/\s*kgs?$/i, "");
    startTransition(async () => {
      let result;
      try {
        result = await submitWeeklyCheckin({
          weightKg: weightText ? Number(weightText) : null,
          energy: ratings.energy!,
          sleep: ratings.sleep!,
          nutrition: ratings.nutrition!,
          win,
          struggle,
          workaround,
          nextWeekAction,
          noteForCoach: note,
        });
      } catch {
        // Usually a page left open across an app update — the old form can't
        // reach the new server code until it's reloaded.
        setError("Couldn't send — refresh the page and try again.");
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }
      if (result.weightNotCharted) {
        setWeightNotCharted(true);
        return;
      }
      router.refresh();
    });
  }

  if (weightNotCharted) {
    return (
      <div className="fb-card">
        <p className="text-sm text-blueprint-ink mb-2">
          Checked in — thanks, {firstName}. Your weight didn&apos;t make it onto your Progress chart though, so add it
          there.
        </p>
        <Link href="/progress/log-metrics" className="text-xs text-blueprint-accent">
          Add my weight →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="fb-card flex items-start gap-3">
        <Image src="/coach-ted.png" alt="" width={32} height={32} className="rounded-full object-cover shrink-0" />
        <p className="text-sm text-blueprint-ink">
          Hey {firstName} — weekly check-in time. Takes a minute, and your coach sees it so they can
          help with whatever&apos;s getting in the way.
        </p>
      </div>

      {askWeight && (
      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">
          This week&apos;s weight <span className="text-blueprint-muted font-normal">(optional)</span>
        </p>
        <div className="flex items-center gap-2">
          <input
            type="text"
            inputMode="decimal"
            value={weight}
            onChange={(e) => setWeight(e.target.value)}
            placeholder={lastWeightKg ? `Last time: ${lastWeightKg}` : "e.g. 82.5"}
            className={textareaClass + " max-w-[10rem]"}
          />
          <span className="text-sm text-blueprint-muted">kg</span>
        </div>
      </div>
      )}

      {RATING_QUESTIONS.map(({ key, question }) => (
        <div key={key}>
          <p className="text-sm text-blueprint-ink font-medium mb-2">{question}</p>
          <div className="grid grid-cols-5 gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRatings((prev) => ({ ...prev, [key]: n }))}
                className={
                  "rounded-lg py-2.5 text-sm font-medium border transition " +
                  (ratings[key] === n
                    ? "bg-blueprint-accent text-blueprint-bg border-blueprint-accent"
                    : "border-blueprint-line text-blueprint-ink hover:border-blueprint-accent")
                }
              >
                {n}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-[10px] text-blueprint-muted mt-1 px-0.5">
            <span>{RATING_LABELS[key][0]}</span>
            <span>{RATING_LABELS[key][1]}</span>
          </div>
        </div>
      ))}

      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">Biggest win this week?</p>
        <textarea rows={2} value={win} onChange={(e) => setWin(e.target.value)} className={textareaClass} placeholder="Big or small — it counts" />
      </div>

      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">What got in the way?</p>
        <textarea rows={2} value={struggle} onChange={(e) => setStruggle(e.target.value)} className={textareaClass} placeholder="Work, sleep, weekends…" />
      </div>

      {struggle.trim() && (
        <div>
          <p className="text-sm text-blueprint-ink font-medium mb-2">
            What&apos;s one thing you can put in place to get round that next week?
          </p>
          <textarea
            rows={2}
            value={workaround}
            onChange={(e) => setWorkaround(e.target.value)}
            className={textareaClass}
            placeholder="e.g. Prep Sunday's lunches, book the early class"
          />
        </div>
      )}

      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">
          What&apos;s the number 1 action you need to take to progress next week?
        </p>
        <textarea
          rows={2}
          value={nextWeekAction}
          onChange={(e) => setNextWeekAction(e.target.value)}
          className={textareaClass}
          placeholder="One thing — make it specific"
        />
      </div>

      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">
          Anything for your coach? <span className="text-blueprint-muted font-normal">(optional)</span>
        </p>
        <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={textareaClass} placeholder="Niggles, questions, schedule changes…" />
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={!allRated || isPending}
        className="fb-btn-primary w-full disabled:opacity-50"
      >
        {isPending ? "Sending…" : allRated ? "Send check-in" : "Rate all three to send"}
      </button>
    </div>
  );
}
