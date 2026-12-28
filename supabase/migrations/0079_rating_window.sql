-- ============================================================================
-- 0079_rating_window.sql
-- Rate-the-class (Carl, 2026-12-28): members can skip it, it closes by
-- itself 2 hours after the class ends, and anyone who hasn't rated or
-- skipped gets one reminder email 30 minutes after the end.
--
--   - session_feedback_skips: "no thanks" for one class.
--   - can_rate_session(): attended, and not past the 2 hours. Now enforced
--     on insert (before, any session could be rated, attended or not).
--     15 minutes' grace so someone mid-form at the deadline isn't refused.
--     RATING_WINDOW_MS in src/lib/session-feedback.ts is the same 2 hours:
--     change both together.
--   - my_sessions_to_rate(): the caller's own classes still open to rate.
--     Returns ids only, so ratings themselves stay owner-read only.
--   - request_rating_reminders(): pg_cron, every 10 minutes. Calls the app
--     (same route as 0051/0078) only when someone is due. email_log makes it
--     one email per member per class; a failed send is retried next time.
--
-- RLS: session_feedback_skips is insert-own-row only; nobody reads it through
-- the API. "session_feedback: create" keeps "own row" and adds
-- can_rate_session. "session_feedback: read" (owner only) is unchanged.
--
-- Run AFTER 0078. Fine to run before or after the app is deployed. Safe to
-- run twice.
-- ============================================================================

alter type email_type add value if not exists 'rating_reminder';

-- ----------------------------------------------------------------------------
-- When a class ended, as an instant (session times are UK wall-clock)
-- ----------------------------------------------------------------------------
create or replace function session_ends_at(p_date date, p_start time, p_minutes integer)
returns timestamptz
language sql
stable
set search_path = public
as $$
  select ((p_date + p_start) at time zone 'Europe/London') + make_interval(mins => p_minutes);
$$;

revoke execute on function session_ends_at(date, time, integer) from public, anon, authenticated;

create or replace function can_rate_session(p_session_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1
    from bookings b
    join sessions s on s.id = b.session_id
    where b.session_id = p_session_id
      and b.member_id = auth.uid()
      and b.status = 'attended'
      and now() <= session_ends_at(s.session_date, s.start_time, s.duration_minutes) + interval '2 hours 15 minutes'
  );
$$;

comment on function can_rate_session(uuid) is
  'True if the caller attended this class and it ended less than 2 hours ago (plus 15 minutes'' grace). Used by the insert policies on session_feedback and session_feedback_skips (0079).';

revoke execute on function can_rate_session(uuid) from public, anon;
grant execute on function can_rate_session(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- Skips
-- ----------------------------------------------------------------------------
create table if not exists session_feedback_skips (
  session_id uuid not null references sessions (id) on delete cascade,
  member_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, member_id)
);

create index if not exists idx_session_feedback_skips_member on session_feedback_skips (member_id);

comment on table session_feedback_skips is
  'A member pressed Skip on rating this class (0079): not asked again and no reminder email.';

alter table session_feedback_skips enable row level security;

drop policy if exists "session_feedback_skips: create" on session_feedback_skips;
create policy "session_feedback_skips: create"
  on session_feedback_skips for insert
  to authenticated
  with check (
    (select auth.uid()) = member_id
    and can_rate_session(session_id)
  );

-- Replaces the same-named policy from 0046 (own row only).
drop policy if exists "session_feedback: create" on session_feedback;
create policy "session_feedback: create"
  on session_feedback for insert
  to authenticated
  with check (
    (select auth.uid()) = member_id
    and can_rate_session(session_id)
  );

-- ----------------------------------------------------------------------------
-- The caller's classes still waiting for a rating
-- ----------------------------------------------------------------------------
create or replace function my_sessions_to_rate()
returns table (session_id uuid)
language sql
security definer
stable
set search_path = public
as $$
  select s.id
  from bookings b
  join sessions s on s.id = b.session_id
  where b.member_id = auth.uid()
    and b.status = 'attended'
    and s.session_date >= (now() at time zone 'Europe/London')::date - 1
    and now() < session_ends_at(s.session_date, s.start_time, s.duration_minutes) + interval '2 hours'
    and not exists (select 1 from session_feedback f where f.session_id = s.id and f.member_id = b.member_id)
    and not exists (select 1 from session_feedback_skips k where k.session_id = s.id and k.member_id = b.member_id);
$$;

revoke execute on function my_sessions_to_rate() from public, anon;
grant execute on function my_sessions_to_rate() to authenticated;

-- ----------------------------------------------------------------------------
-- Reminder email: who's due. From 30 minutes after the end (gives the coach
-- time to mark attendance) until 15 minutes before it closes.
-- ----------------------------------------------------------------------------
create or replace function rating_reminders_due()
returns table (member_id uuid, session_id uuid)
language sql
security definer
stable
set search_path = public
as $$
  select b.member_id, s.id
  from sessions s
  join bookings b on b.session_id = s.id and b.status = 'attended'
  join profiles p on p.id = b.member_id
  where s.session_date >= (now() at time zone 'Europe/London')::date - 1
    and s.session_date <= (now() at time zone 'Europe/London')::date
    and s.status <> 'cancelled'
    and now() between session_ends_at(s.session_date, s.start_time, s.duration_minutes) + interval '30 minutes'
                  and session_ends_at(s.session_date, s.start_time, s.duration_minutes) + interval '1 hour 45 minutes'
    and p.email is not null
    and p.email not like '%.invalid'
    and not exists (select 1 from session_feedback f where f.session_id = s.id and f.member_id = b.member_id)
    and not exists (select 1 from session_feedback_skips k where k.session_id = s.id and k.member_id = b.member_id)
    -- ::text: a value added to an enum can't be used in the same transaction.
    and not exists (
      select 1 from email_log l
      where l.recipient_id = b.member_id
        and l.email_type::text = 'rating_reminder'
        and l.reference_key = s.id::text
    );
$$;

revoke execute on function rating_reminders_due() from public, anon, authenticated;
grant execute on function rating_reminders_due() to service_role;

create or replace function request_rating_reminders()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  if not exists (select 1 from rating_reminders_due()) then
    return;
  end if;

  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if v_secret is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://fitnessblueprints.vercel.app/api/webhooks/rating-reminders',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret)
  );
end;
$$;

revoke execute on function request_rating_reminders() from public, anon, authenticated;

-- Same name = replaced, not duplicated, if this file is run again.
select cron.schedule('rating-reminders', '*/10 * * * *', 'select public.request_rating_reminders()');
