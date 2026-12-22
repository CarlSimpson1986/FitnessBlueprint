"use client";

import { useState, type ReactNode } from "react";

export type BookingsTab = "mine" | "schedule" | "history";

const TABS: { key: BookingsTab; label: string }[] = [
  { key: "mine", label: "My bookings" },
  { key: "schedule", label: "Schedule" },
  { key: "history", label: "History" },
];

/**
 * Every tab's content is rendered server-side and passed in as ReactNode —
 * this just toggles visibility client-side (display:none, not unmount) so
 * nested client components like WaitlistPanel/GuestInvitePanel don't lose
 * their local state on switch.
 */
export function BookingsTabs({
  myBookings,
  schedule,
  history,
  initialTab = "mine",
}: {
  myBookings: ReactNode;
  schedule: ReactNode;
  history: ReactNode;
  /** From ?tab= — e.g. coming back from a past workout lands on History. */
  initialTab?: BookingsTab;
}) {
  const [tab, setTab] = useState<BookingsTab>(initialTab);
  const content: Record<BookingsTab, ReactNode> = { mine: myBookings, schedule, history };

  return (
    <div>
      <div className="flex gap-2 mb-4">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            aria-pressed={tab === key}
            className={
              tab === key
                ? "flex-1 text-xs font-medium text-black bg-blueprint-accent rounded-lg px-2 py-2 transition"
                : "flex-1 text-xs font-medium text-blueprint-muted border border-blueprint-line rounded-lg px-2 py-2 hover:border-blueprint-accent transition"
            }
          >
            {label}
          </button>
        ))}
      </div>

      {TABS.map(({ key }) => (
        <div key={key} style={{ display: tab === key ? "block" : "none" }}>
          {content[key]}
        </div>
      ))}
    </div>
  );
}
