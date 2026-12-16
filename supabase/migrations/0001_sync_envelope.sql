-- ============================================================
-- FREE WAY — sync envelope (idempotent)
--
-- Run once in the Supabase SQL editor (project cmebnrzqdfkqvolnpyvu),
-- as the project owner. Nothing here drops or renames a column, and
-- running it twice is safe.
--
-- What it gives the client:
--   updated_at  a server timestamp on every row, so "who wins" is decided
--               by the server's clock, not the phone's
--   rev         a monotonic counter per row, for debugging and for a later
--               cursor-based pull
--   deleted_at  a tombstone column everywhere, so a delete can travel
--
-- The client (src/data/sync/merge.ts) already decides by updated_at; this
-- script is what makes that value trustworthy.
-- ============================================================

-- 1. The tables the app syncs.
do $$
declare
  t text;
  tables text[] := array[
    'tasks', 'notes', 'calendar_events', 'habits', 'habit_logs', 'settings',
    'attachments', 'templates', 'money_accounts', 'money_txns', 'money_budgets'
  ];
begin
  foreach t in array tables loop
    -- the table may not exist in a fresh project: skip it instead of failing
    if to_regclass(format('public.%I', t)) is null then
      raise notice 'skip %, table does not exist', t;
      continue;
    end if;

    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists rev bigint not null default 0', t);
    execute format('alter table public.%I add column if not exists deleted_at timestamptz', t);
    execute format('alter table public.%I add column if not exists user_id uuid default auth.uid()', t);

    -- rows written before this script get a real timestamp
    execute format(
      'update public.%I set updated_at = coalesce(updated_at, created_at, now()) where updated_at is null', t);
  end loop;
end $$;

-- 2. Keep updated_at and rev correct even for a client that does not send them.
create or replace function public.fw_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  new.rev := coalesce(old.rev, 0) + 1;
  return new;
end $$;

do $$
declare
  t text;
  tables text[] := array[
    'tasks', 'notes', 'calendar_events', 'habits', 'habit_logs', 'settings',
    'attachments', 'templates', 'money_accounts', 'money_txns', 'money_budgets'
  ];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is null then
      continue;
    end if;
    execute format('drop trigger if exists fw_touch_row on public.%I', t);
    execute format('create trigger fw_touch_row before update on public.%I for each row execute function public.fw_touch()', t);
  end loop;
end $$;

-- 3. Row level security: every row belongs to one user, and only that user
--    can read or write it. Existing policies with other names are left alone;
--    this only makes sure the standard one is present.
do $$
declare
  t text;
  tables text[] := array[
    'tasks', 'notes', 'calendar_events', 'habits', 'habit_logs', 'settings',
    'attachments', 'templates', 'money_accounts', 'money_txns', 'money_budgets'
  ];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is null then
      continue;
    end if;
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fw_own_rows on public.%I', t);
    execute format(
      'create policy fw_own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- 4. Indexes the pull uses.
do $$
declare
  t text;
  tables text[] := array[
    'tasks', 'notes', 'calendar_events', 'habits', 'habit_logs', 'attachments',
    'templates', 'money_accounts', 'money_txns', 'money_budgets'
  ];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is null then
      continue;
    end if;
    execute format('create index if not exists %I on public.%I (user_id, updated_at desc)', t || '_user_updated_idx', t);
  end loop;
end $$;

-- 5. Verification: every table should report the three columns and a policy.
select
  c.relname as table_name,
  bool_or(a.attname = 'updated_at') as has_updated_at,
  bool_or(a.attname = 'rev') as has_rev,
  bool_or(a.attname = 'deleted_at') as has_deleted_at,
  bool_or(a.attname = 'user_id') as has_user_id,
  (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as policy_count
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
left join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
where c.relkind = 'r'
  and c.relname in ('tasks','notes','calendar_events','habits','habit_logs','settings',
                    'attachments','templates','money_accounts','money_txns','money_budgets')
group by c.relname
order by c.relname;
