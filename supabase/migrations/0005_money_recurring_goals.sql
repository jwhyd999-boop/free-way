-- ============================================================
-- FREE WAY — recurring movements and money goals (v1)
--
-- Run in the Supabase SQL editor as the project owner. Idempotent.
-- Adds two tables with the same envelope and owner-only RLS as every other
-- synced table (user_id / created_at / updated_at / rev / deleted_at), and the
-- two triggers 0001 gives them.
--
--   money_recurring  a rule that writes a movement on a schedule. The movements
--                    it writes are ordinary money_txns rows; the rule keeps only
--                    its start date and the last date already written.
--   money_goals      a target amount tied to an account. Progress is the real
--                    balance of that account, so nothing is stored for it.
--
-- account_id has no foreign key on purpose: the app creates rows offline and a
-- push can arrive before its account does. The app already handles that order.
--
-- NOT APPLIED. Until it runs, the app keeps working: the pull skips a table that
-- is missing, and rows written meanwhile wait in the sync queue and go up after.
-- ============================================================

create table if not exists public.money_recurring (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  account_id uuid not null,
  kind text not null check (kind in ('in', 'out')),
  amount numeric(14, 2) not null check (amount > 0),
  category text not null default '',
  note text,
  freq text not null check (freq in ('daily', 'weekly', 'monthly')),
  start_on date not null,
  last_on date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz
);

create table if not exists public.money_goals (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null default '',
  target numeric(14, 2) not null check (target > 0),
  account_id uuid not null,
  deadline date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  rev bigint not null default 1,
  deleted_at timestamptz
);

create index if not exists money_recurring_user_updated_idx on public.money_recurring (user_id, updated_at);
create index if not exists money_goals_user_updated_idx on public.money_goals (user_id, updated_at);

do $$
declare
  t text;
  tables text[] := array['money_recurring', 'money_goals'];
begin
  foreach t in array tables loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fw_own_rows on public.%I', t);
    execute format(
      'create policy fw_own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
    execute format('drop trigger if exists fw_touch_updated_at on public.%I', t);
    execute format(
      'create trigger fw_touch_updated_at before update on public.%I for each row execute function public.fw_touch_updated_at()', t);
    execute format('drop trigger if exists fw_rev_bump on public.%I', t);
    execute format(
      'create trigger fw_rev_bump before update on public.%I for each row execute function public.fw_rev_bump()', t);
  end loop;
end $$;

-- Verification: both tables should show RLS on, one policy, two triggers.
select
  c.relname as table_name,
  c.relrowsecurity as rls_on,
  (select count(*) from pg_policy p where p.polrelid = c.oid) as policies,
  (select count(*) from pg_trigger tg where tg.tgrelid = c.oid and not tg.tgisinternal) as triggers
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relname in ('money_recurring', 'money_goals')
order by c.relname;
