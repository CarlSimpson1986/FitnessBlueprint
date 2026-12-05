-- ============================================================================
-- 0071_profile_email_guard.sql
-- Security review 2026-12-05 (Carl + Claude), two fixes:
--
-- 1. profiles.email could be set to ANY address by its owner. "profiles:
--    create" / "profiles: change" (0046) only pin id and role, so a member
--    could PATCH their own row through the API (or insert it that way at
--    sign-up) with someone else's email. The app trusts that column:
--    Stripe checkout matches a payment to a member by it
--    (findOrCreateMember, src/lib/stripe-checkout.ts) — a paying newcomer's
--    plan would land on the impostor's account — plus "book with a friend"
--    (lookup_member_by_email), guest invites and every email we send.
--    Now: unless the caller is the owner or the server (service role, no
--    auth.uid()), a profile's email must equal the caller's own login
--    email (auth.users). No app screen lets a member change it; Guy's
--    admin pages and the account-creation flows use the service role.
--
-- 2. lookup_member_by_email (0010) returned id AND full_name to any
--    signed-in member for any address — an email-to-name lookup. The app
--    only uses the id (src/app/(member)/sessions/actions.ts). Now id only.
--    Changing a function's return type needs drop + create.
--
-- No table changes; RLS policies unchanged. Run AFTER 0070.
-- ============================================================================

create or replace function guard_profile_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_login_email text;
begin
  -- Server (service role) and the owner may set any email.
  if (select auth.uid()) is null or is_owner() then
    return new;
  end if;

  if tg_op = 'UPDATE' and new.email is not distinct from old.email then
    return new;
  end if;

  select email into v_login_email from auth.users where id = (select auth.uid());
  if v_login_email is null or lower(new.email) <> lower(v_login_email) then
    raise exception 'Your email can only be changed by the gym — message us.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

comment on function guard_profile_email() is
  'Trigger: a member''s profiles.email must match their own login email (security review 2026-12-05). Owner and service role exempt.';

revoke execute on function guard_profile_email() from public, anon, authenticated;

drop trigger if exists trg_profiles_email_guard on profiles;
create trigger trg_profiles_email_guard
  before insert or update of email on profiles
  for each row execute function guard_profile_email();

-- ----------------------------------------------------------------------------
-- lookup_member_by_email: id only.
-- ----------------------------------------------------------------------------
drop function if exists lookup_member_by_email(text);

create function lookup_member_by_email(p_email text)
returns table (id uuid)
language sql
stable
security definer
set search_path = public
as $$
  select id from profiles
  where email = p_email and role = 'member';
$$;

comment on function lookup_member_by_email(text) is
  'Buddy booking: the member id for an email, nothing else (0071 dropped full_name).';

revoke execute on function lookup_member_by_email(text) from public, anon;
grant execute on function lookup_member_by_email(text) to authenticated;
