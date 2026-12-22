-- Clients' own voice-over and music files, uploaded after they pay. The team sees them in admin.
create table if not exists public.iq_create_client_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.iq_create_projects(id) on delete cascade,
  client_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('voice_over', 'music', 'other')),
  title text not null check (char_length(title) between 1 and 200),
  file_path text not null,
  size_bytes bigint check (size_bytes is null or size_bytes >= 0),
  duration_seconds numeric(10,2) check (duration_seconds is null or duration_seconds >= 0),
  note text not null default '' check (char_length(note) <= 1000)
);
create index if not exists iq_create_client_files_project_idx on public.iq_create_client_files (project_id, created_at);
alter table public.iq_create_client_files enable row level security;
grant select, insert, delete on table public.iq_create_client_files to authenticated;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_client_files' and policyname = 'Clients and staff read IQ Create client files') then
    create policy "Clients and staff read IQ Create client files" on public.iq_create_client_files for select to authenticated
      using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_client_files' and policyname = 'Clients add files to own paid IQ Create projects') then
    create policy "Clients add files to own paid IQ Create projects" on public.iq_create_client_files for insert to authenticated
      with check (client_id = (select auth.uid()) and exists (
        select 1 from public.iq_create_projects p
        where p.id = project_id and p.client_id = (select auth.uid()) and p.paid_at is not null)
        and split_part(file_path, '/', 1) = project_id::text);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_client_files' and policyname = 'Clients and staff remove IQ Create client files') then
    create policy "Clients and staff remove IQ Create client files" on public.iq_create_client_files for delete to authenticated
      using (client_id = (select auth.uid()) or (select public.iq_create_is_staff()));
  end if;
end $$;

-- Private bucket, files kept under <project id>/...
insert into storage.buckets (id, name, public, file_size_limit)
values ('iq-create-client-files', 'iq-create-client-files', false, 524288000)
on conflict (id) do nothing;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Clients upload IQ Create audio to paid projects') then
    create policy "Clients upload IQ Create audio to paid projects" on storage.objects for insert to authenticated
      with check (bucket_id = 'iq-create-client-files' and exists (
        select 1 from public.iq_create_projects p
        where p.id::text = (storage.foldername(name))[1] and p.client_id = (select auth.uid()) and p.paid_at is not null));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Clients and staff read IQ Create client audio') then
    create policy "Clients and staff read IQ Create client audio" on storage.objects for select to authenticated
      using (bucket_id = 'iq-create-client-files' and ((select public.iq_create_is_staff()) or exists (
        select 1 from public.iq_create_projects p
        where p.id::text = (storage.foldername(name))[1] and p.client_id = (select auth.uid()))));
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and policyname = 'Clients and staff remove IQ Create client audio') then
    create policy "Clients and staff remove IQ Create client audio" on storage.objects for delete to authenticated
      using (bucket_id = 'iq-create-client-files' and ((select public.iq_create_is_staff()) or exists (
        select 1 from public.iq_create_projects p
        where p.id::text = (storage.foldername(name))[1] and p.client_id = (select auth.uid()))));
  end if;
end $$;
