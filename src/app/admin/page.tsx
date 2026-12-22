import Link from "next/link";
import { requireStaffAccess } from "@/lib/coach-permissions";
import { signOut } from "@/app/(member)/account/actions";
import { TestAccountSwitcher } from "@/components/TestAccountSwitcher";
import { DEMO_EMAIL_PATTERN } from "@/lib/demo-data";
import { DemoDataCard } from "./demo-data/DemoDataCard";
import { EmailCheckCard } from "./email-check/EmailCheckCard";
import { OwnerHighlights } from "./OwnerHighlights";
import { fetchOwnerHighlights } from "@/lib/owner-highlights";

export default async function AdminPage() {
  const { supabase, profile, access } = await requireStaffAccess();
  const { count: demoProfileCount } =
    profile.role === "owner"
      ? await supabase.from("profiles").select("id", { count: "exact", head: true }).like("email", DEMO_EMAIL_PATTERN)
      : { count: 0 };
  const demoLoaded = (demoProfileCount ?? 0) > 0;
  const isOwner = profile.role === "owner";
  const highlights = isOwner ? await fetchOwnerHighlights(supabase) : null;

  return (
    <main className="min-h-screen px-6 py-16">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-1">
          <p className="fb-eyebrow">Admin</p>
          {/* On a laptop the owner has these in the sidebar (OwnerShell). */}
          <div className={(isOwner ? "lg:hidden " : "") + "flex items-center gap-4"}>
            <Link
              href="/admin/account"
              className="text-xs text-blueprint-muted hover:text-blueprint-accent transition"
            >
              Account settings
            </Link>
            <form action={signOut}>
              <button type="submit" className="text-xs text-blueprint-muted hover:text-red-400 transition">
                Sign out
              </button>
            </form>
          </div>
        </div>
        <h1 className="text-2xl font-semibold text-blueprint-ink mb-10">
          {isOwner ? "Dashboard" : "Coach tools"}
        </h1>

        {highlights && <OwnerHighlights data={highlights} />}

        {/* Page links — on a laptop the owner's sidebar already has every
            one of these, so the grid is phone-only for the owner. */}
        <div className={(isOwner ? "lg:hidden " : "") + "grid gap-4 sm:grid-cols-2"}>
          {access.today && (
            <Link
              href="/admin/today"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Upcoming
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                See who&apos;s booked on this week, and mark today&apos;s attendance.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/admin/workout-templates"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Workout templates
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Build a workout once, reuse it across sessions.
              </p>
            </Link>
          )}

          {access.checkins && (
            <Link
              href="/admin/check-ins"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Check-ins
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                How members are getting on — weekly on a programme, monthly after. Wins, struggles, notes for the coach.
              </p>
            </Link>
          )}

          {access.programme && (
            <Link
              href="/admin/program-calendar"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Program calendar
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                {profile.role === "owner"
                  ? "Classes, scheduling, and templates — everything for the timetable in one place."
                  : "The whole programme, view-only — open your sessions to see the workout and who's coming."}
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/admin/challenges"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Challenges
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Run attendance, habit, or event-prep challenges.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/admin/events"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Events
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Post races, socials, and other gym events.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/admin/members"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Members
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Assign plans, create accounts, reset passwords.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/admin/ted-answers"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Ted&apos;s answers
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Write answers for Coach Ted to follow and tailor.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/ted-conversations"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Ted&apos;s conversations
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                What Ted has been telling members, with anything marked not helpful first.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/feedback"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Feedback
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Member session ratings — private to you.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/conversions"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Programme conversions
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Programme members, who you&apos;ve spoken to, and who hasn&apos;t converted yet.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/at-risk"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                At-risk members
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Who&apos;s stopped training or stopped checking in.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/income"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Income
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Stripe + GoCardless totals, read-only.
              </p>
            </Link>
          )}

          {profile.role === "owner" && (
            <Link
              href="/owner/session-economics"
              className="block border-l-2 border-blueprint-line bg-blueprint-raised/40 rounded px-5 py-5 hover:border-blueprint-accent transition"
            >
              <p className="font-mono text-xs tracking-[0.15em] text-blueprint-accent uppercase mb-2">
                Session economics
              </p>
              <p className="text-blueprint-muted text-sm leading-relaxed">
                Fill rate and no-show rate, per coach.
              </p>
            </Link>
          )}
        </div>

        {isOwner && (
          <section className="mt-10 lg:mt-0">
            <p className="fb-eyebrow mb-3">Tools</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <TestAccountSwitcher />
              <DemoDataCard loaded={demoLoaded} />
              <EmailCheckCard />
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
