-- ============================================================
-- FREE WAY — invite codes: who claimed it, and how to give one back
--
-- Two changes to the invite gate from 0001. Both are `create or replace`,
-- so running this file twice is safe. Run it in the Supabase SQL editor as
-- the project owner.
--
-- 1. The signup trigger now records claimed_by_id (the account uuid) as well
--    as the email. Before this only redeem_invite_code did, so a code burned
--    by signup had no account id attached to it.
--
-- 2. release_invite_code(code) puts a burned code back. A code is burned the
--    moment the auth row is created, which is the only point where two people
--    can be stopped from taking the same code; but an address that never
--    confirms its email holds a code for nothing. This releases it.
--
--    Only the project owner can release. Execute is revoked from anon and
--    authenticated and granted to service_role; the SQL editor runs as the
--    owner and can always call it. Nobody with the app can free a code.
--
-- Find codes held by an account that never confirmed its email:
--
--   select c.code, c.spot, c.claimed_at, c.claimed_by, u.email_confirmed_at
--     from public.invite_codes c
--     left join auth.users u on u.id = c.claimed_by_id
--    where c.claimed_at is not null
--      and (u.id is null or u.email_confirmed_at is null);
--
-- APPLIED 16 Dec 2026 from the SQL editor, and verified afterwards: the signup
-- trigger records claimed_by_id, release_invite_code is executable by postgres and
-- service_role only (anon gets permission denied), and the ten codes are unclaimed.
-- ============================================================

create or replace function public.fw_enforce_invite_on_signup()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_code text := upper(trim(coalesce(new.raw_user_meta_data ->> 'invite_code', '')));
  v_provider text := coalesce(new.raw_app_meta_data ->> 'provider', 'email');
  c public.invite_codes;
begin
  if v_code = '' then
    if v_provider <> 'email' then
      return new;
    end if;
    raise exception 'invite_code_required' using errcode = 'P0001';
  end if;
  select * into c from public.invite_codes where code = v_code for update;
  if not found then
    raise exception 'invite_code_invalid' using errcode = 'P0001';
  end if;
  if c.claimed_at is not null then
    raise exception 'invite_code_already_used' using errcode = 'P0001';
  end if;
  update public.invite_codes
     set claimed_at = now(), claimed_by = new.email, claimed_by_id = new.id
   where code = c.code;
  return new;
end $function$;

create or replace function public.release_invite_code(p_code text)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_code text := upper(trim(coalesce(p_code, '')));
  c public.invite_codes;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  select * into c from public.invite_codes where code = v_code for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid');
  end if;
  if c.claimed_at is null then
    return jsonb_build_object('ok', false, 'error', 'not_claimed', 'code', c.code);
  end if;
  update public.invite_codes
     set claimed_at = null, claimed_by = null, claimed_by_id = null
   where code = c.code;
  return jsonb_build_object('ok', true, 'code', c.code, 'spot', c.spot, 'freed_from', c.claimed_by);
end $function$;

revoke all on function public.release_invite_code(text) from public;
revoke all on function public.release_invite_code(text) from anon;
revoke all on function public.release_invite_code(text) from authenticated;
grant execute on function public.release_invite_code(text) to service_role;

-- Verification: one row per function with its security and who may execute it.
select
  p.proname,
  p.prosecdef as security_definer,
  coalesce(array_to_string(p.proacl, ' | '), 'default (public)') as acl
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public'
  and p.proname in ('fw_enforce_invite_on_signup', 'release_invite_code')
order by p.proname;
