-- ============================================================================
-- 0072_guy_2027_plans.sql
-- Guy's payments brief for the move off Virtuagym (Carl, 2026-12-12): the
-- app needs one membership per plan Guy sells, named so he can match them
-- to his Stripe / GoCardless setup:
--
--   Unlimited    £170   (was GCP-Unlimited, £160)
--   2 a week     £134   (was GCP-2, £124)
--   1 a week     £80    (was GCP-1, £70)
--   Hyrox only   £100   (price may still be 0 from 0040)
--   6 per month  £100   (new)
--
-- price_pence is display/reporting only: payments are taken entirely in
-- Stripe and GoCardless, and the app never charges anyone.
--
-- 6 per month: book_session() can only cap bookings per week, so for the
-- 21 Dec launch this plan is capped at 2 a week (about 8 a month) and Guy
-- watches for overuse. A real monthly cap is a later booking-rule change.
--
-- stripe_product_name is deliberately left alone. Guy's new products end
-- in "*" and he is adding every member by hand, so the Stripe webhook must
-- not match them and auto-create accounts. An unmatched payment just emails
-- the owners "needs setting up by hand". Set these names only if automatic
-- sign-up from Stripe is wanted later.
--
-- No new tables; no RLS changes ("membership_plans: change" is owner-only,
-- and this runs as the migration owner).
-- ============================================================================

update membership_plans set name = v.name, price_pence = v.price_pence, is_active = true
from (values
  ('unlimited',  'Unlimited',  17000),
  ('2x_week',    '2 a week',   13400),
  ('1x_week',    '1 a week',    8000),
  ('hyrox_only', 'Hyrox only', 10000)
) as v(code, name, price_pence)
where membership_plans.code = v.code;

insert into membership_plans (code, name, price_pence, billing_type, sessions_per_week, credit_pack_size, programme_length_days, allowed_template_codes)
values ('6_per_month', '6 per month', 10000, 'recurring', 2, null, null, null)
on conflict (code) do update set
  name = excluded.name,
  price_pence = excluded.price_pence,
  sessions_per_week = excluded.sessions_per_week,
  is_active = true;
