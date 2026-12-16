-- ============================================================
-- FREE WAY — tighten the money tables' RLS role (v1)
--
-- Run in the Supabase SQL editor as the project owner. Idempotent.
--
-- After 0001 the verification showed every table with exactly one policy,
-- but three of them (money_accounts, money_budgets, money_txns) grant to the
-- `public` role instead of `authenticated`. It is not a leak today, because an
-- anonymous request has no auth.uid() and the predicate evaluates to null, but
-- a policy should not lean on that. This replaces those three with the same
-- predicate, scoped to signed-in users only.
--
-- Nothing else is touched: the other eight tables already target authenticated.
-- ============================================================

do $$
declare
  t text;
  p record;
  tables text[] := array['money_accounts', 'money_budgets', 'money_txns'];
begin
  foreach t in array tables loop
    if to_regclass(format('public.%I', t)) is null then
      raise notice 'skip %: table does not exist', t;
      continue;
    end if;

    -- drop whatever policy currently sits on this table
    for p in
      select pol.polname
      from pg_policy pol
      join pg_class c on c.oid = pol.polrelid
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname = t
    loop
      execute format('drop policy %I on public.%I', p.polname, t);
      raise notice 'dropped policy % on %', p.polname, t;
    end loop;

    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists fw_own_rows on public.%I', t);
    execute format(
      'create policy fw_own_rows on public.%I for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid())', t);
  end loop;
end $$;

-- Verification: every table should now be authenticated-only, one policy each.
select
  p.tablename,
  p.policyname,
  p.roles::text as roles,
  p.cmd,
  p.qual,
  p.with_check
from pg_policies p
where p.schemaname = 'public'
  and p.tablename in ('money_accounts', 'money_budgets', 'money_txns')
order by p.tablename;
