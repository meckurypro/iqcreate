-- supabase/migrations/202612220001_iq_create_team_roles_samples.sql
-- IQ Create: team roles (superadmin, admin, staff), sample film uploads, softer adaptation notice.
-- Run after 202612210001. Safe to run again.

-- ---------------------------------------------------------------------------
-- 1. Team roles, keyed by email so a role can be given before someone signs up.
--    A role only counts once that email is confirmed on a signed-in account.
-- ---------------------------------------------------------------------------
create table if not exists public.iq_create_team (
  email text primary key check (email = lower(trim(email)) and position('@' in email) > 1),
  role text not null check (role in ('superadmin', 'admin', 'staff')),
  created_at timestamptz not null default now(),
  added_by uuid references auth.users(id) on delete set null
);
alter table public.iq_create_team enable row level security;
revoke all on table public.iq_create_team from anon, authenticated;
-- No policies on purpose: read and changed only through the functions below.

insert into public.iq_create_team (email, role) values ('meckurypro@gmail.com', 'superadmin')
on conflict (email) do update set role = 'superadmin';

-- The caller's team role, or null.
create or replace function public.iq_create_my_role()
returns text language plpgsql stable security definer set search_path = public as $$
declare
  r text;
begin
  if auth.uid() is null then return null; end if;
  select t.role into r
    from public.iq_create_team t
    join auth.users u on lower(u.email) = t.email
   where u.id = auth.uid() and u.email_confirmed_at is not null;
  if r is not null then return r; end if;
  -- Older admin list from the first setup file.
  if exists (select 1 from public.iq_create_admins where user_id = auth.uid()) then return 'admin'; end if;
  return null;
end;
$$;

-- Admin = superadmin or admin. Staff = any team role.
create or replace function public.iq_create_is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.iq_create_my_role() in ('superadmin', 'admin'), false)
$$;
create or replace function public.iq_create_is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select public.iq_create_my_role() is not null
$$;
create or replace function public.iq_create_is_superadmin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.iq_create_my_role() = 'superadmin', false)
$$;

revoke all on function public.iq_create_my_role(), public.iq_create_is_admin(), public.iq_create_is_staff(), public.iq_create_is_superadmin() from public;
-- Row-level security policies call these as the signed-in (or anonymous) user. They only describe the caller.
grant execute on function public.iq_create_my_role(), public.iq_create_is_admin(), public.iq_create_is_staff(), public.iq_create_is_superadmin() to anon, authenticated;

-- Superadmin: list the team.
create or replace function public.iq_create_list_team()
returns table (email text, role text, full_name text, signed_up boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.iq_create_is_superadmin() then raise exception 'Only a superadmin can see the team.'; end if;
  return query
    select t.email, t.role, coalesce(p.full_name, ''), (u.id is not null and u.email_confirmed_at is not null), t.created_at
      from public.iq_create_team t
      left join auth.users u on lower(u.email) = t.email
      left join public.iq_create_profiles p on p.id = u.id
     order by case t.role when 'superadmin' then 0 when 'admin' then 1 else 2 end, t.email;
end;
$$;

-- Superadmin: give someone admin or staff, or remove them (p_role = null).
create or replace function public.iq_create_set_role(p_email text, p_role text)
returns void language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(p_email));
  current_role_value text;
begin
  if not public.iq_create_is_superadmin() then raise exception 'Only a superadmin can change team roles.'; end if;
  if e is null or position('@' in e) < 2 then raise exception 'Enter a valid email address.'; end if;
  if p_role is not null and p_role not in ('admin', 'staff') then raise exception 'Choose admin or staff.'; end if;
  select role into current_role_value from public.iq_create_team where email = e;
  if current_role_value = 'superadmin' then raise exception 'A superadmin can only be changed in the database.'; end if;
  if p_role is null then
    delete from public.iq_create_team where email = e;
  else
    insert into public.iq_create_team (email, role, added_by) values (e, p_role, auth.uid())
    on conflict (email) do update set role = excluded.role, added_by = excluded.added_by;
  end if;
end;
$$;
revoke all on function public.iq_create_list_team(), public.iq_create_set_role(text, text) from public, anon;
grant execute on function public.iq_create_list_team(), public.iq_create_set_role(text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. What staff may do: see requests, clients and scripts, upload films,
--    and move paid projects through production. Prices, quotes, samples and roles stay with admins.
-- ---------------------------------------------------------------------------
create or replace function public.iq_create_projects_guard()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  cancelled public.iq_create_projects;
  chk public.iq_create_projects;
  is_admin_user boolean := coalesce((select public.iq_create_is_admin()), false);
  is_staff_user boolean := coalesce((select public.iq_create_is_staff()), false);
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

  if not is_staff_user then
    -- Clients may only cancel a project that has not been paid.
    if new.status = 'cancelled' and old.status in ('in_review', 'quoted') then
      cancelled := old;
      cancelled.status := 'cancelled';
      cancelled.updated_at := now();
      return cancelled;
    end if;
    raise exception 'Only the IQ Create team can change this project.';
  end if;

  if not is_admin_user then
    -- Staff: production status and delivery date only, on paid projects.
    chk := new;
    chk.status := old.status;
    chk.due_date := old.due_date;
    chk.updated_at := old.updated_at;
    if chk is distinct from old then raise exception 'Staff can only change the production status and delivery date.'; end if;
    if new.status is distinct from old.status then
      if old.paid_at is null or new.status not in ('in_production', 'delivered') then
        raise exception 'Staff can only move paid projects into production or delivered.';
      end if;
    end if;
    return new;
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
revoke execute on function public.iq_create_projects_guard() from public, anon, authenticated;

-- Policies that staff share with admins.
drop policy if exists "Clients manage own IQ Create profile" on public.iq_create_profiles;
create policy "Clients manage own IQ Create profile" on public.iq_create_profiles for all to authenticated
  using (id = (select auth.uid()) or (select public.iq_create_is_staff()))
  with check (id = (select auth.uid()));

drop policy if exists "Clients read own IQ Create projects" on public.iq_create_projects;
create policy "Clients read own IQ Create projects" on public.iq_create_projects for select to authenticated
  using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));
drop policy if exists "Clients and admins update IQ Create projects" on public.iq_create_projects;
create policy "Clients and admins update IQ Create projects" on public.iq_create_projects for update to authenticated
  using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()))
  with check (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));

drop policy if exists "Clients read own paid IQ Create deliverables" on public.iq_create_deliverables;
create policy "Clients read own paid IQ Create deliverables" on public.iq_create_deliverables for select to authenticated
  using ((select public.iq_create_is_staff()) or exists (
    select 1 from public.iq_create_projects p
    where p.id = project_id and p.client_id = (select auth.uid()) and p.paid_at is not null));
drop policy if exists "Admins add IQ Create deliverables" on public.iq_create_deliverables;
create policy "Admins add IQ Create deliverables" on public.iq_create_deliverables for insert to authenticated
  with check ((select public.iq_create_is_staff()));
drop policy if exists "Admins remove IQ Create deliverables" on public.iq_create_deliverables;
create policy "Admins remove IQ Create deliverables" on public.iq_create_deliverables for delete to authenticated
  using ((select public.iq_create_is_staff()));

drop policy if exists "Clients read own IQ Create payments" on public.iq_create_payments;
create policy "Clients read own IQ Create payments" on public.iq_create_payments for select to authenticated
  using ((select public.iq_create_is_staff()) or exists (
    select 1 from public.iq_create_projects p where p.id = project_id and p.client_id = (select auth.uid())));

drop policy if exists "Clients read own IQ Create scripts" on storage.objects;
create policy "Clients read own IQ Create scripts" on storage.objects for select to authenticated
  using (bucket_id = 'iq-create-scripts' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.iq_create_is_staff())));
drop policy if exists "Admins manage IQ Create films" on storage.objects;
create policy "Admins manage IQ Create films" on storage.objects for all to authenticated
  using (bucket_id = 'iq-create-films' and (select public.iq_create_is_staff()))
  with check (bucket_id = 'iq-create-films' and (select public.iq_create_is_staff()));

-- ---------------------------------------------------------------------------
-- 3. Sample films: uploads to a public bucket, any aspect ratio
-- ---------------------------------------------------------------------------
alter table public.iq_create_samples add column if not exists aspect_ratio text not null default '16:9'
  check (aspect_ratio ~ '^[0-9]+(\.[0-9]+)?:[0-9]+(\.[0-9]+)?$');
alter table public.iq_create_samples add column if not exists description text not null default '' check (length(description) <= 600);
alter table public.iq_create_samples add column if not exists video_path text;
alter table public.iq_create_samples add column if not exists poster_path text;

insert into storage.buckets (id, name, public) values ('iq-create-samples', 'iq-create-samples', true)
on conflict (id) do update set public = true;
drop policy if exists "Admins manage IQ Create sample files" on storage.objects;
create policy "Admins manage IQ Create sample files" on storage.objects for all to authenticated
  using (bucket_id = 'iq-create-samples' and (select public.iq_create_is_admin()))
  with check (bucket_id = 'iq-create-samples' and (select public.iq_create_is_admin()));

-- ---------------------------------------------------------------------------
-- 4. The adaptation notice says we may adapt, not that we will
-- ---------------------------------------------------------------------------
alter table public.iq_create_settings alter column adaptation_notice set default
  'We may adapt parts of your script for continuity, or where AI can''t produce a scene well. If we do, we''ll tell you what changed, so the finished film may not match your script word for word.';
update public.iq_create_settings
   set adaptation_notice = 'We may adapt parts of your script for continuity, or where AI can''t produce a scene well. If we do, we''ll tell you what changed, so the finished film may not match your script word for word.'
 where adaptation_notice like 'We adapt every script%';
