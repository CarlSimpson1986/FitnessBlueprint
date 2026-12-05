-- ============================================================================
-- 0070_leaderboard.sql
-- Daily leaderboard (Guy, spec 2026-12: "when they upload their weights and
-- times for the workout they could submit to leaderboard ... opt in ... on
-- the page where they can see the workout"). Carl, 2026-12-05: rank the
-- conditioning scores (AMRAP rounds + reps, for time — 0066) AND the
-- heaviest set of each lift; one board per day across every class that did
-- the same workout; not on the gym TV yet.
--
-- Opt-in is per class: one row in leaderboard_optins puts all of that
-- member's scores and lifts for that class on the day's boards. Only
-- possible for a class they're booked into or attended — which also means
-- scores logged against classes they never booked (security audit
-- 2026-10-24) never reach a board.
--
-- Members still can't read each other's exercise_logs / segment_scores /
-- profiles. day_leaderboard() is a narrow security-definer function, same
-- pattern as event_people (0061): it returns only a first name and the
-- best result per board, and only for opted-in members on that date.
-- Run AFTER 0069.
-- ============================================================================

create table leaderboard_optins (
  session_id uuid not null references sessions (id) on delete cascade,
  member_id uuid not null references profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (session_id, member_id)
);

comment on table leaderboard_optins is
  'Member chose to show their scores and lifts from this class on the day''s leaderboard (day_leaderboard()). Opt-in, per class; removing the row takes them off.';

create index idx_leaderboard_optins_member on leaderboard_optins (member_id);

alter table leaderboard_optins enable row level security;

create policy "leaderboard_optins: read"
  on leaderboard_optins for select
  to authenticated
  using (
    ((select auth.uid()) = member_id)
    or (is_coach_or_owner())
  );

-- Own row only, and only for a class they're booked into or attended.
create policy "leaderboard_optins: create"
  on leaderboard_optins for insert
  to authenticated
  with check (
    (select auth.uid()) = member_id
    and exists (
      select 1 from bookings b
      where b.session_id = leaderboard_optins.session_id
        and b.member_id = (select auth.uid())
        and b.status in ('booked', 'attended')
    )
  );

create policy "leaderboard_optins: delete"
  on leaderboard_optins for delete
  to authenticated
  using (
    (select auth.uid()) = member_id
  );

-- ----------------------------------------------------------------------------
-- day_leaderboard — every opted-in result for one UK date, one row per
-- member per board (their best), unranked (the app sorts). Boards:
--   kind 'score': a text part scored rounds_reps or time. The same part
--     copied to several classes that day (copy_workout_same_day, 0065) is
--     one board — grouped by score type + label + text.
--   kind 'lift': an exercise logged by weight, grouped by name (case and
--     spaces ignored). A member's heaviest set, with the most reps they
--     did at that weight.
-- A member only counts while still booked into / attended that class.
-- ----------------------------------------------------------------------------
create or replace function day_leaderboard(p_date date)
returns table (
  kind text,
  board_key text,
  board_title text,
  score_type text,
  first_name text,
  is_me boolean,
  rounds integer,
  reps integer,
  time_seconds integer,
  weight_kg numeric
)
language sql
stable
security definer
set search_path = public
as $$
  with opted as (
    select o.session_id, o.member_id
    from leaderboard_optins o
    join sessions s on s.id = o.session_id
    join bookings b on b.session_id = o.session_id and b.member_id = o.member_id
    where s.session_date = p_date
      and s.status <> 'cancelled'
      and b.status in ('booked', 'attended')
  ),
  score_rows as (
    select
      'score'::text as kind,
      md5(sg.score_type || '|' || coalesce(sg.label, '') || '|' || coalesce(sg.text_content, '')) as board_key,
      coalesce(nullif(trim(sg.label), ''), split_part(trim(coalesce(sg.text_content, 'Conditioning')), e'\n', 1)) as board_title,
      sg.score_type,
      o.member_id,
      sc.rounds, sc.reps, sc.time_seconds, null::numeric as weight_kg
    from opted o
    join session_segments sg on sg.session_id = o.session_id and sg.score_type in ('rounds_reps', 'time')
    join segment_scores sc on sc.segment_id = sg.id and sc.member_id = o.member_id
    where (sg.score_type = 'time' and sc.time_seconds is not null)
       or (sg.score_type = 'rounds_reps' and (sc.rounds is not null or sc.reps is not null))
  ),
  -- Someone who did the same part in two classes that day: their best one.
  scores as (
    select distinct on (board_key, member_id) *
    from score_rows
    order by board_key, member_id,
      time_seconds asc nulls last, rounds desc nulls last, reps desc nulls last
  ),
  lift_sets as (
    select
      lower(regexp_replace(trim(ex.name), '\s+', ' ', 'g')) as lift_key,
      ex.name,
      o.member_id,
      el.weight_kg,
      el.reps
    from opted o
    join session_segments sg on sg.session_id = o.session_id
    join session_exercises ex on ex.segment_id = sg.id and ex.metric_type in ('weight_kg', 'weight_kg_and_reps')
    join exercise_logs el on el.exercise_id = ex.id and el.member_id = o.member_id
    where el.weight_kg > 0
  ),
  lifts as (
    select distinct on (lift_key, member_id)
      'lift'::text as kind,
      md5('lift|' || lift_key) as board_key,
      name as board_title,
      null::text as score_type,
      member_id,
      null::integer as rounds, reps, null::integer as time_seconds, weight_kg
    from lift_sets
    order by lift_key, member_id, weight_kg desc, reps desc nulls last
  ),
  results as (
    select * from scores
    union all
    select * from lifts
  )
  select r.kind, r.board_key, r.board_title, r.score_type,
         split_part(trim(p.full_name), ' ', 1),
         r.member_id = (select auth.uid()),
         r.rounds, r.reps, r.time_seconds, r.weight_kg
  from results r
  join profiles p on p.id = r.member_id;
$$;

comment on function day_leaderboard(date) is
  'The day''s leaderboard rows: opted-in members only (leaderboard_optins), first names only, best score per conditioning part and heaviest set per lift.';

revoke execute on function day_leaderboard(date) from public, anon;
grant execute on function day_leaderboard(date) to authenticated;
