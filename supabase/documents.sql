-- Applied as migration "documents_and_buildings".
insert into public.properties (name, address) values
  ('129 Carlton Avenue', '129 Carlton Avenue, Brooklyn, NY'),
  ('396 Tompkins Avenue', '396 Tompkins Avenue, Brooklyn, NY'),
  ('398 Tompkins Avenue', '398 Tompkins Avenue, Brooklyn, NY');

-- Files live in the private 'leases' bucket under {tenant id}/docs/, so the existing storage rules apply.
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  file text not null,
  uploaded_at timestamptz not null default now()
);
alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select, insert, delete on public.documents to authenticated;
create policy admin_all on public.documents for all to authenticated
  using ((select private.is_admin())) with check ((select private.is_admin()));
create policy tenant_read on public.documents for select to authenticated
  using (tenant_id = (select private.my_tenant_id()));
create index on public.documents (tenant_id);
