-- supabase/migrations/202612240001_iq_create_effort_thumbnails.sql
-- IQ Create: price by length first, plus main characters, styled scenes and locations; thumbnails for films.
-- Mirrors src/settings.ts quoteOrder. Safe to run again.

-- 1. Settings (edited in /admin Prices)
alter table public.iq_create_settings
  add column if not exists cast_included integer not null default 2 check (cast_included >= 0),
  add column if not exists cast_price_naira integer not null default 3000 check (cast_price_naira >= 0),
  add column if not exists styled_scenes_included integer not null default 4 check (styled_scenes_included >= 0),
  add column if not exists styled_scene_price_naira integer not null default 1000 check (styled_scene_price_naira >= 0),
  add column if not exists locations_included integer not null default 2 check (locations_included >= 0),
  add column if not exists location_price_naira integer not null default 2000 check (location_price_naira >= 0),
  add column if not exists thumbnail_price_naira integer not null default 1000 check (thumbnail_price_naira >= 0),
  add column if not exists free_thumbnail_every_naira integer not null default 70000 check (free_thumbnail_every_naira >= 1);

-- 2. Projects: what is being made, the thumbnail box, and the counts the price uses.
alter table public.iq_create_projects
  add column if not exists project_kind text not null default 'film'
    check (project_kind in ('film', 'series', 'music_video', 'advert', 'podcast', 'other')),
  add column if not exists wants_thumbnail boolean not null default false,
  add column if not exists cast_count integer check (cast_count is null or cast_count between 0 and 999),
  add column if not exists styled_scene_count integer check (styled_scene_count is null or styled_scene_count between 0 and 999),
  add column if not exists location_count integer check (location_count is null or location_count between 0 and 999);

-- 3. Deliverables: a thumbnail image per film, stored in the films bucket under <project id>/thumbs/.
alter table public.iq_create_deliverables
  add column if not exists thumbnail_path text check (thumbnail_path is null or char_length(thumbnail_path) <= 400);
grant update (thumbnail_path) on table public.iq_create_deliverables to authenticated;
-- The existing "Staff set IQ Create film lengths" update policy covers team accounts; column grants limit what changes.

-- 4. The website's pricing formula with the extras, on the server.
create or replace function public.iq_create_price_order(p_plan jsonb, p_source text, p_cast integer, p_scenes integer, p_locations integer, p_thumbs boolean)
returns table (total numeric, minutes numeric, last_day int, standard numeric, job numeric)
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
  effort numeric;
  std_total numeric;
  vol numeric;
  std int;
  fast int;
  d int;
  pct numeric;
  sum_price numeric := 0;
  max_day int := 0;
  n_videos int;
  free_thumbs int;
begin
  select * into st from public.iq_create_settings where id;
  if p_plan is null or jsonb_typeof(p_plan) <> 'array' or jsonb_array_length(p_plan) = 0 then
    raise exception 'The plan needs at least one video.';
  end if;
  if jsonb_array_length(p_plan) > 100 then raise exception 'A plan can have at most 100 videos.'; end if;
  n_videos := jsonb_array_length(p_plan);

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
  effort := greatest(0, coalesce(p_cast, 0) - st.cast_included) * st.cast_price_naira
          + greatest(0, coalesce(p_scenes, 0) - st.styled_scenes_included) * st.styled_scene_price_naira
          + greatest(0, coalesce(p_locations, 0) - st.locations_included) * st.location_price_naira;
  std_total := production + writing + effort;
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

  job := round(sum_price / 100) * 100;
  total := job;
  if coalesce(p_thumbs, false) then
    free_thumbs := least(n_videos, floor(job / greatest(1, st.free_thumbnail_every_naira))::int);
    total := total + (n_videos - free_thumbs) * st.thumbnail_price_naira;
  end if;
  minutes := tot_min;
  last_day := max_day;
  standard := std_total;
  return next;
end;
$$;
revoke all on function public.iq_create_price_order(jsonb, text, integer, integer, integer, boolean) from public, anon;
grant execute on function public.iq_create_price_order(jsonb, text, integer, integer, integer, boolean) to authenticated;

-- 5. The client's plan change now prices with the project's extras.
create or replace function public.iq_create_change_plan(p_project uuid, p_plan jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare
  p public.iq_create_projects;
  team record;
  new_price record;
  factor numeric := 1;
  price numeric;
  thumbs boolean;
begin
  select * into p from public.iq_create_projects where id = p_project for update;
  if not found or p.client_id is distinct from auth.uid() then raise exception 'Project not found.'; end if;
  if p.status <> 'quoted' or p.paid_at is not null then raise exception 'This quote can no longer be changed.'; end if;
  if p.team_plan is null or p.team_quote_naira is null then raise exception 'This quote has no plan to change. Message us instead.'; end if;
  thumbs := p.wants_thumbnail and p.project_kind in ('film', 'series');

  select * into team from public.iq_create_price_order(p.team_plan, p.script_source, p.cast_count, p.styled_scene_count, p.location_count, thumbs);
  select * into new_price from public.iq_create_price_order(p_plan, p.script_source, p.cast_count, p.styled_scene_count, p.location_count, thumbs);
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
