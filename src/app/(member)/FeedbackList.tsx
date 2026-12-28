"use client";

import { useState } from "react";
import { SessionRatingQuestions } from "@/components/SessionRatingQuestions";
import { formatSessionDate, formatSessionTime } from "@/lib/format";
import { EMPTY_RATINGS, allRated, type FeedbackRatings } from "@/lib/session-feedback";
import { skipFeedback, submitFeedback } from "./feedback-actions";

type FeedbackItem = {
  sessionId: string;
  sessionDate: string;
  startTime: string;
  templateName: string;
};

/** Home's "Rate your last session". The server only sends classes still open to rate (my_sessions_to_rate, 0079). */
export function FeedbackList({ items }: { items: FeedbackItem[] }) {
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const pending = items.filter((item) => !doneIds.includes(item.sessionId));

  if (pending.length === 0) return null;

  return (
    <section id="rate" className="scroll-mt-6">
      <p className="fb-eyebrow mb-2 mt-6">Rate your last session</p>
      <ul className="space-y-4 mb-4">
        {pending.map((item) => (
          <FeedbackCard
            key={item.sessionId}
            item={item}
            onDone={() => setDoneIds((prev) => [...prev, item.sessionId])}
          />
        ))}
      </ul>
    </section>
  );
}

function FeedbackCard({ item, onDone }: { item: FeedbackItem; onDone: () => void }) {
  const [ratings, setRatings] = useState<FeedbackRatings>(EMPTY_RATINGS);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = allRated(ratings) && !isSubmitting;

  async function handleSubmit() {
    setError(null);
    setIsSubmitting(true);

    try {
      const result = await submitFeedback({
        sessionId: item.sessionId,
        ratings,
        comment,
      });

      if (result.error) {
        setError(result.error);
      } else {
        onDone();
      }
    } catch {
      setError("Something went wrong — please try again.");
    }

    setIsSubmitting(false);
  }

  async function handleSkip() {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await skipFeedback(item.sessionId);
      if (result.error) setError(result.error);
      else onDone();
    } catch {
      setError("Something went wrong — please try again.");
    }
    setIsSubmitting(false);
  }

  return (
    <li className="fb-card">
      <p className="text-blueprint-ink font-medium mb-3">
        {formatSessionDate(item.sessionDate)} · {formatSessionTime(item.startTime)} ·{" "}
        {item.templateName}
      </p>

      <div className="mb-3">
        <SessionRatingQuestions ratings={ratings} onChange={setRatings} />
      </div>

      <textarea
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Anything you'd like to add? (optional)"
        rows={2}
        className="w-full text-sm bg-transparent border border-blueprint-line rounded px-3 py-2 text-blueprint-ink placeholder:text-blueprint-muted mb-3 resize-none"
      />

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={handleSubmit}
          disabled={!canSubmit}
          className="fb-btn-primary disabled:opacity-50"
        >
          {isSubmitting ? "…" : "Submit"}
        </button>
        <button
          type="button"
          onClick={handleSkip}
          disabled={isSubmitting}
          className="text-sm text-blueprint-muted hover:text-blueprint-ink px-3 py-2 disabled:opacity-50"
        >
          Skip
        </button>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    </li>
  );
}
