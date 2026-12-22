"use client";

import { useState } from "react";
import { SessionRoster } from "./SessionRoster";

/**
 * A class later this week: one line with how many are booked, and the
 * roster on tap. Loaded only when opened — the owner's week can be dozens
 * of classes, and each roster is its own request. View-only: attendance
 * and notes are for the day itself.
 */
export function UpcomingClass({
  sessionId,
  title,
  coachName,
  taken,
  capacity,
}: {
  sessionId: string;
  title: string;
  coachName: string;
  taken: number;
  capacity: number;
}) {
  const [opened, setOpened] = useState(false);

  return (
    <details
      className="border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded"
      onToggle={(event) => {
        if (event.currentTarget.open) setOpened(true);
      }}
    >
      <summary className="cursor-pointer px-4 py-3 flex items-center justify-between gap-4">
        <span>
          <span className="block text-blueprint-ink font-medium">{title}</span>
          <span className="block text-xs text-blueprint-muted mt-1">{coachName}</span>
        </span>
        <span className="text-xs text-blueprint-accent whitespace-nowrap">
          {taken}/{capacity} booked
        </span>
      </summary>
      {opened && <SessionRoster sessionId={sessionId} canMark={false} showNotes={false} />}
    </details>
  );
}
