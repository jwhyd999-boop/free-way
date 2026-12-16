-- ============================================================
-- FREE WAY — the projects table (v1)
--
-- Run in the Supabase SQL editor as the project owner. Idempotent.
--
-- Projects never had a server table: a board lived on one device and never
-- came back on another. This adds the table with the same envelope every other
-- synced table uses (user_id / updated_at / rev / deleted_at), the same
-- owner-only RLS, and the two triggers from 0001.
--
-- APPLIED 2026-12-16 on project cmebnrzqdfkqvolnpyvu (free-way), from the SQL
-- editor, as the project owner. Verified after the run: the table exists, RLS is
-- on, there is exactly one policy, and both triggers are attached.
-- ============================================================

create table if not exists public.projects (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  emoji text not null default '',
  color text not null default '',
  description text not null default '',
  -- the board's columns: [{ id, title, status, limit? }]
  columns jsonb not null default '[]'::jsonb,
  archived boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz
);

create index if not exists projects_user_updated_idx on public.projects (user_id, updated_at);

-- owner-only, signed-in users, exactly like the other synced tables
alter table public.projects enable row level security;
drop policy if exists fw_own_rows on public.projects;
create policy fw_own_rows on public.projects
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- the same two triggers 0001 gives every synced table
drop trigger if exists fw_touch_updated_at on public.projects;
create trigger fw_touch_updated_at before update on public.projects
  for each row execute function public.fw_touch_updated_at();

drop trigger if exists fw_rev_bump on public.projects;
create trigger fw_rev_bump before update on public.projects
  for each row execute function public.fw_rev_bump();

-- Verification: one policy, two triggers, RLS on.
select
  c.relname as table_name,
  c.relrowsecurity as rls_on,
  (select count(*) from pg_policy p where p.polrelid = c.oid) as policies,
  (select count(*) from pg_trigger tg where tg.tgrelid = c.oid and not tg.tgisinternal) as triggers
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname = 'projects';
