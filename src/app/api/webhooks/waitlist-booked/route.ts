import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInternalAddress } from "@/lib/email";
import { sendOnce } from "@/lib/email-log";
import { publicEnv, serverEnv } from "@/lib/env";
import { isAuthorisedBearer } from "@/lib/cron-auth";
import { sessionIcs } from "@/lib/calendar-feed";
import { ukSessionStart } from "@/lib/booking-window";
import { formatSessionDate, formatSessionTime } from "@/lib/format";
import { waitlistBookedHtml } from "@/lib/session-emails";

/**
 * Database webhook (0078): promote_waitlist() calls this when it books
 * someone in from the waitlist. Like waitlist-offer, it only carries an id
 * and everything is read fresh, so a stale call can at most re-send a real
 * booking's email, and email_log makes that a no-op. Admin client: a
 * webhook, the use admin.ts allows. Shares CRON_SECRET with the cron jobs.
 */
export async function POST(request: Request) {
  const env = serverEnv();
  if (!env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  }
  if (!isAuthorisedBearer(request.headers.get("authorization"), env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { booking_id?: unknown } | null;
  const bookingId = typeof body?.booking_id === "string" ? body.booking_id : null;
  if (!bookingId) return NextResponse.json({ error: "booking_id required" }, { status: 400 });

  const supabase = createAdminClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, member_id, session_id, status, booked_at, from_waitlist")
    .eq("id", bookingId)
    .maybeSingle();
  if (!booking || booking.status !== "booked" || !booking.from_waitlist) {
    return NextResponse.json({ skipped: "no live waitlist booking" });
  }

  const [{ data: member }, { data: session }] = await Promise.all([
    supabase.from("profiles").select("id, email, full_name").eq("id", booking.member_id).maybeSingle(),
    supabase
      .from("sessions")
      .select("session_date, start_time, duration_minutes, template_id, coach_id")
      .eq("id", booking.session_id)
      .maybeSingle(),
  ]);
  if (!member?.email || !session || isInternalAddress(member.email)) {
    return NextResponse.json({ skipped: "no address" });
  }
  if (ukSessionStart(session.session_date, session.start_time) <= Date.now()) {
    return NextResponse.json({ skipped: "class has started" });
  }

  const [{ data: template }, { data: coach }] = await Promise.all([
    supabase.from("session_templates").select("name").eq("id", session.template_id).maybeSingle(),
    supabase.from("profiles").select("full_name").eq("id", session.coach_id).maybeSingle(),
  ]);
  const info = {
    className: template?.name ?? "Your session",
    coachName: coach?.full_name ?? null,
    sessionDate: session.session_date,
    startTime: session.start_time,
  };

  const outcome = await sendOnce(
    supabase,
    // booked_at: cancelling and being booked in again later is a new email.
    { recipient_id: member.id, email_type: "waitlist_booked", reference_key: `${booking.id}:${booking.booked_at}` },
    {
      to: member.email,
      subject: `You're in: ${info.className}, ${formatSessionDate(info.sessionDate)} ${formatSessionTime(info.startTime)}`,
      html: waitlistBookedHtml(member.full_name, info),
      attachments: [
        {
          name: "fitness-blueprint-session.ics",
          content: sessionIcs({
            sessionId: booking.session_id,
            memberId: member.id,
            ...info,
            durationMinutes: session.duration_minutes,
            siteUrl: publicEnv.NEXT_PUBLIC_SITE_URL,
          }),
        },
      ],
    }
  );
  return NextResponse.json({ outcome });
}
