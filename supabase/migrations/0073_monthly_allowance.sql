-- ============================================================================
-- 0073_monthly_allowance.sql
-- Guy (via Carl, 2026-12-17): "2 a week" and "1 a week" get a MONTHLY
-- allowance instead of a weekly one, and "6 per month" gets a real
-- monthly cap (0072 had it as 2 a week as a stand-in). Decided:
--
--   2 a week     8 classes a calendar month   (no weekly cap)
--   1 a week     4 classes a calendar month   (no weekly cap)
--   6 per month  6 classes a calendar month   (no weekly cap)
--
-- The allowance resets on the 1st (UK dates). A class counts towards the
-- month it's ON, not the month it was booked in. No rollover: unused
-- classes don't carry over. Every other plan is unchanged (Hyrox only,
-- the 21-day starter and the 6-week programmes keep sessions_per_week).
--
-- What counts is the same as the weekly rule since 0059: booked,
-- attended and no-show classes, plus ones cancelled inside 3 hours of the
-- start. Excused bookings (0056) and cancels more than 3 hours ahead give
-- the class back. That rule now lives in one helper, plan_classes_used(),
-- used by both book_session() and accept_booking_invite(). This also fixes
-- accept_booking_invite(), which (from 0040) only counted 'booked' rows,
-- so a member could get past their limit by accepting a buddy invite
-- after attending or late-cancelling.
--
-- Function bodies copied forward from book_session 0059 and
-- accept_booking_invite 0040; the only change in each is the allowance
-- block. Waitlist offers book through book_session(), so they're covered.
--
-- RLS: no new table, no policy changes. The new column sits on
-- membership_plans, already covered by "membership_plans: change"
-- (owner-only) and the existing read policy. Both booking functions are
-- security definer and act only as auth.uid(). The helper is not callable
-- by clients (revoked below); it's only used inside those two functions.
--
-- Sessions page (src/app/(member)/sessions/page.tsx) mirrors this:
-- "3/8 this month" and "Month full". Change both together.
-- Run AFTER 0072.
-- ============================================================================

alter table membership_plans
  add column if not exists sessions_per_month integer
    check (sessions_per_month is null or sessions_per_month > 0);

comment on column membership_plans.sessions_per_month is
  'Classes allowed per calendar month (UK dates), enforced by book_session/accept_booking_invite (0073). Null = no monthly cap. Use this or sessions_per_week, not both.';

alter table membership_plans
  drop constraint if exists membership_plans_one_allowance;
alter table membership_plans
  add constraint membership_plans_one_allowance
    check (sessions_per_week is null or sessions_per_month is null);

update membership_plans set sessions_per_week = null, sessions_per_month = v.per_month
from (values
  ('2x_week',     8),
  ('1x_week',     4),
  ('6_per_month', 6)
) as v(code, per_month)
where membership_plans.code = v.code;

-- ----------------------------------------------------------------------------
-- plan_classes_used: how many classes between two UK dates (inclusive)
-- count towards a member's allowance. The rule from 0059, in one place.
-- ----------------------------------------------------------------------------
create or replace function plan_classes_used(p_member_id uuid, p_from date, p_to date)
returns integer
language sql
stable
set search_path = public
as $$
  select count(*)::integer
  from bookings b
  join sessions s on s.id = b.session_id
  where b.member_id = p_member_id
    and s.session_date between p_from and p_to
    and (
      b.status in ('booked', 'attended', 'no_show')
      or (
        b.status = 'cancelled'
        and b.cancelled_at >= ((s.session_date + s.start_time) at time zone 'Europe/London') - interval '3 hours'
      )
    );
$$;

comment on function plan_classes_used(uuid, date, date) is
  'Classes counting towards a weekly/monthly plan allowance between two dates: booked, attended, no-show, or cancelled inside 3 hours (0059/0073). Internal to the booking functions.';

revoke execute on function plan_classes_used(uuid, date, date) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- book_session (from 0059; allowance block changed)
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

  -- Members can book at most 7 days ahead, in UK dates (0059)
  -- (BOOKING_WINDOW_DAYS in src/lib/booking-window.ts — change both together).
  if v_session.session_date > (now() at time zone 'Europe/London')::date + 7 then
    raise exception 'You can book up to a week ahead — this one opens on %.',
      to_char(v_session.session_date - 7, 'FMDay FMDD FMMonth');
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
-- accept_booking_invite (from 0040; allowance block changed)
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
         mp.sessions_per_month, mm.started_at, mp.programme_length_days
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

revoke execute on function book_session(uuid) from public, anon;
grant execute on function book_session(uuid) to authenticated;
revoke execute on function accept_booking_invite(uuid) from public, anon;
grant execute on function accept_booking_invite(uuid) to authenticated;
