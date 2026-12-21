-- supabase/migrations/202612210001_iq_create_client_projects.sql
-- IQ Create: client accounts, script requests, quotes, Paystack payments and film delivery.
-- Adds new iq_create_* tables, two private storage buckets and their policies.
-- Existing tables are not changed. Works in a fresh Supabase project or a shared one.
-- Admins: anyone listed in iq_create_admins, plus (in a shared project) anyone public.is_admin() allows.

-- ---------------------------------------------------------------------------
-- 0. Who counts as an IQ Create admin
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.iq_create_admins enable row level security;
revoke all on table public.iq_create_admins from anon, authenticated;
-- No policies on purpose: only iq_create_is_admin() (security definer) reads this table.
-- Add the team by hand in the SQL editor:
--   insert into public.iq_create_admins (user_id) select id from auth.users where email = 'you@example.com';

create or replace function public.iq_create_is_admin()
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  shared_admin boolean := false;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from public.iq_create_admins where user_id = auth.uid()) then return true; end if;
  -- In a shared project that already has public.is_admin(), honour it too.
  if to_regprocedure('public.is_admin()') is not null then
    execute 'select coalesce(public.is_admin(), false)' into shared_admin;
  end if;
  return shared_admin;
end;
$$;
-- Row-level security policies call this as the signed-in (or anonymous) user, so both roles keep EXECUTE.
-- It only answers "is the caller an admin?" and reveals nothing else.
revoke all on function public.iq_create_is_admin() from public;
grant execute on function public.iq_create_is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- 1. Pricing and turnaround settings (one row, edited in /admin)
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_settings (
  id boolean primary key default true check (id),
  currency text not null default 'NGN',
  block_minutes integer not null default 15 check (block_minutes between 1 and 600),
  block_price_naira integer not null default 50000 check (block_price_naira between 0 and 100000000),
  -- 'per_minute': after the first block, each extra minute costs block_price / block_minutes.
  -- 'whole_blocks': every started block is charged in full.
  billing_mode text not null default 'per_minute' check (billing_mode in ('per_minute', 'whole_blocks')),
  min_billable_minutes integer not null default 15 check (min_billable_minutes between 0 and 600),
  -- Script/idea development fee per block. Placeholder 25,000. NULL = not set (quoted after review).
  script_writing_price_per_block_naira integer default 25000 check (script_writing_price_per_block_naira between 0 and 100000000),
  words_per_minute integer not null default 170 check (words_per_minute between 50 and 1000),
  pages_per_minute numeric(5,2) not null default 1.0 check (pages_per_minute between 0.1 and 10),
  turnaround_base_days integer not null default 3 check (turnaround_base_days between 0 and 365),
  turnaround_days_per_block integer not null default 5 check (turnaround_days_per_block between 0 and 365),
  plans_enabled boolean not null default false,
  revisions_included integer not null default 1 check (revisions_included between 0 and 20),
  -- Approximate rates, only for showing GBP / USD next to naira prices. Edit when they drift.
  approx_ngn_per_gbp numeric(10,2) not null default 1860 check (approx_ngn_per_gbp > 0),
  approx_ngn_per_usd numeric(10,2) not null default 1400 check (approx_ngn_per_usd > 0),
  max_monthly_minutes integer not null default 600 check (max_monthly_minutes between 15 and 100000),
  adaptation_notice text not null default 'We adapt every script for continuity and for what AI can produce well. Some scenes may be changed, shortened or replaced, so the finished film will not match your script word for word.',
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);

insert into public.iq_create_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.iq_create_plan_discounts (
  id uuid primary key default gen_random_uuid(),
  months integer not null check (months between 1 and 24),
  min_monthly_minutes integer not null default 0 check (min_monthly_minutes between 0 and 100000),
  discount_percent numeric(5,2) not null check (discount_percent between 0 and 90),
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null,
  unique (months, min_monthly_minutes)
);

-- Placeholder discounts. Change them in /admin before turning plans on.
insert into public.iq_create_plan_discounts (months, min_monthly_minutes, discount_percent) values
  (1, 60, 5), (3, 30, 10), (3, 60, 15), (6, 60, 20)
on conflict (months, min_monthly_minutes) do nothing;

-- Reuse the touch trigger from 202611160002 (re-created here so this file can run on its own).
create or replace function public.iq_create_touch_updated()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  return new;
end;
$$;

drop trigger if exists iq_create_settings_touch on public.iq_create_settings;
create trigger iq_create_settings_touch before insert or update on public.iq_create_settings
  for each row execute function public.iq_create_touch_updated();
drop trigger if exists iq_create_plan_discounts_touch on public.iq_create_plan_discounts;
create trigger iq_create_plan_discounts_touch before insert or update on public.iq_create_plan_discounts
  for each row execute function public.iq_create_touch_updated();

alter table public.iq_create_settings enable row level security;
alter table public.iq_create_plan_discounts enable row level security;
revoke all on table public.iq_create_settings, public.iq_create_plan_discounts from anon, authenticated;
grant select on table public.iq_create_settings, public.iq_create_plan_discounts to anon, authenticated;
grant update on table public.iq_create_settings to authenticated;
grant insert, update, delete on table public.iq_create_plan_discounts to authenticated;

drop policy if exists "Anyone reads IQ Create settings" on public.iq_create_settings;
create policy "Anyone reads IQ Create settings" on public.iq_create_settings for select to anon, authenticated using (true);
drop policy if exists "Admins update IQ Create settings" on public.iq_create_settings;
create policy "Admins update IQ Create settings" on public.iq_create_settings for update to authenticated
  using ((select public.iq_create_is_admin())) with check ((select public.iq_create_is_admin()));

drop policy if exists "Anyone reads active IQ Create discounts" on public.iq_create_plan_discounts;
create policy "Anyone reads active IQ Create discounts" on public.iq_create_plan_discounts for select to anon, authenticated
  using (is_active or (select public.iq_create_is_admin()));
drop policy if exists "Admins manage IQ Create discounts" on public.iq_create_plan_discounts;
create policy "Admins manage IQ Create discounts" on public.iq_create_plan_discounts for all to authenticated
  using ((select public.iq_create_is_admin())) with check ((select public.iq_create_is_admin()));

-- ---------------------------------------------------------------------------
-- 2. Client profiles (separate from any other app's profiles table)
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '' check (length(full_name) <= 160),
  phone text not null default '' check (length(phone) <= 40),
  company text not null default '' check (length(company) <= 160),
  country text not null default '' check (length(country) <= 80),
  email text not null default '' check (length(email) <= 320),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.iq_create_profiles enable row level security;
revoke all on table public.iq_create_profiles from anon, authenticated;
grant select, insert, update on table public.iq_create_profiles to authenticated;

drop policy if exists "Clients manage own IQ Create profile" on public.iq_create_profiles;
create policy "Clients manage own IQ Create profile" on public.iq_create_profiles for all to authenticated
  using (id = (select auth.uid()) or (select public.iq_create_is_admin()))
  with check (id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. Projects (one request = one project)
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_projects (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  title text not null check (length(trim(title)) between 2 and 160),
  order_type text not null default 'one_off' check (order_type in ('one_off', 'plan')),
  script_source text not null default 'client_script' check (script_source in ('client_script', 'idea')),
  script_text text not null default '' check (length(script_text) <= 400000),
  script_file_path text,
  script_pages integer check (script_pages between 0 and 2000),
  idea_summary text not null default '' check (length(idea_summary) <= 20000),
  target_minutes numeric(8,2) check (target_minutes > 0 and target_minutes <= 100000),
  video_count integer not null default 1 check (video_count between 1 and 1000),
  aspect_ratio text not null default '16:9',
  visual_style text not null default 'Realistic',
  language text not null default 'English',
  voice_and_music text not null default '' check (length(voice_and_music) <= 4000),
  extra_instructions text not null default '' check (length(extra_instructions) <= 10000),
  plan_months integer check (plan_months between 1 and 24),
  monthly_minutes integer check (monthly_minutes between 1 and 100000),
  accepted_adaptation boolean not null default false check (accepted_adaptation),
  -- What the website calculated when the client submitted (for reference only).
  estimate_minutes numeric(8,2),
  estimate_naira integer,
  estimate_days integer,
  -- The team's final quote. Only admins can set these.
  quote_minutes numeric(8,2),
  quote_naira integer check (quote_naira between 0 and 1000000000),
  quote_days integer check (quote_days between 0 and 3650),
  quote_note text not null default '',
  quoted_at timestamptz,
  status text not null default 'in_review' check (status in
    ('in_review', 'quoted', 'paid', 'in_production', 'delivered', 'cancelled')),
  paid_at timestamptz,
  paid_amount_naira integer,
  due_date date
);

create index if not exists iq_create_projects_client_idx on public.iq_create_projects (client_id, created_at desc);
create index if not exists iq_create_projects_status_idx on public.iq_create_projects (status, created_at desc);

-- Keep updated_at fresh, stop clients from writing quote/payment fields, and stamp quoted_at.
create or replace function public.iq_create_projects_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cancelled public.iq_create_projects;
  is_admin_user boolean := coalesce((select public.iq_create_is_admin()), false);
  is_service boolean := coalesce(auth.role(), '') = 'service_role';
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then
    if not is_service then
      new.client_id := auth.uid();
      new.status := 'in_review';
      new.quote_minutes := null; new.quote_naira := null; new.quote_days := null; new.quote_note := '';
      new.quoted_at := null; new.paid_at := null; new.paid_amount_naira := null; new.due_date := null;
    end if;
    return new;
  end if;
  if is_service then return new; end if;
  if not is_admin_user then
    -- Clients may only cancel a project that has not been paid. Nothing else.
    if new.status = 'cancelled' and old.status in ('in_review', 'quoted') then
      cancelled := old;
      cancelled.status := 'cancelled';
      cancelled.updated_at := now();
      return cancelled;
    end if;
    raise exception 'Only the IQ Create team can change this project.';
  end if;
  -- Admins: payment fields stay server-controlled.
  new.paid_at := old.paid_at;
  new.paid_amount_naira := old.paid_amount_naira;
  if new.status = 'paid' and old.status <> 'paid' and old.paid_at is null then
    raise exception 'A project becomes paid only after Paystack confirms the payment.';
  end if;
  if (new.quote_naira is distinct from old.quote_naira or new.quote_days is distinct from old.quote_days
      or new.quote_minutes is distinct from old.quote_minutes) then
    if old.paid_at is not null then
      raise exception 'This project is already paid, so the quote cannot change.';
    end if;
    new.quoted_at := now();
  end if;
  return new;
end;
$$;

-- Trigger function only: nobody needs to call it through the API.
revoke execute on function public.iq_create_projects_guard() from public, anon, authenticated;

drop trigger if exists iq_create_projects_guard on public.iq_create_projects;
create trigger iq_create_projects_guard before insert or update on public.iq_create_projects
  for each row execute function public.iq_create_projects_guard();

alter table public.iq_create_projects enable row level security;
revoke all on table public.iq_create_projects from anon, authenticated;
grant select, insert, update on table public.iq_create_projects to authenticated;

drop policy if exists "Clients read own IQ Create projects" on public.iq_create_projects;
create policy "Clients read own IQ Create projects" on public.iq_create_projects for select to authenticated
  using (client_id = (select auth.uid()) or (select public.iq_create_is_admin()));
drop policy if exists "Clients create IQ Create projects" on public.iq_create_projects;
create policy "Clients create IQ Create projects" on public.iq_create_projects for insert to authenticated
  with check (client_id = (select auth.uid()));
drop policy if exists "Clients and admins update IQ Create projects" on public.iq_create_projects;
create policy "Clients and admins update IQ Create projects" on public.iq_create_projects for update to authenticated
  using (client_id = (select auth.uid()) or (select public.iq_create_is_admin()))
  with check (client_id = (select auth.uid()) or (select public.iq_create_is_admin()));

-- ---------------------------------------------------------------------------
-- 4. Deliverables (finished films) and payments
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_deliverables (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.iq_create_projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  title text not null check (length(trim(title)) between 1 and 200),
  file_path text,
  external_url text check (external_url is null or external_url ~ '^https://'),
  size_bytes bigint,
  check (file_path is not null or external_url is not null)
);
create index if not exists iq_create_deliverables_project_idx on public.iq_create_deliverables (project_id, created_at);

alter table public.iq_create_deliverables enable row level security;
revoke all on table public.iq_create_deliverables from anon, authenticated;
grant select, insert, delete on table public.iq_create_deliverables to authenticated;

drop policy if exists "Clients read own paid IQ Create deliverables" on public.iq_create_deliverables;
create policy "Clients read own paid IQ Create deliverables" on public.iq_create_deliverables for select to authenticated
  using ((select public.iq_create_is_admin()) or exists (
    select 1 from public.iq_create_projects p
    where p.id = project_id and p.client_id = (select auth.uid()) and p.paid_at is not null));
drop policy if exists "Admins add IQ Create deliverables" on public.iq_create_deliverables;
create policy "Admins add IQ Create deliverables" on public.iq_create_deliverables for insert to authenticated
  with check ((select public.iq_create_is_admin()));
drop policy if exists "Admins remove IQ Create deliverables" on public.iq_create_deliverables;
create policy "Admins remove IQ Create deliverables" on public.iq_create_deliverables for delete to authenticated
  using ((select public.iq_create_is_admin()));

create table if not exists public.iq_create_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.iq_create_projects(id) on delete cascade,
  created_at timestamptz not null default now(),
  reference text not null unique,
  amount_kobo bigint not null check (amount_kobo > 0),
  status text not null default 'pending' check (status in ('pending', 'success', 'failed', 'abandoned')),
  mode text not null default 'test' check (mode in ('test', 'live')),
  verified_at timestamptz,
  gateway_response jsonb
);
create index if not exists iq_create_payments_project_idx on public.iq_create_payments (project_id, created_at desc);

alter table public.iq_create_payments enable row level security;
revoke all on table public.iq_create_payments from anon, authenticated;
grant select on table public.iq_create_payments to authenticated;
-- Writes happen only in the iq-create-paystack Edge Function (service role).
drop policy if exists "Clients read own IQ Create payments" on public.iq_create_payments;
create policy "Clients read own IQ Create payments" on public.iq_create_payments for select to authenticated
  using ((select public.iq_create_is_admin()) or exists (
    select 1 from public.iq_create_projects p where p.id = project_id and p.client_id = (select auth.uid())));

-- ---------------------------------------------------------------------------
-- 5. Storage: private buckets for scripts and finished films
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit)
values ('iq-create-scripts', 'iq-create-scripts', false, 20971520)          -- 20 MB
on conflict (id) do nothing;
insert into storage.buckets (id, name, public)
values ('iq-create-films', 'iq-create-films', false)                        -- size limit follows the project setting
on conflict (id) do nothing;

-- Scripts: clients upload to and read from their own folder ({user_id}/...). Admins read all.
drop policy if exists "Clients upload own IQ Create scripts" on storage.objects;
create policy "Clients upload own IQ Create scripts" on storage.objects for insert to authenticated
  with check (bucket_id = 'iq-create-scripts' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "Clients read own IQ Create scripts" on storage.objects;
create policy "Clients read own IQ Create scripts" on storage.objects for select to authenticated
  using (bucket_id = 'iq-create-scripts' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.iq_create_is_admin())));

-- Films: admins upload to {project_id}/...; the paying client can read their project's folder.
drop policy if exists "Admins manage IQ Create films" on storage.objects;
create policy "Admins manage IQ Create films" on storage.objects for all to authenticated
  using (bucket_id = 'iq-create-films' and (select public.iq_create_is_admin()))
  with check (bucket_id = 'iq-create-films' and (select public.iq_create_is_admin()));
drop policy if exists "Clients read own paid IQ Create films" on storage.objects;
create policy "Clients read own paid IQ Create films" on storage.objects for select to authenticated
  using (bucket_id = 'iq-create-films' and exists (
    select 1 from public.iq_create_projects p
    where p.id::text = (storage.foldername(name))[1] and p.client_id = (select auth.uid()) and p.paid_at is not null));

-- ---------------------------------------------------------------------------
-- 6. Sample films shown on the home page (edited in /admin)
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_samples (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 1 and 160),
  category text not null default '' check (length(category) <= 80),
  video_url text not null check (video_url ~ '^https://'),
  poster_url text check (poster_url is null or poster_url ~ '^https://'),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
drop trigger if exists iq_create_samples_touch on public.iq_create_samples;
create trigger iq_create_samples_touch before insert or update on public.iq_create_samples
  for each row execute function public.iq_create_touch_updated();
alter table public.iq_create_samples enable row level security;
revoke all on table public.iq_create_samples from anon, authenticated;
grant select on table public.iq_create_samples to anon, authenticated;
grant insert, update, delete on table public.iq_create_samples to authenticated;
drop policy if exists "Anyone reads active IQ Create samples" on public.iq_create_samples;
create policy "Anyone reads active IQ Create samples" on public.iq_create_samples for select to anon, authenticated
  using (is_active or (select public.iq_create_is_admin()));
drop policy if exists "Admins manage IQ Create samples" on public.iq_create_samples;
create policy "Admins manage IQ Create samples" on public.iq_create_samples for all to authenticated
  using ((select public.iq_create_is_admin())) with check ((select public.iq_create_is_admin()));

-- The payment Edge Function uses the service role.
grant all on table public.iq_create_projects, public.iq_create_payments, public.iq_create_deliverables,
  public.iq_create_settings, public.iq_create_profiles to service_role;
