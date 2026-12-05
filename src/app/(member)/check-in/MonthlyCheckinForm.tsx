"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MONTHLY_QUESTIONS, MOODS, type MonthlyAnswerKey } from "@/lib/monthly-checkin";
import { submitMonthlyCheckin } from "./actions";

const textareaClass =
  "w-full bg-blueprint-raised border border-blueprint-line rounded-lg px-4 py-3 text-sm text-blueprint-ink placeholder:text-blueprint-muted focus:outline-none focus:border-blueprint-accent";

/**
 * Monthly check-in (0069): a mood is all that's needed (the quick
 * version); "Add more" opens the five questions for the longer one.
 */
export function MonthlyCheckinForm({ firstName, month }: { firstName: string; month: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [mood, setMood] = useState<number | null>(null);
  const [showMore, setShowMore] = useState(false);
  const [answers, setAnswers] = useState<Partial<Record<MonthlyAnswerKey, string>>>({});

  function handleSubmit() {
    if (mood === null) return;
    setError(null);
    startTransition(async () => {
      let result;
      try {
        result = await submitMonthlyCheckin({ mood, answers: showMore ? answers : {} });
      } catch {
        // Usually a page left open across an app update.
        setError("Couldn't send — refresh the page and try again.");
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-6">
      <div className="fb-card flex items-start gap-3">
        <Image src="/coach-ted.png" alt="" width={32} height={32} className="rounded-full object-cover shrink-0" />
        <p className="text-sm text-blueprint-ink">
          Hey {firstName} — your {month} check-in. One tap is enough, or add a bit more so your coach knows how
          things are really going.
        </p>
      </div>

      <div>
        <p className="text-sm text-blueprint-ink font-medium mb-2">How are you feeling about your training?</p>
        <div className="grid grid-cols-3 gap-2">
          {MOODS.map((m) => (
            <button
              key={m.value}
              type="button"
              onClick={() => setMood(m.value)}
              aria-pressed={mood === m.value}
              className={
                "rounded-lg py-3 flex flex-col items-center gap-1 border transition " +
                (mood === m.value
                  ? "bg-blueprint-accent/15 border-blueprint-accent"
                  : "border-blueprint-line hover:border-blueprint-accent")
              }
            >
              <span className="text-2xl leading-none" aria-hidden>
                {m.emoji}
              </span>
              <span className="text-xs text-blueprint-ink">{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      {showMore ? (
        MONTHLY_QUESTIONS.map(({ key, question, placeholder }) => (
          <div key={key}>
            <p className="text-sm text-blueprint-ink font-medium mb-2">
              {question} <span className="text-blueprint-muted font-normal">(optional)</span>
            </p>
            <textarea
              rows={2}
              maxLength={1000}
              value={answers[key] ?? ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [key]: e.target.value }))}
              className={textareaClass}
              placeholder={placeholder}
            />
          </div>
        ))
      ) : (
        <button
          type="button"
          onClick={() => setShowMore(true)}
          className="text-sm text-blueprint-accent hover:underline"
        >
          + Add more (5 quick questions)
        </button>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      <button
        type="button"
        onClick={handleSubmit}
        disabled={mood === null || isPending}
        className="fb-btn-primary w-full disabled:opacity-50"
      >
        {isPending ? "Sending…" : mood === null ? "Pick how you're feeling to send" : "Send check-in"}
      </button>
    </div>
  );
}
