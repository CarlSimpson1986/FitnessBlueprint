import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isInternalAddress } from "@/lib/email";
import { sendOnce } from "@/lib/email-log";
import { serverEnv } from "@/lib/env";
import { isAuthorisedBearer } from "@/lib/cron-auth";
import { ratingClosesAt } from "@/lib/session-feedback";
import { ratingReminderHtml } from "@/lib/session-emails";

/**
 * "Rate your workout" reminder. Postgres calls this every 10 minutes when
 * someone is due (request_rating_reminders, 0079); who's due is decided by
 * rating_reminders_due() there: attended, ended 30+ minutes ago, not rated,
 * not skipped, not already emailed. Admin client: a scheduled job, the use
 * admin.ts allows. Shares CRON_SECRET with the cron jobs.
 */
export async function POST(request: Request) {
  const env = serverEnv();
  if (!env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  }
  if (!isAuthorisedBearer(request.headers.get("authorization"), env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { data: due, error } = await supabase.rpc("rating_reminders_due");
  if (error) {
    console.error("rating-reminders: rating_reminders_due failed —", error.message);
    return NextResponse.json({ error: "Lookup failed" }, { status: 500 });
  }
  if (!due?.length) return NextResponse.json({ due: 0 });

  const [{ data: sessions }, { data: members }] = await Promise.all([
    supabase
      .from("sessions")
      .select("id, session_date, start_time, duration_minutes, template_id, coach_id")
      .in("id", [...new Set(due.map((d) => d.session_id))]),
    supabase.from("profiles").select("id, email, full_name").in("id", [...new Set(due.map((d) => d.member_id))]),
  ]);
  const [{ data: templates }, { data: coaches }] = await Promise.all([
    supabase.from("session_templates").select("id, name").in("id", [...new Set((sessions ?? []).map((s) => s.template_id))]),
    supabase.from("profiles").select("id, full_name").in("id", [...new Set((sessions ?? []).map((s) => s.coach_id))]),
  ]);

  const sessionById = new Map((sessions ?? []).map((s) => [s.id, s]));
  const memberById = new Map((members ?? []).map((m) => [m.id, m]));
  const className = new Map((templates ?? []).map((t) => [t.id, t.name]));
  const coachName = new Map((coaches ?? []).map((c) => [c.id, c.full_name]));

  const results = { due: due.length, sent: 0, already: 0, failed: 0 };
  for (const { member_id, session_id } of due) {
    const member = memberById.get(member_id);
    const session = sessionById.get(session_id);
    if (!member?.email || !session || isInternalAddress(member.email)) continue;

    const info = {
      className: className.get(session.template_id) ?? "your class",
      coachName: coachName.get(session.coach_id) ?? null,
      sessionDate: session.session_date,
      startTime: session.start_time,
    };
    const outcome = await sendOnce(
      supabase,
      { recipient_id: member.id, email_type: "rating_reminder", reference_key: session.id },
      {
        to: member.email,
        subject: `How was ${info.className}? Rate your workout`,
        html: ratingReminderHtml(member.full_name, info, new Date(ratingClosesAt(session))),
      }
    );
    results[outcome]++;
  }

  return NextResponse.json(results);
}
