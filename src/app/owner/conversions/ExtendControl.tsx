"use client";

import { useState, useTransition } from "react";
import { addDays, daysBetween, MAX_EXTENSION_DAYS } from "@/lib/programme";
import { extendProgramme } from "./actions";

function formatDay(dateKey: string) {
  return new Date(`${dateKey}T00:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** Give one member more time: +1 / +2 weeks, or any last day. Also shortens or removes an extension. */
export function ExtendControl({
  membershipId,
  name,
  lastDay,
  extensionDays,
  today,
}: {
  membershipId: string;
  name: string;
  lastDay: string;
  extensionDays: number;
  /** UK date from the server. */
  today: string;
}) {
  const finished = lastDay < today;
  const normalLastDay = addDays(lastDay, -extensionDays);
  const [open, setOpen] = useState(false);
  const [newLastDay, setNewLastDay] = useState("");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // A finished programme gets its extra weeks from today, not from when it ended.
  const quickFrom = finished ? today : lastDay;
  const change = newLastDay ? daysBetween(lastDay, newLastDay) : 0;

  function close() {
    setOpen(false);
    setNewLastDay("");
    setError(null);
  }

  function handleSave() {
    setError(null);
    startTransition(async () => {
      const result = await extendProgramme({ membershipId, newLastDay });
      if (result.error) setError(result.error);
      else close();
    });
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-blueprint-muted">
        <span>
          {finished ? "Finished" : "Last day"} {formatDay(lastDay)}
          {extensionDays > 0 && ` · extended by ${extensionDays} day${extensionDays === 1 ? "" : "s"}`}
        </span>
        <button
          type="button"
          onClick={() => (open ? close() : setOpen(true))}
          aria-expanded={open}
          aria-label={open ? `Close extension for ${name}` : `Extend ${name}'s programme`}
          className="text-blueprint-accent hover:underline"
        >
          {open ? "Close" : extensionDays > 0 ? "Change end date" : "Extend"}
        </button>
      </div>
      {open && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {[7, 14].map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setNewLastDay(addDays(quickFrom, days))}
              className="text-xs border border-blueprint-line rounded px-2 py-1.5 text-blueprint-ink hover:border-blueprint-accent"
            >
              +{days / 7} week{days === 7 ? "" : "s"}
            </button>
          ))}
          <label className="flex items-center gap-2 text-xs text-blueprint-muted">
            New last day
            <input
              type="date"
              value={newLastDay}
              min={normalLastDay > today ? normalLastDay : today}
              max={addDays(normalLastDay, MAX_EXTENSION_DAYS)}
              onChange={(e) => setNewLastDay(e.target.value)}
              className="text-xs bg-transparent border border-blueprint-line rounded px-2 py-1.5 text-blueprint-ink"
            />
          </label>
          {change !== 0 && (
            <button type="button" onClick={handleSave} disabled={isPending} className="fb-btn-primary text-xs disabled:opacity-50">
              {isPending ? "Saving…" : `Finish on ${formatDay(newLastDay)}`}
            </button>
          )}
          {change < 0 && (
            <p className="w-full text-xs text-amber-300">
              This shortens it. Classes already booked after that day stay booked.
            </p>
          )}
          {finished && change > 0 && (
            <p className="w-full text-xs text-blueprint-muted">This switches their programme back on so they can book again.</p>
          )}
          {error && <p className="w-full text-xs text-red-400">{error}</p>}
        </div>
      )}
    </div>
  );
}
