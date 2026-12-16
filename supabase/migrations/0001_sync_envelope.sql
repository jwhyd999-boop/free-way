-- ============================================================
-- FREE WAY — sync envelope (v2, corrected against the live schema)
--
-- Run in the Supabase SQL editor (project cmebnrzqdfkqvolnpyvu) as the
-- project owner. Idempotent: running it twice is safe.
--
-- v1 failed and rolled back: it back-filled updated_at from created_at on
-- money_txns, which has no created_at column. There is no back-fill here at
-- all: the columns are added NOT NULL DEFAULT now(), so they cannot be null.
--
-- What the live database already had when this was written (16 Dec 2026):
--   created_at   missing in: habits, money_budgets, money_txns
--   updated_at   missing in: attachments, habit_logs, money_accounts,
--                            money_budgets, money_txns
--   deleted_at   missing in: habits, habit_logs, settings, templates
--   rev          missing in all 11 tables
--   user_id      present in all 11, every table already has at least one policy
--   touch triggers already on: tasks, notes, calendar_events, habits, settings,
--                            templates (tasks_touch, notes_touch, cal_touch, ...)
--
-- So this script:
--   * adds the missing columns and touches nothing else,
--   * adds a rev counter trigger everywhere (one job, one function),
--   * adds an updated_at trigger ONLY on the five tables that have none,
--     so the existing *_touch triggers are left exactly as they are,
--   * creates no policies: every table already has one, and adding a second
--     could only widen access. Verification at the end reports them instead.
-- ============================================================

-- 1. Columns. No back-fill: a NOT NULL DEFAULT column is never null.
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
      raise notice 'skip %: table does not exist', t;
      continue;
    end if;

    execute format('alter table public.%I add column if not exists updated_at timestamptz not null default now()', t);
    execute format('alter table public.%I add column if not exists rev bigint not null default 0', t);
    execute format('alter table public.%I add column if not exists deleted_at timestamptz', t);
  end loop;
end $$;

-- 2. rev: a monotonic counter per row, bumped on every update.
create or replace function public.fw_rev_bump() returns trigger
language plpgsql as $$
begin
  new.rev := coalesce(old.rev, 0) + 1;
  return new;
end $$;

-- 3. updated_at: only for the tables that have no touch trigger of their own.
create or replace function public.fw_touch_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare
  t text;
  -- the five tables that came without an updated_at trigger
  tables text[] := array['attachments', 'habit_logs', 'money_accounts', 'money_budgets', 'money_txns'];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is null then
      raise notice 'skip %: table does not exist', t;
      continue;
    end if;
    execute format('drop trigger if exists fw_touch_updated_at on public.%I', t);
    execute format(
      'create trigger fw_touch_updated_at before update on public.%I for each row execute function public.fw_touch_updated_at()', t);
  end loop;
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
    execute format('drop trigger if exists fw_rev_bump on public.%I', t);
    execute format(
      'create trigger fw_rev_bump before update on public.%I for each row execute function public.fw_rev_bump()', t);
  end loop;
end $$;

-- 4. Indexes for the incremental pull. user_id exists on every table.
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
    execute format(
      'create index if not exists %I on public.%I (user_id, updated_at desc)', t || '_user_updated_idx', t);
  end loop;
end $$;

-- 5. Verification. Every row should read has_updated_at / has_rev = true,
--    a positive policy count, and the trigger count it should have.
select
  c.relname as table_name,
  bool_or(a.attname = 'updated_at') as has_updated_at,
  bool_or(a.attname = 'rev') as has_rev,
  bool_or(a.attname = 'deleted_at') as has_deleted_at,
  bool_or(a.attname = 'user_id') as has_user_id,
  (select count(*) from pg_policies p
     where p.schemaname = 'public' and p.tablename = c.relname) as policies,
  (select count(*) from pg_trigger tg
     where tg.tgrelid = c.oid and not tg.tgisinternal
       and tg.tgname in ('fw_rev_bump', 'fw_touch_updated_at', 'tasks_touch', 'notes_touch',
                         'cal_touch', 'habits_touch', 'settings_touch', 'templates_touch')) as touch_triggers
from pg_class c
join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public'
left join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
where c.relkind = 'r'
  and c.relname in ('tasks','notes','calendar_events','habits','habit_logs','settings',
                    'attachments','templates','money_accounts','money_txns','money_budgets')
group by c.relname, c.oid
order by c.relname;
