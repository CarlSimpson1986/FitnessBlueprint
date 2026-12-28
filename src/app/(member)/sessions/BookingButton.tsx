"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { bookSession, cancelBooking } from "./actions";
import { HealthConsentDialog } from "@/components/HealthConsentDialog";
import { LATE_CANCEL_MS } from "@/lib/booking-window";

export function BookingButton({
  sessionId,
  bookingId,
  isFull,
  allowanceFull = false,
  allowancePeriod = "week",
  startsAt,
  showBooked = false,
  fromWaitlist = false,
}: {
  sessionId: string;
  bookingId: string | null;
  isFull: boolean;
  /** The member's plan allowance for that week / month is already used up. */
  allowanceFull?: boolean;
  /** Which allowance: weekly plans say "Week full", monthly ones "Month full". */
  allowancePeriod?: "week" | "month";
  /** Session start (epoch ms, ukSessionStart) — inside 3 hours the cancel warning says it still counts. */
  startsAt?: number;
  /** Show a "Booked" tick beside Cancel — for the Schedule list, where booked and unbooked classes sit together. */
  showBooked?: boolean;
  /** Booked in by the waitlist (0078): free to cancel right up to the start. */
  fromWaitlist?: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [askingHealth, setAskingHealth] = useState(false);
  // Spec: "cancellation rules and any consequences are shown before
  // confirming a cancellation". Every cancel is confirmed (members found
  // the old one-tap Cancel unclear, 2026-12); inside 3 hours the class
  // still counts towards their week (0059), so the warning says so.
  // null = not asking; otherwise whether it's inside 3 hours, worked out on press.
  const [confirmingCancel, setConfirmingCancel] = useState<null | { late: boolean }>(null);
  const isLateCancel = confirmingCancel?.late ?? false;

  function handlePress() {
    if (bookingId) {
      const freeUntil = fromWaitlist ? 0 : LATE_CANCEL_MS;
      setConfirmingCancel({ late: startsAt !== undefined && Date.now() >= startsAt - freeUntil });
      return;
    }
    handleClick();
  }

  function handleClick() {
    setError(null);
    startTransition(async () => {
      let succeeded = false;

      try {
        const result = bookingId
          ? await cancelBooking(bookingId)
          : await bookSession(sessionId);

        if ("needsHealthAnswer" in result && result.needsHealthAnswer) {
          setAskingHealth(true);
        } else if (result.error) {
          setError(result.error);
        } else {
          succeeded = true;
        }
      } catch {
        setError("Something went wrong — please try again.");
      }

      // router.refresh() runs its own internal transition — starting it
      // as a fresh transition here (rather than nesting the call inside
      // the one above) is what keeps isPending true until the refreshed
      // data actually lands, instead of resolving early and only
      // visibly updating once some other transition happens to flush it.
      if (succeeded) {
        startTransition(() => {
          router.refresh();
        });
      }
    });
  }

  if (!bookingId && isFull) {
    return (
      <span className="text-xs font-medium text-blueprint-muted border border-blueprint-line/60 rounded-lg px-3 py-2">
        Full
      </span>
    );
  }

  if (!bookingId && allowanceFull) {
    return (
      <span className="text-xs font-medium text-blueprint-muted border border-blueprint-line/60 rounded-lg px-3 py-2 text-center">
        {allowancePeriod === "month" ? "Month full" : "Week full"}
      </span>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex items-center gap-2">
        {bookingId && showBooked && (
          <span className="text-xs font-medium text-blueprint-accent whitespace-nowrap">✓ Booked</span>
        )}
        <button
          type="button"
          onClick={handlePress}
          disabled={isPending || confirmingCancel !== null}
          className={
            bookingId
              ? "text-xs font-medium text-red-400 border border-red-400/60 rounded-lg px-3 py-2 whitespace-nowrap hover:bg-red-400/10 disabled:opacity-50 transition"
              : "text-xs font-medium text-black bg-blueprint-accent rounded-lg px-3 py-2 hover:opacity-90 disabled:opacity-50 transition"
          }
        >
          {isPending ? "…" : bookingId ? "Cancel booking" : "Book"}
        </button>
      </div>
      {confirmingCancel && (
        <div className="max-w-[16rem] text-right space-y-1.5">
          <p className="text-xs text-blueprint-muted">
            {isLateCancel && fromWaitlist ? (
              <>This class has already started, so cancelling now still counts as one of your classes.</>
            ) : isLateCancel ? (
              <>
                It&apos;s less than 3 hours to go, so this still counts as one of your classes this week (a
                drop-in isn&apos;t refunded). If something came up, tell your coach: they can excuse it.
              </>
            ) : (
              <>
                Cancel this booking? Your place goes to the next person.
                {fromWaitlist && " You came off the waitlist, so it won't use up a class."}
              </>
            )}
          </p>
          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setConfirmingCancel(null)}
              className="text-xs text-blueprint-muted hover:text-blueprint-ink"
            >
              Keep my place
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmingCancel(null);
                handleClick();
              }}
              className="text-xs text-red-400 hover:underline"
            >
              {isLateCancel ? "Cancel anyway" : "Yes, cancel"}
            </button>
          </div>
        </div>
      )}
      {error && <p className="text-xs text-red-400 max-w-[16rem] text-right">{error}</p>}
      {askingHealth && (
        <HealthConsentDialog
          reason="One quick question before your first booking."
          onClose={() => setAskingHealth(false)}
          onAnswered={() => {
            setAskingHealth(false);
            handleClick();
          }}
        />
      )}
    </div>
  );
}
