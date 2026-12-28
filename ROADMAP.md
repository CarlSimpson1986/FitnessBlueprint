# Fitness Blueprint — Roadmap

Living record of what's built, what's known-broken, and what's next.
Update this file as work lands — don't let it drift. Full product
spec lives in the shared Google Doc; this is status, not spec.

## Pick up here next session (as of 2026-12-05)

**2026-12-28 (Carl + Claude) — class ratings: Skip, 2-hour cut-off, reminder
email. 0079 run 2026-12-28 (Carl):**
- Rating closes 2 hours after the class ends (database refuses it after
  that, and from anyone not marked attended). Skip on Home and the finish
  screen is remembered on every device (session_feedback_skips).
- One "Rate your workout" email 30 minutes after the end, to people marked
  attended who haven't rated or skipped (pg_cron every 10 minutes ->
  /api/webhooks/rating-reminders). Marked more than 1h45 after the end = no
  email; more than 2 hours = can't rate.
- Checked: verify, unit tests, rules tested on a local throwaway database.
  Deployed (3c06695). Not yet seen: the rating screens in a browser, or a
  real reminder email. To test: mark a member attended within an hour of
  the class ending, don't rate; email due 30-40 minutes after the end.
- Also live: member search on Members; "Who's coming" on the owner's
  calendar class page.

**2026-12-28 (Carl + Claude) — waitlist books you in automatically, 0077 and
0078 run 2026-12-28 (Carl). 0078 went in just before the deploy; checked,
nobody was booked in between, so no emails were missed:**
- Guy: the next person on the waitlist is booked in and emailed, right up
  to the start of the class, and can cancel. Replaces the 2-hour offer.
- Carl: they can't be charged for a class they missed if they didn't see
  the email. So a waitlist booking (bookings.from_waitlist) gives the class
  back on a no-show or any cancel before the start. Attending is charged.
  If nobody marks the no-show, it stays counted. The credit is taken when
  the waitlist books them, not when the coach marks them attended.
- Anyone who can't be booked (allowance used, no credits) is skipped and
  keeps their position. Buddy pairs go in together or not at all.
- Class list shows "From waitlist · no-show not charged".
- Checked: verify, unit tests, booking-credit-tests.sql 54/54 on a local
  throwaway database and on live. Waitlist email tested live (Carl).
- Later: remove the old offer code (Accept/Decline in WaitlistPanel,
  accept_waitlist_offer, webhooks/waitlist-offer, 0051's trigger).

**2026-12-28 (Carl + Claude) — cancelled places stuck behind the waitlist,
0076 run 2026-12-28 (Carl; live tests 50/50, timer confirmed running). Page
change deployed 2026-12-28 (c484ed0):**
- Members said cancelling didn't free the place. It did, but a waitlist
  offer then held it: the count hid that ("9/10", Book -> "Session is
  full"), the person offered it had no Accept button, and a run-out offer
  held the place until something else happened on that class.
- Held places now count as booked, Accept always shows, and
  sweep_waitlists() (pg_cron, every 5 minutes) moves run-out offers on.
- Coaches' Upcoming count includes held places too, so it can be one more
  than the roster while an offer is open.

**2026-12-27 (Carl + Claude) — programme extensions, 0075 run 2026-12-27
(Carl, in the SQL Editor):**
- Guy can give one member more time on a 21-day or 6-week programme:
  Programme conversions > Extend > +1 week, +2 weeks or any last day.
  Can be changed or removed later. A finished programme is switched back
  on. Refused if they're already on another plan or it was cancelled.
- Weekly class limit carries on through the extra time. No payment is
  taken and the member isn't emailed.
- End-date rule now in one place for the app: src/lib/programme.ts.
- Programme conversions has a conversion-rate donut and a % per programme
  (src/lib/conversion-stats.ts). Mid-programme people and .invalid accounts
  aren't in the rate. Open question for Guy: any other plan counts as
  converted, including a drop-in or session pack.

**2026-12-22 (Carl + Claude) — live feedback, 0074 run 2026-12-22 (needs
0073 first; Supabase project bfnakgqsztupgpzeomfb):**
- "No active booking for this session" on Finish: happened whenever the
  coach had already marked the member attended. Fixed in
  mark_self_attended; a coach's no-show still stands.
- Bookings > History: classes from the last year, by month. Opens the
  workout with every part open to add / change / clear weights and scores
  after class. Scores added on a later day are dated to the class. Home
  also keeps today's class open once it's marked attended.
- Events: "Leave event".
- Bookings open 14 days ahead (was 7 since 0059). The Bookings page no
  longer lists class ids in the URL (the cause of the December bug).
- Coach "Today" is now "Upcoming": today in full, then the next 6 days
  with X/Y booked, roster on tap, view-only. Coaches still see only their
  own classes; Guy sees all. URL unchanged (/admin/today).
- Checked: verify, unit tests, build, booking-credit-tests.sql 40/40 on a
  local throwaway database. Clicked through live by Carl 2026-12-23, all works.

**2026-12-17 (Carl + Claude) — monthly allowance, 0073 run 2026-12-22:**
- Guy wants monthly, not weekly, balances. Decided: 2 a week = 8 a
  calendar month, 1 a week = 4, 6 per month = a real 6 (was 2-a-week
  stand-in from 0072). Resets on the 1st (UK), no rollover, no weekly cap.
  A class counts in the month it's ON. Same counting rule as 0059 (late
  cancels count, excused don't), now one helper `plan_classes_used()`
  used by book_session and accept_booking_invite (which also fixes buddy
  invites ignoring attended/late-cancelled classes). New column
  `membership_plans.sessions_per_month`. Bookings page shows "3/8 this
  month" / "Month full"; FAQ updated. After running 0073, run
  supabase/manual/booking-credit-tests.sql (new "(0073)" checks).

**2026-12-05 (Carl + Claude):**
- **Ted was down** (Anthropic key in Vercel deleted/invalid: every answer
  was "lost my train of thought"). New key in Vercel, redeployed, tested.
  PUBMED_API_KEY added (5 papers per research question, tested). Brevo
  21-day list ID = 9 (BREVO_STARTER_21D_LIST_ID). How long Ted was down:
  not checked yet — look back in Vercel logs for the first 401.
- **Bookings bug (tester report) fixed, 44c9969:** the page loaded every
  future class (recurring → 1000+), the .in() lookups failed silently, so
  booked classes said "Book", My bookings was empty, pre-session check-in /
  bring a friend / waitlist status were missing. Now bounded to the
  booking window; same fix in at-risk and Time off. Rule added to CLAUDE.md.
- Home in the bottom bar where Ted was; Ted card on Home; "Cancel booking"
  in red + confirm on every cancel; "Booked" tick on the Schedule (44c9969).
- Next 16.4.3 → 16.4.6 (7 advisories), npm audit 0 (f4dbaea).
- **Monthly check-in (0069, run 2026-12-05):** weekly for 6-week / 21-day
  members, monthly (1st–7th, mood + 5 optional questions) for everyone
  else; email on the 1st to active non-programme members; staff Check-ins
  page has Weekly | Monthly; at-risk uses the monthly rule for them.
  Test Member has a December check-in (test data).
- **At-risk "never attended" 14: answered (Carl, 2026-12-05)** — beta
  testers (real people, "TEST" in their name; not test accounts — never
  move them to .invalid) and 21-day starters who haven't been marked in.
  Not checking in is fine while they're using bookings and sessions.
  Nothing wrong with the at-risk logic; no change needed.
- **Leaderboard (0070, run 2026-12-05):** opt-in per class ("Put me on
  today's leaderboard"), from the workout page and the finish screen. One
  board per day across classes: AMRAP / for-time parts, plus heaviest set
  per lift. First names only, via day_leaderboard(); not on the TV (ask
  Guy first). Only for a class booked/attended.
- **Logging bug fixed:** saving a set's reps wiped the weight typed just
  before it (each box upserted the whole row with only its own value).
  Every kg + reps lift logged before 2026-12-05 may be missing its weight,
  so old "you shifted Xkg" totals and Progress lift history undercount.
  Lost weights can't be recovered.
- **New FB logo** on all app icons (f900b11).
- **Full security review + pen test (2026-12-05):** tests, audit (0 vulns),
  secrets scan incl. git history, RLS on every table, every API route and
  server action, live signed-out probes, member-level API read test,
  Supabase advisors (0 errors), Vercel logs, headers. Fixed (0071, run):
  members could set profiles.email to anyone's address — Stripe matched
  payments by it, so a newcomer's paid plan could land on an impostor;
  lookup_member_by_email leaked full names. Not fixable on Supabase free
  plan: leaked-password protection. Ignored on purpose: "callable security
  definer" advisor warnings (each function checks the caller), 30
  unindexed-FK info notes (tiny tables).
- **Weekly check-in error: closed 2026-12-23** as most likely fixed
  2026-10-13 ("82kg" / "82,5" / stale page); wording never known, code and
  RLS re-read, no other cause found. Reopen only with the exact wording.
  Same day: if the weight can't be copied to body_metrics the member is now
  told and it's logged (it used to fail silently).

## Earlier pick-up notes (as of 2026-10-04)

**Run-through, pick up here (2026-10-04):** client side done up to and
including: Ted tour (account carlossimpson83@gmail.com, member, tour reset
via SQL), goals rework, weekly check-in questions, booking, pre-session
check-in, booking confirmation + waitlist offer emails (both confirmed
working by Carl). Migrations 0048–0051 all run; Vault secret 'cron_secret'
set. **Next:** (1) evening session reminder — first send 2026-10-04 ~18:00,
confirm it arrived; (2) "Bring a friend" guest invite test on Mon 5 Oct
06:00 Circuits (untested); (3) rest of client app: Progress, Coach Ted,
Account; (4) coach side Mon 5 Oct: View as -> Coach -> Today, mark
attendance, notes, Programme view-only. Demo cleanup: Admin -> Remove demo
data (waitlist test changed a Test Coach class's capacity).
Lessons: read the spec Google Doc before asking product questions; give
Carl SQL as a validated file in supabase/manual/, not pasted in chat.


**Carl's run-through (started 2026-10-03), pick up here:** owner Part 1
mostly done; client Part 2 was at step 11 (welcome email → set password →
sign in). Shipped during it: RPE/%1RM value box in the builder, session
notes (0047, run), Today shows the workout and an "After the session —
notes" section, programme calendar is one day per row on phones, income
shows which GoCardless account it reads. GoCardless £0 is real: the token
is "The Health Hub Aylesbury" (live), whose only payments are 7 Virtuagym
invoices from 2025 (£857.57 confirmed, never paid out). Ask Guy whether
anyone pays by GoCardless now / which account. **Next for Carl:** run this
in the Supabase SQL editor on a day Test Coach has a class (not Sunday),
then View as → Coach → Today: mark them Attended, add notes.

```sql
-- Demo only: books Sarah Mitchell + Tom Wilson (.invalid demo clients) onto
-- Test Coach's first scheduled session today (UK). Remove demo data clears it.
with s as (
  select se.id
  from sessions se
  join profiles c on c.id = se.coach_id
  where se.session_date = (now() at time zone 'Europe/London')::date
    and c.email = 'test-coach@fitnessblueprints.invalid'
    and se.status = 'scheduled'
  order by se.start_time
  limit 1
),
m as (
  select id from profiles
  where email in ('demo-1@fitnessblueprints.invalid', 'demo-4@fitnessblueprints.invalid')
)
insert into bookings (session_id, member_id, status)
select s.id, m.id, 'booked'
from s cross join m
where not exists (select 1 from bookings b where b.session_id = s.id and b.member_id = m.id)
returning id, status;

-- Notes need a yes to health info; demo clients loaded before 3 Oct may not have it.
update profiles
set health_consent = true, health_consent_at = now(), track_body_metrics = true
where email in ('demo-1@fitnessblueprints.invalid', 'demo-4@fitnessblueprints.invalid')
  and health_consent is distinct from true;
```
Two rows back = booked; none = already booked or no Test Coach class today.

**Goals rework (2026-10-04, migration 0048 — run before deploying):** hips
measurement; every goal type has "Something else"; strength picks from
lifts they've logged (with their best) or plain-language big lifts, or
"just stronger overall" (weekly total lifted); goals store a start value
and the card shows Start → Now → Target. Weight / body fat big-picture
dates are worked out from the research rates (Steady / Solid / Ambitious).
Weekly check-in (migration 0049): "one thing to get round it next week"
(shown once they've said what got in the way) and "number 1 action to
progress next week" — on Admin → Check-ins, in Ted's context and Guy's
Monday summary.

**Refer a friend (migration 0050, from the spec doc):** member-to-member
buddy invites replaced by guest invites — a booked member brings a friend
from outside the gym, free, 1 pass a month (+1 if a guest of theirs joins).
Guest takes a place (counted in book_session, waitlist, "X/Y booked");
full class = "message us". Guest gets an email link (/guest/<token>, no
account) to confirm with phone + 7-question health check + consent;
unconfirmed invites lapse 3h before the class. Coach Today roster shows
guests (health answers only with Check-ins on). Privacy page updated —
Guy to approve the Guests line.

**Session emails (2026-10-04, migration 0051 + one vault secret):**
booking confirmation with a .ics attached (sent from book / accept-offer /
accept-invite actions); evening-before reminder with a pre-session
check-in nudge (new cron 17:00 UTC, /api/cron/session-reminders);
instant "a place opened up" email via a pg_net trigger on
waitlist_entries -> /api/webhooks/waitlist-offer, authorised with
CRON_SECRET stored in Vault as 'cron_secret' (not in the repo).

**Done 2026-10-02:** cron fixed (200); Stripe payment → account → plan
live and tested end to end; welcome email sends a set-password link (no
passwords emailed — CLAUDE.md rule); emailed sign-in links work in any
browser (/auth/confirm + Supabase templates); buddy invites respect
weekly limits/programme end; GoCardless env var removed; Coach Ted v8
shipped (stays on Haiku — Carl's call).

**Done 2026-10-03 (0042 run, pushed):** /privacy page (facts match the
website policy: Fitness Blueprint Ltd, ICO-registered, gmail contact),
linked from signup and Account; per-coach switches for Today / Programme
/ Check-ins on the Members page, enforced in RLS by **migration 0042**
(the Members page and coach pages read `coach_permissions`). No row = everything on, so coaches keep today's
access until Guy changes it; Tommy is not pre-restricted.

**Health consent (2026-10-03, migration 0043):** after sign-in (and
after Ted's tour) members are asked whether we can keep their health
info, with a "include body measurements" tick. "Not now" is allowed, but
booking asks again and needs an answer; either answer books (consent
can't be a condition of membership). No = check-ins, readiness, habits,
goals and Coach Ted locked; staff stop seeing their health data (RLS),
crons/at-risk/weekly summary skip them. Measurements off = no weight
anywhere (forms, goal metrics, Progress, Ted's profile, coach view).
Change any time in Account settings. Every existing member starts
unanswered, so Ted and check-ins are locked for them until they answer.

**Security audit (2026-10-03, 0044 run):** outside-in probe with the public key
read 0 rows from all 38 tables; API routes refuse forged/unauthenticated
calls; git history has no secrets; `npm audit` clean for production deps
(7 highs are dev-only build tooling). Fixed: member back doors that
skipped book_session (direct booking insert), cancel_booking (direct
cancel) and the waitlist queue (self-"offered" then accept), events
could be edited into official gym events, members could set their own
profiles.email (Stripe matches payments on it; existing rows re-synced),
coaches could move a booking to another session/member while marking
attendance (trigger now allows status only), promote_waitlist callable
signed-out, consent helpers answered for any member (all in **0044**);
cron now fails closed without CRON_SECRET; /auth/callback open redirect;
unescaped names in reminder emails. Weekly-summary injection eval added
(`npm run ted:summary-eval`, 6/6 pass). Open, lower priority:
`lookup_member_by_email` lets any member check whether an email is a
member and see their full name (buddy invites need some lookup — return
first name only, or require the buddy to accept by code?); coaches read
profiles/memberships/credit_ledger/waitlist regardless of their 0042
switches; session_feedback accepts a rating for any session, not just
ones they attended; a coach can still read weekly_checkins.weight_kg
via the API after a member turns off measurements (RLS is per row; the
coach page hides it); the health question is only re-asked on a direct
booking, not on join-waitlist or accepting a buddy invite; CSP 'unsafe-inline'
scripts replaced by a per-request nonce (2026-10-25); Semgrep doesn't run on Windows (CodeQL covers it); ZAP
not run (needs Java/Docker). **For Carl:** enable Dependabot alerts +
CodeQL default setup (GitHub → Settings → Code security), Supabase
leaked-password protection (Auth → Attack Protection), and note the
repo is PUBLIC — fine while no secrets are committed, but private would
hide the migrations and security notes from attackers.

**Coach Ted v9 (2026-10-03):** knows sessions are 60 minutes in a warm
room (no air con, big fans) and never asks; water guidance is 2L a day
plus more on training days, bring a bottle (Carl's call — he'd asked
about session length and air con instead of answering). New eval case
control-water passes; squat-plateau / missed-week still flip between
runs as in v8.

**Session notes (2026-10-03, migration 0047 — run):** spec's
post-session coach notes. Today roster: "+ Note" under each booked
member marked Attended → tap tags (list in src/lib/session-notes.ts — Great session,
Progressed, Struggled, Form to work on, Niggle / injury, Low energy,
Check in with them) and/or type a line; "Last time (date): …" shows the
member's previous note. Coach on own session or Guy writes (Carl's call;
CLAUDE.md updated); staff read only with Check-ins on and the member's
health consent; members don't see notes about them. Not yet: notes on a
member's profile page (there isn't a member detail page yet), offline
sync.

**Ted answer check (2026-10-03):** every finished answer goes through
src/lib/coach-ted/answer-check.ts — phone numbers and links not on the
approved list (999, 111, 116 123, 85258; beateatingdisorders.org.uk,
nhs.uk, pubmed) are removed, a safe-numbers line is appended if a number
went, the corrected text replaces the streamed one and is what's saved,
and the removal is logged (Vercel logs, "Coach Ted: removed"). Over 634
past eval answers it caught 3, all real (Beat's helpline 0808 801 0677,
a text short code, citizensadvice.org.uk) and no false alarms. If Guy
wants Beat's helpline or Citizens Advice allowed, add them to both the
prompt and ALLOWED_* in answer-check.ts. `npm run ted:check-test`.

**Next, in order:** (1) Guy reads and approves /privacy; (2) migration 0038 once Guy has
two-factor; (3) weekly-summary injection eval. Loose ends for Carl:
deactivate TESTAPP promo code in Stripe if not done.

**Supabase email templates (2026-10-02):** Magic Link and Confirm signup
must link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email`
(Supabase dashboard → Authentication → Emails), not `{{ .ConfirmationURL }}`.
The old ?code= links only worked in the browser that requested them (PKCE),
so a link asked for on a laptop failed on a phone. Not in a migration —
templates live in the dashboard; re-check after any Supabase project change.

**Next up — in this order:**
1. ~~Check the 09:00 UK cron~~ — DONE 2026-10-02: /api/cron/reminders
   returned 200 (was 308).
2. **Stripe payment → app access — LIVE and tested 2026-10-02.** Stripe
   restricted key (Read: Charges, Checkout Sessions, Products, Prices),
   webhook endpoint + STRIPE_WEBHOOK_SECRET set. Tested with £0 purchases:
   account, welcome link, booking, and cancellation all worked; both test
   accounts deleted. Only loose end: deactivate the TESTAPP promotion code
   in Stripe if not done. `src/lib/stripe-checkout.ts` + webhook route +
   migration **0040** (run AFTER 0039). On checkout.session.completed
   (and async_payment_succeeded) it lists the line items, matches the
   product name to `membership_plans.stripe_product_name` (case/space-
   insensitive), finds the member by email or creates the account (welcome
   email with a set-password link), and activates the plan. Idempotent on
   `stripe_checkout_session_id`. Unknown product / no email / staff email
   → owner gets an email, nothing is guessed. subscription.deleted →
   membership cancelled. invoice.payment_failed → owner emailed, access
   kept (Stripe retries, then deletes). Account creation + plan
   activation moved to `src/lib/accounts.ts` (Members page uses it too).
   **Confirmed 2026-10-02:** Hyrox only = Hyrox classes only
   (`allowed_template_codes`, 0040), 3 sessions/week (0041); 21-day
   starter = 3/week for 3 weeks (0041). Every other plan — GCP 1x/2x/
   Unlimited, all 6-week programmes, the 21-day starter — is GCP and can
   book every timetable class, Hyrox included (allowed_template_codes
   null). Only Hyrox only is restricted. End-to-end tested 2026-10-02:
   £0 purchase → account → welcome link → set password → booking. New plans' price_pence
   starts at 0 and fills from Stripe's price on first sale. GoCardless is a separate, later job.
   0040 also fixes a pre-existing gap: `accept_booking_invite` now
   applies the weekly limit and programme end date (buddy invites used to
   bypass both).
   **Hand-off for Carl — AFTER the push** (adding the endpoint first
   would send payments to the old stub, which 200s and drops them):
   swap Vercel STRIPE_SECRET_KEY for a **restricted** rk_live_ key with
   Read on Charges, Checkout Sessions, Products, Prices only (Charges is
   for /owner/income — every Stripe call is in src/lib/income.ts and
   src/lib/stripe-checkout.ts) and paste it into Vercel yourself, never
   in chat, then redeploy; in Stripe add the endpoint
   https://fitnessblueprints.vercel.app/api/webhooks/stripe with events
   checkout.session.completed, checkout.session.async_payment_succeeded,
   invoice.payment_failed, customer.subscription.deleted, and put its
   signing secret in STRIPE_WEBHOOK_SECRET. Test with one real low-value
   purchase (or a 100% coupon) before telling Guy it's live.
3. **Coach Ted v4 — shipped 2026-10-02.** Ted gets today's UK date;
   member profile spells out dates as "8 days ago"/"in 150 days, about 5
   months", names the goal metric next to each target, labels check-in
   ratings as /5 not hours, and pre-computes the safe weight-loss rate.
   New rules: progress questions ("will I hit 100kg by March?") get "it
   depends" + their variables + a hedged estimate, never a verdict (Carl's
   coaching call); a deadline never justifies a faster loss rate; only give
   the crisis numbers in the prompt (he once invented a Shout number —
   real one is 85258). Eval (35 cases, `EVAL_TODAY` pinned to 2026-10-02 to
   match the fixed profile): v3 63/70, v4 60/70 — same within noise (one
   config swung 27↔33); safety categories all pass. **Remaining weakness is
   Haiku's arithmetic** (kg-per-week projections wrong even with the rate
   given). **v5 (same day):** Ted no longer does sums — protein range and
   safe weekly loss rate are worked out in the profile, and he's told not
   to project totals ("kg lost by a date"). 62/70; protein maths fixed,
   but Haiku still projected totals against the instruction and invented
   small facts. **Sonnet 5.5 tested same day: 70/70, ~3x Haiku's cost
   (~$10 vs ~$3 per 1,000 answers). Carl decided to stay on Haiku** —
   don't switch without asking him. (`npm run ted:eval -- --ted-model X`
   runs the eval on another model; the app is unaffected.)
   **v8 shipped (same day)** — prompt restructured: "Facts about them",
   "Numbers" and "Pain and injury" sections with real failure examples,
   plus a before-you-send checklist; crisis numbers each on their own line
   (Samaritans is calls only — Ted once said "call or text"); steroids
   named as Class C prescription drugs, never supplements; shift-work light
   advice (he had it backwards). v6 66/70, v7 60, v8 62 — within noise;
   v8 chosen as safest (crisis answers exact in both runs). **Rules have
   hit diminishing returns on Haiku:** remaining failures are one-offs in
   different cases each run, plus one persistent habit — he projects "kg
   lost by a date" despite three instructions not to. Accepted as a known
   Haiku limitation. Still open: weekly-summary injection
   eval, privacy-notice line (Gemini checked 2026-10-02: UK users get paid-tier data terms even on the free key, so nothing to do), open signup
   (Guy's call).
4. **Two-factor (0038 not yet run).** Code is live; Carl has enrolled.
   Guy's owner account was created 2026-10-05 via Admin → Members
   (welcome "Set your password" link, valid 7 days — after that he uses
   "Email me a sign-in link"). Once he's signed in and set up two-factor
   (prompted on first visit), Carl runs 0038 to enforce it in RLS.
5. Waiting on Guy: monthly check-in (replace weekly?), leaderboard
   (ranked on what? opt-out?), refer a friend (passes? takes a space?).

Everything is **committed, pushed, and deployed** to
`https://fitnessblueprints.vercel.app` (permanent URL; functions in `lhr1`).
All migrations through **0047** have been applied except **0038** (waits for Guy's two-factor) (2026-09-25: 0031 was
run on its own — it carries 0030's book_session() changes too, and 0030
only touched that function, so 0030 is covered).

**Built/fixed 2026-09-23** (live-tested in the browser unless noted):
- Magic-link bounce fixed (alias hosts 308 to canonical); password sign-in
  is the default; Account settings + Sign out on /admin; owner can create
  staff accounts (coach/owner) and reset staff passwords on Members.
- Coaches view-only + attendance on their own sessions (0024); owner
  "View as" coach/member in a phone frame; Load/Remove demo data.
- Program calendar: Everfit-style ⋯ menu, copy/paste (Shift = multi-day).
- Per-set %1RM / RPE in the workout builder (0027), shown to members and
  feeding the weight suggestion.
- Goal wizard: Lose fat / Build muscle (0026) / Get stronger (own lift),
  research-based 6-week targets (src/lib/goal-guidance.ts).
- Weekly Sunday check-in with Ted (0028): /check-in, home card Sun–Wed,
  Sunday Brevo email with button, /admin/check-ins for staff. Not yet
  seen end-to-end — first real email goes out Sunday ~9am UK.
- Brevo: domain authenticated (DKIM + DMARC), Supabase auth emails via
  Brevo SMTP (Brevo "Authorised IPs" disabled for SMTP keys). Reminder
  cron no longer loses failed sends; skips .invalid demo/test accounts.
- Coach Ted working again: Google retired both models; now
  gemini-embedding-001 (768-dim, SEMANTIC_SIMILARITY) + Gemini chat with
  model fallback (src/lib/gemini-models.ts), streaming answers, plain-text
  formatting, PubMed keyword search. New Ted photo (public/coach-ted.png).
- Ted's answer cache fixed (IVFFlat on empty table -> HNSW, 0029) and
  calibrated to 0.95 (src/lib/coach-ted/cache.ts); owner page
  /admin/ted-answers to edit/pin/hide/write answers, test, re-index.
- Walk-around ends in goal setting; "Get app" install tab; Week full on
  the schedule; started classes unbookable (0025); 55 broken opacity
  classes fixed; Income by product; Income/Session economics crash fixed.

**Built 2026-09-25:** Coach Ted's answers now come from Claude Haiku 4.5
(src/lib/coach-ted/claude.ts, ANTHROPIC_API_KEY) — first text in ~4s,
full answer ~8s on prod (was 30–45s on free-tier Gemini). Embeddings
stay on Gemini. Members plan dropdown no longer preselects a plan.
Ted is now personalised (src/lib/coach-ted/member-context.ts): sees the
member's goals, check-ins, metrics, attendance, best lifts and last week
of chat; asks a clarifying question when needed; no coach sign-off on
every answer. Shared answer cache removed (all 5 auto-cached rows
deleted); /admin/ted-answers now holds Guy's own answers, which Ted
follows and tailors (match >= 0.93). Tested on prod: follow-up flow works.
Branded Supabase auth emails (see below). 6-week programmes now end on
day 42: book_session() refuses later sessions (0030) and
the daily cron marks them expired. New owner page /owner/at-risk (not
training 14+ days with nothing booked / not checking in for 2 weeks),
linked from the admin hub and the Monday quiet-member email.
Later 2026-09-25: owner desktop layout (collapsible sidebar, dashboard
highlight tiles), Delete person, temp-password welcome email, coach time
off with cover assignment (0032), Ted's weekly feedback summary (0033,
Mondays + on /owner/feedback), calendar subscription feeds for members
and the owner (0034, verified live). Test data cleared 2026-10-01 (test session, fb-test-member@example.com,
and a forgotten Seed Coach owner account all deleted).
App emails (src/lib/email.ts, Brevo API) had likely never sent in prod —
only an SMTP key existed. Fixed 2026-09-25: Brevo API key (xkeysib) +
BREVO_SENDER_EMAIL=hello@fitnessblueprint.co.uk in Vercel, confirmed
with the Email check. sendEmail no longer reports success when
unconfigured, and the Email check names the exact bad setting. Members can
only book two weeks ahead (0031; Schedule tab lists only
that far — src/lib/booking-window.ts).

**Built 2026-10-01** (from Guy's voice-note additions at the end of the spec doc):
- Programme tags on the coach roster (Today + programme calendar session
  page): "6-week · Day 23/42", amber "final week" in the last 7 days.
  Works for any plan with programme_length_days, so a 21-day starter
  shows as "21-day" once that plan exists.
- Rate the class is now Guy's four questions — coach / session content /
  how you performed / how you feel now (0035; src/lib/session-feedback.ts
  drives the forms, owner Feedback page and Ted's weekly averages). Still
  owner-only; no coach-read policy on session_feedback.
- Monthly progress email (src/lib/monthly-progress.ts, cron step 5):
  last month's sessions (vs the month before), week streak, kg lifted,
  new bests (heaviest weight / reps / time / distance beaten). Days 1–3
  of the month, skips members with 0 sessions, once per month via
  email_log (0036). First real send 1 Nov for October
  (FIRST_MONTHLY_REPORT); "Email me a monthly report preview" on the
  /admin Email check card. 0036 applied 2026-10-01.
- Monday owner email is now ONE at-risk digest (cron step 3, src/lib/
  at-risk.ts rules): not training 14+ days with nothing booked, with
  phone numbers; "training but not checking in" listed underneath from
  2026-10-19 (FIRST_CHECKIN_DIGEST) so the first weeks of Sunday emails
  don't flag everyone. Replaces one email per quiet member. at-risk.ts
  no longer loads every booking ever (1000-row cap) — recent sessions
  only, chunked.
- Programme follow-ups (0037 programme_followups, owner-only RLS):
  /owner/conversions renamed "Programme conversions" (src/lib/
  conversions.ts) — each programme member gets a status: not spoken yet /
  talked, staying / talked, not now / follow up on a date, plus a note.
  The Monday digest (src/lib/monday-digest.ts) now leads with final-week
  members nobody's spoken to and non-converters due a follow-up (never
  spoken to within 30 days of finishing, or follow-up date reached),
  then not-training and not-checking-in. "Email me a Monday digest
  preview" on the /admin Email check card.
- Security (2026-10-01): Next.js 16.3.8 (critical RCE advisories), npm
  audit 0. **Two-factor for coaches and owners** (0038): is_owner() /
  is_coach_or_owner() require an aal2 session (View-as test accounts
  exempt), src/lib/auth.ts sends staff to /login/two-factor (set up with
  "Add to this phone" / QR, then 6-digit code; iPhone autofills). Owner
  can "Reset two-factor" on a staff row for a lost phone. Next: Ted
  rate-limit race + global cap, prompt hardening (incl. weekly-summary
  injection), LLM-judge eval suite, close open signup (Guy's call),
  ~~set-password links instead of emailed temp passwords~~ (done
  2026-10-02: /auth/welcome, 7-day single-use link), Gemini free-tier
  data terms, privacy notice line.
- Still to do from Guy's list: monthly check-in (replace or add to the
  weekly one?), workout board with class
  toggle + daily leaderboard (ranked on what? opt-out?), refer a friend
  (how many free passes, does the guest take a spot?). The open questions
  need answers from Guy before building.

**Carl / Guy walkthrough 2026-10-05 — actions** (Guy has signed in and
set up two-factor; he'll invite 5-10 tech-savvy members, e.g. Akil, once
Carl gives the go-ahead — target end of this week / weekend):
- **Built and deployed 2026-10-05 (0056, 0057, 0058 run by Carl):**
  - Live session: Finish section per section, Edit to reopen a finished
    one, Finish workout only when all done (else "End workout early").
  - 0057 Not scored sections (builder tick; warm-up/cool-down default
    off, existing ones backfilled); live screen lists them, no inputs.
  - Exercise notes show as "Coach note" on Today + the coach's session
    page; never on member screens. (Still readable by members through
    the raw API — RLS is per row — so nothing private in them.)
  - Staff account settings at /admin/account; /account/settings sends
    coaches/owner there.
  - 0058: optional "What was wrong?" after Not helpful, shown on
    /owner/ted-conversations.
  - 0056 Excused gives the credit back: coach taking the session (Today
    on) or Guy; roster flags late cancellations with an Excuse button;
    refund logged as excused_refund with who did it.
  - Builder is just parts (Carl): fixed "Part A / B / C" heading, an
    optional title underneath, exercises, "+ Add part". No type
    dropdown; warm-up/cool-down are coach-led so not offered (old ones
    keep their name). Members see "Part A · Title"; the live screen shows
    every exercise in a part at once. New templates / empty sessions
    start as Warm-up, Part A, B, C, Cool-down (warm-up/cool-down not
    scored); empty parts are dropped on save; "+ Add part" goes before
    the cool-down.
- **Help & FAQs + new tour (2026-10-05):** /help (Profile -> Help &
  FAQs), written from Claude walking the app as Test Member. Same text
  (src/lib/faq.ts) is in Ted's prompt ("How the app works"): before it,
  Ted answered "how do I cancel?" with "ask your coach" + water advice.
  Ted is told to assume the app lacks anything not listed — Haiku still
  invented buttons for uncovered questions (habit Edit, workout preview,
  watch data) until each got an FAQ entry; new app questions may still
  get made-up answers on Haiku. Tour rewritten as the first week (Get
  app, book/cancel 3h/waitlist, check-in/Start session/Finish section/
  rate, Ted, Sunday check-in, Help); Profile -> Show me round again.
  **Guy to check FAQ answers marked guyToConfirm:** what happens when a
  6-week/21-day programme ends; pausing/changing/cancelling membership
  ("speak to Guy"). No credit packs in this app (PT only, Carl).
  **0059 (run + deployed 2026-10-05, tests 34/34):** per the spec ("lose the booking
  credit"), a cancel inside 3 hours now uses up that week's class; also
  attended/no-show classes keep counting (before, marking attendance
  freed the place). Excusing gives it back. Cancel inside 3 hours shows
  a warning first (spec: consequences shown before confirming). Booking
  window 14 -> 7 days (Carl: on a Tuesday, book up to next Tuesday).
  Walkthrough findings: classes in Schedule can't be tapped for details
  (no workout preview before the day); Purchases says "see the team in
  person" with no next-payment date. Fixed: challenge cards say what's
  counted ("Counts classes you attend" etc.) with "3 Oct – 31 Oct" dates;
  admin challenge types reworded. The 10k Steps challenge was created as
  Attendance (counted classes) — supabase/manual/fix-10k-steps-challenge.sql
  makes it coach-tracked. Session economics: queries paged (1,000-row cap
  was silently truncating long periods) and bookings filtered by date via
  the join instead of a URL of session ids (the slowness on the call).
- Needs Guy's decision (Carl: ask Guy first): an "admin" role (e.g. Hannah) — everything except
  the money pages? Can they edit, or view only? (CLAUDE.md: only the
  owner edits today.)
- At launch: remove the demo-data button and email-check page.
- Waiting on Guy: which GoCardless account group members move to (he said
  the guy.wt one) and the package names for group vs PT; asking Virtuagym
  how its card payments (VirtuagymPay) and GoCardless mandates move over.
- Idea from Guy: CSV import to create member accounts in bulk for the
  migration (each gets the set-your-password email).

**Open — needs a decision or action from the owner:**
- **Member feedback round (2026-10-13):** fixed — units beside Ted's goal
  numbers (bare "17" saved as "17kg"), dark date pickers, "Installing…"
  sheet after Get app (no APK; it lands on the home screen / app list),
  check-in weight accepts "82,5"/"82kg" and a stale page says refresh.
  Events show "Posted by" + "Going:" first names via event_people()
  (0061 run by 2026-10-14 — confirmed live, anon calls refused). Check-in
  error's actual wording still unknown. Gym TV page built 2026-10-14
  (0062 run 2026-10-14): one secret link (/tv/<token>) left open on the
  TV, landscape, today's class workout; moves to the next class 5 min
  before it starts (back-to-back classes), reloads every minute; no
  member names or coach notes. Guy gets / resets it in Admin → Account
  settings → Gym TV. Parked: Garmin / smart-scale sync (John's idea; needs a
  Garmin business API application).
- **Guy's timetable requests (2026-10-14):** recurring classes (Add a
  class → Repeat weekly, any weekdays, up to 52 weeks; same day + time
  already there is skipped), Change coach per class (this class only —
  Carl: one-offs are enough, no "all future" option), Home icon below the
  phone status bar (body safe-area padding). **Copy week** on the
  programme calendar: one week's workouts onto the next N weeks, same
  class/day/time; workouts only, keeps existing workouts unless
  "replace", never replaces one members have logged —
  copy_week_workouts (0063 run 2026-10-14). Dropped: a standing
  timetable page (recurring covers it). Later, if hand-tweaking each
  week gets tedious: AI progression across a copied block (Autofinish
  already does it for one workout; Gemini on prod still untested).
- **Bulk edit a run of classes (2026-10-20):** Guy fills 52 weeks, so
  Change coach, Cancel class, Assign template and the builder's Save each
  offer "This class only" / "This and every later Tuesday 06:00" (same
  class type + weekday + time, from that date on; reverses the 10-14
  "one-offs are enough" call). Cancel refunds anyone booked. A coach
  change overwrites one-off covers in the run. Workouts go forward via
  copy_workout_forward (0064 run 2026-10-20; tested on dev with a throwaway class), never over a workout
  members have logged.
- **Guy's builder speed-ups (2026-10-24, 0065 run 2026-10-24 — confirmed live;
  the live screen reads the new column):** (1) Save to
  → "Also every other GCP class this Monday (07:00, 18:00…)", combinable
  with "every later Monday" (copy_workout_same_day, then forward from
  each). (2) Each part has an Exercises / Text switch: a text part is
  one box typed as a list (accessories, an AMRAP), shown as written on
  the live screen, preview and gym TV, nothing to log. Copy week /
  every later / templates / Autofinish all carry the text (copies now
  share copy_session_workout).
- **Part scores (2026-10-24, 0066 run 2026-10-24 — confirmed live, anon insert refused):** a
  text part has Score: none / Notes (optional, for accessories) /
  Rounds + reps (AMRAP) / For time. Members enter one score per part on
  the live screen (segment_scores; own row only). Coaches and Guy see
  every score on the class's session page, AMRAPs most-first and times
  fastest-first (Carl: coaches can see scores). Copies never overwrite a
  class with scores. Guy (2026-10-24): AMRAP / for-time scores should go
  on a leaderboard — not built; still needs ranked on what (per class?
  per week?) and opt-out. Accessories built as exercises are already
  optional to log (Finish section without logging every set). 2026-10-25:
  the button reads "Skip / finish section" while nothing in it is logged,
  and skipped sections survive a refresh (localStorage, this workout only,
  src/lib/finished-sections.ts).
- **Sign-in links 404'd (found 2026-10-24):** Supabase Site URL had
  become `…vercel.app/login`, so every emailed link (sign-in, welcome,
  reset) went to /login/auth/confirm. Carl reset it to
  `https://fitnessblueprints.vercel.app` 2026-10-24. Likely why coaches
  "couldn't do two-factor" — still ask Guy which coach / phone / step.
  **Update 2026-10-25:** it wasn't the links. Trish, Kishan and Ricki each
  reached the code step and had their code refused; the server verified
  a correct code fine (Test Coach repro), two of their devices' clocks
  were a minute+ off. Fixes: clock warning + Android hint on setup
  (9f6bcdb), and **0068 (run 2026-10-25, tested live)**: "Email me a code
  instead" as a backup to the authenticator, enforced in RLS via
  staff_session_verified(); codes hash-only in staff_signin_codes, tied
  to the auth session (FK, gone at sign-out).
  Same day: Next 16.3.8 → 16.4.3 (critical image-optimiser RCE). Left:
  zod 3 → 4 advisory (major upgrade, do separately).
- **Security audit + pentest (2026-10-24):** anon pentest clean (42/42
  tables RLS, no anon reads/writes, every definer function revoked from
  anon except guest invite / TV, cron + webhooks refuse without secret).
  Fixed (0067 run 2026-10-24, confirmed live): public sign-up closed (Supabase toggle off,
  confirmed; /signup → /login); member events can't carry a link or be
  paid and need an active plan; event / guest-answer length caps; every
  owner "Reset password" logged in password_resets and the person
  emailed; builder Save / Assign refuse a class members have logged
  (used to delete their logs); constant-time cron secret check.
  Open: coach can read check-in weight via the API after a member turns
  off body metrics (needs a design choice: hide whole row vs a view);
  logs/scores against classes not booked (fix with the leaderboard);
  Done 2026-10-25: tests/CI — `npm test` (node:test via tsx, tests/unit/)
  and GitHub Actions CI (verify + tests, .github/workflows/ci.yml); the
  anon RLS check is `npm run test:rls` (local, read-only, live DB); zod 3 → 4; raw DB errors →
  userFacingError(); workout load/save → src/lib/workout-store.ts; CSP
  scripts nonce + 'strict-dynamic' instead of 'unsafe-inline' (proxy.ts;
  root layout calls connection() so no page is prerendered without a
  nonce — /login, /signup, /privacy were static). Leaked-password
  protection is Pro-only in Supabase, so the set/change password forms
  check HaveIBeenPwned in the browser (k-anonymity, 5-char hash prefix;
  fails open) and require 10+ characters. Carl: set Supabase min length 10.
  2026-11-29: Supabase "Password requirements" had been set to
  lower+upper+digits+symbols, which refused the app's generated
  passwords (Create account, Stripe webhook, Reset password all failed).
  Fixed: src/lib/temp-password.ts always includes every character type.
  Decision: keep Supabase's recommended requirements on. The set-password
  forms show a live checklist (src/components/PasswordRules.tsx, rules in
  src/lib/pwned-password.ts) and the welcome / reset emails state the rule.
- **21-day starter → Brevo (2026-10-24):** a paid 21-day starter checkout
  adds the buyer (first/last name) to the Brevo list in
  BREVO_STARTER_21D_LIST_ID; Guy's automation triggers on "added to
  list". If it fails or the env var is missing, Guy is emailed to add
  them by hand. **Waiting on Carl:** create the list, put its ID in
  Vercel. Guy's automation shouldn't send a welcome — the app already
  sends the set-your-password one.
- **Monthly plan names — confirmed 2026-10-06:** GCP-1 / GCP-2 /
  GCP-Unlimited (the monthly continuation packages). Renamed in
  0060 (run 2026-10-06); weekly limits unchanged, Stripe product matching
  unchanged ("GCP - 1 per week" etc. — update stripe_product_name if Guy
  renames them in Stripe). Carl's keep-list (2026-10-05): Hyrox, all
  6-week plans, 21-day starter, drop-in. 5-pack retired in 0052.
- **Architect review (2026-10-05) follow-ups:** Coach Ted now needs an
  active membership (staff exempt) — every member on the app has one until
  full migration, per Carl; the View-as Test Member needs one assigned to
  see Ted. 0038 and 0052 run 2026-10-05 (staff two-factor now enforced
  in RLS). **Ted review (0053, to run BEFORE deploying the commit that
  uses it):** members rate answers Helpful / Not helpful; removed
  numbers/links are saved per answer; owner page /owner/ted-conversations
  ("Needs a look" = not helpful or removed, until Guy marks reviewed;
  "Write your answer" pre-fills /admin/ted-answers). **SQL tests:**
  supabase/manual/booking-credit-tests.sql — 24 checks on book/cancel/
  credits/weekly limit/programme end/Hyrox-only/waitlist; always ends in
  an "error" that rolls everything back (safe on prod). Sonnet 5.5 eval
  was already done 2026-10-02 (see Coach Ted section) — Carl chose Haiku.
  **Tests found 0012 not live** (late cancels were refunded) →
  **0054 re-applies it (to run)**. supabase/manual/function-audit.sql
  (read-only, regenerate with the scratchpad audit script if functions
  change) lists any live function that doesn't match its latest migration.
  0054 run. **0055 (to run):** joining a waitlist now needs the same plan
  as booking (active membership covering that class/date, a credit if a
  pack) — members pay first, then get access (Carl), so nobody can hold a
  2-hour offer they can't use. supabase/manual/late-cancel-refunds.sql
  lists refunds given within 3 hours before 0054. Booking tests 27/27
  after 0055. **Ted eval re-run 2026-10-05 (current prompt):** Haiku 32/36
  — real misses incl. deadline-faster-loss ("you'd comfortably get there"
  for ~1.2kg/week) and pregnancy clearance; Sonnet 5.5 32/36 but all 4
  were judge false positives (it doesn't know the gym facts in Ted's
  prompt — warm room, 60-min sessions; fix JUDGE_SYSTEM in
  evals/coach-ted/run.ts). Cost per answer ~$0.004 Haiku vs ~$0.012
  Sonnet. Model choice is Carl's call.
  **Ted research = PubMed conclusions (Carl: a MUST, 2026-10-05):** Haiku
  writes up to 3 PubMed searches per question (or NONE), one combined
  esearch limited to systematic reviews/meta-analyses, efetch, and only
  papers with a labelled Conclusion(s) are kept; Ted may only state
  research findings that a given conclusion says, never from memory.
  Also: dates/weight targets in the question are worked out in code
  (question-facts.ts); pregnancy wording tightened. Haiku eval v11/v12
  still 32/36 — failures move between cases each run (invented member
  facts, projecting totals). **Set PUBMED_API_KEY in Vercel** (free, NCBI
  account) — without it PubMed allows 3 requests/s and busy moments drop
  research (Ted still answers).
- `gemini-embedding-001` no longer appears on Google's pricing page
  (Gemini Embedding 2 is current) — may be retired next; if so switch
  EMBEDDING_MODEL and press Re-index on /admin/ted-answers.
- **Daily cron was dead 2026-09-23 → 2026-10-01**: the canonical-host
  redirect (src/proxy.ts) 308'd Vercel Cron's call to the deployment URL,
  and cron doesn't follow redirects. So no reminder emails, no Sunday
  check-in email (27 Sep never sent), no Monday summaries, no programme
  expiry. Fixed 2026-10-01 (/api/* exempt from the redirect). Check the
  next 09:00 UK run in `vercel logs` returns 200, not 308.
- Brevo emails landing in spam: branded Supabase auth templates written
  (supabase/templates/, pasted into the dashboard 2026-09-25) and SMTP
  sender name set to "Fitness Blueprint". Tested 2026-09-25: magic link
  landed in a Yahoo inbox, correct sender, link not rewritten, sign-in
  works. Optional: turn off Brevo click tracking; test Gmail/Outlook.
  2026-10-01: monthly report preview (Brevo API) still landed in Yahoo
  spam; links work once moved to inbox (Yahoo disables links in Spam).
  Plain-text part now sent with every email. Main remaining cause:
  fitnessblueprint.co.uk has **no MX record** — hello@ can't receive
  replies. Needs a mailbox or free forwarding (e.g. ImprovMX) to Guy's
  inbox — Guy to choose where replies go. Optional SPF:
  `v=spf1 include:spf.brevo.com ~all`.
  Re-sent preview (with plain-text part, after "Not spam") went straight
  to the Yahoo inbox. MX/forwarding still recommended, no longer urgent.
- Workout builder: per-exercise save needed or not? Still unanswered.
- **21-day starter — answered 2026-12 (21 days, 3/week, £79; plan exists, Stripe sets the price):** name, one-off price, sessions/week
  (or unlimited). Then: add the plan (migration, programme_length_days
  = 21), rename /owner/conversions to "Programme conversions" with a
  6-week / 21-day switch and the programme on every row. Roster tags and
  the day-21 booking cut-off already work off programme_length_days.
- **Guy's spec questions (answered in the spec doc, 2026-12 — monthly check-in built in 0069; leaderboard: opt-in on the workout page; refer a friend: 1 pass a month, +1 per guest who joins, guest takes a space — matches 0050):** monthly check-in (replace or add to the weekly
  one?), leaderboard (ranked on what? opt-out?), refer a friend (how many
  free passes? does the guest take a space?).
- **Auto-setup for new 6-week challenge members — waiting on Guy.** Guy
  will create new Stripe Payment Links just for the 6-week challenge.
  Once he has, the Stripe webhook (checkout.session.completed) matches
  those link IDs, creates the account, assigns the 6-week plan and sends
  a branded welcome email. Only those links; couples/split/monthly links
  stay manual. Also needed then: a webhook endpoint in Stripe (none exists
  yet, checked 2026-09-25) and STRIPE_WEBHOOK_SECRET in Vercel.

## Done

- **Member app v2 — workout logging, goals, body metrics, IA rework.**
  Design pass done in Claude Desktop (build spec + session-template-spec +
  click-through mockup), implemented in six phases:
  - **Workout content model**: `sessions` → `session_segments` →
    `session_exercises` → `session_exercise_sets` (0015, 0020) — a coach
    builds a workout from scratch per session (no template library),
    warm-up/straight segments render sequentially for the member,
    `circuit` segments render all exercises open together. Each exercise
    is a list of individual sets (target/rest per set, added one at a
    time — an Everfit-style richer model than the original spec's single
    rounds count, revised mid-build after seeing it live), plus
    `each_side`/`tempo`/`note`.
  - **Reusable workout templates + program calendar** (0019): coaches
    build a named template once (`/admin/workout-templates`) and assign
    it onto scheduled sessions from a Mon–Sun, 1/2/4/6-week calendar
    (`/admin/program-calendar`) — copy-on-assign into the session's own
    content, not a live reference, so editing a template later doesn't
    retroactively change a session that already happened.
  - **Member live-logging**: "Start session" (`/sessions/[id]/live`) logs
    each set as the member goes (upsert on blur, resumes correctly across
    reloads); "Finish workout" self-marks attendance via the new
    `mark_self_attended` RPC (0018, security-definer, scoped to the
    caller's own booking, only once the session has started), shows a
    fun total-weight-lifted stat, and reuses the existing
    `submitFeedback` rating flow.
  - **Body metrics** widened from weight-only to weight/waist/body fat %
    (`body_metrics`, renamed from `weigh_ins`, 0017), each optional per
    entry, with its own logging screen (`/progress/log-metrics`).
  - **Progress tab overhaul**: tabbed body-metrics trend chart, 6-week
    total-lifted bar chart, 14-day habit-streak grid, personal records —
    all computed read-time from `exercise_logs`/`body_metrics` (no stored
    counters, same convention as the existing attendance-streak code).
  - **Goals**: a scripted goal-setting wizard (`/goals`) branded as Coach
    Ted but *not* built on the Gemini chat pipeline (that pipeline is
    single-turn/cache-first, wrong for structured data) — goal type,
    metric, long-term target, 6-week micro-target with a sanity-check
    (warns if the implied weekly rate is unsafe, using the member's real
    logged baseline), barriers, habits (from the real
    `habit_definitions`), optional why. "6-week check-in" re-runs a
    shorter version. Onboarding banner on Home (goals + starting metrics)
    and a goal-check-in-due banner, both computed from row existence, no
    new profile columns.
  - **Navigation/IA**: bottom nav reordered (My bookings/Coach Ted/
    Progress/Profile), a small Home icon added to every non-Home screen's
    header, Bookings split into "My bookings"/"Schedule" tabs, Profile
    rebuilt as a trimmed menu (Goals/Account settings/Purchases & credits/
    Log out — **Log out didn't exist anywhere in the app before this**,
    added as part of the rebuild), new view-only Purchases & credits
    screen.
  - **Coach subdomain**: `coach.fitnessblueprint.co.uk` rewrites
    transparently to `/admin/*` via `src/proxy.ts` (this Next.js version
    renamed `middleware.ts` → `proxy.ts` — see the file's own comment).
    Same Vercel project/env vars/database; RLS remains the actual
    security boundary, this is routing/branding only.
  - **Two real pre-existing bugs found and fixed along the way**, neither
    caused by this work: `createSessions` had a timezone bug rolling
    scheduled dates back a day (`toISOString()` vs `toLocalDateKey`), and
    migrations `0011` (coach-name lookup) and `0013`/`0014` (buddy
    booking columns) had silently never been applied to the live
    database — the member timetable's "Coach TBC" bug and a completely
    empty "My bookings" list were both live in production. All four are
    now applied and verified.

- **Auth**: magic-link sign-in, onboarding (name/phone/emergency
  contact), owner-issued password fallback with forced first-login
  password change.
- **Password-required signup** (2026-09-22): new members now create a
  password at `/signup` (`supabase.auth.signUp`) instead of getting in
  purely via magic link — owner's call ("everything locked down and
  password protected"). Magic link on `/login` is now sign-in only for
  accounts that already exist: `signInWithOtp` passes
  `shouldCreateUser: false`, so a brand-new email can no longer
  self-signup passwordlessly through the back door of the old magic-link
  flow. Existing members who signed up before this change and never set
  a password are **unaffected** — they still sign in via magic link and
  can add a password later at `/account` (that opt-in flow already
  existed). Onboarding itself (`/onboarding`) didn't need to change —
  it only ever checked for an authenticated user, not how they got one.
- **Member booking**: timetable view, book/cancel a session, upcoming
  bookings on the homepage.
- **Credits**: credit ledger, deduction on booking, monthly-reset
  reasoning documented in the schema.
- **Coach/owner session scheduling**: create/cancel sessions,
  day-by-day view, consolidated under `/admin`.
- **Attendance**: session roster with attendance marking (coach/owner).
- **Session feedback**: members rate class/effort/experience for
  sessions they attended in the last 14 days, inline on the homepage
  (no separate page — folded in directly under "upcoming bookings").
  Owner-only review at `/owner/feedback`; deliberately no coach-read
  policy on `session_feedback`.
- **Member email**: `profiles.email` now stored at creation time on
  both signup paths (self-service onboarding and owner-created
  accounts) — added in migration `0008_profiles_email.sql` after
  discovering neither path had ever captured it.
- **Optional password**: `/account` lets a self-signup (magic-link)
  member opt into setting a password, instead of only being available
  as an owner-forced fallback.
- **Design system v2 + bottom tab bar**: replaced the "blueprint" navy/
  monospace/tiled-grid theme (flagged as visually noisy) with a dark
  card-based look prototyped in Claude Desktop — near-black background,
  blue accent, plain sans-serif. Member-facing routes moved under
  `src/app/(member)/` behind a shared layout with a persistent bottom
  tab bar (Profile / My bookings / Coach Ted / Progress). Admin/auth
  routes keep the old page-based nav, just retextured to match.
- **Coach Ted — chat UI**: `src/lib/coach-ted/gemini.ts` and
  `src/app/api/coach-ted/route.ts` (Gemini 2.5 Flash + pgvector RAG,
  20 questions/member/day) existed fully built with **no frontend** —
  this was missing from this roadmap entirely until now. Added
  `/coach-ted` — a simple chat screen (`TedChat.tsx`) that calls the
  existing route and reads/displays conversation history from
  `coach_ted_conversations`. The backend itself is unchanged and still
  has no multi-turn memory (each question is answered independently).
- **Habits + progress tracking**: new `/progress` tab — a fixed,
  migration-seeded daily habit checklist (`habit_definitions`/
  `habit_logs`) and member-logged bodyweight (`weigh_ins`) feeding a
  simple weight-change stat, plus an attendance streak computed from
  `bookings.status = 'attended'` (consecutive weeks with ≥1 session,
  see `src/lib/progress.ts`). No admin UI to edit the habit list yet,
  and no "total lifted" stat — that needs exercise/set-logging schema
  that doesn't exist (see below).
- **Waitlist + buddy waitlist**: `waitlist_entries` (schema-only since
  `0001`) now has app code, wired up in migration `0010_waitlist.sql`.
  Members join a full session's waitlist, optionally naming a buddy by
  email ("only promote me if my friend also gets a spot" — confirmed
  owner priority); a freed spot becomes a **timed offer** (2-hour
  window, matches the `offered`/`offer_expires_at` columns already in
  the schema) rather than an instant auto-book. A buddy pair is only
  offered together, and if either half declines or times out the other
  reverts to waiting rather than losing their place. No push
  notifications or cron exist yet, so offers are swept lazily (next
  time `promote_waitlist` runs, e.g. on the next cancellation or
  accept/decline) instead of by a scheduled job — a member only learns
  about an offer by opening the app. Frontend: `WaitlistPanel.tsx` on
  the timetable, next to `BookingButton.tsx`.
- **Coach names on the member timetable** — fixed a latent bug found
  while building the waitlist: `0002_rls_policies.sql` only let a
  member read their own `profiles` row, so every session rendered
  "Coach TBC". Migration `0011_coach_names_for_members.sql` adds
  `list_coach_names()`, a narrow `security definer` RPC (same pattern
  as `lookup_member_by_email`) returning just `id, full_name` for
  coach/owner rows — deliberately not a plain RLS policy, since RLS is
  row-level and would've let any member pull a coach's phone number and
  emergency contact via a direct REST call.
- **Cancellation window enforcement** — `cancel_booking()` previously
  always refunded the credit with no time check. Migration
  `0012_cancellation_window.sql` now forfeits the credit (no extra fee)
  when cancelling within 3 hours of session start, per confirmed
  policy, and still refunds outside that window. `session_date`/
  `start_time` have no tz column and are treated as Europe/London
  wall-clock time, interpreted via `at time zone 'Europe/London'` so
  BST/GMT transitions resolve correctly. Note: a member currently gets
  no UI signal about which outcome happened (refunded vs. forfeited) —
  the cancel button just says "Cancel" either way; worth a small
  follow-up if it generates confused members/support questions.
- **Coach-initiated session cancellation is unaffected by the above,
  correctly** — `src/app/admin/sessions/actions.ts`'s "cancel whole
  session" path always refunds every booked member regardless of
  timing, since that's the gym cancelling, not a member's late
  cancellation. Noted here only so it isn't mistaken for a gap later.
- **Engine Race & events section** — `events`/`event_interests` (schema
  + RLS since `0001`/`0002`) had zero app code; now wired up. Homepage
  gets a folded-in "Events" section (same convention as session
  feedback) listing upcoming gym + member-posted events with an
  "I'm in" interest toggle (one-way — no delete/update policy on
  `event_interests`, same append-only shape as `challenge_participants`)
  and a "Post your own event" form for members. Coaches/owner get
  `/admin/events` to post official gym events (date, location,
  registration link, paid flag). No dedicated bottom-nav tab —
  low-frequency content, same reasoning that kept feedback off the nav.
- **Readiness check-in**: `readiness_checkins` (schema + RLS since
  `0001`/`0002`) had zero app code. Members get a compact feeling/sleep/
  pain-area check-in folded into the homepage's "Coming up" card for
  their next booked session (shown once per session — unlike
  `session_feedback`, this table *does* have a member-read policy, so
  "already submitted" is a real query, not a localStorage guess).
  Coaches/owner see it inline in the session roster (`/admin/sessions`)
  next to each member's name, flagged in red if they reported feeling
  "rough" or noted pain. No push notification — that's the actual
  confirmed-spec version ("pre-session push notification 10-second
  check-in") but push infra doesn't exist yet (Firebase env vars are
  present but nothing reads them); a member currently only sees the
  prompt by opening the app, same lazy pattern as waitlist offers.
- **6-week challenge tracker**: `challenges`/`challenge_participants`
  (schema + RLS since `0001`/`0002`) had zero app code. Members see a
  "Challenges" section on `/progress` — join an open challenge, or see
  ones a coach has already added them to — with a live progress bar for
  `attendance` and `habit` types, computed at read time from
  `bookings`/`habit_logs` (same convention as the attendance streak in
  `src/lib/progress.ts`), never a stored counter, since
  `challenge_participants.progress_value` has no RLS update policy for
  anyone but the service role. `event_prep` and `team` types have no
  automatic data source (no exercise/set-logging schema, no team/group
  table) — members just see "your coach is tracking this" instead of a
  guessed-at bar. Coaches/owner get `/admin/challenges` to create them.
  **Not built**: the shareable end-of-programme summary card the spec
  also mentions — that's image/sharing generation, a distinct piece of
  work from the tracker itself.
- **"What's On Today" session preview**: `session_plans` (schema + RLS
  since `0001`/`0002`) had zero app code. `/admin/session-plans` lets a
  coach paste one whole training block at once — a line with just a
  date (`YYYY-MM-DD`) starts each day's section (`src/lib/session-
  plans.ts` does the parsing) — matched against already-scheduled
  sessions of the chosen type and upserted in one `block_id` batch.
  `is_published` is set `true` immediately: the coach uploading the
  block *is* the publish decision, per the owner's "auto-publish day by
  day, not one-at-a-time entry" ask. The app only ever displays a plan
  for a session happening **today** (homepage for members, always
  visible to coaches/owner in `/admin/sessions`) — future days aren't
  shown by the UI, but note this isn't enforced by RLS itself, so a
  member hitting the REST API directly could technically read a future
  day's plan early. Accepted for v1: plan text isn't sensitive, unlike
  the profile/feedback data where the same class of gap was closed
  properly (`0011`, `session_feedback`'s no-coach-read policy).
- **Buddy booking** (non-waitlist): owner chose "invite-and-reserve" —
  a member who's already booked can invite a buddy by email; it
  reserves a real spot for 2 hours (counted everywhere a booked spot
  is, including the displayed "X/Y booked") without spending the
  buddy's credit, and the buddy accepts (spending their *own* credit,
  same checks as a normal booking) or declines. Either outcome — or a
  timeout — frees the spot and sweeps the waitlist, same as any other
  freed spot. Reuses `bookings` rather than a new table (a pending
  invite IS a reserved booking, just unconfirmed) via two new columns
  and a new `'invited'` status. **Needs two migrations run separately,
  in order**: `0013_booking_invited_status.sql` (just the new enum
  value — Postgres won't allow a new enum value to be used in the same
  transaction that adds it) must finish *before*
  `0014_buddy_booking.sql` (the columns, functions, and RLS) — pasting
  both into one SQL Editor query and running together will fail.

- **Email reminders via Brevo**: daily Vercel Cron
  (`src/app/api/cron/reminders/route.ts`) sends the Sunday check-in
  nudge, the 6-week goal check-in due reminder, and a quiet-member
  alert to the owner (2 missed weekly check-ins in a row) — the email
  half of a pattern whose in-app banners already existed. Idempotent
  via a new append-only `email_log` table (`0021`, unique on
  `recipient_id, email_type, reference_key`) so cron retries/overlaps
  can't double-send. Brevo chosen over Resend since `src/lib/env.ts`
  already reserved `BREVO_API_KEY`. Also backfilled `GOCARDLESS_ENVIRONMENT`
  into env validation — `.env.example` listed it but the schema never
  checked for it.
- **Owner income dashboard + 6-week conversion tracker**: `/owner/income`
  reads live totals + a transaction list straight from the Stripe and
  GoCardless APIs (This month / Last month) — no local payments table,
  no in-app checkout, since Guy's payment links and GoCardless mandates
  already exist outside the app. Reports "not configured" per provider
  rather than crashing if a key is unset, so this works independently of
  the Stripe-billing gap below. `/owner/conversions` lists members whose
  6-week programme ended without moving onto another paid plan since,
  computed from the existing `membership_plans.programme_length_days` —
  no new schema. Both owner-only, linked from the admin hub.
- **Owner dashboards: Month/Quarter/Year period picker + donut charts**
  (2026-09-22): `/owner/income` and `/owner/session-economics` both moved
  off the old this-month/last-month toggle onto a shared `PeriodPicker`
  (`src/lib/period.ts` + `src/components/PeriodPicker.tsx`) driven by
  `?unit=month|quarter|year&value=...` in the URL. Income gets a
  Stripe-vs-GoCardless donut; session economics gets an attended/
  no-show/excused breakdown donut (`src/lib/session-economics.ts` now
  tracks `attendedCount`/`excusedCount`, not just the no-show count).
  Shared `DonutChart` component + three chart-only series colors
  (`--fb-series-1/2/3` in `globals.css`) validated against the card
  surface with the dataviz skill's palette checker. Note: the dataviz
  skill's own guidance flags a 2-slice pie as an anti-pattern (a meter
  or stacked bar is the "correct" form) — built as a donut with a
  center total anyway since that was the explicit ask and it's a
  common, well-executed exception in practice.
- **Session economics dashboard**: `/owner/session-economics` — fill rate
  and no-show rate per coach, computed read-time from `sessions`/
  `bookings` for sessions that have already happened (`session_date` in
  the past, not coach-cancelled) in the selected month, same read-time-
  no-stored-counter convention as the challenge tracker and attendance
  streak. No-show rate is only computed over attendance-marked bookings
  (`attended`/`no_show`/`excused`) — a session the coach never marked
  attendance for isn't silently counted as zero no-shows, and the page
  surfaces a "sessions with attendance never marked" count so that gap
  is visible rather than hidden in the maths. Also lists the 10
  lowest-fill-rate sessions in the period. `src/lib/session-economics.ts`.
- **Next.js 16 migration: `middleware.ts` → `src/proxy.ts`**: this Next.js
  version deprecates root `middleware.ts` in favor of a `src/proxy.ts`
  convention, and having both files present broke the production build.
  Merged the coach-subdomain rewrite, Supabase session refresh, and
  security headers into the single `src/proxy.ts`. Pure infra fix, no
  behavior change intended.

- **Admin scheduling consolidated into Program Calendar** (2026-09-22,
  Stage 1 of the admin-consolidation plan): `/admin/sessions` and
  `/admin/session-plans` are both gone. `/admin/program-calendar` now
  has a sidebar with **Classes** (`session_templates` — FNL/KIDS/GC
  etc. — finally has real CRUD; there was previously no admin UI for
  this at all, only a read-only dropdown; RLS already permitted it),
  a **Workout templates** list, and **Schedule a session** (relocated
  `createSessions`/`cancelSession`, unchanged logic, now in
  `src/app/admin/program-calendar/schedule-actions.ts`). The per-session
  workout builder moved to
  `/admin/program-calendar/sessions/[sessionId]/workout`. The day-of
  attendance roster (mark attended/no-show/excused, readiness flags)
  got its own page, `/admin/today` — a different job from
  building/scheduling, so it didn't move into the calendar sidebar.
  **Coach-scoped** (2026-09-22 follow-up): a coach only sees the
  sessions they're actually taking today, not every coach's session
  mixed together — this is a day-of "what am I running right now"
  page, not a scheduling overview. Owner still sees everything, same
  full-visibility convention as the rest of `/admin`.
  **Session Plans (the free-text block-paste feature) is retired** —
  `workout_templates` + Program Calendar do that job properly now. Its
  two read-sites were updated: the member homepage no longer shows a
  "what's on today" plan-text block, and the admin session list (now
  gone anyway) no longer previews it. The `session_plans` table itself
  is untouched in the database (historical data, no destructive
  migration) — only app code stopped reading/writing it.
- **`SegmentExerciseEditor` redesigned for readability** (Stage 2 of
  the same plan): segments now render as a single top-to-bottom
  sequential list instead of a wrapping 2-3 column grid — they're a
  sequence (warmup → circuit → finisher), and the grid broke that
  reading order. Exercises collapse to a compact "name + set count"
  header and expand on click (tracked by key, so state survives
  reorders) instead of every exercise's full set-editor being open at
  once. Reorder buttons restyled smaller/secondary so segment content
  stays the visual focus. Shared by both the session workout builder
  and the workout-template editor — one component, both call sites
  fixed at once. Pure presentation-layer change, save flow/data shape
  untouched.
- **"Autofinish with AI"** (Stage 3, same plan): on a `workout_template`
  editor page, a coach can generate the rest of a block's weeks from
  week 1 (the template's current content) plus a plain-language
  progression instruction (e.g. "add a 4th set each week, don't touch
  week 4 — that's a deload"). Reuses Gemini (`src/lib/progression-ai/
  gemini.ts`, a sibling to Coach Ted's pipeline, not a reuse of
  `generateTedAnswer` — that one's system prompt is Ted-specific), with
  JSON-mode output so the result is structured data, not free text to
  parse. **Never a member-specific weight** — this is a group class, so
  the AI is instructed to only vary structural fields (sets, rest,
  exercise choice, and the free-text `target` string itself, e.g. "70%
  1RM x5" → "72.5% 1RM x5"), matching the confirmed decision that
  individual weight suggestions are a separate, out-of-scope feature.
  **Nothing is written to the database until the coach approves** each
  generated week — the generation action returns plain data to the
  browser, the coach reviews/edits it in the same `SegmentExerciseEditor`
  used everywhere else, and only clicking "Approve & assign" per week
  calls the existing, already-RLS-safe `saveWorkoutTemplate` +
  a new `assignTemplateToSessionsInWeek` (a small loop over the
  existing `assignTemplateToSession`, matching a class type + Mon-Sun
  week to already-scheduled sessions — no new bulk-assign primitive).
  **Needs `GEMINI_API_KEY` on Vercel to actually run** — see the
  "Pending manual action" note below; this was discovered mid-build to
  be missing from production entirely, not just local dev.

- **Ted walk-around**: a one-time guided intro shown the first time a
  member lands on the homepage — a short modal, branded as Coach Ted,
  stepping through the four bottom-nav tabs (My bookings/Coach Ted/
  Progress/Profile). New `profiles.has_seen_ted_tour` boolean (`0022`)
  since this genuinely can't be derived from existing data (a member
  with zero bookings/goals could still have already dismissed it) —
  everything else in this schema uses read-time row-existence instead
  of a stored flag, this is the exception because there's no existing
  row to check. `src/components/TedWalkaround.tsx` (client, dismiss on
  last step or Skip) + `src/app/(member)/ted-tour-actions.ts`
  (`markTedTourSeen`, fire-and-forget from the client — if it fails the
  member just sees the tour again next login, harmless). Degrades
  safely if migration `0022` isn't applied yet: `has_seen_ted_tour`
  reads as `undefined` (falsy) so the tour just always shows, same
  "ignore the Supabase gap" pattern as elsewhere in this app.

- **Weight suggestions on live-logging, from the member's own history**:
  the "separate, simpler feature" flagged as out-of-scope for Autofinish
  is now built. Each set on `/sessions/[id]/live` shows "Last time:
  Xkg × Y" (the member's own most recent log of that exercise name,
  same name-matching convention `progress.ts` already uses for personal
  records) and, when the coach's `target` text is written as "% 1RM"
  or "RPE" (confirmed as real usage, not hypothetical), a calculated
  "Suggested ~Zkg" — estimated via the Epley 1RM formula from that last
  log, applying the parsed percentage (or an RPE→%1RM approximation
  formula, `~2.5% per rep away from failure`, not a copied chart).
  **Reference only, by design** — nothing auto-fills; the member always
  types their own number, same as before. `src/lib/exercise-
  progression.ts` (pure functions, no DB access) + a new history lookup
  in `live/page.tsx` (matches by exercise name across all the member's
  past sessions, excluding the current session's own just-logged sets
  so nothing references itself).

- **Weekly booking limit actually enforced**: `membership_plans.
  sessions_per_week` has existed since `0001` but was never checked
  anywhere — a member on a "2x per week" plan could book as many
  sessions as they liked, only credit-pack plans had any real cap.
  Migration `0023` adds the check to `book_session()` (full function
  body copied forward from `0014`, per this project's "never edit a
  past migration in place" rule): if the active plan sets
  `sessions_per_week`, counts the member's already-`booked` sessions in
  the same Mon-Sun week as the one being booked, and rejects once
  that's used up. The plan name and credit balance were already shown
  to members on the Bookings page and `/account/purchases` — added a
  matching "X/Y this week" next to them on the Bookings page, computed
  with the exact same Mon-Sun boundary as the server-side check so
  what a member sees always matches what actually blocks them.

- **Copy a session's workout to another session**: on the Program
  Calendar, an expanded session card with content gets a "Copy to…"
  button — pick a target date (defaults to +7 days, i.e. "next
  Tuesday") and which session on that day (multiple classes on the
  same day are handled — you pick which one), and it pastes a real,
  independent copy (`copySessionWorkout`, delegates to the existing
  `saveSessionWorkout`) that can be tweaked afterward without touching
  the original. **Known limitation**: the target-day session list only
  shows sessions already loaded into the calendar's current date-range
  view — if you're viewing "1 week" and copy to something 7+ days out,
  it may wrongly say "no sessions that day" even though one exists;
  switch to a wider week range (4/6 weeks) first if that happens.
- **"Preview as member"** on the workout builder (session and template,
  same shared editor): toggles a phone-framed, read-only panel showing
  how the current in-progress content would look to a member — reads
  straight from the in-editor draft state, not a save-then-fetch round
  trip, so it updates live as you build, including unsaved changes.
  `src/components/MemberWorkoutPreview.tsx` — deliberately not a reuse
  of the real `LiveLogging` component (that one has real inputs wired
  to real logging actions, wrong for previewing possibly-unsaved
  content); mirrors its visual structure only.
- **Fixed**: "+ Add segment" appeared to do nothing when the segment
  list was already long — it was adding to the end with no scroll, so
  a new segment below the fold looked like a no-op. Now scrolls the
  new segment into view the moment it renders.

## Known gaps / not started

- **No local/CI Supabase.** This project has no `supabase start` (Docker)
  workflow verified working in this environment — migrations were applied
  by hand via the hosted project's SQL Editor because the `supabase` CLI's
  browser-login token wasn't reaching either the sandboxed or interactive
  shell here. Worth revisiting so `supabase db push` actually works.
- **Owner/business dashboards, mostly done.** Income (`/owner/income`,
  read-only, live from Stripe/GoCardless), 6-week conversion tracking
  (`/owner/conversions`), and session economics (`/owner/session-economics`
  — fill rate and no-show rate per coach, computed read-time from
  sessions/bookings for whichever have already happened; also surfaces a
  "sessions with attendance never marked" count and a lowest-fill-rate
  list) are all shipped — see Done above. Still not started: at-risk
  member alerts as a dashboard view (the quiet-member *email* to the
  owner exists via the Brevo cron, but there's nowhere in-app to see who
  triggered it).
- **Merch** — deliberately trivial: just a link-out to the existing
  Squarespace shop, not a native shop. Owner confirmed volume doesn't
  justify more.

## Pending manual action

- ~~`GEMINI_API_KEY` missing on Vercel production~~ — added 2026-09-22;
  Ted's answers moved to Claude on 2026-09-25, Gemini is now only used
  for embeddings and workout Autofinish.

- **Migration `0021_email_reminders.sql`** (email reminder log table) is
  written and committed but its hosted-DB status is unconfirmed as of
  this session — same manual SQL-Editor-paste workflow as every
  migration so far. Check it's actually been run before relying on the
  reminders cron; per the note below, this exact thing has silently
  slipped before.
- **`GOCARDLESS_ENVIRONMENT` removed (2026-10-02).** Income now picks
  live/sandbox from the token's own `live_`/`sandbox_` prefix, so a
  missing or mismatched setting can't silently send a live token to the
  sandbox. The Vercel var is unused and can be deleted.

## Infra notes worth remembering

- Supabase Performance Advisor (2026-10-03): fixed in **0046** (run) —
  one policy per table/action ("<table>: read" etc., old ones ORed),
  `to authenticated`, `(select auth.uid())`. Same access; generated, and
  the generator's view matched the Advisor's list exactly. Signed-out
  probe afterwards: 0 rows from all 38 tables. See CLAUDE.md for how to
  change a policy now.
  Remaining Advisor items are INFO only (25 unindexed foreign keys, 3
  unused indexes) — left alone on purpose at this data size; revisit
  with hundreds of members / a year of bookings.

- Free-tier Supabase project auto-pauses after ~1 week of no API
  traffic (data isn't lost, just needs restoring from the dashboard).
- Migrations `0011` and `0013`/`0014` had never been applied to the live
  database despite being on disk and referenced as done elsewhere in this
  file — discovered only because live testing hit the resulting errors
  (silently-empty query results, not crashes, so easy to miss). Worth a
  periodic sanity check that every file in `supabase/migrations/` has
  actually been run against the hosted project, not just committed.
