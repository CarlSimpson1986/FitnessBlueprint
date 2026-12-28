import Link from "next/link";
import { requireProfile } from "@/lib/auth";
import { formatSessionDate, formatSessionTime, toLocalDateKey } from "@/lib/format";
import { ReadinessCheckin } from "../ReadinessCheckin";
import { BookingButton } from "./BookingButton";
import { WaitlistPanel } from "./WaitlistPanel";
import { GuestInvitePanel } from "./GuestInvitePanel";
import { InviteResponsePanel } from "./InviteResponsePanel";
import { BookingsTabs, type BookingsTab } from "./BookingsTabs";
import { WorkoutHistory, type HistoryItem } from "./WorkoutHistory";
import {
  BOOKING_WINDOW_DAYS,
  LATE_CANCEL_MS,
  addDaysToKey,
  lastBookableDate,
  ukSessionStart,
  ukToday as getUkToday,
} from "@/lib/booking-window";

/** How far back the History tab goes. */
const HISTORY_DAYS = 365;

export default async function SessionsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const initialTab: BookingsTab = tab === "schedule" || tab === "history" ? tab : "mine";
  const { supabase, user, profile } = await requireProfile();

  const today = new Date().toISOString().slice(0, 10);
  // Last date worth loading: the booking window, plus a day (see the sessions query).
  const loadUntil = addDaysToKey(lastBookableDate(today), 1);

  const [
    { data: sessions },
    { data: templates },
    { data: coaches },
    { data: activeMembership },
    { data: allPlans },
    { data: creditLedgerRows },
  ] = await Promise.all([
    // Only up to the end of the booking window. With recurring classes
    // (up to 52 weeks ahead) "every future class" hit the 1000-row cap
    // and booked classes still said "Book" (tester report, fixed
    // 2026-12-05). Nothing further out can hold a booking — book_session()
    // refuses past the window (0074), and waitlists / guest invites only cover bookable
    // classes. The +1 day covers UTC-vs-UK dates around midnight; the
    // Schedule filter below trims to the exact UK window.
    supabase
      .from("sessions")
      .select("*")
      .eq("status", "scheduled")
      .gte("session_date", today)
      .lte("session_date", loadUntil)
      .order("session_date")
      .order("start_time"),
    supabase.from("session_templates").select("id, name"),
    supabase.rpc("list_coach_names"),
    supabase
      .from("member_memberships")
      .select("plan_id")
      .eq("member_id", user.id)
      .eq("status", "active")
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase.from("membership_plans").select("id, name, credit_pack_size, sessions_per_week, sessions_per_month"),
    supabase.from("credit_ledger").select("delta").eq("member_id", user.id),
  ]);

  const sessionRows = sessions ?? [];
  const sessionIds = sessionRows.map((s) => s.id);

  const planById = new Map((allPlans ?? []).map((p) => [p.id, p]));
  const activePlan = activeMembership ? planById.get(activeMembership.plan_id) : null;
  const activePlanName = activePlan?.name ?? null;
  const creditBalance = activePlan?.credit_pack_size
    ? (creditLedgerRows ?? []).reduce((sum, row) => sum + row.delta, 0)
    : null;

  // Plan allowance ("3/8 this month", "1/3 this week") — mirrors
  // book_session() (0073): a calendar month (UK dates) for monthly plans,
  // a Mon-Sun week for weekly ones, and the same classes count — booked,
  // attended, no-show, or cancelled inside 3 hours of the start — so what
  // a member sees here always matches what actually blocks them. Booked in
  // by the waitlist: a no-show or a cancel before the start is free (0078).
  const allowance =
    activePlan?.sessions_per_month != null
      ? { cap: activePlan.sessions_per_month, period: "month" as const }
      : activePlan?.sessions_per_week != null
        ? { cap: activePlan.sessions_per_week, period: "week" as const }
        : null;
  // A period's key: "YYYY-MM" for a month, that week's Monday for a week.
  const periodKeyOf = (dateKey: string) => {
    if (allowance?.period === "month") return dateKey.slice(0, 7);
    const d = new Date(`${dateKey}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  const ukToday = getUkToday();
  const usedByPeriod = new Map<string, number>();
  if (allowance) {
    // From the start of today's period to the end of the period the last
    // bookable day falls in (the 14-day window can cross into next month).
    const lastKey = lastBookableDate(ukToday);
    let from: string;
    let to: string;
    if (allowance.period === "month") {
      from = `${ukToday.slice(0, 7)}-01`;
      // Day 0 of the next month = the last day of lastKey's month.
      const end = new Date(`${lastKey.slice(0, 7)}-01T00:00:00Z`);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      to = end.toISOString().slice(0, 10);
    } else {
      from = periodKeyOf(ukToday);
      const end = new Date(`${periodKeyOf(lastKey)}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 6);
      to = end.toISOString().slice(0, 10);
    }

    // Bookings joined to their session, filtered by date on the session —
    // only this member's rows, so well under the row cap and no .in() list.
    // The generated types don't know the bookings -> sessions relation
    // (session-economics.ts joins the same way), hence the row type.
    type PeriodBooking = {
      status: string;
      cancelled_at: string | null;
      from_waitlist: boolean;
      sessions: { session_date: string; start_time: string };
    };
    const { data: periodBookings } = await supabase
      .from("bookings")
      .select("status, cancelled_at, from_waitlist, sessions!inner(session_date, start_time)")
      .eq("member_id", user.id)
      .in("status", ["booked", "attended", "no_show", "cancelled"])
      .gte("sessions.session_date", from)
      .lte("sessions.session_date", to)
      .overrideTypes<PeriodBooking[], { merge: false }>();

    for (const b of periodBookings ?? []) {
      const s = b.sessions;
      if (b.status === "no_show" && b.from_waitlist) continue;
      if (b.status === "cancelled") {
        const start = ukSessionStart(s.session_date, s.start_time);
        if (!b.cancelled_at || Date.parse(b.cancelled_at) < start - (b.from_waitlist ? 0 : LATE_CANCEL_MS)) continue;
      }
      const key = periodKeyOf(s.session_date);
      usedByPeriod.set(key, (usedByPeriod.get(key) ?? 0) + 1);
    }
  }
  const usedFor = (dateKey: string) => usedByPeriod.get(periodKeyOf(dateKey)) ?? 0;
  const usedNow = allowance ? usedFor(ukToday) : null;

  // The member's own rows for the classes loaded above, matched by joining
  // to the class's date rather than listing every class id: two weeks of
  // classes makes a URL long enough to fail silently (see the sessions
  // query). Same untyped-relation override as periodBookings.
  type OnSession = { sessions: { session_date: string } };
  type HistoryBooking = {
    session_id: string;
    status: string;
    sessions: { session_date: string; start_time: string; template_id: string; coach_id: string; status: string };
  };

  const [
    { data: myBookings },
    { data: spotsTaken },
    { data: myWaitlistEntries },
    { data: guestInvites },
    { data: guestPassesLeft },
    { data: myReadiness },
    { data: pastBookings },
  ] = await Promise.all([
    supabase
      .from("bookings")
      .select("id, session_id, status, invite_expires_at, invited_by, from_waitlist, sessions!inner(session_date)")
      .eq("member_id", user.id)
      .in("status", ["booked", "invited"])
      .gte("sessions.session_date", today)
      .lte("sessions.session_date", loadUntil)
      .overrideTypes<
        ({
          id: string;
          session_id: string;
          status: string;
          invite_expires_at: string | null;
          invited_by: string | null;
          from_waitlist: boolean;
        } & OnSession)[],
        { merge: false }
      >(),
    supabase.rpc("session_spots_taken", { p_session_ids: sessionIds }),
    supabase
      .from("waitlist_entries")
      .select("id, session_id, status, buddy_member_id, offer_expires_at, sessions!inner(session_date)")
      .eq("member_id", user.id)
      .in("status", ["waiting", "offered"])
      .gte("sessions.session_date", today)
      .lte("sessions.session_date", loadUntil)
      .overrideTypes<
        ({
          id: string;
          session_id: string;
          status: string;
          buddy_member_id: string | null;
          offer_expires_at: string | null;
        } & OnSession)[],
        { merge: false }
      >(),
    supabase
      .from("guest_invites")
      .select("id, session_id, guest_name, status, sessions!inner(session_date)")
      .eq("invited_by", user.id)
      .in("status", ["invited", "confirmed"])
      .gte("sessions.session_date", today)
      .lte("sessions.session_date", loadUntil)
      .overrideTypes<
        ({ id: string; session_id: string; guest_name: string; status: string } & OnSession)[],
        { merge: false }
      >(),
    supabase.rpc("guest_passes_left"),
    supabase
      .from("readiness_checkins")
      .select("session_id, sessions!inner(session_date)")
      .eq("member_id", user.id)
      .gte("sessions.session_date", today)
      .lte("sessions.session_date", loadUntil)
      .overrideTypes<({ session_id: string } & OnSession)[], { merge: false }>(),
    // History: classes done in the last year. "booked" too — a class nobody
    // marked still belongs here once it's started (filtered below).
    supabase
      .from("bookings")
      .select("session_id, status, sessions!inner(session_date, start_time, template_id, coach_id, status)")
      .eq("member_id", user.id)
      .in("status", ["booked", "attended"])
      .gte("sessions.session_date", addDaysToKey(ukToday, -HISTORY_DAYS))
      .lte("sessions.session_date", ukToday)
      .overrideTypes<HistoryBooking[], { merge: false }>(),
  ]);

  const receivedInvites = (myBookings ?? []).filter(
    (b) => b.status === "invited" && b.invite_expires_at && b.invite_expires_at > new Date().toISOString()
  );

  const buddyIds = Array.from(
    new Set(
      [
        ...(myWaitlistEntries ?? []).map((e) => e.buddy_member_id),
        ...receivedInvites.map((b) => b.invited_by),
      ].filter((id): id is string => id !== null)
    )
  );

  const { data: buddyProfiles } = buddyIds.length
    ? await supabase.from("profiles").select("id, full_name").in("id", buddyIds)
    : { data: [] };

  const buddyNameById = new Map((buddyProfiles ?? []).map((p) => [p.id, p.full_name]));
  // An offer past its 2 hours can't be accepted, so it's left out; the
  // database moves the place on within 5 minutes (0076).
  const waitlistEntryBySession = new Map(
    (myWaitlistEntries ?? [])
      .filter((e) => e.status !== "offered" || (e.offer_expires_at && new Date(e.offer_expires_at) > new Date()))
      .map((e) => [
      e.session_id,
      {
        id: e.id,
        status: e.status as "waiting" | "offered",
        buddyName: e.buddy_member_id ? (buddyNameById.get(e.buddy_member_id) ?? null) : null,
        offerExpiresAt: e.offer_expires_at,
      },
    ])
  );
  const guestInviteBySession = new Map(
    (guestInvites ?? []).map((i) => [
      i.session_id,
      { id: i.id, guestName: i.guest_name, status: i.status as "invited" | "confirmed" },
    ])
  );
  const receivedInviteBySession = new Map(
    receivedInvites.map((b) => [
      b.session_id,
      {
        bookingId: b.id,
        expiresAt: b.invite_expires_at!,
        inviterName: buddyNameById.get(b.invited_by!) ?? "Someone",
      },
    ])
  );

  const templateById = new Map((templates ?? []).map((t) => [t.id, t]));
  const coachById = new Map((coaches ?? []).map((c) => [c.id, c]));
  const myBookingBySession = new Map(
    (myBookings ?? []).filter((b) => b.status === "booked").map((b) => [b.session_id, b.id])
  );
  const fromWaitlistIds = new Set((myBookings ?? []).filter((b) => b.from_waitlist).map((b) => b.id));
  const spotsBySession = new Map(
    (spotsTaken ?? []).map((s) => [s.session_id, Number(s.spots_taken)])
  );
  const checkedInSessionIds = new Set((myReadiness ?? []).map((r) => r.session_id));

  // The Schedule tab only offers classes that haven't started yet — a class
  // earlier today is still in sessionRows (so My bookings can show it for
  // logging) but shouldn't be bookable. Compared in UK time, which is what
  // start_time is.
  const nowLondon = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const part = (type: string) => nowLondon.find((p) => p.type === type)?.value ?? "";
  const londonDate = `${part("year")}-${part("month")}-${part("day")}`;
  const londonTime = `${part("hour")}:${part("minute")}`;
  const hasStarted = (session: { session_date: string; start_time: string }) =>
    session.session_date < londonDate ||
    (session.session_date === londonDate && session.start_time.slice(0, 5) <= londonTime);

  const sessionsByDate = new Map<string, typeof sessionRows>();
  // Schedule only lists what's bookable: up to BOOKING_WINDOW_DAYS ahead
  // (book_session() enforces the same limit, 0031).
  const lastBookable = lastBookableDate(londonDate);
  for (const session of sessionRows.filter((s) => !hasStarted(s) && s.session_date <= lastBookable)) {
    const list = sessionsByDate.get(session.session_date) ?? [];
    list.push(session);
    sessionsByDate.set(session.session_date, list);
  }

  const todayKey = toLocalDateKey(new Date());

  // Attended counts straight away: a coach can mark someone in just before
  // the start, and it leaves My bookings the moment they do.
  const historyItems: HistoryItem[] = (pastBookings ?? [])
    .filter((b) => b.sessions.status !== "cancelled" && (b.status === "attended" || hasStarted(b.sessions)))
    .map((b) => ({
      sessionId: b.session_id,
      sessionDate: b.sessions.session_date,
      startTime: b.sessions.start_time,
      className: templateById.get(b.sessions.template_id)?.name ?? "Session",
      coachName: coachById.get(b.sessions.coach_id)?.full_name ?? "Coach TBC",
    }))
    .sort((a, b) => `${b.sessionDate}${b.startTime}`.localeCompare(`${a.sessionDate}${a.startTime}`));

  const myBookingsContent = (
    <div className="space-y-2">
      {myBookingBySession.size === 0 ? (
        <p className="text-blueprint-muted text-sm">
          Nothing booked yet — switch to Schedule to grab a session.
        </p>
      ) : (
        sessionRows
          .filter((session) => myBookingBySession.has(session.id))
          .map((session) => {
            const template = templateById.get(session.template_id);
            const coach = coachById.get(session.coach_id);
            const bookingId = myBookingBySession.get(session.id)!;
            const taken = spotsBySession.get(session.id) ?? 0;

            return (
              <div key={session.id} className="fb-card">
                <div className="flex items-center justify-between gap-4 mb-1">
                  <p className="text-blueprint-ink font-medium">{template?.name ?? "Session"}</p>
                  {session.session_date === todayKey && (
                    <span className="text-[10px] font-mono uppercase tracking-wide text-blueprint-accent bg-blueprint-accent/15 rounded-full px-2 py-0.5">
                      Today
                    </span>
                  )}
                </div>
                <p className="text-xs text-blueprint-muted mb-3">
                  {formatSessionDate(session.session_date)} · {formatSessionTime(session.start_time)} ·{" "}
                  {coach ? coach.full_name : "Coach TBC"} · {taken}/{session.capacity} spots
                </p>
                {fromWaitlistIds.has(bookingId) && (
                  <p className="text-xs text-blueprint-accent mb-3">
                    A place opened up, so you were booked in from the waitlist. Can&apos;t make it? Cancel any time
                    before the class starts and it won&apos;t use up a class.
                  </p>
                )}
                {/* Check in first (how you're feeling), then start the session. */}
                {/* Needs health consent (0043). */}
                {profile.health_consent && (
                  <ReadinessCheckin sessionId={session.id} hasCheckedIn={checkedInSessionIds.has(session.id)} />
                )}
                <div className="flex items-center gap-2 mt-3">
                  <Link
                    href={`/sessions/${session.id}/live`}
                    className="fb-btn-secondary flex-1 text-center"
                  >
                    Start session
                  </Link>
                  <BookingButton sessionId={session.id} bookingId={bookingId} isFull={false} startsAt={ukSessionStart(session.session_date, session.start_time)} fromWaitlist={fromWaitlistIds.has(bookingId)} />
                </div>
              </div>
            );
          })
      )}
    </div>
  );

  const scheduleContent = (
    <div>
      <p className="text-xs text-blueprint-muted mb-4">
        Bookings open {BOOKING_WINDOW_DAYS} days ahead.
      </p>
      {sessionsByDate.size === 0 && (
        <p className="text-blueprint-muted text-sm">No upcoming sessions scheduled yet.</p>
      )}

      <div className="space-y-8">
        {Array.from(sessionsByDate.entries()).map(([date, daySessions]) => (
          <section key={date}>
            <p className="fb-eyebrow mb-2">{formatSessionDate(date)}</p>
            <ul className="space-y-2">
              {daySessions.map((session) => {
                const template = templateById.get(session.template_id);
                const coach = coachById.get(session.coach_id);
                const bookingId = myBookingBySession.get(session.id) ?? null;
                const receivedInvite = receivedInviteBySession.get(session.id) ?? null;
                const guestInvite = guestInviteBySession.get(session.id) ?? null;
                const taken = spotsBySession.get(session.id) ?? 0;
                const isFull = taken >= session.capacity;
                const waitlistEntry = waitlistEntryBySession.get(session.id) ?? null;

                return (
                  <li key={session.id} className="fb-card flex items-center justify-between gap-4">
                    <div>
                      <p className="text-blueprint-ink font-medium">
                        {formatSessionTime(session.start_time)} — {template?.name ?? "Session"}
                      </p>
                      <p className="text-xs text-blueprint-muted mt-1">
                        {coach ? coach.full_name : "Coach TBC"} · {taken}/{session.capacity} booked
                      </p>
                    </div>
                    {receivedInvite ? (
                      <InviteResponsePanel
                        bookingId={receivedInvite.bookingId}
                        inviterName={receivedInvite.inviterName}
                        expiresAt={receivedInvite.expiresAt}
                      />
                    ) : bookingId ? (
                      <div className="flex flex-col items-end">
                        <BookingButton sessionId={session.id} bookingId={bookingId} isFull={isFull} startsAt={ukSessionStart(session.session_date, session.start_time)} fromWaitlist={fromWaitlistIds.has(bookingId)} showBooked />
                        <GuestInvitePanel
                          sessionId={session.id}
                          invite={guestInvite}
                          passesLeft={guestPassesLeft ?? 0}
                          isFull={isFull}
                        />
                      </div>
                    ) : // An offered place always gets Accept / Decline, whatever the
                    // count says: Book would be refused by their own held place.
                    isFull || waitlistEntry?.status === "offered" ? (
                      <WaitlistPanel sessionId={session.id} entry={waitlistEntry} />
                    ) : (
                      <BookingButton
                        // Remounts when that week's / month's count changes, so a stale
                        // "you've hit your limit" error clears after a cancel.
                        key={`${session.id}-${usedFor(session.session_date)}`}
                        sessionId={session.id}
                        bookingId={bookingId}
                        isFull={isFull}
                        allowanceFull={allowance !== null && usedFor(session.session_date) >= allowance.cap}
                        allowancePeriod={allowance?.period}
                      />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );

  return (
    <main className="min-h-screen px-5 py-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-start justify-between mb-1">
          <p className="fb-eyebrow">Fitness Blueprint</p>
        </div>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-2">Bookings</h1>

        {!activeMembership ? (
          <p className="text-sm text-red-400 mb-6 border-l-2 border-red-400 pl-3">
            No active membership — see the owner to get set up before booking.
          </p>
        ) : (
          <p className="text-xs text-blueprint-muted mb-6">
            {activePlanName}
            {creditBalance !== null &&
              ` · ${creditBalance} credit${creditBalance === 1 ? "" : "s"} remaining`}
            {allowance &&
              ` · ${usedNow}/${allowance.cap} this ${allowance.period}`}
          </p>
        )}

        <BookingsTabs
          initialTab={initialTab}
          myBookings={myBookingsContent}
          schedule={scheduleContent}
          history={<WorkoutHistory items={historyItems} />}
        />
      </div>
    </main>
  );
}
