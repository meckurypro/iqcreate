-- Stores each film's running time, read in the browser when the team uploads it.
alter table public.iq_create_deliverables add column if not exists duration_seconds numeric(10,2)
  check (duration_seconds is null or duration_seconds >= 0);
alter table public.iq_create_samples add column if not exists duration_seconds numeric(10,2)
  check (duration_seconds is null or duration_seconds >= 0);

-- Staff may fill in the length of a film uploaded before lengths were recorded, and nothing else.
grant update (duration_seconds) on table public.iq_create_deliverables to authenticated;
do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'iq_create_deliverables'
                 and policyname = 'Staff set IQ Create film lengths') then
    create policy "Staff set IQ Create film lengths" on public.iq_create_deliverables for update to authenticated
      using ((select public.iq_create_is_staff())) with check ((select public.iq_create_is_staff()));
  end if;
end $$;
