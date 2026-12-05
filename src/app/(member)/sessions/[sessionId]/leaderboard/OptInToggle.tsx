"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setLeaderboardOptIn } from "./actions";

export function OptInToggle({ sessionId, initialOn }: { sessionId: string; initialOn: boolean }) {
  const [on, setOn] = useState(initialOn);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  function toggle() {
    const next = !on;
    setError(null);
    startTransition(async () => {
      const result = await setLeaderboardOptIn(sessionId, next);
      if (result.error) setError(result.error);
      else {
        setOn(next);
        // Show (or drop) their line on the boards straight away.
        router.refresh();
      }
    });
  }

  return (
    <div className="fb-card mb-6">
      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={on}
          onChange={toggle}
          disabled={isPending}
          className="mt-1 h-5 w-5 accent-blueprint-accent"
        />
        <span>
          <span className="block text-blueprint-ink font-medium">Put me on today&apos;s leaderboard</span>
          <span className="block text-xs text-blueprint-muted mt-0.5">
            Shows your first name with your scores and heaviest lifts from this class. Untick any time to come off.
          </span>
        </span>
      </label>
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
    </div>
  );
}
