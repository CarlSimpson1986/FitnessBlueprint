-- Waitlist email test, part 2 of 2: takes the 21:37 test class off the
-- timetable. Paste the whole file and press Run. Refuses if someone is still
-- booked in, so cancel in the app first (that gives the class back).
do $do$
begin
  if exists (
    select 1 from bookings b join sessions s on s.id = b.session_id join profiles c on c.id = s.coach_id
    where c.email = 'test-coach@fitnessblueprints.invalid' and s.start_time = '21:37'
      and s.status = 'scheduled' and b.status = 'booked'
  ) then
    raise exception 'Someone is still booked on the test class. Cancel it in the app first, then run this again.';
  end if;
end;
$do$;

update sessions s set status = 'cancelled'
from profiles c
where c.id = s.coach_id and c.email = 'test-coach@fitnessblueprints.invalid'
  and s.start_time = '21:37' and s.status = 'scheduled'
returning s.session_date, s.start_time, s.status;
