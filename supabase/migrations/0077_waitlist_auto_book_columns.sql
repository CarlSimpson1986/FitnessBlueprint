-- ============================================================================
-- 0077_waitlist_auto_book_columns.sql
-- Step 1 of 2 for "the waitlist books you in automatically" (Guy via Carl,
-- 2026-12-28). Only adds what the app needs to exist; nothing behaves
-- differently until 0078.
--
-- Order: run this -> deploy the app -> run 0078. The other way round,
-- people would be booked in without an email.
--
-- RLS: no new table, no policy changes. "bookings: read" (0046) covers the
-- new column: the member sees their own, staff with Today on see the class.
-- Members have no write policy on bookings (0044), and coaches can only
-- change status (guard_booking_direct_update, 0044), so nobody can flag
-- their own booking as not charged.
-- Run AFTER 0076. Safe to run twice.
-- ============================================================================

alter table bookings
  add column if not exists from_waitlist boolean not null default false;

comment on column bookings.from_waitlist is
  'Booked in automatically from the waitlist (0078), not by the member. Never charged for a no-show or for cancelling before the start. Cleared if they later book or are invited themselves.';

alter type email_type add value if not exists 'waitlist_booked';
