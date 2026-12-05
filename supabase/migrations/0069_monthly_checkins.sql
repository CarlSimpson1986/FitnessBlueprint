-- ============================================================================
-- 0069_monthly_checkins.sql
-- Monthly check-in for members not on a fixed-length programme (Guy,
-- spec 2026-12: "weekly for the 6wk and 21 day programs and then monthly
-- for the regular members"). Quick option: one tap on a mood (sad /
-- neutral / happy). Longer option: the same mood plus five short written
-- answers. Open the 1st-7th of each UK month; prompted on Home and by an
-- email on the 1st (src/app/api/cron/reminders/route.ts).
--
-- Access mirrors weekly_checkins (0028, policies as merged in 0046):
-- members write only their own row and only with health consent (0043);
-- staff read only with the Check-ins switch on (0042) and the member's
-- consent. Members can't edit or delete one once sent, same as the app
-- treats weekly check-ins. Signed-out visitors get nothing (every policy
-- is "to authenticated").
-- ============================================================================

create table monthly_checkins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references profiles (id) on delete cascade,
  month_of date not null check (extract(day from month_of) = 1), -- 1st of the month it's for
  mood smallint not null check (mood between 1 and 3),            -- 1 sad, 2 neutral, 3 happy
  training text check (char_length(training) <= 1000),
  went_well text check (char_length(went_well) <= 1000),
  been_hard text check (char_length(been_hard) <= 1000),
  niggles text check (char_length(niggles) <= 1000),
  from_coach text check (char_length(from_coach) <= 1000),
  created_at timestamptz not null default now(),
  unique (member_id, month_of)
);

comment on table monthly_checkins is
  'Monthly check-in for members not on a 6-week / 21-day programme: mood 1-3 (sad/neutral/happy), optionally five short answers. One per member per month (month_of = the 1st).';

create index idx_monthly_checkins_month on monthly_checkins (month_of desc);

alter table monthly_checkins enable row level security;

create policy "monthly_checkins: read"
  on monthly_checkins for select
  to authenticated
  using (
    ((select auth.uid()) = member_id)
    or (staff_can_view('checkins') and has_health_consent(member_id))
  );

create policy "monthly_checkins: create"
  on monthly_checkins for insert
  to authenticated
  with check (
    (select auth.uid()) = member_id and has_health_consent(member_id)
  );

-- The reminder email on the 1st, logged once per member per month (0021).
alter type email_type add value if not exists 'monthly_checkin_reminder';
