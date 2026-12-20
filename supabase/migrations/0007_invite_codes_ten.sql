-- ============================================================
-- FREE WAY — exactly ten single-use invite codes, enforced server-side
--
-- Run ONCE in the Supabase SQL editor (project cmebnrzqdfkqvolnpyvu) as the
-- project owner. Idempotent: running it again does not reset claimed codes
-- and does not mint a second batch.
--
-- Why this exists: the client called check_invite_code / my_invite_status /
-- redeem_invite_code / invite_codes_summary and a signup trigger, but the
-- repository never contained the table, the seed, or those functions, so a
-- person Mina sent the app to was rejected at signup with a bare database
-- error. This file is the whole gate, in the repo, in one place.
--
-- Design:
--   * Only SHA-256 hashes of the ten codes are stored. The plain codes were
--     generated once and handed to Mina; they are not in this repo.
--   * A code is claimed with one atomic UPDATE ... WHERE claimed_at IS NULL,
--     so two people racing the same code cannot both win, and the remaining
--     count only ever decrements on a real claim.
--   * Every account that already exists when this runs is grandfathered into
--     fw_invite_members, so Mina and current users keep access untouched.
--   * New email signups must carry a valid unused code in user metadata;
--     the trigger claims it in the same transaction as the auth row and
--     strips it from the stored metadata. OAuth signups without a code are
--     rejected too: there is no side door.
--   * Tables have RLS on and no policies, and table privileges are revoked
--     from anon/authenticated. Only the SECURITY DEFINER functions below
--     (and the owner / service_role) can touch them.
-- ============================================================

create extension if not exists pgcrypto;

create table if not exists public.fw_invite_codes (
  id uuid primary key default gen_random_uuid(),
  batch text not null,
  spot int not null check (spot between 1 and 10),
  code_hash text not null unique,
  claimed_by uuid, -- no FK: the signup trigger claims before the auth row lands
  claimed_email text,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (batch, spot)
);

create table if not exists public.fw_invite_members (
  user_id uuid primary key, -- no FK for the same before-insert reason
  email text,
  source text not null check (source in ('existing', 'code')),
  code_id uuid unique references public.fw_invite_codes (id) on delete set null,
  granted_at timestamptz not null default now()
);

alter table public.fw_invite_codes enable row level security;
alter table public.fw_invite_members enable row level security;
revoke all on table public.fw_invite_codes from public, anon, authenticated;
revoke all on table public.fw_invite_members from public, anon, authenticated;

-- The ten codes of batch 2026-12-ten, as SHA-256 hashes of FW-XXXX-XXXX.
insert into public.fw_invite_codes (batch, spot, code_hash) values
  ('2026-12-ten', 1,  '685fd83c943ea21587cf4b2d917556dd1390cd21cd05af4e4cdbde021105e19f'),
  ('2026-12-ten', 2,  '25edd7185dc1fde1e558071ad0844e49fb85021fda59f6a2e04286b2d91b9914'),
  ('2026-12-ten', 3,  '9879ca1158ecc2d6d2eff2a8d2166354154e4e1d02fc2fb381c5038369abc6de'),
  ('2026-12-ten', 4,  '9a41a64d76ea6338f33566fa6ed507f3b2630944cb8bb6c1d8e01fc617eb2abb'),
  ('2026-12-ten', 5,  'e9653c3380781db86031cefc288ed0e90711821d059d0884d85f1dc50017411f'),
  ('2026-12-ten', 6,  'e8041deb65a58a01d4f25f2509f5b6d75d0d022929b36a8b4952319bfc4245b8'),
  ('2026-12-ten', 7,  '77dfff3bb094ffd44be4d4d4bfec6798bfae82c76741de9090075d0112a51e4f'),
  ('2026-12-ten', 8,  '7ba2fac184a7e292582cec9d71db8df3835fe13b3f536b05ee01e4826ba47e53'),
  ('2026-12-ten', 9,  'f17b444055576d8591eb0fbb7c9ae924aab59146d936d2dfcbb866772a2594cc'),
  ('2026-12-ten', 10, '62900de4af5dae83a534b9219d017ae39e615aa2086e3ec939772adef8509e59')
on conflict (batch, spot) do nothing;

-- Accounts that already exist keep access. Nobody new is grandfathered:
-- this runs once, at migration time, over the users who are already there.
insert into public.fw_invite_members (user_id, email, source)
select id, email, 'existing' from auth.users
on conflict (user_id) do nothing;

-- Normalise exactly like the client: FW-XXXX-XXXX, case/space/dash-proof.
create or replace function public.fw_invite_normalise(p_code text)
returns text language sql immutable as $$
  select case
    when regexp_replace(upper(coalesce(p_code, '')), '[^A-Z0-9]', '', 'g') ~ '^FW[A-Z0-9]{8}$'
    then 'FW-' || substr(regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g'), 3, 4)
              || '-' || substr(regexp_replace(upper(p_code), '[^A-Z0-9]', '', 'g'), 7, 4)
    else ''
  end
$$;

create or replace function public.fw_invite_hash(p_code text)
returns text language sql immutable as $$
  select encode(sha256(convert_to(public.fw_invite_normalise(p_code), 'UTF8')), 'hex')
$$;

create or replace function public.fw_invite_counts()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object(
    'total', 10,
    'used', count(*) filter (where claimed_at is not null),
    'left', 10 - count(*) filter (where claimed_at is not null)
  ) from public.fw_invite_codes where batch = '2026-12-ten'
$$;

-- Is this code real and unused? Safe to ask before signup; reveals nothing
-- beyond what typing the code already proves, and codes are 8 random chars.
create or replace function public.check_invite_code(p_code text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  c public.fw_invite_codes;
  counts jsonb := public.fw_invite_counts();
begin
  if public.fw_invite_normalise(p_code) = '' then
    return jsonb_build_object('valid', false, 'status', 'invalid') || counts;
  end if;
  select * into c from public.fw_invite_codes
   where batch = '2026-12-ten' and code_hash = public.fw_invite_hash(p_code);
  if not found then
    return jsonb_build_object('valid', false, 'status', 'invalid') || counts;
  end if;
  if c.claimed_at is not null then
    return jsonb_build_object('valid', false, 'status', 'used', 'spot', c.spot) || counts;
  end if;
  return jsonb_build_object('valid', true, 'status', 'ok', 'spot', c.spot) || counts;
end $$;

create or replace function public.invite_codes_summary()
returns jsonb language sql stable security definer set search_path to 'public' as $$
  select public.fw_invite_counts()
$$;

create or replace function public.my_invite_status()
returns jsonb language plpgsql stable security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'redeemed', false, 'error', 'not_signed_in')
           || public.fw_invite_counts();
  end if;
  return jsonb_build_object(
    'ok', true,
    'redeemed', exists (select 1 from public.fw_invite_members where user_id = v_uid)
  ) || public.fw_invite_counts();
end $$;

-- Redeem for the signed-in account. Atomic claim; an existing member never
-- burns a second code; a used/invalid code changes nothing.
create or replace function public.redeem_invite_code(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  v_uid uuid := auth.uid();
  v_email text;
  c public.fw_invite_codes;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'not_signed_in') || public.fw_invite_counts();
  end if;
  -- one redeem at a time per account, so a double-tap cannot burn two codes
  perform pg_advisory_xact_lock(hashtext('fw-invite-user:' || v_uid::text));
  if exists (select 1 from public.fw_invite_members where user_id = v_uid) then
    return jsonb_build_object('ok', true, 'already_member', true) || public.fw_invite_counts();
  end if;
  if public.fw_invite_normalise(p_code) = '' then
    return jsonb_build_object('ok', false, 'error', 'invalid') || public.fw_invite_counts();
  end if;
  select email into v_email from auth.users where id = v_uid;
  update public.fw_invite_codes
     set claimed_at = now(), claimed_by = v_uid, claimed_email = v_email
   where batch = '2026-12-ten'
     and code_hash = public.fw_invite_hash(p_code)
     and claimed_at is null
  returning * into c;
  if not found then
    if exists (select 1 from public.fw_invite_codes
                where batch = '2026-12-ten' and code_hash = public.fw_invite_hash(p_code)) then
      return jsonb_build_object('ok', false, 'error', 'used') || public.fw_invite_counts();
    end if;
    return jsonb_build_object('ok', false, 'error', 'invalid') || public.fw_invite_counts();
  end if;
  insert into public.fw_invite_members (user_id, email, source, code_id)
  values (v_uid, v_email, 'code', c.id)
  on conflict (user_id) do nothing;
  return jsonb_build_object('ok', true, 'spot', c.spot) || public.fw_invite_counts();
end $$;

-- Signup: the code travels in user metadata, is claimed in the same
-- transaction as the auth row, and is stripped from stored metadata.
-- No code (email or OAuth) = no account. Existing accounts are untouched.
create or replace function public.fw_enforce_invite_on_signup()
returns trigger language plpgsql security definer set search_path to 'public' as $$
declare
  v_code text := public.fw_invite_normalise(new.raw_user_meta_data ->> 'invite_code');
  c public.fw_invite_codes;
begin
  new.raw_user_meta_data := coalesce(new.raw_user_meta_data, '{}'::jsonb) - 'invite_code';
  if v_code = '' then
    raise exception 'invite_code_required' using errcode = 'P0001';
  end if;
  update public.fw_invite_codes
     set claimed_at = now(), claimed_by = new.id, claimed_email = new.email
   where batch = '2026-12-ten'
     and code_hash = public.fw_invite_hash(v_code)
     and claimed_at is null
  returning * into c;
  if not found then
    if exists (select 1 from public.fw_invite_codes
                where batch = '2026-12-ten' and code_hash = public.fw_invite_hash(v_code)) then
      raise exception 'invite_code_already_used' using errcode = 'P0001';
    end if;
    raise exception 'invite_code_invalid' using errcode = 'P0001';
  end if;
  insert into public.fw_invite_members (user_id, email, source, code_id)
  values (new.id, new.email, 'code', c.id)
  on conflict (user_id) do nothing;
  return new;
end $$;

-- Replace whatever signup trigger the live project had with this one.
do $$
declare t record;
begin
  for t in
    select tg.tgname
      from pg_trigger tg
      join pg_class c on c.oid = tg.tgrelid
      join pg_namespace n on n.oid = c.relnamespace
      join pg_proc p on p.oid = tg.tgfoid
     where n.nspname = 'auth' and c.relname = 'users'
       and p.proname = 'fw_enforce_invite_on_signup'
       and not tg.tgisinternal
  loop
    execute format('drop trigger if exists %I on auth.users', t.tgname);
  end loop;
end $$;

drop trigger if exists fw_invite_signup_trigger on auth.users;
create trigger fw_invite_signup_trigger
  before insert on auth.users
  for each row execute function public.fw_enforce_invite_on_signup();

-- Owner-only release (e.g. an address that never confirmed its email).
-- Takes the plain code; only its hash is ever compared.
create or replace function public.release_invite_code(p_code text)
returns jsonb language plpgsql security definer set search_path to 'public' as $$
declare
  c public.fw_invite_codes;
begin
  update public.fw_invite_codes
     set claimed_at = null, claimed_by = null, claimed_email = null
   where batch = '2026-12-ten' and code_hash = public.fw_invite_hash(p_code)
     and claimed_at is not null
  returning * into c;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_unclaimed')
           || public.fw_invite_counts();
  end if;
  delete from public.fw_invite_members where code_id = c.id and source = 'code';
  return jsonb_build_object('ok', true, 'spot', c.spot) || public.fw_invite_counts();
end $$;

revoke all on function public.fw_invite_normalise(text) from public, anon, authenticated;
revoke all on function public.fw_invite_hash(text) from public, anon, authenticated;
revoke all on function public.fw_invite_counts() from public, anon, authenticated;
revoke all on function public.check_invite_code(text) from public;
revoke all on function public.invite_codes_summary() from public;
revoke all on function public.my_invite_status() from public, anon;
revoke all on function public.redeem_invite_code(text) from public, anon;
revoke all on function public.release_invite_code(text) from public, anon, authenticated;
grant execute on function public.check_invite_code(text) to anon, authenticated;
grant execute on function public.invite_codes_summary() to anon, authenticated;
grant execute on function public.my_invite_status() to authenticated;
grant execute on function public.redeem_invite_code(text) to authenticated;
grant execute on function public.release_invite_code(text) to service_role;

-- Verification: 10 codes, how many claimed, how many members grandfathered.
select
  (select count(*) from public.fw_invite_codes where batch = '2026-12-ten') as codes_total,
  (select count(*) from public.fw_invite_codes
    where batch = '2026-12-ten' and claimed_at is not null) as codes_used,
  (select count(*) from public.fw_invite_members) as members,
  (select count(*) from pg_trigger
    where tgname = 'fw_invite_signup_trigger' and not tgisinternal) as signup_trigger;
