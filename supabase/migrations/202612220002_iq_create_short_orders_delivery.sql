-- supabase/migrations/202612220002_iq_create_short_orders_delivery.sql
-- IQ Create: short orders from 30 seconds, a ₦10,000 smallest charge, and faster delivery.
-- Price: ₦50,000 per 15 minutes, counted per minute, with every order charged for at least 3 minutes (₦10,000).
-- Delivery: 3 days covers up to 15 minutes; each extra 5 minutes, or part of 5, adds 1 day.
-- Safe to run again.
alter table public.iq_create_settings add column if not exists min_order_minutes numeric(5,2) not null default 0.5
  check (min_order_minutes between 0.1 and 600);
alter table public.iq_create_settings add column if not exists turnaround_base_minutes integer not null default 15
  check (turnaround_base_minutes between 0 and 10000);
alter table public.iq_create_settings add column if not exists turnaround_step_minutes integer not null default 5
  check (turnaround_step_minutes between 1 and 10000);
alter table public.iq_create_settings add column if not exists turnaround_days_per_step integer not null default 1
  check (turnaround_days_per_step between 0 and 365);
alter table public.iq_create_settings alter column min_billable_minutes set default 3;

update public.iq_create_settings
   set min_billable_minutes = 3, min_order_minutes = 0.5,
       turnaround_base_days = 3, turnaround_base_minutes = 15, turnaround_step_minutes = 5, turnaround_days_per_step = 1
 where id;
