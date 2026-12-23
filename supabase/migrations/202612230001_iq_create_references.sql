-- Reference links (up to 3) and reference images (up to 8) that a client adds to a project,
-- for example to show the look or camera style they want. No video files.
create table if not exists public.iq_create_references (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.iq_create_projects(id) on delete cascade,
  client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('link', 'image')),
  url text check (url is null or (url ~* '^https?://' and char_length(url) <= 600)),
  file_path text check (file_path is null or char_length(file_path) <= 400),
  title text not null default '' check (char_length(title) <= 200),
  note text not null default '' check (char_length(note) <= 500),
  check ((kind = 'link' and url is not null and file_path is null) or (kind = 'image' and file_path is not null and url is null))
);
create index if not exists iq_create_references_project_idx on public.iq_create_references (project_id, created_at);
alter table public.iq_create_references enable row level security;
grant select, insert, delete on table public.iq_create_references to authenticated;

-- At most 3 links and 8 images per project.
create or replace function public.iq_create_references_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext(new.project_id::text || new.kind));
  select count(*) into n from public.iq_create_references where project_id = new.project_id and kind = new.kind;
  if new.kind = 'link' and n >= 3 then raise exception 'You can add up to 3 reference links.'; end if;
  if new.kind = 'image' and n >= 8 then raise exception 'You can add up to 8 reference images.'; end if;
  return new;
end $$;
revoke all on function public.iq_create_references_limit() from public, anon, authenticated;
create or replace trigger iq_create_references_limit before insert on public.iq_create_references
  for each row execute function public.iq_create_references_limit();

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_references' and policyname = 'Clients and staff read IQ Create references') then
    create policy "Clients and staff read IQ Create references" on public.iq_create_references for select to authenticated
      using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_references' and policyname = 'Clients add references to own open IQ Create projects') then
    create policy "Clients add references to own open IQ Create projects" on public.iq_create_references for insert to authenticated
      with check (
        client_id = (select auth.uid())
        and exists (select 1 from public.iq_create_projects p
                    where p.id = project_id and p.client_id = (select auth.uid()) and p.status not in ('delivered', 'cancelled'))
        and (kind <> 'image' or (split_part(file_path, '/', 1) = project_id::text and split_part(file_path, '/', 2) = 'refs')));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_references' and policyname = 'Clients and staff remove IQ Create references') then
    create policy "Clients and staff remove IQ Create references" on public.iq_create_references for delete to authenticated
      using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));
  end if;
end $$;

-- Reference images go in the private client files bucket under <project id>/refs/, images only.
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Clients upload IQ Create reference images') then
    create policy "Clients upload IQ Create reference images" on storage.objects for insert to authenticated
      with check (bucket_id = 'iq-create-client-files'
        and (storage.foldername(name))[2] = 'refs'
        and lower(name) ~ '\.(jpe?g|png|webp|gif|heic|heif|avif)$'
        and exists (select 1 from public.iq_create_projects p
                    where p.id::text = (storage.foldername(name))[1] and p.client_id = (select auth.uid()) and p.status not in ('delivered', 'cancelled')));
  end if;
end $$;
