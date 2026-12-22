-- ============================================================================
-- 0074_live_feedback.sql
-- Live member/coach feedback (spec doc, "NEW LIVE FEEDBACK", 2026-12-22):
--
-- 1. "No active booking for this session" when finishing a workout.
--    mark_self_attended (0018) only accepted a 'booked' row, so once the
--    coach had marked the member attended, Finish always failed. Already
--    attended is now a success that changes nothing. A coach's no-show or
--    excused still stands: the member can't overwrite it.
-- 2. Leave an event: members can delete their own event_interests row.
-- 3. Fixing past scores: members can delete their own exercise_logs row, so
--    clearing a set removes it (exercise_logs_has_a_value forbids an empty
--    one). Same as segment_scores since 0066.
-- 4. Bookings open 14 days ahead again (7 since 0059). BOOKING_WINDOW_DAYS
--    in src/lib/booking-window.ts must match.
--
-- RLS: two new policies, both own-row only (auth.uid() = member_id); there
-- was no delete policy on either table. No new tables. book_session and
-- mark_self_attended stay security definer and act only as auth.uid().
-- book_session is copied from 0073; the only change is the booking window.
--
-- Run AFTER 0073 — it stops with a clear message if 0073 hasn't been run.
-- ============================================================================

do $$
begin
  if to_regprocedure('public.plan_classes_used(uuid, date, date)') is null then
    raise exception 'Run 0073_monthly_allowance.sql first, then this file.';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. mark_self_attended (from 0018)
-- ----------------------------------------------------------------------------
create or replace function mark_self_attended(p_session_id uuid)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := auth.uid();
  v_session sessions%rowtype;
  v_session_start timestamptz;
  v_booking bookings%rowtype;
begin
  if v_member_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_session from sessions where id = p_session_id;
  if not found then
    raise exception 'Session not found';
  end if;

  select * into v_booking from bookings
  where session_id = p_session_id and member_id = v_member_id
  for update;

  -- New in 0074: the coach got there first. Nothing to change.
  if v_booking.status = 'attended' then
    return v_booking;
  end if;

  v_session_start := (v_session.session_date + v_session.start_time) at time zone 'Europe/London';
  if now() < v_session_start then
    raise exception 'Session has not started yet';
  end if;

  if v_booking.id is null or v_booking.status <> 'booked' then
    raise exception 'No active booking for this session';
  end if;

  update bookings
  set status = 'attended'
  where id = v_booking.id
  returning * into v_booking;

  return v_booking;
end;
$$;

revoke execute on function mark_self_attended(uuid) from public, anon;
grant execute on function mark_self_attended(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- 2. Leave an event
-- ----------------------------------------------------------------------------
create policy "event_interests: delete"
  on event_interests for delete
  to authenticated
  using (
    (select auth.uid()) = member_id
  );

-- ----------------------------------------------------------------------------
-- 3. Clear a logged set
-- ----------------------------------------------------------------------------
create policy "exercise_logs: delete"
  on exercise_logs for delete
  to authenticated
  using (
    (select auth.uid()) = member_id
  );

-- ----------------------------------------------------------------------------
-- 4. book_session (from 0073; booking window 7 -> 14 days)
-- ----------------------------------------------------------------------------
create or replace function book_session(p_session_id uuid)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := auth.uid();
  v_session sessions%rowtype;
  v_taken integer;
  v_reserved integer;
  v_booking bookings%rowtype;
  v_existing_id uuid;
  v_credit_pack_size integer;
  v_credit_balance integer;
  v_ledger_id uuid;
  v_sessions_per_week integer;
  v_sessions_per_month integer;
  v_week_start date;
  v_month_start date;
  v_used integer;
  v_started_at timestamptz;
  v_programme_length_days integer;
  v_programme_last_day date;
  v_allowed_template_codes text[];
  v_template_code text;
begin
  if v_member_id is null then
    raise exception 'Not authenticated';
  end if;

  select * into v_session from sessions where id = p_session_id for update;
  if not found then
    raise exception 'Session not found';
  end if;

  if v_session.status <> 'scheduled' then
    raise exception 'This session is not open for booking';
  end if;

  -- From 0025: a class that has already started can't be booked.
  -- start_time is UK local time, so compare against UK local "now".
  if (v_session.session_date + v_session.start_time) <= (now() at time zone 'Europe/London') then
    raise exception 'This session has already started';
  end if;

  if exists (
    select 1 from bookings
    where session_id = p_session_id and member_id = v_member_id and status = 'booked'
  ) then
    raise exception 'You already have a booking for this session';
  end if;

  select mp.credit_pack_size, mp.sessions_per_week, mp.sessions_per_month, mm.started_at,
         mp.programme_length_days, mp.allowed_template_codes
  into v_credit_pack_size, v_sessions_per_week, v_sessions_per_month, v_started_at,
       v_programme_length_days, v_allowed_template_codes
  from member_memberships mm
  join membership_plans mp on mp.id = mm.plan_id
  where mm.member_id = v_member_id and mm.status = 'active'
  order by mm.started_at desc
  limit 1
  for update of mm;

  if not found then
    raise exception 'No active membership — see the owner to get set up.';
  end if;

  -- From 0040: a plan limited to certain classes (Hyrox only) can only
  -- book those.
  if v_allowed_template_codes is not null then
    select code into v_template_code from session_templates where id = v_session.template_id;
    if v_template_code is null or not (v_template_code = any (v_allowed_template_codes)) then
      raise exception 'Your plan only covers % classes.',
        (select string_agg(name, ', ' order by name) from session_templates where code = any (v_allowed_template_codes));
    end if;
  end if;

  -- Members can book at most 14 days ahead, in UK dates (0074)
  -- (BOOKING_WINDOW_DAYS in src/lib/booking-window.ts — change both together).
  if v_session.session_date > (now() at time zone 'Europe/London')::date + 14 then
    raise exception 'You can book up to two weeks ahead — this one opens on %.',
      to_char(v_session.session_date - 14, 'FMDay FMDD FMMonth');
  end if;

  -- From 0030: a fixed-length programme only covers sessions up to its
  -- last day, counted in UK dates from the day it started.
  if v_programme_length_days is not null then
    v_programme_last_day := (v_started_at at time zone 'Europe/London')::date + v_programme_length_days - 1;
    if v_session.session_date > v_programme_last_day then
      raise exception 'Your programme finishes on % — see the owner to carry on training with us.',
        to_char(v_programme_last_day, 'FMDay FMDD FMMonth');
    end if;
  end if;

  if v_credit_pack_size is not null then
    select coalesce(sum(delta), 0) into v_credit_balance
    from credit_ledger where member_id = v_member_id;

    if v_credit_balance < 1 then
      raise exception 'No credits remaining on your pack.';
    end if;
  end if;

  -- Allowance, for the period the SESSION is in (not today's): the Mon-Sun
  -- week (0023) or, new in 0073, the calendar month.
  if v_sessions_per_week is not null then
    v_week_start := v_session.session_date - (extract(isodow from v_session.session_date)::int - 1);
    v_used := plan_classes_used(v_member_id, v_week_start, v_week_start + 6);

    if v_used >= v_sessions_per_week then
      raise exception 'Your plan allows % session(s) a week, and you''ve already used % that week (late cancellations count).',
        v_sessions_per_week, v_used;
    end if;
  end if;

  if v_sessions_per_month is not null then
    v_month_start := date_trunc('month', v_session.session_date)::date;
    v_used := plan_classes_used(v_member_id, v_month_start, (v_month_start + interval '1 month')::date - 1);

    if v_used >= v_sessions_per_month then
      raise exception 'Your plan allows % session(s) a month, and you''ve already used % in %. It resets on the 1st (late cancellations count).',
        v_sessions_per_month, v_used, trim(to_char(v_month_start, 'Month'));
    end if;
  end if;

  -- Excludes the caller's own row so converting your own pending invite
  -- into a real booking below doesn't double-count it against capacity.
  select count(*) into v_taken from bookings
  where session_id = p_session_id
    and member_id <> v_member_id
    and (status = 'booked' or (status = 'invited' and invite_expires_at > now()));

  -- From 0050: guests (refer a friend) hold a place too.
  select count(*) + guest_spots_held(p_session_id) into v_reserved from waitlist_entries
  where session_id = p_session_id and status = 'offered';

  if v_taken + v_reserved >= v_session.capacity then
    raise exception 'Session is full';
  end if;

  select id into v_existing_id from bookings
  where session_id = p_session_id and member_id = v_member_id;

  if v_existing_id is not null then
    update bookings
    set status = 'booked', booked_at = now(), cancelled_at = null, credit_ledger_id = null,
        invited_by = null, invite_expires_at = null
    where id = v_existing_id
    returning * into v_booking;
  else
    insert into bookings (session_id, member_id, status)
    values (p_session_id, v_member_id, 'booked')
    returning * into v_booking;
  end if;

  if v_credit_pack_size is not null then
    insert into credit_ledger (member_id, delta, reason, related_booking_id, created_by)
    values (v_member_id, -1, 'booking', v_booking.id, v_member_id)
    returning id into v_ledger_id;

    update bookings set credit_ledger_id = v_ledger_id where id = v_booking.id;
    v_booking.credit_ledger_id := v_ledger_id;
  end if;

  return v_booking;
end;
$$;

revoke execute on function book_session(uuid) from public, anon;
grant execute on function book_session(uuid) to authenticated;
