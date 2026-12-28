-- ============================================================================
-- Waitlist email test, part 1 of 2. Not a migration — paste the WHOLE file
-- into a new query in the Supabase SQL editor and press Run.
--
-- Makes a one-place test class (Test Coach, tomorrow 21:37) with the place
-- free and Carl's member login on its waitlist, then runs the same step a
-- cancellation does. The app's own rules book Carl in (0078) and send the
-- real "You're in" email. All or nothing: any problem is explained in the error
-- and nothing is saved. No real class or other member is touched.
--
-- Afterwards: cancel it in the app, then run waitlist-email-cleanup.sql.
-- ============================================================================
do $do$
declare
  v_me uuid;
  v_coach uuid;
  v_session uuid;
begin
  select id into v_me from profiles where email = 'carlossimpson83@gmail.com' and role = 'member';
  if v_me is null then
    raise exception 'TEST SETUP: no member login found for Carl''s gmail address.';
  end if;
  select id into v_coach from profiles where email = 'test-coach@fitnessblueprints.invalid';
  if v_coach is null then
    raise exception 'TEST SETUP: Test Coach not found.';
  end if;
  if not exists (select 1 from vault.decrypted_secrets where name = 'cron_secret') then
    raise exception 'TEST SETUP: cron_secret is missing from the vault, so no waitlist email can be sent.';
  end if;
  if exists (select 1 from sessions where coach_id = v_coach and start_time = '21:37' and status = 'scheduled'
             and session_date > (now() at time zone 'Europe/London')::date) then
    raise exception 'TEST SETUP: a test class is already there. Run waitlist-email-cleanup.sql first.';
  end if;

  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
  select id, v_coach, (now() at time zone 'Europe/London')::date + 1, '21:37', 60, 1
  from session_templates where code = 'gcp'
  returning id into v_session;
  if v_session is null then
    raise exception 'TEST SETUP: no class type with code gcp.';
  end if;

  insert into waitlist_entries (session_id, member_id, position, status) values (v_session, v_me, 1, 'waiting');

  -- What cancel_booking and the 5-minute timer both call.
  perform promote_waitlist(v_session);

  if not exists (select 1 from bookings where session_id = v_session and member_id = v_me
                 and status = 'booked' and from_waitlist) then
    -- Skipped: book directly so the real reason (plan, credits...) shows as the error.
    perform book_session_for(v_me, v_session, true);
    raise exception 'TEST: the waitlist did not book Carl in, but booking directly works. Tell Claude.';
  end if;
end;
$do$;

select p.full_name as booked_in, s.session_date, s.start_time, b.status, b.from_waitlist
from bookings b
join sessions s on s.id = b.session_id
join profiles p on p.id = b.member_id
join profiles c on c.id = s.coach_id
where c.email = 'test-coach@fitnessblueprints.invalid' and s.start_time = '21:37'
  and s.status = 'scheduled' and b.status = 'booked';
