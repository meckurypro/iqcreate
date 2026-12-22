-- supabase/migrations/202612220005_iq_create_quote_plans.sql
-- IQ Create: quotes carry a suggested plan (videos, lengths, delivery days). The client may adjust the
-- spacing and dates, or add minutes, and accept. The server prices the new plan with the same formula as
-- the website, keeping any adjustment the team made to the formula price. Safe to run again.

alter table public.iq_create_projects
  add column if not exists quote_plan jsonb
    check (quote_plan is null or (jsonb_typeof(quote_plan) = 'array' and jsonb_array_length(quote_plan) between 1 and 100)),
  add column if not exists client_changed_plan boolean not null default false,
  -- The plan and price the team sent. Client changes are priced against these.
  add column if not exists team_plan jsonb,
  add column if not exists team_quote_naira integer;

-- The guard: new quote columns, and the client's plan change path.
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
      new.quote_plan := null; new.client_changed_plan := false; new.team_plan := null; new.team_quote_naira := null;
    end if;
    return new;
  end if;
  if is_service then return new; end if;
  -- The client's plan change, made only through iq_create_change_plan, which prices it on the server.
  if coalesce(current_setting('iq_create.client_plan', true), '') = 'on' then return new; end if;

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
  -- A new quote from the team starts again from its own price.
  if new.quote_naira is distinct from old.quote_naira or new.quote_plan is distinct from old.quote_plan then
    new.client_changed_plan := false;
    new.team_plan := new.quote_plan;
    new.team_quote_naira := new.quote_naira;
  end if;
  return new;
end;
$$;

revoke execute on function public.iq_create_projects_guard() from public, anon, authenticated;

-- Straight line between [x, y] points (sorted by x); flat before the first and after the last.
create or replace function public.iq_create_along(points jsonb, x numeric)
returns numeric language plpgsql immutable set search_path = public as $$
declare
  pts jsonb;
  n int;
  i int;
  x1 numeric; y1 numeric; x2 numeric; y2 numeric;
begin
  select coalesce(jsonb_agg(e order by (e->>0)::numeric), '[]'::jsonb) into pts from jsonb_array_elements(coalesce(points, '[]'::jsonb)) e;
  n := jsonb_array_length(pts);
  if n = 0 then return 0; end if;
  x1 := (pts->0->>0)::numeric; y1 := (pts->0->>1)::numeric;
  if x <= x1 then return y1; end if;
  for i in 1 .. n - 1 loop
    x2 := (pts->i->>0)::numeric; y2 := (pts->i->>1)::numeric;
    if x <= x2 then
      return y1 + (y2 - y1) * (x - x1) / (case when x2 - x1 = 0 then 1 else x2 - x1 end);
    end if;
    x1 := x2; y1 := y2;
  end loop;
  return y1;
end;
$$;

-- The website's pricing formula (src/settings.ts quoteOrder), on the server.
create or replace function public.iq_create_price_plan(p_plan jsonb, p_source text)
returns table (total numeric, minutes numeric, last_day int, standard numeric)
language plpgsql security definer set search_path = public as $$
declare
  st public.iq_create_settings;
  v record;
  prev_days int := null;
  cum numeric := 0;
  tot_min numeric;
  m numeric;
  last_pt jsonb;
  production numeric;
  writing numeric;
  std_total numeric;
  vol numeric;
  std int;
  fast int;
  d int;
  pct numeric;
  sum_price numeric := 0;
  max_day int := 0;
begin
  select * into st from public.iq_create_settings where id;
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) = 0 then
    raise exception 'The plan needs at least one video.';
  end if;
  if jsonb_array_length(p_plan) > 100 then raise exception 'A plan can have at most 100 videos.'; end if;

  select sum(greatest(st.min_order_minutes, coalesce((e->>'minutes')::numeric, 0))) into tot_min from jsonb_array_elements(p_plan) e;
  m := greatest(tot_min, st.min_order_minutes);
  select e into last_pt from jsonb_array_elements(st.price_ladder) e order by (e->>0)::numeric desc limit 1;
  if m <= (last_pt->>0)::numeric then production := public.iq_create_along(st.price_ladder, m);
  else production := (last_pt->>1)::numeric + (m - (last_pt->>0)::numeric) * st.extra_per_minute_naira; end if;
  production := round(production / 100) * 100;
  if p_source = 'idea' then
    if st.writing_percent is null then writing := 0;
    else writing := round(greatest(st.writing_min_naira, production * st.writing_percent / 100) / 100) * 100; end if;
  else writing := 0; end if;
  std_total := production + writing;
  select coalesce(max((e->>1)::numeric), 0) into vol from jsonb_array_elements(st.volume_discounts) e where tot_min >= (e->>0)::numeric;

  for v in
    select ord::int as i, greatest(st.min_order_minutes, coalesce((e->>'minutes')::numeric, 0)) as minutes, round(coalesce((e->>'days')::numeric, 0))::int as days
      from jsonb_array_elements(p_plan) with ordinality as t(e, ord)
     order by 3, 1
  loop
    if prev_days is null or prev_days <> v.days then
      cum := cum + (select sum(greatest(st.min_order_minutes, coalesce((x->>'minutes')::numeric, 0))) from jsonb_array_elements(p_plan) x
                     where round(coalesce((x->>'days')::numeric, 0))::int = v.days);
      prev_days := v.days;
    end if;
    std := st.turnaround_base_days + ceil(greatest(0, cum - st.turnaround_base_minutes) / st.turnaround_step_minutes - 0.000000001)::int * st.turnaround_days_per_step;
    fast := least(std, greatest(1, ceil(cum / st.rush_minutes_per_day - 0.000000001)::int));
    d := least(st.max_lead_days, greatest(fast, case when v.days > 0 then v.days else std end));
    if d < std then
      pct := round(st.rush_rate * (std::numeric / d - 1) * 1000) / 10 - vol;
    else
      pct := -least(st.max_discount_percent, round((greatest(0, greatest(0, public.iq_create_along(st.lead_discounts, d)) - greatest(0, public.iq_create_along(st.lead_discounts, std))) + vol) * 10) / 10);
    end if;
    sum_price := sum_price + (std_total * v.minutes / tot_min) * (1 + pct / 100);
    max_day := greatest(max_day, d);
  end loop;

  total := round(sum_price / 100) * 100;
  minutes := tot_min;
  last_day := max_day;
  standard := std_total;
  return next;
end;
$$;
revoke all on function public.iq_create_price_plan(jsonb, text) from public, anon;
grant execute on function public.iq_create_price_plan(jsonb, text) to authenticated;
revoke all on function public.iq_create_along(jsonb, numeric) from public, anon;
grant execute on function public.iq_create_along(jsonb, numeric) to authenticated;

-- The client changes the quoted plan. The price follows the formula, scaled by any adjustment the team
-- made to the formula price when quoting. Total minutes can go up, not down, because the script sets them.
create or replace function public.iq_create_change_plan(p_project uuid, p_plan jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  p public.iq_create_projects;
  team record;
  new_price record;
  factor numeric := 1;
  price numeric;
begin
  select * into p from public.iq_create_projects where id = p_project for update;
  if not found or p.client_id is distinct from auth.uid() then raise exception 'Project not found.'; end if;
  if p.status <> 'quoted' or p.paid_at is not null then raise exception 'This quote can no longer be changed.'; end if;
  if p.team_plan is null or p.team_quote_naira is null then raise exception 'This quote has no plan to change. Message us instead.'; end if;

  select * into team from public.iq_create_price_plan(p.team_plan, p.script_source);
  select * into new_price from public.iq_create_price_plan(p_plan, p.script_source);
  if new_price.minutes < team.minutes - 0.01 then
    raise exception 'The total length can''t be shorter than % minutes, because your script sets it.', round(team.minutes, 1);
  end if;
  -- Keep any change the team made to the formula price.
  if team.total > 0 then factor := p.team_quote_naira / team.total; end if;
  price := round(new_price.total * factor / 100) * 100;

  perform set_config('iq_create.client_plan', 'on', true);
  update public.iq_create_projects
     set quote_plan = p_plan, quote_naira = price, quote_days = new_price.last_day, quote_minutes = new_price.minutes,
         client_changed_plan = (p_plan is distinct from p.team_plan)
   where id = p.id;
  perform set_config('iq_create.client_plan', '', true);
  return price;
end;
$$;
revoke all on function public.iq_create_change_plan(uuid, jsonb) from public, anon;
grant execute on function public.iq_create_change_plan(uuid, jsonb) to authenticated;
