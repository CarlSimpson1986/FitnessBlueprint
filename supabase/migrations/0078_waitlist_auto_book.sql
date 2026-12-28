-- ============================================================================
-- 0078_waitlist_auto_book.sql
-- Step 2 of 2 (Guy via Carl, 2026-12-28). When a place opens up, the next
-- person on the waitlist is booked in automatically and emailed, right up
-- to the start of the class. They can cancel if they can't make it.
--
-- Carl: "we can't charge them for a class they didn't attend if they
-- didn't see the email". So a booking made by the waitlist
-- (bookings.from_waitlist, 0077):
--   - cancelled any time before the start: credit back, not counted
--     towards the weekly/monthly allowance;
--   - marked no-show: credit back, not counted;
--   - attended: charged as normal.
-- Someone who cancels and later books the class themselves is back on the
-- normal 3-hour rule.
--
-- What changes:
--   - book_session's body (0075) moves to book_session_for(member, ...), so
--     the waitlist goes through exactly the same plan, credit, allowance
--     and capacity checks. book_session is now a wrapper for auth.uid().
--   - promote_waitlist (0076) books instead of offering. Anyone who can't
--     be booked right now is skipped and keeps their position. Buddy pairs
--     are booked together or not at all.
--   - cancel_booking (0054) and plan_classes_used (0073): the rules above.
--   - Offers still open when this runs: that person is booked in by the
--     next sweep_waitlists() run (within 5 minutes).
--
-- Governing RLS: no tables or policies change. Members can't write bookings,
-- waitlist_entries or credit_ledger directly (0044, 0002); it all goes
-- through these definer functions. book_session_for takes a member id, so
-- it must NEVER be granted to anon/authenticated: only book_session (own
-- id only) and promote_waitlist call it. The no-show refund fires only on
-- a change that already passed "bookings: change" (0046).
--
-- Run AFTER 0077 AND after the app has been deployed (it sends the email).
-- Safe to run twice.
-- ============================================================================

do $$
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'bookings' and column_name = 'from_waitlist'
  ) then
    raise exception 'Run 0077_waitlist_auto_book_columns.sql and deploy the app first, then this file.';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- book_session_for — book_session's body from 0075, for a given member.
-- INTERNAL: does not check who is calling.
-- ----------------------------------------------------------------------------
create or replace function book_session_for(p_member_id uuid, p_session_id uuid, p_from_waitlist boolean)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := p_member_id;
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
        invited_by = null, invite_expires_at = null, from_waitlist = p_from_waitlist
    where id = v_existing_id
    returning * into v_booking;
  else
    insert into bookings (session_id, member_id, status, from_waitlist)
    values (p_session_id, v_member_id, 'booked', p_from_waitlist)
    returning * into v_booking;
  end if;

  if v_credit_pack_size is not null then
    insert into credit_ledger (member_id, delta, reason, related_booking_id, created_by)
    values (v_member_id, -1, 'booking', v_booking.id, case when p_from_waitlist then null else v_member_id end)
    returning id into v_ledger_id;

    update bookings set credit_ledger_id = v_ledger_id where id = v_booking.id;
    v_booking.credit_ledger_id := v_ledger_id;
  end if;

  return v_booking;
end;
$$;

revoke execute on function book_session_for(uuid, uuid, boolean) from public, anon, authenticated;

create or replace function book_session(p_session_id uuid)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
begin
  return book_session_for(auth.uid(), p_session_id, false);
end;
$$;

revoke execute on function book_session(uuid) from public, anon;
grant execute on function book_session(uuid) to authenticated;

-- ----------------------------------------------------------------------------
-- plan_classes_used (from 0073; waitlist no-shows and cancels don't count)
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
      b.status in ('booked', 'attended')
      or (b.status = 'no_show' and not b.from_waitlist)
      or (
        b.status = 'cancelled'
        and b.cancelled_at >= ((s.session_date + s.start_time) at time zone 'Europe/London')
          - (case when b.from_waitlist then interval '0' else interval '3 hours' end)
      )
    );
$$;

comment on function plan_classes_used(uuid, date, date) is
  'Classes counting towards a weekly/monthly plan allowance between two dates: booked, attended, no-show, or cancelled inside 3 hours (0059/0073). Bookings made by the waitlist don''t count if no-show or cancelled before the start (0078). Internal to the booking functions.';

revoke execute on function plan_classes_used(uuid, date, date) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- cancel_booking (from 0054)
-- ----------------------------------------------------------------------------
create or replace function cancel_booking(p_booking_id uuid)
returns bookings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_member_id uuid := auth.uid();
  v_booking bookings%rowtype;
  v_session sessions%rowtype;
  v_session_start timestamptz;
begin
  select * into v_booking from bookings where id = p_booking_id for update;
  if not found then
    raise exception 'Booking not found';
  end if;

  if v_booking.member_id <> v_member_id then
    raise exception 'Not your booking';
  end if;

  if v_booking.status <> 'booked' then
    raise exception 'Booking is not active';
  end if;

  select * into v_session from sessions where id = v_booking.session_id;

  v_session_start := (v_session.session_date + v_session.start_time) at time zone 'Europe/London';

  -- New in 0078: booked in by the waitlist = free to cancel until the start.
  if v_booking.credit_ledger_id is not null
     and now() < v_session_start - (case when v_booking.from_waitlist then interval '0' else interval '3 hours' end) then
    insert into credit_ledger (member_id, delta, reason, related_booking_id, created_by)
    values (v_member_id, 1, 'cancellation_refund', p_booking_id, v_member_id);
  end if;

  update bookings
  set status = 'cancelled', cancelled_at = now()
  where id = p_booking_id
  returning * into v_booking;

  perform promote_waitlist(v_booking.session_id);

  return v_booking;
end;
$$;

-- ----------------------------------------------------------------------------
-- No-show on a waitlist booking: give the credit back. Reason
-- 'excused_refund', so excuse_booking (0056) sees it and can't refund twice.
-- ----------------------------------------------------------------------------
create or replace function refund_waitlist_no_show()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from credit_ledger r
    where r.related_booking_id = new.id
      and r.reason in ('cancellation_refund', 'excused_refund')
      and r.delta > 0
      and r.created_at >= (select c.created_at from credit_ledger c where c.id = new.credit_ledger_id)
  ) then
    insert into credit_ledger (member_id, delta, reason, related_booking_id, created_by)
    values (new.member_id, 1, 'excused_refund', new.id, auth.uid());
  end if;
  return new;
end;
$$;

revoke execute on function refund_waitlist_no_show() from public, anon, authenticated;

drop trigger if exists trg_bookings_waitlist_no_show on bookings;
create trigger trg_bookings_waitlist_no_show
  after update of status on bookings
  for each row
  when (new.status = 'no_show' and old.status is distinct from 'no_show'
        and new.from_waitlist and new.credit_ledger_id is not null)
  execute function refund_waitlist_no_show();

-- A buddy invite reuses the member's old booking row; accepting one is
-- their own choice, so the normal rules apply again.
create or replace function clear_from_waitlist_on_invite()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.from_waitlist := false;
  return new;
end;
$$;

revoke execute on function clear_from_waitlist_on_invite() from public, anon, authenticated;

drop trigger if exists trg_bookings_clear_from_waitlist on bookings;
create trigger trg_bookings_clear_from_waitlist
  before update of status on bookings
  for each row
  when (new.status = 'invited' and new.from_waitlist)
  execute function clear_from_waitlist_on_invite();

-- ----------------------------------------------------------------------------
-- notify_waitlist_booked — the "you're in" email, same route as 0051: pg_net
-- calls the app after commit, authorised by the vault's cron_secret. A
-- failure here never undoes the booking.
-- ----------------------------------------------------------------------------
create or replace function notify_waitlist_booked(p_booking_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_secret text;
begin
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret' limit 1;
  if v_secret is null then
    return;
  end if;

  perform net.http_post(
    url := 'https://fitnessblueprints.vercel.app/api/webhooks/waitlist-booked',
    body := jsonb_build_object('booking_id', p_booking_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_secret)
  );
exception when others then
  raise warning 'notify_waitlist_booked: booking % failed: %', p_booking_id, sqlerrm;
end;
$$;

revoke execute on function notify_waitlist_booked(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- promote_waitlist (from 0076; the last loop books instead of offering)
-- ----------------------------------------------------------------------------
create or replace function promote_waitlist(p_session_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session sessions%rowtype;
  v_booked integer;
  v_reserved integer;
  v_available integer;
  v_entry waitlist_entries%rowtype;
  v_buddy_entry waitlist_entries%rowtype;
  v_handled uuid[] := '{}';
  v_members uuid[];
  v_member uuid;
  v_booking bookings%rowtype;
  v_booking_ids uuid[];
  v_booking_id uuid;
begin
  select * into v_session from sessions where id = p_session_id for update;
  if not found then
    return;
  end if;

  -- Sweep stale offers first. A buddy pairing only stands together: if one
  -- half times out, the other half reverts to 'waiting' (keeps their
  -- place) rather than being expired too.
  for v_entry in
    select * from waitlist_entries
    where session_id = p_session_id and status = 'offered' and offer_expires_at < now()
  loop
    update waitlist_entries set status = 'expired' where id = v_entry.id;

    if v_entry.buddy_member_id is not null then
      update waitlist_entries
      set status = 'waiting', offered_at = null, offer_expires_at = null
      where session_id = p_session_id
        and member_id = v_entry.buddy_member_id
        and status = 'offered';
    end if;
  end loop;

  -- New in 0076: no offers for a class that has started or been called off.
  if v_session.status <> 'scheduled'
     or (v_session.session_date + v_session.start_time) <= (now() at time zone 'Europe/London') then
    return;
  end if;

  -- New in 0076: anyone who already has a place isn't waiting any more.
  update waitlist_entries w
  set status = 'accepted'
  where w.session_id = p_session_id
    and w.status in ('waiting', 'offered')
    and exists (
      select 1 from bookings b
      where b.session_id = p_session_id and b.member_id = w.member_id and b.status = 'booked'
    );

  -- New in 0076: live buddy invites hold a place, as in book_session.
  select count(*) into v_booked from bookings
    where session_id = p_session_id
      and (status = 'booked' or (status = 'invited' and invite_expires_at > now()));
  -- From 0050: guests (refer a friend) hold a place too.
  select count(*) + guest_spots_held(p_session_id) into v_reserved from waitlist_entries
    where session_id = p_session_id and status = 'offered';

  v_available := v_session.capacity - v_booked - v_reserved;

  if v_available <= 0 then
    return;
  end if;

  -- New in 0078: book them in, rather than offering the place for 2 hours.
  for v_entry in
    select * from waitlist_entries
    where session_id = p_session_id and status = 'waiting'
    order by position
  loop
    if v_available <= 0 then
      exit;
    end if;

    if v_entry.member_id = any (v_handled) then
      continue;
    end if;

    v_members := array[v_entry.member_id];

    if v_entry.buddy_member_id is not null then
      select * into v_buddy_entry from waitlist_entries
        where session_id = p_session_id
          and member_id = v_entry.buddy_member_id
          and status = 'waiting';

      -- Can't fulfil the pair yet (buddy hasn't joined, or only 1 spot
      -- free): leave both waiting and try the next entry.
      if not found or v_available < 2 then
        continue;
      end if;
      v_members := v_members || v_buddy_entry.member_id;
    end if;

    -- The exception block undoes a half-booked pair. Someone who can't be
    -- booked right now (allowance used up, no credits, plan ended) keeps
    -- their position and the place goes to the next person.
    begin
      v_booking_ids := '{}';
      foreach v_member in array v_members loop
        select * into v_booking from book_session_for(v_member, p_session_id, true);
        v_booking_ids := v_booking_ids || v_booking.id;
      end loop;

      update waitlist_entries set status = 'accepted'
        where session_id = p_session_id and member_id = any (v_members);
    exception
      when raise_exception then
        continue;
      when others then
        raise warning 'promote_waitlist: session % entry % failed: %', p_session_id, v_entry.id, sqlerrm;
        continue;
    end;

    v_available := v_available - cardinality(v_members);
    v_handled := v_handled || v_members;

    foreach v_booking_id in array v_booking_ids loop
      perform notify_waitlist_booked(v_booking_id);
    end loop;
  end loop;
end;
$$;

revoke execute on function promote_waitlist(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- Open offers: back to waiting (they keep their position at the front), so
-- the next sweep books them in. Run-out ones are expired by the sweep.
-- ----------------------------------------------------------------------------
update waitlist_entries
set status = 'waiting', offered_at = null, offer_expires_at = null
where status = 'offered' and offer_expires_at > now();
