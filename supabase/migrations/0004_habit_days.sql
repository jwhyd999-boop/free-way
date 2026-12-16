-- ============================================================
-- FREE WAY — habits.days (v1)
--
-- Run in the Supabase SQL editor as the project owner. Idempotent.
-- Adds the weekdays a habit is scheduled for (JS getDay: 0 Sunday .. 6 Saturday).
-- Null or empty means flexible: the habit is due every day.
--
-- APPLIED 2026-12-16 on project cmebnrzqdfkqvolnpyvu (free-way), from the SQL
-- editor. Verified: information_schema shows habits.days as ARRAY.
-- ============================================================
alter table public.habits add column if not exists days smallint[];

select column_name, data_type from information_schema.columns
where table_schema = 'public' and table_name = 'habits' and column_name = 'days';
