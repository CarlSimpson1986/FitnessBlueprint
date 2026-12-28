-- ============================================================================
-- 0076_waitlist_held_places.sql
-- Members said a cancelled place didn't come back. The cancel did free it,
-- but when a class has a waitlist the place is held for 2 hours for the
-- next person waiting, and:
--
--   1. session_spots_taken (the "9/10 booked" count) left held places out,
--      so everyone saw a Book button that answered "Session is full". It
--      now counts them, the same as book_session does.
--   2. Nothing released an offer once its 2 hours were up: it was only
--      swept by the next cancel / leave / accept on that class. Until then
--      the place was stuck. sweep_waitlists() now runs every 5 minutes
--      (pg_cron) and moves the place on to the next person, or frees it.
--
-- promote_waitlist (from 0050) also changes, since it now runs on a timer:
--   - never makes offers for a class that has started or isn't scheduled;
--   - closes the waitlist entry of anyone who already has a place, so a
--     second one isn't held for them;
--   - counts live buddy invites as taken, the same as book_session.
--
-- Expect on the first run: places stuck today are offered to the next
-- person waiting, who gets the usual waitlist email (0051).
--
-- Governing RLS: no tables or policies change. bookings and
-- waitlist_entries still can't be written directly by members (0044);
-- session_spots_taken still returns only a count per class, never who.
-- promote_waitlist and sweep_waitlists can't be called through the API.
-- Run AFTER 0075. Safe to run twice.
-- ============================================================================

create extension if not exists pg_cron;

-- ----------------------------------------------------------------------------
-- session_spots_taken (from 0050; now counts places held by an offer)
-- ----------------------------------------------------------------------------
create or replace function session_spots_taken(p_session_ids uuid[])
returns table (session_id uuid, spots_taken bigint)
language sql
stable
security definer
set search_path = public
as $$
  select ids.id,
         (select count(*) from bookings b
           where b.session_id = ids.id
             and (b.status = 'booked' or (b.status = 'invited' and b.invite_expires_at > now())))
         + (select count(*) from waitlist_entries w
             where w.session_id = ids.id and w.status = 'offered')
         + guest_spots_held(ids.id)
  from unnest(p_session_ids) as ids(id);
$$;

revoke execute on function session_spots_taken(uuid[]) from public, anon;
grant execute on function session_spots_taken(uuid[]) to authenticated;

-- ----------------------------------------------------------------------------
-- promote_waitlist (from 0050; see the header for what changed)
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

    if v_entry.buddy_member_id is not null then
      select * into v_buddy_entry from waitlist_entries
        where session_id = p_session_id
          and member_id = v_entry.buddy_member_id
          and status = 'waiting';

      if found and v_available >= 2 then
        update waitlist_entries
          set status = 'offered', offered_at = now(), offer_expires_at = now() + interval '2 hours'
          where id in (v_entry.id, v_buddy_entry.id);

        v_available := v_available - 2;
        v_handled := v_handled || v_entry.member_id || v_buddy_entry.member_id;
      end if;
      -- else: can't fulfil the pair yet (buddy hasn't joined, or only 1
      -- spot free) — leave both waiting and try the next entry.
    else
      update waitlist_entries
        set status = 'offered', offered_at = now(), offer_expires_at = now() + interval '2 hours'
        where id = v_entry.id;

      v_available := v_available - 1;
      v_handled := v_handled || v_entry.member_id;
    end if;
  end loop;
end;
$$;

revoke execute on function promote_waitlist(uuid) from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- sweep_waitlists — the timer. Every class with a live waitlist gets a
-- promote_waitlist: run-out offers expire and free places are offered on.
-- One class failing doesn't stop the rest.
-- ----------------------------------------------------------------------------
create or replace function sweep_waitlists()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_session_id uuid;
begin
  for v_session_id in
    select s.id from sessions s
    where s.session_date >= (now() at time zone 'Europe/London')::date
      and exists (
        select 1 from waitlist_entries w
        where w.session_id = s.id and w.status in ('waiting', 'offered')
      )
    order by s.id
  loop
    begin
      perform promote_waitlist(v_session_id);
    exception when others then
      raise warning 'sweep_waitlists: session % failed: %', v_session_id, sqlerrm;
    end;
  end loop;
end;
$$;

revoke execute on function sweep_waitlists() from public, anon, authenticated;

-- Same name = replaced, not duplicated, if this file is run again.
select cron.schedule('sweep-waitlists', '*/5 * * * *', 'select public.sweep_waitlists()');
