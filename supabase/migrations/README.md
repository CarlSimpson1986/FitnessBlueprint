# Migrations

Run in order — the filenames are numbered deliberately, don't reorder.

| File | Purpose |
|---|---|
| `0001_init_core_schema.sql` | Every core table: profiles, memberships, sessions, bookings, waitlist, challenges, events |
| `0002_rls_policies.sql` | Row Level Security for every table in 0001. **A table isn't done until its RLS policy exists here.** |
| `0003_coach_ted_vectors.sql` | Coach Ted's knowledge base, self-learning Q&A cache, and conversation history |
| `0015_workout_content_and_logging.sql` | Structured Session -> Segment -> Exercise content + member-logged sets (`exercise_logs`) |
| `0016_goals.sql` | Member-created goals, set via the Coach Ted-branded wizard |
| `0017_body_metrics.sql` | Renames `weigh_ins` -> `body_metrics`, widens to weight/waist/body fat % |
| `0018_mark_self_attended.sql` | Lets a member self-report attendance when finishing a live-logged workout |
| `0019_workout_templates.sql` | Reusable named workout templates (`workout_templates`/`template_segments`/`template_exercises`), assigned onto the program calendar |
| `0020_exercise_sets.sql` | Per-set granularity (`session_exercise_sets`/`template_exercise_sets`) replacing the shared rounds/target/rest-per-exercise shape from 0015 |
| `0021_email_reminders.sql` | `email_log` — idempotency/send log for the daily reminders cron (Sunday check-in, goal check-in due, quiet-member alert) |
| `0024_owner_only_writes.sql` | Only the owner creates/edits classes, sessions, workouts, templates, challenges, events; coaches are view-only and mark attendance on their own sessions |
| `0025_no_booking_started_sessions.sql` | `book_session()` rejects classes that have already started (UK time) |
| `0026_goal_type_build_muscle.sql` | Adds `build_muscle` to `goal_type` for the goal wizard's Build muscle option |
| `0027_set_intensity.sql` | Per-set `intensity_type` (%1RM / RPE) + `intensity_value` on session and template sets |
| `0028_weekly_checkins.sql` | Sunday weekly check-in with Ted (`weekly_checkins`) + RLS: members own rows, coaches/owner read |
| `0029_ted_cache_curation.sql` | HNSW vector indexes (IVFFlat built on empty tables can miss matches) + owner insert/delete on Coach Ted's answer cache |
| `0040_stripe_checkout.sql` | Stripe product name -> plan mapping, 3 new plans (Hyrox only, 21-day starter, 6WP 1x), checkout-session idempotency, class-restricted plans enforced in `book_session`/`accept_booking_invite` |
| `0041_plan_weekly_limits.sql` | Hyrox only and the 21-day starter are 3 sessions a week |
| `0042_coach_permissions.sql` | Per-coach on/off for Today / Programme / Check-ins (`coach_permissions`, `staff_can_view()`); coach reads of check-ins, health data and bookings follow the switches. Drops the never-enforced `coach_access_level` |
| `0043_health_consent.sql` | Explicit health-info consent + body-measurements opt-out on `profiles` (`set_health_choices()`); members' health writes need a yes, staff stop seeing a member's health data when they say no |
| `0044_advisor_fixes.sql` | Security audit 2026-10-03: revoke anon/authenticated EXECUTE on `promote_waitlist`/`rls_auto_enable` (Supabase grants new functions to those roles directly, so `revoke from public` isn't enough); consent helpers only answer for self/staff; drop member direct-write policies on bookings and waitlist (RPCs only); events update WITH CHECK; `profiles.email` always synced from `auth.users` (Stripe matches on it) |
| `0045_helpers_not_for_anon.sql` | RLS helper functions (`auth_role`, `is_owner`, `is_coach_or_owner`, `staff_can_view`, consent helpers) no longer executable signed out. The remaining Advisor 0029 warnings (signed-in users can run the booking/waitlist/Ted RPCs and helpers) are by design |
| `0046_rls_performance.sql` | Performance Advisor fixes, same access: every policy merged to one per table/action (`"<table>: read"` etc., ORing the old ones), `to authenticated`, `(select auth.uid())`. Generated; each policy lists the old ones it replaces |
| `0047_session_notes.sql` | Coach post-session notes (tags + short text), one per member per session. Written by the owner or the coach taking the session; read like check-ins (Check-ins switch + health consent); members no longer read notes about them |
| `0069_monthly_checkins.sql` | Monthly check-in for members not on a 6-week / 21-day programme (`monthly_checkins`: mood + 5 optional answers) + RLS like weekly check-ins (own row with health consent; staff read with the Check-ins switch); `monthly_checkin_reminder` email type |
| `0070_leaderboard.sql` | Daily leaderboard: `leaderboard_optins` (opt-in per class, only if booked/attended) + RLS; `day_leaderboard(date)` security-definer function returning first names and best scores / heaviest lifts for opted-in members only |
| `0071_profile_email_guard.sql` | Security review 2026-12-05: trigger keeps a member's `profiles.email` equal to their login email (owner/service role exempt) — Stripe matched payments by it; `lookup_member_by_email` returns id only |
| `0074_live_feedback.sql` | `mark_self_attended` accepts a class the coach already marked attended; members can delete their own `event_interests` (leave an event) and `exercise_logs` (clear a set); booking window 14 days. Needs 0073 first |
| `0075_programme_extensions.sql` | `member_memberships.extension_days`: extra days the owner gives one member on a 21-day / 6-week programme, honoured by `book_session`, `accept_booking_invite` and `join_waitlist`. Needs 0074 first; run before deploying the app code |
| `0076_waitlist_held_places.sql` | A place held by a waitlist offer now counts in `session_spots_taken`, and `sweep_waitlists()` (pg_cron, every 5 minutes) releases offers after their 2 hours. `promote_waitlist` skips started classes and members already booked |
| `0077_waitlist_auto_book_columns.sql` | `bookings.from_waitlist` + `waitlist_booked` email type. Run before deploying the app code |
| `0078_waitlist_auto_book.sql` | The waitlist books the next person in automatically (was a 2-hour offer) and calls `/api/webhooks/waitlist-booked` to email them. Waitlist bookings aren't charged for a no-show or a cancel before the start. `book_session`'s rules now live in the internal `book_session_for()`. Run after 0077 **and** after the deploy |
| `0079_rating_window.sql` | Rate-the-class: Skip (`session_feedback_skips`), closes 2 hours after the class ends (now enforced on insert, attended only), one reminder email 30 minutes after the end (pg_cron every 10 minutes -> `/api/webhooks/rating-reminders`) |

## Adding a new migration

```bash
supabase migration new descriptive_name
```

Rules, not suggestions:

1. **RLS goes in the same migration as the table**, or the very next one before anything else ships. Never leave a window where a table exists without policies.
2. **Never edit a migration that's already been applied to production.** Write a new one that alters/corrects it. Migrations are a append-only log, same as the credit ledger.
3. Every new table needs a one-line comment (`comment on table ... is '...'`) explaining what it's for if it's not obvious from the name.
4. Test locally first: `supabase db reset` replays every migration + seed from scratch.
