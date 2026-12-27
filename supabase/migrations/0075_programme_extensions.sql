-- ============================================================================
-- 0075_programme_extensions.sql
-- Guy (via Carl, 2026-12-27): give one member more time on a fixed-length
-- programme (21-day starter, 6-week), by however many days he chooses.
--
-- The extra days sit on the member's own membership, not the plan, so
-- nobody else's programme changes. Last day = start (UK date)
-- + programme_length_days + extension_days - 1. src/lib/programme.ts has
-- the same rule for the app; change both together.
--
-- Function bodies copied forward from book_session 0074,
-- accept_booking_invite 0073 and join_waitlist 0055. The only change in
-- each: "mp.programme_length_days" is now
-- "mp.programme_length_days + mm.extension_days" (still null, so no end
-- date, for plans without a length). Weekly limits are unchanged and keep
-- applying during the extra time.
--
-- RLS: no new table, no policy changes. extension_days is on
-- member_memberships: "member_memberships: change" (0046) lets only the
-- owner update it; members can read their own row but not change it. The
-- three functions stay security definer and act only as auth.uid().
--
-- Run AFTER 0074, and BEFORE the app code that uses it is deployed.
-- ============================================================================

do $$
begin
  if to_regprocedure('public.plan_classes_used(uuid, date, date)') is null
     or position('two weeks ahead' in pg_get_functiondef('public.book_session(uuid)'::regprocedure)) = 0 then
    raise exception 'Run 0073_monthly_allowance.sql and 0074_live_feedback.sql first, then this file.';
  end if;
end;
$$;

alter table member_memberships
  add column if not exists extension_days integer not null default 0
    check (extension_days between 0 and 365);

comment on column member_memberships.extension_days is
  'Extra days the owner has given this member on a fixed-length programme, on top of the plan''s programme_length_days (0075). 0 = not extended. Ignored on plans with no length.';

-- ----------------------------------------------------------------------------
-- book_session (from 0074; programme length includes the extension)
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
         mp.programme_length_days + mm.extension_days, mp.allowed_template_codes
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

-- ----------------------------------------------------------------------------
-- accept_booking_invite (from 0073; programme length includes the extension)
-- ----------------------------------------------------------------------------
create or replace function accept_booking_invite(p_booking_id uuid)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := auth.uid();
  v_booking bookings%rowtype;
  v_credit_pack_size integer;
  v_credit_balance integer;
  v_ledger_id uuid;
  v_allowed_template_codes text[];
  v_template_code text;
  v_session_date date;
  v_sessions_per_week integer;
  v_sessions_per_month integer;
  v_started_at timestamptz;
  v_programme_length_days integer;
  v_programme_last_day date;
  v_week_start date;
  v_month_start date;
  v_used integer;
begin
  select * into v_booking from bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Invite not found';
  end if;

  if v_booking.member_id <> v_member_id then
    raise exception 'Not your invite';
  end if;

  if v_booking.status <> 'invited' or v_booking.invite_expires_at < now() then
    raise exception 'This invite is no longer available';
  end if;

  select mp.credit_pack_size, mp.allowed_template_codes, mp.sessions_per_week,
         mp.sessions_per_month, mm.started_at, mp.programme_length_days + mm.extension_days
  into v_credit_pack_size, v_allowed_template_codes, v_sessions_per_week,
       v_sessions_per_month, v_started_at, v_programme_length_days
  from member_memberships mm
  join membership_plans mp on mp.id = mm.plan_id
  where mm.member_id = v_member_id and mm.status = 'active'
  order by mm.started_at desc
  limit 1
  for update of mm;

  if not found then
    raise exception 'No active membership — see the owner to get set up.';
  end if;

  select s.session_date, st.code into v_session_date, v_template_code
  from sessions s join session_templates st on st.id = s.template_id
  where s.id = v_booking.session_id;

  -- Same plan checks as book_session, in the same order.

  -- Class restriction (Hyrox only).
  if v_allowed_template_codes is not null then
    if v_template_code is null or not (v_template_code = any (v_allowed_template_codes)) then
      raise exception 'Your plan only covers % classes.',
        (select string_agg(name, ', ' order by name) from session_templates where code = any (v_allowed_template_codes));
    end if;
  end if;

  -- Programme end date (from 0030).
  if v_programme_length_days is not null then
    v_programme_last_day := (v_started_at at time zone 'Europe/London')::date + v_programme_length_days - 1;
    if v_session_date > v_programme_last_day then
      raise exception 'Your programme finishes on % — see the owner to carry on training with us.',
        to_char(v_programme_last_day, 'FMDay FMDD FMMonth');
    end if;
  end if;

  -- Allowance (0073: shared counting rule, plus monthly plans). This
  -- invite is still 'invited', so it isn't in the count.
  if v_sessions_per_week is not null then
    v_week_start := v_session_date - (extract(isodow from v_session_date)::int - 1);
    v_used := plan_classes_used(v_member_id, v_week_start, v_week_start + 6);

    if v_used >= v_sessions_per_week then
      raise exception 'Your plan allows % session(s) a week, and you''ve already used % that week (late cancellations count).',
        v_sessions_per_week, v_used;
    end if;
  end if;

  if v_sessions_per_month is not null then
    v_month_start := date_trunc('month', v_session_date)::date;
    v_used := plan_classes_used(v_member_id, v_month_start, (v_month_start + interval '1 month')::date - 1);

    if v_used >= v_sessions_per_month then
      raise exception 'Your plan allows % session(s) a month, and you''ve already used % in %. It resets on the 1st (late cancellations count).',
        v_sessions_per_month, v_used, trim(to_char(v_month_start, 'Month'));
    end if;
  end if;

  if v_credit_pack_size is not null then
    select coalesce(sum(delta), 0) into v_credit_balance
    from credit_ledger where member_id = v_member_id;

    if v_credit_balance < 1 then
      raise exception 'No credits remaining on your pack.';
    end if;
  end if;

  update bookings
  set status = 'booked', invite_expires_at = null, booked_at = now()
  where id = p_booking_id
  returning * into v_booking;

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

-- ----------------------------------------------------------------------------
-- join_waitlist (from 0055; programme length includes the extension)
-- ----------------------------------------------------------------------------
create or replace function join_waitlist(p_session_id uuid, p_buddy_member_id uuid default null)
returns waitlist_entries
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := auth.uid();
  v_session sessions%rowtype;
  v_taken integer;
  v_reserved integer;
  v_position integer;
  v_entry waitlist_entries%rowtype;
  v_credit_pack_size integer;
  v_started_at timestamptz;
  v_programme_length_days integer;
  v_programme_last_day date;
  v_allowed_template_codes text[];
  v_template_code text;
begin
  if v_member_id is null then
    raise exception 'Not authenticated';
  end if;

  if p_buddy_member_id = v_member_id then
    raise exception 'You can''t buddy yourself';
  end if;

  select * into v_session from sessions where id = p_session_id for update;
  if not found then
    raise exception 'Session not found';
  end if;

  if v_session.status <> 'scheduled' then
    raise exception 'This session is not open for booking';
  end if;

  if exists (
    select 1 from bookings
    where session_id = p_session_id and member_id = v_member_id and status = 'booked'
  ) then
    raise exception 'You already have a booking for this session';
  end if;

  -- New in 0055: only someone who could actually book this class can wait
  -- for it — otherwise they'd be offered a place they can't take and hold
  -- it for 2 hours while paying members wait. Same rules and messages as
  -- book_session (0050). Credits are checked too (a pack with none left);
  -- the weekly limit isn't, since they may cancel another class first.
  select mp.credit_pack_size, mm.started_at, mp.programme_length_days + mm.extension_days, mp.allowed_template_codes
  into v_credit_pack_size, v_started_at, v_programme_length_days, v_allowed_template_codes
  from member_memberships mm
  join membership_plans mp on mp.id = mm.plan_id
  where mm.member_id = v_member_id and mm.status = 'active'
  order by mm.started_at desc
  limit 1;

  if not found then
    raise exception 'No active membership — see the owner to get set up.';
  end if;

  if v_allowed_template_codes is not null then
    select code into v_template_code from session_templates where id = v_session.template_id;
    if v_template_code is null or not (v_template_code = any (v_allowed_template_codes)) then
      raise exception 'Your plan only covers % classes.',
        (select string_agg(name, ', ' order by name) from session_templates where code = any (v_allowed_template_codes));
    end if;
  end if;

  if v_programme_length_days is not null then
    v_programme_last_day := (v_started_at at time zone 'Europe/London')::date + v_programme_length_days - 1;
    if v_session.session_date > v_programme_last_day then
      raise exception 'Your programme finishes on % — see the owner to carry on training with us.',
        to_char(v_programme_last_day, 'FMDay FMDD FMMonth');
    end if;
  end if;

  if v_credit_pack_size is not null
     and (select coalesce(sum(delta), 0) from credit_ledger where member_id = v_member_id) < 1 then
    raise exception 'No credits remaining on your pack.';
  end if;

  if p_buddy_member_id is not null and not exists (
    select 1 from profiles where id = p_buddy_member_id and role = 'member'
  ) then
    raise exception 'Buddy not found';
  end if;

  select count(*) into v_taken from bookings
    where session_id = p_session_id and status = 'booked';
  -- New in 0050: guests (refer a friend) hold a place too.
  select count(*) + guest_spots_held(p_session_id) into v_reserved from waitlist_entries
    where session_id = p_session_id and status = 'offered';

  if v_taken + v_reserved < v_session.capacity then
    raise exception 'This session has space — book it directly instead of joining the waitlist.';
  end if;

  select coalesce(max(position), 0) + 1 into v_position
    from waitlist_entries where session_id = p_session_id;

  insert into waitlist_entries (session_id, member_id, buddy_member_id, position, status)
  values (p_session_id, v_member_id, p_buddy_member_id, v_position, 'waiting')
  on conflict (session_id, member_id)
  do update set
    buddy_member_id = excluded.buddy_member_id,
    position = excluded.position,
    status = 'waiting',
    offered_at = null,
    offer_expires_at = null
  returning * into v_entry;

  return v_entry;
end;
$$;

revoke execute on function book_session(uuid) from public, anon;
grant execute on function book_session(uuid) to authenticated;
revoke execute on function accept_booking_invite(uuid) from public, anon;
grant execute on function accept_booking_invite(uuid) to authenticated;
revoke execute on function join_waitlist(uuid, uuid) from public, anon;
grant execute on function join_waitlist(uuid, uuid) to authenticated;
