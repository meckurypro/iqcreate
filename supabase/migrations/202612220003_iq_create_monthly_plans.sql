-- supabase/migrations/202612220003_iq_create_monthly_plans.sql
-- IQ Create: monthly plans, paid upfront. The discount comes off the one-off price.
-- Bigger monthly bundles and longer upfront commitments earn more. Plans need at least 15 minutes a month.
-- Safe to run again (no rows are deleted; older tiers are overwritten or switched off).
insert into public.iq_create_plan_discounts (months, min_monthly_minutes, discount_percent) values
  (1, 15, 5), (1, 30, 8), (1, 60, 12), (1, 120, 15), (3, 15, 10), (3, 30, 13), (3, 60, 17), (3, 120, 20), (6, 15, 15), (6, 30, 18), (6, 60, 22), (6, 120, 25)
on conflict (months, min_monthly_minutes) do update set discount_percent = excluded.discount_percent, is_active = true;
update public.iq_create_plan_discounts set is_active = false
 where (months, min_monthly_minutes) not in ((1, 15), (1, 30), (1, 60), (1, 120), (3, 15), (3, 30), (3, 60), (3, 120), (6, 15), (6, 30), (6, 60), (6, 120));
update public.iq_create_settings set plans_enabled = true where id;
