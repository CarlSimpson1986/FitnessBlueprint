-- ============================================================================
-- Booking, credit and waitlist tests. Not a migration — run by hand in the
-- Supabase SQL editor (paste the whole file, Run). Copy from this file,
-- not from the chat.
--
-- SAFE ON PRODUCTION: it's one DO block that ends by raising an error on
-- purpose, which makes Postgres undo everything it did — the throwaway
-- logins, plans, sessions, bookings and credits all disappear, and no
-- waitlist email is sent (pg_net only sends after a commit). So the
-- editor ALWAYS shows "ERROR" — read the message under it: it's the
-- test report, ending in "N passed, N failed".
--
-- What it does: creates throwaway members (@fitnessblueprints.invalid),
-- a coach, test plans and sessions, then calls the real functions the app
-- uses (book_session, cancel_booking, join_waitlist, sweep_waitlists
-- — latest versions in 0075 / 0078), signed in as each
-- member. Checks marked "(0055)" / "(0056)" / "(0059)" / "(0073)" / "(0074)" / "(0075)" / "(0076)" / "(0078)" fail until that
-- migration has been run.
--
-- Not covered (can't be, from one SQL session): two people booking the
-- last place at the same instant. book_session locks the session row and
-- the member's membership row (FOR UPDATE), which is what prevents that.
-- ============================================================================

do $do$
declare
  v_now_uk timestamp := now() at time zone 'Europe/London';
  v_today date := (now() at time zone 'Europe/London')::date;
  v_soon timestamp := (now() at time zone 'Europe/London') + interval '2 hours';
  v_monday date;
  v_gcp uuid;
  v_tag text := substr(md5(random()::text), 1, 8);

  -- people
  v_coach uuid := gen_random_uuid();
  m_none uuid := gen_random_uuid();   -- no membership
  m_pack uuid := gen_random_uuid();   -- 2-credit pack
  m_unl uuid := gen_random_uuid();    -- unlimited
  m_1x uuid := gen_random_uuid();     -- 1 session a week
  m_6wk uuid := gen_random_uuid();    -- 6-week programme, started 35 days ago
  m_hyrox uuid := gen_random_uuid();  -- Hyrox-only plan
  m_lc uuid := gen_random_uuid();     -- 1x a week, for the late-cancel checks (0059)
  m_mo uuid := gen_random_uuid();     -- 1 a calendar month (0073)

  -- plans
  p_pack uuid; p_unl uuid; p_1x uuid; p_6wk uuid; p_hyrox uuid; p_mo uuid;

  -- sessions
  s_a uuid; s_b uuid; s_c uuid; s_soon uuid; s_full uuid; s_full2 uuid;
  s_week1 uuid; s_week2 uuid; s_month1 uuid; s_month2 uuid; v_month_day date; s_past uuid; s_far uuid; s_cancelled uuid; s_6wk_late uuid;
  s_w1 uuid; s_w2 uuid; s_w3 uuid; s_w4 uuid;

  v_bk bookings%rowtype;
  v_bk_a bookings%rowtype;
  v_bk_soon bookings%rowtype;
  v_bk_full bookings%rowtype;
  v_bk_lc bookings%rowtype;
  v_bk_1x bookings%rowtype;
  v_entry waitlist_entries%rowtype;
  v_bal integer;
  v_bal_before integer;
  v_lines text[] := '{}';
  v_line text;
  v_pass integer := 0;
  v_fail integer := 0;
begin
  -- --------------------------------------------------------------------------
  -- Helpers (temporary, undone with everything else)
  -- --------------------------------------------------------------------------
  execute $fn$
    create function pg_temp.sign_in_as(p_user uuid) returns void language sql as $f$
      select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
    $f$
  $fn$;

  -- Runs p_sql as p_as and expects it to fail with an error containing p_pattern.
  execute $fn$
    create function pg_temp.expect_error(p_label text, p_as uuid, p_sql text, p_pattern text)
    returns text language plpgsql as $f$
    begin
      perform pg_temp.sign_in_as(p_as);
      begin
        execute p_sql;
      exception when others then
        if sqlerrm ilike '%' || p_pattern || '%' then
          return 'PASS  ' || p_label;
        end if;
        return 'FAIL  ' || p_label || ' — wrong error: ' || sqlerrm;
      end;
      return 'FAIL  ' || p_label || ' — it was allowed';
    end;
    $f$
  $fn$;

  -- Staff need a two-factor session since 0038 (aal2 in the token).
  execute $fn$
    create function pg_temp.sign_in_as_staff(p_user uuid) returns void language sql as $f$
      select set_config('request.jwt.claims',
        json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal2')::text, true);
    $f$
  $fn$;

  execute $fn$
    create function pg_temp.balance(p_member uuid) returns integer language sql as $f$
      select coalesce(sum(delta), 0)::integer from credit_ledger where member_id = p_member;
    $f$
  $fn$;

  -- --------------------------------------------------------------------------
  -- Setup
  -- --------------------------------------------------------------------------
  select id into v_gcp from session_templates where code = 'gcp';
  if v_gcp is null then
    raise exception 'Setup: no session template with code gcp';
  end if;

  insert into auth.users (instance_id, id, aud, role, email, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated',
         'sqltest-' || u.n || '-' || v_tag || '@fitnessblueprints.invalid', '{}'::jsonb, '{}'::jsonb, now(), now()
  from (values (v_coach, 'coach'), (m_none, 'none'), (m_pack, 'pack'), (m_unl, 'unl'),
               (m_1x, '1x'), (m_6wk, '6wk'), (m_hyrox, 'hyrox'), (m_lc, 'lc'), (m_mo, 'mo')) as u(id, n);

  insert into profiles (id, role, full_name, email)
  select u.id, u.role::member_role, 'SQL test ' || u.n, 'sqltest-' || u.n || '-' || v_tag || '@fitnessblueprints.invalid'
  from (values (v_coach, 'coach', 'coach'), (m_none, 'member', 'none'), (m_pack, 'member', 'pack'),
               (m_unl, 'member', 'unl'), (m_1x, 'member', '1x'), (m_6wk, 'member', '6wk'),
               (m_hyrox, 'member', 'hyrox'), (m_lc, 'member', 'lc'), (m_mo, 'member', 'mo')) as u(id, role, n);

  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_pack_' || v_tag, 'SQL test pack', 0, 'one_off', null, 2, null, null) returning id into p_pack;
  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_unl_' || v_tag, 'SQL test unlimited', 0, 'recurring', null, null, null, null) returning id into p_unl;
  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_1x_' || v_tag, 'SQL test 1x', 0, 'recurring', 1, null, null, null) returning id into p_1x;
  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_6wk_' || v_tag, 'SQL test 6wk', 0, 'one_off', null, null, 42, null) returning id into p_6wk;
  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_hyrox_' || v_tag, 'SQL test hyrox', 0, 'recurring', null, null, null, '{hyrox}') returning id into p_hyrox;

  insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, sessions_per_month, credit_pack_size, programme_length_days, allowed_template_codes)
  values ('sqltest_mo_' || v_tag, 'SQL test 1 a month', 0, 'recurring', null, 1, null, null, null) returning id into p_mo;

  insert into member_memberships (member_id, plan_id, status, started_at) values
    (m_pack, p_pack, 'active', now()),
    (m_unl, p_unl, 'active', now()),
    (m_1x, p_1x, 'active', now()),
    (m_6wk, p_6wk, 'active', now() - interval '35 days'),
    (m_hyrox, p_hyrox, 'active', now()),
    (m_lc, p_1x, 'active', now()),
    (m_mo, p_mo, 'active', now());

  insert into credit_ledger (member_id, delta, reason) values (m_pack, 2, 'signup_bonus');

  -- Two days in the same Mon-Sun week inside the 7-day window (0059):
  -- tomorrow and the day after, or Monday and Tuesday if tomorrow is Sunday.
  v_monday := v_today + 1;
  if extract(isodow from v_monday) = 7 then
    v_monday := v_today + 2;
  end if;

  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 2, '10:00', 60, 10) returning id into s_a;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 3, '10:00', 60, 10) returning id into s_b;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 4, '10:00', 60, 10) returning id into s_c;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_soon::date, v_soon::time, 60, 10) returning id into s_soon;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 2, '11:00', 60, 1) returning id into s_full;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 2, '12:00', 60, 1) returning id into s_full2;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_monday, '09:00', 60, 10) returning id into s_week1;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_monday + 1, '09:00', 60, 10) returning id into s_week2;
  -- Two classes in the same calendar month inside the 7-day window (0073):
  -- tomorrow and 7 days out, or, if the window crosses a month end, the
  -- 1st of next month and 7 days out.
  v_month_day := v_today + 1;
  if date_trunc('month', v_month_day) <> date_trunc('month', v_today + 7) then
    v_month_day := date_trunc('month', v_today + 7)::date;
  end if;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_month_day, '08:00', 60, 10) returning id into s_month1;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 7, '08:30', 60, 10) returning id into s_month2;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today - 1, '10:00', 60, 10) returning id into s_past;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 20, '10:00', 60, 10) returning id into s_far;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity, status)
    values (v_gcp, v_coach, v_today + 2, '13:00', 60, 10, 'cancelled') returning id into s_cancelled;
  insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
    values (v_gcp, v_coach, v_today + 7, '10:00', 60, 10) returning id into s_6wk_late;

  -- --------------------------------------------------------------------------
  -- Is the live cancel_booking the 0012 version (3-hour refund window)?
  -- --------------------------------------------------------------------------
  v_lines := v_lines || case when exists (
      select 1 from pg_proc where proname = 'cancel_booking' and prosrc like '%3 hours%')
    then 'PASS  Live cancel_booking has the 3-hour refund rule (0012)'::text
    else 'FAIL  Live cancel_booking has NO 3-hour refund rule — 0012 isn''t applied (or was overwritten)'::text end;

  -- --------------------------------------------------------------------------
  -- Who can book what
  -- --------------------------------------------------------------------------
  v_lines := v_lines || pg_temp.expect_error('No membership: can''t book', m_none,
    format('select book_session(%L)', s_a), 'No active membership');
  v_lines := v_lines || pg_temp.expect_error('Past session: can''t book', m_unl,
    format('select book_session(%L)', s_past), 'already started');
  v_lines := v_lines || pg_temp.expect_error('More than 14 days ahead: can''t book (0074)', m_unl,
    format('select book_session(%L)', s_far), 'two weeks ahead');
  v_lines := v_lines || pg_temp.expect_error('Cancelled session: can''t book', m_unl,
    format('select book_session(%L)', s_cancelled), 'not open for booking');
  v_lines := v_lines || pg_temp.expect_error('Hyrox-only plan: can''t book GCP', m_hyrox,
    format('select book_session(%L)', s_a), 'only covers');
  v_lines := v_lines || pg_temp.expect_error('6-week programme: can''t book after it ends', m_6wk,
    format('select book_session(%L)', s_6wk_late), 'programme finishes');

  begin
    perform pg_temp.sign_in_as(m_6wk);
    select * into v_bk from book_session(s_b);
    v_lines := v_lines || case when v_bk.status = 'booked'
      then 'PASS  6-week programme: can book inside it'
      else 'FAIL  6-week programme: can book inside it — status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  6-week programme: can book inside it — ' || sqlerrm);
  end;

  -- --------------------------------------------------------------------------
  -- Weekly limit
  -- --------------------------------------------------------------------------
  begin
    perform pg_temp.sign_in_as(m_1x);
    select * into v_bk_1x from book_session(s_week1);
    v_lines := v_lines || 'PASS  1x a week: first session that week books'::text;
  exception when others then
    v_lines := v_lines || ('FAIL  1x a week: first session that week books — ' || sqlerrm);
  end;
  v_lines := v_lines || pg_temp.expect_error('1x a week: second session the same week is refused', m_1x,
    format('select book_session(%L)', s_week2), 'session(s) a week');

  -- 0059: an attended class keeps counting towards the week.
  update bookings set status = 'attended' where id = v_bk_1x.id;
  v_lines := v_lines || pg_temp.expect_error('1x a week: still refused after the first is marked attended (0059)', m_1x,
    format('select book_session(%L)', s_week2), 'session(s) a week');

  -- 0059: cancelling inside 3 hours uses up the week's class.
  begin
    perform pg_temp.sign_in_as(m_lc);
    select * into v_bk_lc from book_session(s_soon);
    perform cancel_booking(v_bk_lc.id);
  exception when others then
    v_lines := v_lines || ('FAIL  Late cancel setup (0059) — ' || sqlerrm);
  end;
  v_lines := v_lines || pg_temp.expect_error('1x a week: a late cancel still counts, can''t rebook (0059)', m_lc,
    format('select book_session(%L)', s_soon), 'session(s) a week');

  -- --------------------------------------------------------------------------
  -- Monthly limit (0073)
  -- --------------------------------------------------------------------------
  begin
    perform pg_temp.sign_in_as(m_mo);
    perform book_session(s_month1);
    v_lines := v_lines || 'PASS  1 a month: first class that month books (0073)'::text;
  exception when others then
    v_lines := v_lines || ('FAIL  1 a month: first class that month books (0073) — ' || sqlerrm);
  end;
  v_lines := v_lines || pg_temp.expect_error('1 a month: second class the same month is refused (0073)', m_mo,
    format('select book_session(%L)', s_month2), 'session(s) a month');

  -- --------------------------------------------------------------------------
  -- Credits (2-credit pack)
  -- --------------------------------------------------------------------------
  begin
    perform pg_temp.sign_in_as(m_pack);
    select * into v_bk_a from book_session(s_a);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bal = 1 and v_bk_a.credit_ledger_id is not null
      then 'PASS  Pack: booking uses 1 credit (2 -> 1)'
      else 'FAIL  Pack: booking uses 1 credit — balance ' || v_bal end;
  exception when others then
    v_lines := v_lines || ('FAIL  Pack: booking uses 1 credit — ' || sqlerrm);
  end;

  v_lines := v_lines || pg_temp.expect_error('Same session twice: refused', m_pack,
    format('select book_session(%L)', s_a), 'already have a booking');

  begin
    perform pg_temp.sign_in_as(m_pack);
    select * into v_bk from book_session(s_b);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bal = 0
      then 'PASS  Pack: second booking uses the last credit (1 -> 0)'
      else 'FAIL  Pack: second booking — balance ' || v_bal end;
  exception when others then
    v_lines := v_lines || ('FAIL  Pack: second booking — ' || sqlerrm);
  end;

  v_lines := v_lines || pg_temp.expect_error('Pack: no credits left, booking refused', m_pack,
    format('select book_session(%L)', s_c), 'No credits remaining');

  v_lines := v_lines || pg_temp.expect_error('Can''t cancel someone else''s booking', m_unl,
    format('select cancel_booking(%L)', v_bk_a.id), 'Not your booking');

  begin
    perform pg_temp.sign_in_as(m_pack);
    select * into v_bk from cancel_booking(v_bk_a.id);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bal = 1 and v_bk.status = 'cancelled'
      then 'PASS  Cancel more than 3 hours before: credit refunded (0 -> 1)'
      else 'FAIL  Cancel more than 3 hours before — balance ' || v_bal || ', status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Cancel more than 3 hours before — ' || sqlerrm);
  end;

  begin
    perform pg_temp.sign_in_as(m_pack);
    select * into v_bk_soon from book_session(s_soon);
    v_bal_before := pg_temp.balance(m_pack);
    select * into v_bk from cancel_booking(v_bk_soon.id);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bal = 0 and v_bk.status = 'cancelled'
      then 'PASS  Cancel within 3 hours: no refund (1 -> 0 -> 0)'
      else 'FAIL  Cancel within 3 hours — balance ' || v_bal_before || ' after booking, ' || v_bal
        || ' after cancelling (class starts ' || to_char(v_soon, 'DD Mon HH24:MI') || ' UK, now '
        || to_char(v_now_uk, 'DD Mon HH24:MI') || ')' end;
  exception when others then
    v_lines := v_lines || ('FAIL  Cancel within 3 hours — ' || sqlerrm);
  end;

  begin
    perform pg_temp.sign_in_as(m_pack);
    select * into v_bk from book_session(s_a);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bal = -1
      then 'FAIL  Rebook after cancelling — went to -1 credits'
      else 'PASS  Rebook a cancelled session with the refunded credit' end;
  exception when others then
    -- Balance is 0 here (the within-3-hours cancel kept the credit), so a
    -- refusal is also correct.
    v_lines := v_lines || case when sqlerrm ilike '%No credits remaining%'
      then 'PASS  Rebook with 0 credits refused (balance can''t go negative)'
      else 'FAIL  Rebook after cancelling — ' || sqlerrm end;
  end;

  -- --------------------------------------------------------------------------
  -- Excused gives the credit back (0056)
  -- --------------------------------------------------------------------------
  v_lines := v_lines || pg_temp.expect_error('Excuse: a member can''t excuse a booking (0056)', m_unl,
    format('select excuse_booking(%L)', v_bk_soon.id), 'Only the coach');

  begin
    perform pg_temp.sign_in_as_staff(v_coach);
    v_bal_before := pg_temp.balance(m_pack);
    select * into v_bk from excuse_booking(v_bk_soon.id);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bk.status = 'excused' and v_bal = v_bal_before + 1
      then 'PASS  Excuse a late cancel: the coach gives the credit back (0056)'::text
      else 'FAIL  Excuse a late cancel — status ' || v_bk.status || ', balance ' || v_bal_before || ' -> ' || v_bal end;
  exception when others then
    v_lines := v_lines || ('FAIL  Excuse a late cancel (0056) — ' || sqlerrm);
  end;

  begin
    perform pg_temp.sign_in_as_staff(v_coach);
    perform excuse_booking(v_bk_soon.id);
    v_lines := v_lines || 'FAIL  Excuse twice — it was allowed (0056)'::text;
  exception when others then
    v_lines := v_lines || case when sqlerrm ilike '%can''t be excused%'
      then 'PASS  Excuse twice: refused, no second credit (0056)'::text
      else 'FAIL  Excuse twice — ' || sqlerrm end;
  end;

  begin
    perform pg_temp.sign_in_as_staff(v_coach);
    v_bal_before := pg_temp.balance(m_pack);
    select * into v_bk from excuse_booking(v_bk_a.id);
    v_bal := pg_temp.balance(m_pack);
    v_lines := v_lines || case when v_bk.status = 'excused' and v_bal = v_bal_before
      then 'PASS  Excuse an early cancel: already refunded, no extra credit (0056)'::text
      else 'FAIL  Excuse an early cancel — balance ' || v_bal_before || ' -> ' || v_bal end;
  exception when others then
    v_lines := v_lines || ('FAIL  Excuse an early cancel (0056) — ' || sqlerrm);
  end;

  begin
    perform pg_temp.sign_in_as_staff(v_coach);
    perform excuse_booking(v_bk_lc.id);
    perform pg_temp.sign_in_as(m_lc);
    select * into v_bk from book_session(s_soon);
    v_lines := v_lines || case when v_bk.status = 'booked'
      then 'PASS  Excusing a late cancel gives the week''s class back (0056 + 0059)'::text
      else 'FAIL  Excuse gives the class back — status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Excuse gives the class back (0056 + 0059) — ' || sqlerrm);
  end;

  -- --------------------------------------------------------------------------
  -- Full session and the waitlist
  -- --------------------------------------------------------------------------
  begin
    perform pg_temp.sign_in_as(m_unl);
    select * into v_bk_full from book_session(s_full);
    v_lines := v_lines || 'PASS  Last place in a class books'::text;
  exception when others then
    v_lines := v_lines || ('FAIL  Last place in a class books — ' || sqlerrm);
  end;

  v_lines := v_lines || pg_temp.expect_error('Full class: booking refused', m_6wk,
    format('select book_session(%L)', s_full), 'Session is full');

  -- 0055: waiting needs the same plan as booking.
  v_lines := v_lines || pg_temp.expect_error('No membership: can''t join a waitlist (0055)', m_none,
    format('select join_waitlist(%L)', s_full), 'No active membership');
  v_lines := v_lines || pg_temp.expect_error('Hyrox-only plan: can''t wait for a GCP class (0055)', m_hyrox,
    format('select join_waitlist(%L)', s_full), 'only covers');

  v_lines := v_lines || pg_temp.expect_error('Class with space: can''t join its waitlist', m_6wk,
    format('select join_waitlist(%L)', s_c), 'has space');

  begin
    perform pg_temp.sign_in_as(m_6wk);
    select * into v_entry from join_waitlist(s_full);
    v_lines := v_lines || case when v_entry.status = 'waiting'
      then 'PASS  Full class: member joins the waitlist'
      else 'FAIL  Full class: join waitlist — status ' || v_entry.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Full class: join waitlist — ' || sqlerrm);
  end;

  -- 0078: the next person is booked in automatically, not offered the place.
  begin
    perform pg_temp.sign_in_as(m_unl);
    perform cancel_booking(v_bk_full.id);
    select * into v_entry from waitlist_entries where session_id = s_full and member_id = m_6wk;
    select * into v_bk from bookings where session_id = s_full and member_id = m_6wk;
    v_lines := v_lines || case when v_entry.status = 'accepted' and v_bk.status = 'booked' and v_bk.from_waitlist
      then 'PASS  A cancellation books in the next person waiting (0078)'
      else 'FAIL  Cancellation -> next person booked in (0078) — entry ' || coalesce(v_entry.status::text, 'missing')
        || ', booking ' || coalesce(v_bk.status::text, 'missing') end;
  exception when others then
    v_lines := v_lines || ('FAIL  Cancellation -> next person booked in (0078) — ' || sqlerrm);
  end;

  select spots_taken into v_bal from session_spots_taken(array[s_full]);
  v_lines := v_lines || case when v_bal = 1
    then 'PASS  The class still counts as full (0076)'
    else 'FAIL  The class still counts as full (0076) — count ' || v_bal end;
  v_lines := v_lines || pg_temp.expect_error('The filled place can''t be booked by someone else', m_unl,
    format('select book_session(%L)', s_full), 'Session is full');

  -- Not charged: a waitlist booking inside 3 hours, cancelled or no-show.
  begin
    insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
      values (v_gcp, v_coach, v_soon::date, v_soon::time, 60, 1) returning id into s_w1;
    insert into credit_ledger (member_id, delta, reason) values (m_pack, 1, 'manual_adjustment');
    v_bal_before := pg_temp.balance(m_pack);

    perform pg_temp.sign_in_as(m_unl);
    select * into v_bk_full from book_session(s_w1);
    perform pg_temp.sign_in_as(m_pack);
    perform join_waitlist(s_w1);
    perform pg_temp.sign_in_as(m_unl);
    perform cancel_booking(v_bk_full.id);
    select * into v_bk from bookings where session_id = s_w1 and member_id = m_pack;
    v_lines := v_lines || case when v_bk.status = 'booked' and v_bk.from_waitlist
        and pg_temp.balance(m_pack) = v_bal_before - 1
      then 'PASS  Booked in 2 hours before the start, credit taken (0078)'
      else 'FAIL  Booked in 2 hours before the start (0078) — ' || coalesce(v_bk.status::text, 'missing')
        || ', balance ' || pg_temp.balance(m_pack) || ' from ' || v_bal_before end;

    perform pg_temp.sign_in_as(m_pack);
    perform cancel_booking(v_bk.id);
    v_lines := v_lines || case when pg_temp.balance(m_pack) = v_bal_before
      then 'PASS  Off the waitlist: late cancel gives the credit back (0078)'
      else 'FAIL  Off the waitlist: late cancel (0078) — balance ' || pg_temp.balance(m_pack) end;

    -- Booking it themselves afterwards = normal 3-hour rule again.
    select * into v_bk from book_session(s_w1);
    perform cancel_booking(v_bk.id);
    v_lines := v_lines || case when not v_bk.from_waitlist and pg_temp.balance(m_pack) = v_bal_before - 1
      then 'PASS  Rebooked themselves: late cancel is charged as normal (0078)'
      else 'FAIL  Rebooked themselves: late cancel charged (0078) — balance ' || pg_temp.balance(m_pack) end;

    -- No-show, then Excuse: exactly one credit back. Its own class, because
    -- now() is frozen in here and refunds are matched to charges by time.
    insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
      values (v_gcp, v_coach, v_soon::date, v_soon::time, 60, 1) returning id into s_w4;
    insert into credit_ledger (member_id, delta, reason) values (m_pack, 1, 'manual_adjustment');
    v_bal_before := pg_temp.balance(m_pack);
    insert into waitlist_entries (session_id, member_id, position, status) values (s_w4, m_pack, 1, 'waiting');
    perform sweep_waitlists();
    select * into v_bk from bookings where session_id = s_w4 and member_id = m_pack;
    update bookings set status = 'no_show' where id = v_bk.id and from_waitlist;
    v_bal := pg_temp.balance(m_pack);
    perform pg_temp.sign_in_as_staff(v_coach);
    perform excuse_booking(v_bk.id);
    v_lines := v_lines || case when v_bk.status = 'booked' and v_bal = v_bal_before and pg_temp.balance(m_pack) = v_bal_before
      then 'PASS  Off the waitlist: no-show gives the credit back, once (0078)'
      else 'FAIL  Off the waitlist: no-show (0078) — balance ' || v_bal || ' then ' || pg_temp.balance(m_pack)
        || ', expected ' || v_bal_before end;
  exception when others then
    v_lines := v_lines || ('FAIL  Waitlist bookings not charged (0078) — ' || sqlerrm);
  end;

  -- Allowance plans: same rule, counted in plan_classes_used.
  begin
    insert into bookings (session_id, member_id, status, from_waitlist, cancelled_at)
      values (s_past, m_none, 'no_show', true, null) returning * into v_bk;
    v_bal := plan_classes_used(m_none, v_today - 1, v_today - 1);
    update bookings set from_waitlist = false where id = v_bk.id;
    v_lines := v_lines || case when v_bal = 0 and plan_classes_used(m_none, v_today - 1, v_today - 1) = 1
      then 'PASS  Allowance: waitlist no-show isn''t counted, a normal one is (0078)'
      else 'FAIL  Allowance: waitlist no-show (0078) — counted ' || v_bal end;
    delete from bookings where id = v_bk.id;
  exception when others then
    v_lines := v_lines || ('FAIL  Allowance: waitlist no-show (0078) — ' || sqlerrm);
  end;

  -- Someone who can't be booked is skipped but keeps their position; a pair
  -- goes in together or not at all.
  begin
    insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
      values (v_gcp, v_coach, v_today + 2, '14:00', 60, 1) returning id into s_w2;
    insert into waitlist_entries (session_id, member_id, position, status) values
      (s_w2, m_none, 1, 'waiting'), (s_w2, m_unl, 2, 'waiting');
    perform sweep_waitlists();
    v_lines := v_lines || case when
        exists (select 1 from waitlist_entries where session_id = s_w2 and member_id = m_none and status = 'waiting')
        and exists (select 1 from bookings where session_id = s_w2 and member_id = m_unl and status = 'booked')
      then 'PASS  Can''t be booked: skipped, next person gets the place (0078)'
      else 'FAIL  Can''t be booked: skipped, next person gets the place (0078)' end;

    insert into sessions (template_id, coach_id, session_date, start_time, duration_minutes, capacity)
      values (v_gcp, v_coach, v_today + 2, '15:00', 60, 2) returning id into s_w3;
    insert into waitlist_entries (session_id, member_id, buddy_member_id, position, status) values
      (s_w3, m_unl, m_none, 1, 'waiting'), (s_w3, m_none, m_unl, 2, 'waiting');
    perform sweep_waitlists();
    v_lines := v_lines || case when not exists (select 1 from bookings where session_id = s_w3)
      then 'PASS  Buddy pair: neither booked if one can''t be (0078)'
      else 'FAIL  Buddy pair: neither booked if one can''t be (0078)' end;
    update waitlist_entries set buddy_member_id = m_6wk where session_id = s_w3 and member_id = m_unl;
    update waitlist_entries set member_id = m_6wk where session_id = s_w3 and member_id = m_none;
    perform sweep_waitlists();
    v_lines := v_lines || case when (select count(*) from bookings where session_id = s_w3 and status = 'booked' and from_waitlist) = 2
      then 'PASS  Buddy pair: both booked in together (0078)'
      else 'FAIL  Buddy pair: both booked in together (0078)' end;
  exception when others then
    v_lines := v_lines || ('FAIL  Skipping and buddy pairs (0078) — ' || sqlerrm);
  end;

  v_lines := v_lines || case when not has_function_privilege('authenticated', 'book_session_for(uuid, uuid, boolean)', 'execute')
      and not has_function_privilege('anon', 'book_session_for(uuid, uuid, boolean)', 'execute')
    then 'PASS  Members can''t book for someone else (0078)'
    else 'FAIL  Members can call book_session_for (0078)' end;

  begin
    insert into waitlist_entries (session_id, member_id, position, status) values (s_past, m_pack, 1, 'waiting');
    perform promote_waitlist(s_past);
    select * into v_entry from waitlist_entries where session_id = s_past and member_id = m_pack;
    v_lines := v_lines || case when v_entry.status = 'waiting'
      then 'PASS  Nobody is booked in once a class has started (0076)'
      else 'FAIL  Nobody is booked in once a class has started (0076) — status ' || v_entry.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Class already started (0076) — ' || sqlerrm);
  end;

  -- --------------------------------------------------------------------------
  -- Finishing a workout (0074): fine if the coach already marked you
  -- attended; a no-show stands.
  -- --------------------------------------------------------------------------
  insert into bookings (session_id, member_id, status) values
    (s_past, m_unl, 'attended'), (s_past, m_lc, 'booked'), (s_past, m_1x, 'no_show');
  begin
    perform pg_temp.sign_in_as(m_unl);
    select * into v_bk from mark_self_attended(s_past);
    v_lines := v_lines || case when v_bk.status = 'attended'
      then 'PASS  Finish: works after the coach marked you attended (0074)'
      else 'FAIL  Finish: works after the coach marked you attended (0074) — status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Finish: works after the coach marked you attended (0074) — ' || sqlerrm);
  end;
  begin
    perform pg_temp.sign_in_as(m_lc);
    select * into v_bk from mark_self_attended(s_past);
    v_lines := v_lines || case when v_bk.status = 'attended'
      then 'PASS  Finish: marks a booked class attended'
      else 'FAIL  Finish: marks a booked class attended — status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Finish: marks a booked class attended — ' || sqlerrm);
  end;
  v_lines := v_lines || pg_temp.expect_error('Finish: can''t overwrite a no-show', m_1x,
    format('select mark_self_attended(%L)', s_past), 'No active booking');
  v_lines := v_lines || pg_temp.expect_error('Finish: refused with no booking', m_none,
    format('select mark_self_attended(%L)', s_past), 'No active booking');

  -- --------------------------------------------------------------------------
  -- Programme extension (0075): the class refused earlier as after the end
  -- of the 6-week programme can be booked once the member has extra days.
  -- --------------------------------------------------------------------------
  begin
    update member_memberships set extension_days = 14 where member_id = m_6wk;
    v_lines := v_lines || pg_temp.expect_error('Extended programme: waitlist sees the new end date (0075)', m_6wk,
      format('select join_waitlist(%L)', s_6wk_late), 'has space');
    perform pg_temp.sign_in_as(m_6wk);
    select * into v_bk from book_session(s_6wk_late);
    v_lines := v_lines || case when v_bk.status = 'booked'
      then 'PASS  Extended programme: can book in the extra time (0075)'
      else 'FAIL  Extended programme: can book in the extra time (0075) — status ' || v_bk.status end;
    update bookings set status = 'invited', invited_by = m_unl, invite_expires_at = now() + interval '1 hour' where id = v_bk.id;
    update member_memberships set extension_days = 0 where member_id = m_6wk;
    v_lines := v_lines || pg_temp.expect_error('Extension removed: can''t accept an invite after the end (0075)', m_6wk,
      format('select accept_booking_invite(%L)', v_bk.id), 'programme finishes');
    update member_memberships set extension_days = 14 where member_id = m_6wk;
    perform pg_temp.sign_in_as(m_6wk);
    select * into v_bk from accept_booking_invite(v_bk.id);
    v_lines := v_lines || case when v_bk.status = 'booked'
      then 'PASS  Extended programme: can accept an invite in the extra time (0075)'
      else 'FAIL  Extended programme: can accept an invite in the extra time (0075) — status ' || v_bk.status end;
  exception when others then
    v_lines := v_lines || ('FAIL  Programme extension (0075) — ' || sqlerrm);
  end;

  -- --------------------------------------------------------------------------
  -- Report, then undo everything
  -- --------------------------------------------------------------------------
  foreach v_line in array v_lines loop
    if v_line like 'PASS%' then v_pass := v_pass + 1; else v_fail := v_fail + 1; end if;
  end loop;

  raise exception using
    message = E'TEST REPORT — nothing was saved (this "error" is how the test undoes itself)\n\n'
      || array_to_string(v_lines, E'\n')
      || E'\n\n' || v_pass || ' passed, ' || v_fail || ' failed';
end;
$do$;
