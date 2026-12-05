import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { escapeHtml } from "@/lib/html";
import { isInternalAddress } from "@/lib/email";
import { sendOnce } from "@/lib/email-log";
import { publicEnv, serverEnv } from "@/lib/env";
import { isAuthorisedBearer } from "@/lib/cron-auth";
import { toLocalDateKey } from "@/lib/format";
import { buildWeeklySummary } from "@/lib/coach-ted/weekly-summary";
import { buildMondayDigest } from "@/lib/monday-digest";
import { formatRatingAverages } from "@/lib/session-feedback";
import { buildMonthlyReport, monthlyReportHtml, monthlyReportSubject, previousMonth } from "@/lib/monthly-progress";
import { monthLabel, openCheckinMonth, programmeMemberIds } from "@/lib/monthly-checkin";

// The monthly progress email starts with October 2026's (sent 1 Nov) so
// Guy can see a preview first (Email check card on /admin).
const FIRST_MONTHLY_REPORT = "2026-10";

/**
 * Europe/London "now", represented as a Date whose local wall-clock parts
 * match London's — same trick as toLocalDateKey (src/lib/format.ts) for
 * avoiding UTC-conversion day-boundary bugs, just for "now" instead of a
 * date-only value. This route runs on Vercel (UTC), but day-of-week/date
 * gating below needs to match the UK gym's actual calendar day.
 */
function londonNow(): Date {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  return new Date(`${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get("minute")}:${get("second")}`);
}

function checkinEmailHtml(name: string, url: string) {
  return `
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#111">
  <p style="font-size:16px">Hey ${name},</p>
  <p style="font-size:16px">It's Sunday — time for your weekly check-in with Ted. One minute: how your week went, a win, and anything getting in the way. Your coach reads every one.</p>
  <p style="margin:28px 0">
    <a href="${url}" style="background:#2e9bf0;color:#000;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;display:inline-block">Do my check-in</a>
  </p>
  <p style="font-size:13px;color:#666">Fitness Blueprint</p>
</div>`.trim();
}

function monthlyCheckinEmailHtml(name: string, month: string, url: string) {
  return `
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#111">
  <p style="font-size:16px">Hey ${name},</p>
  <p style="font-size:16px">Your ${month} check-in with Ted is open. One tap to say how training's going — or add a few words so your coach knows what's working and what isn't.</p>
  <p style="margin:28px 0">
    <a href="${url}" style="background:#2e9bf0;color:#000;text-decoration:none;font-weight:600;padding:12px 22px;border-radius:8px;display:inline-block">Do my check-in</a>
  </p>
  <p style="font-size:13px;color:#666">Fitness Blueprint</p>
</div>`.trim();
}

/** Raw text — escape it where it goes into HTML (the digest escapes its own). */
function firstName(fullName: string) {
  return fullName.split(" ")[0] ?? "there";
}

/**
 * Daily reminders cron (see vercel.json). Uses the admin client — a
 * scheduled job has no member session to be RLS-scoped to, and needs to
 * scan across every member; "scheduled jobs" is explicitly listed as a
 * legitimate admin-client use case in src/lib/supabase/admin.ts already.
 * Idempotent via email_log's unique constraint (0021) — safe to re-run.
 */
export async function GET(request: Request) {
  const env = serverEnv();
  const authHeader = request.headers.get("authorization");
  // Fail closed: without CRON_SECRET anyone could trigger the emails.
  if (!env.CRON_SECRET) {
    return NextResponse.json({ error: "CRON_SECRET is not set" }, { status: 500 });
  }
  if (!isAuthorisedBearer(authHeader, env.CRON_SECRET)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const now = londonNow();
  const dayOfWeek = now.getDay(); // 0 = Sunday, 1 = Monday
  const todayKey = toLocalDateKey(now);

  const results = { programmesEnded: 0, goalCheckins: 0, sundayReminders: 0, monthlyCheckinReminders: 0, atRiskDigests: 0, weeklySummaries: 0, monthlyReports: 0, failed: 0 };

  // ---------------------------------------------------------------------
  // 0. Finished programmes — a 6-week programme (programme_length_days)
  // is marked 'expired' the day after its last day, so the member stops
  // showing as active. book_session() already refuses sessions after the
  // last day (0030); this keeps the membership status honest too.
  // ---------------------------------------------------------------------
  const { data: programmePlans } = await supabase
    .from("membership_plans")
    .select("id, programme_length_days")
    .not("programme_length_days", "is", null);
  const lengthByPlan = new Map((programmePlans ?? []).map((p) => [p.id, p.programme_length_days ?? 0]));

  const { data: programmeMemberships } = lengthByPlan.size
    ? await supabase
        .from("member_memberships")
        .select("id, plan_id, started_at")
        .eq("status", "active")
        .in("plan_id", [...lengthByPlan.keys()])
    : { data: [] };

  const finishedIds = (programmeMemberships ?? [])
    .filter((m) => {
      const days = lengthByPlan.get(m.plan_id) ?? 0;
      // UK date the programme started — same as book_session()'s check.
      const startKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London" }).format(new Date(m.started_at));
      const lastDay = new Date(`${startKey}T00:00:00Z`);
      lastDay.setUTCDate(lastDay.getUTCDate() + days - 1);
      return todayKey > lastDay.toISOString().slice(0, 10);
    })
    .map((m) => m.id);

  if (finishedIds.length) {
    const { error: expireError } = await supabase
      .from("member_memberships")
      .update({ status: "expired" })
      .in("id", finishedIds);
    if (expireError) console.error("reminders: expiring finished programmes failed —", expireError.message);
    else results.programmesEnded = finishedIds.length;
  }

  // ---------------------------------------------------------------------
  // 1. Goal check-in due — every day, one email per goal (not repeated
  // daily if the member never acts; the in-app banner covers the rest).
  // ---------------------------------------------------------------------
  const { data: dueGoals } = await supabase
    .from("goals")
    .select("id, member_id, metric, checkin_date")
    .eq("status", "active")
    .lte("checkin_date", todayKey);

  if (dueGoals && dueGoals.length > 0) {
    const memberIds = [...new Set(dueGoals.map((g) => g.member_id))];
    // Goals stay switched off for members who've said no to health info (0043).
    const { data: members } = await supabase
      .from("profiles")
      .select("id, email, full_name")
      .in("id", memberIds)
      .eq("health_consent", true);
    const memberById = new Map((members ?? []).map((m) => [m.id, m]));

    for (const goal of dueGoals) {
      const member = memberById.get(goal.member_id);
      if (!member?.email || isInternalAddress(member.email)) continue;

      const outcome = await sendOnce(
        supabase,
        { recipient_id: member.id, email_type: "goal_checkin_due", reference_key: goal.id },
        {
            to: member.email,
            subject: "Your 6-week check-in is here",
            html: `<p>Hey ${escapeHtml(firstName(member.full_name))},</p><p>Your 6-week check-in for ${escapeHtml(goal.metric)} is due — open the app and set your next target with Coach Ted.</p>`,
        }
      );
      if (outcome === "sent") results.goalCheckins++;
      if (outcome === "failed") results.failed++;
    }
  }

  // ---------------------------------------------------------------------
  // 2. Check-in reminders. Members on a 6-week / 21-day programme get the
  // Sunday weekly check-in (weekly_checkins, 0028); everyone else the
  // monthly one on the 1st (monthly_checkins, 0069) — src/lib/monthly-checkin.ts.
  // The home page prompts them too; this email is the nudge to open the app.
  // Runs after step 0, so a programme that ended yesterday counts as monthly.
  // ---------------------------------------------------------------------
  const onProgramme = dayOfWeek === 0 || now.getDate() === 1 ? await programmeMemberIds(supabase) : new Set<string>();

  if (dayOfWeek === 0) {
    const weekOf = toLocalDateKey(now); // the Sunday this check-in is for
    const checkinUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/check-in`;
    const [{ data: members }, { data: doneRows }] = await Promise.all([
      // Not members who said no to health info (0043) — they can't check in.
      supabase.from("profiles").select("id, email, full_name").eq("role", "member").or("health_consent.is.null,health_consent.eq.true"),
      supabase.from("weekly_checkins").select("member_id").eq("week_of", weekOf),
    ]);
    const doneMemberIds = new Set((doneRows ?? []).map((r) => r.member_id));

    for (const member of members ?? []) {
      if (!onProgramme.has(member.id) || doneMemberIds.has(member.id) || !member.email || isInternalAddress(member.email)) continue;

      const outcome = await sendOnce(
        supabase,
        { recipient_id: member.id, email_type: "sunday_checkin_reminder", reference_key: weekOf },
        {
          to: member.email,
          subject: "Your weekly check-in with Ted",
          html: checkinEmailHtml(escapeHtml(firstName(member.full_name)), checkinUrl),
        }
      );
      if (outcome === "sent") results.sundayReminders++;
      if (outcome === "failed") results.failed++;
    }
  }

  const checkinMonth = now.getDate() === 1 ? openCheckinMonth() : null;
  if (checkinMonth) {
    const checkinUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/check-in`;
    const month = monthLabel(checkinMonth).split(" ")[0]!;
    const [{ data: members }, { data: doneRows }, { data: activeRows }] = await Promise.all([
      // Not members who said no to health info (0043) — they can't check in.
      supabase.from("profiles").select("id, email, full_name").eq("role", "member").or("health_consent.is.null,health_consent.eq.true"),
      supabase.from("monthly_checkins").select("member_id").eq("month_of", checkinMonth),
      // Only people still on a plan — not everyone who ever had an account.
      supabase.from("member_memberships").select("member_id").eq("status", "active"),
    ]);
    const doneMemberIds = new Set((doneRows ?? []).map((r) => r.member_id));
    const activeIds = new Set((activeRows ?? []).map((r) => r.member_id));

    for (const member of members ?? []) {
      if (!activeIds.has(member.id) || onProgramme.has(member.id) || doneMemberIds.has(member.id)) continue;
      if (!member.email || isInternalAddress(member.email)) continue;

      const outcome = await sendOnce(
        supabase,
        { recipient_id: member.id, email_type: "monthly_checkin_reminder", reference_key: checkinMonth },
        {
          to: member.email,
          subject: `Your ${month} check-in with Ted`,
          html: monthlyCheckinEmailHtml(escapeHtml(firstName(member.full_name)), month, checkinUrl),
        }
      );
      if (outcome === "sent") results.monthlyCheckinReminders++;
      if (outcome === "failed") results.failed++;
    }
  }

  // ---------------------------------------------------------------------
  // 3. Monday digest to the owner — ONE email of who needs a personal
  // message: programme members in their final week nobody's spoken to,
  // non-converters due a follow-up, members not training, and (from
  // 19 Oct) members not checking in. src/lib/monday-digest.ts. No email
  // if nobody's listed.
  // ---------------------------------------------------------------------
  if (dayOfWeek === 1) {
    try {
      const digest = await buildMondayDigest(supabase, publicEnv.NEXT_PUBLIC_SITE_URL);
      if (digest) {
        const { data: owners } = await supabase.from("profiles").select("id, email, full_name").eq("role", "owner");
        for (const owner of owners ?? []) {
          if (!owner.email || isInternalAddress(owner.email)) continue;
          const outcome = await sendOnce(
            supabase,
            { recipient_id: owner.id, email_type: "coach_quiet_member_alert", reference_key: `digest:${todayKey}` },
            { to: owner.email, subject: digest.subject, html: digest.html(firstName(owner.full_name)) }
          );
          if (outcome === "sent") results.atRiskDigests++;
          if (outcome === "failed") results.failed++;
        }
      }
    } catch (err) {
      console.error("reminders: Monday digest failed —", err);
      results.failed++;
    }
  }

  // ---------------------------------------------------------------------
  // 4. Ted's weekly summary to the owner — Mondays. Themes from the last
  // 7 days of feedback comments and check-ins (src/lib/coach-ted/
  // weekly-summary.ts); skipped when there are too few notes to be worth
  // it. Also available on demand on /owner/feedback.
  // ---------------------------------------------------------------------
  if (dayOfWeek === 1) {
    try {
      const summary = await buildWeeklySummary(supabase);
      if (summary.status === "ok") {
        const { data: owners } = await supabase.from("profiles").select("id, email, full_name").eq("role", "owner");
        const feedbackUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/owner/feedback`;
        for (const owner of owners ?? []) {
          if (!owner.email || isInternalAddress(owner.email)) continue;
          const outcome = await sendOnce(
            supabase,
            { recipient_id: owner.id, email_type: "weekly_feedback_summary", reference_key: todayKey },
            {
              to: owner.email,
              subject: "Ted's week: what members are saying",
              html: `
<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#111">
  <p style="font-size:16px">Hey ${escapeHtml(firstName(owner.full_name))}, here's what came up in feedback and check-ins this week:</p>
  ${summary.averages ? `<p style="font-size:13px;color:#666">Average ratings: ${escapeHtml(formatRatingAverages(summary.averages))} (out of 5)</p>` : ""}
  <div style="font-size:15px;line-height:1.6;white-space:pre-wrap">${escapeHtml(summary.text)}</div>
  <p style="margin:24px 0"><a href="${feedbackUrl}" style="background:#2e9bf0;color:#000;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:8px;display:inline-block">Read the feedback</a></p>
  <p style="font-size:13px;color:#666">Coach Ted · Fitness Blueprint</p>
</div>`.trim(),
            }
          );
          if (outcome === "sent") results.weeklySummaries++;
          if (outcome === "failed") results.failed++;
        }
      }
    } catch (err) {
      console.error("reminders: weekly summary failed —", err);
      results.failed++;
    }
  }

  // ---------------------------------------------------------------------
  // 5. Monthly progress email to each member — days 1–3 of the month, for
  // the month just finished (src/lib/monthly-progress.ts). Three days so
  // one failed run doesn't lose the month; email_log keyed by month keeps
  // it to one each. Members who didn't train that month are skipped — a
  // "0 sessions" email isn't encouragement, and /owner/at-risk covers them.
  // ---------------------------------------------------------------------
  const reportMonth = previousMonth(todayKey);
  if (now.getDate() <= 3 && reportMonth.key >= FIRST_MONTHLY_REPORT) {
    const progressUrl = `${publicEnv.NEXT_PUBLIC_SITE_URL}/progress`;
    const { data: members } = await supabase.from("profiles").select("id, email, full_name").eq("role", "member");
    const { data: alreadySent } = await supabase
      .from("email_log")
      .select("recipient_id")
      .eq("email_type", "monthly_progress_report")
      .eq("reference_key", reportMonth.key);
    const sentIds = new Set((alreadySent ?? []).map((r) => r.recipient_id));
    const toReport = (members ?? []).filter(
      (m): m is typeof m & { email: string } => !!m.email && !isInternalAddress(m.email) && !sentIds.has(m.id)
    );

    // A few members at a time — each report is several queries.
    for (let i = 0; i < toReport.length; i += 5) {
      await Promise.all(
        toReport.slice(i, i + 5).map(async (member) => {
          try {
            const report = await buildMonthlyReport(supabase, member.id, reportMonth);
            if (report.sessions === 0) return;
            const outcome = await sendOnce(
              supabase,
              { recipient_id: member.id, email_type: "monthly_progress_report", reference_key: reportMonth.key },
              {
                to: member.email,
                subject: monthlyReportSubject(report),
                html: monthlyReportHtml(member.full_name, report, progressUrl),
              }
            );
            if (outcome === "sent") results.monthlyReports++;
            if (outcome === "failed") results.failed++;
          } catch (err) {
            console.error(`reminders: monthly report for ${member.id} failed —`, err);
            results.failed++;
          }
        })
      );
    }
  }

  return NextResponse.json({ ok: true, ...results });
}
