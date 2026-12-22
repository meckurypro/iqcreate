-- supabase/migrations/202612220004_iq_create_price_ladder_urgency.sql
-- IQ Create: one price system for one-off films and packages.
-- Base price from a ladder of (minutes, naira) points for the order's total minutes; clients pick a delivery
-- day for each video. Sooner than standard costs more, later earns a lead-time discount. Replaces monthly plans.
-- Safe to run again.
alter table public.iq_create_settings
  add column if not exists price_ladder jsonb not null default '[[0.5,10000],[1,14000],[2,15000],[3,25000],[5,40000],[10,80000],[15,100000]]'::jsonb
    check (jsonb_typeof(price_ladder) = 'array' and jsonb_array_length(price_ladder) between 1 and 30),
  add column if not exists extra_per_minute_naira integer not null default 4000 check (extra_per_minute_naira between 0 and 10000000),
  add column if not exists writing_percent numeric(5,2) default 25 check (writing_percent between 0 and 500),
  add column if not exists writing_min_naira integer not null default 5000 check (writing_min_naira between 0 and 10000000),
  add column if not exists rush_minutes_per_day numeric(6,2) not null default 10 check (rush_minutes_per_day between 0.5 and 1000),
  add column if not exists rush_rate numeric(5,2) not null default 0.4 check (rush_rate between 0 and 10),
  add column if not exists lead_discounts jsonb not null default '[[7,0],[14,8],[30,20],[60,35],[90,50]]'::jsonb
    check (jsonb_typeof(lead_discounts) = 'array' and jsonb_array_length(lead_discounts) <= 30),
  add column if not exists volume_discounts jsonb not null default '[[30,3],[60,5],[120,8]]'::jsonb
    check (jsonb_typeof(volume_discounts) = 'array' and jsonb_array_length(volume_discounts) <= 30),
  add column if not exists max_discount_percent numeric(5,2) not null default 55 check (max_discount_percent between 0 and 90),
  add column if not exists max_lead_days integer not null default 180 check (max_lead_days between 7 and 730);

update public.iq_create_settings set plans_enabled = false where id;

-- Each order keeps the videos and delivery days the client chose: [{"minutes": 5, "days": 30}, ...]
alter table public.iq_create_projects add column if not exists delivery_plan jsonb
  check (delivery_plan is null or (jsonb_typeof(delivery_plan) = 'array' and jsonb_array_length(delivery_plan) between 1 and 100));
