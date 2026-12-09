-- Property management hub: schema + row-level security. No personal data in this file.
create schema if not exists private;

create table public.admins (
  email text primary key check (email = lower(email)),
  added_at timestamptz not null default now()
);
create table public.properties (
  id uuid primary key default gen_random_uuid(),
  name text not null, address text,
  created_at timestamptz not null default now()
);
create table public.units (
  id uuid primary key default gen_random_uuid(),
  property_id uuid not null references public.properties on delete restrict,
  label text not null,
  unique (property_id, label)
);
create table public.tenants (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(email)),
  full_name text not null,
  phone text,
  unit_id uuid references public.units on delete restrict,
  monthly_rent numeric(12,2) not null default 0 check (monthly_rent >= 0),
  security_deposit numeric(12,2) not null default 0 check (security_deposit >= 0),
  lease_start date, lease_end date,
  active boolean not null default true,
  hold_payments boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index tenants_active_email on public.tenants (email) where active;

create table public.charges (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete restrict,
  property_id uuid references public.properties,
  kind text not null check (kind in ('rent','utility','late_fee','other')),
  description text,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  period date,
  voided boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index charges_one_rent on public.charges (tenant_id, period) where kind = 'rent' and not voided;

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete restrict,
  property_id uuid references public.properties,
  amount numeric(12,2) not null check (amount > 0),
  paid_on date not null default current_date,
  method text not null check (method in ('check','money_order','cash','zelle','bank_transfer','online','other')),
  reference text, note text,
  status text not null default 'confirmed' check (status in ('reported','processing','confirmed','void')),
  stripe_payment_intent text unique,
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties,
  category text not null check (category in ('repairs','maintenance','property_tax','water_sewer','electric','gas_heat','insurance','mortgage_interest','mortgage_principal','management','legal_professional','supplies','capital_improvement','other')),
  vendor text,
  amount numeric(12,2) not null check (amount > 0),
  due_date date, paid_on date,
  note text,
  created_at timestamptz not null default now()
);

create table public.repair_requests (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants on delete restrict,
  unit_id uuid references public.units,
  title text not null check (char_length(title) between 1 and 150),
  description text check (char_length(description) <= 3000),
  urgency text not null default 'normal' check (urgency in ('normal','urgent','emergency')),
  status text not null default 'new' check (status in ('new','scheduled','in_progress','done','closed')),
  owner_reply text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);
create table public.repair_notes (  -- private to admins
  request_id uuid primary key references public.repair_requests on delete cascade,
  note text
);
create table public.compliance_items (
  id uuid primary key default gen_random_uuid(),
  property_id uuid references public.properties,
  title text not null, notes text, source_url text,
  due_date date not null,
  recurrence text not null default 'none' check (recurrence in ('none','monthly','quarterly','annual')),
  done boolean not null default false,
  done_at timestamptz
);
create table public.handover_questions (
  id uuid primary key default gen_random_uuid(),
  area text not null, question text not null, answer text,
  sort int not null default 0
);
create table public.settings (
  id int primary key default 1 check (id = 1),
  payment_instructions text,
  emergency_phone text,
  online_payments_enabled boolean not null default false
);
insert into public.settings (id) values (1);

create index on public.units (property_id);
create index on public.tenants (unit_id);
create index on public.charges (tenant_id);
create index on public.charges (property_id);
create index on public.payments (tenant_id);
create index on public.payments (property_id);
create index on public.expenses (property_id);
create index on public.repair_requests (tenant_id);
create index on public.repair_requests (unit_id);
create index on public.compliance_items (property_id);

-- Identity: a verified Google sign-in only. Never trusts user-editable metadata.
create function private.google_email() returns text
language sql stable security definer set search_path = '' as $$
  select lower(i.identity_data->>'email') from auth.identities i
  where i.user_id = auth.uid() and i.provider = 'google'
    and lower(i.identity_data->>'email') = lower(auth.jwt()->>'email')
    and coalesce((i.identity_data->>'email_verified')::boolean, false)
  limit 1
$$;
create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.admins a where a.email = private.google_email())
$$;
create function private.my_tenant_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select t.id from public.tenants t where t.active and t.email = private.google_email()
$$;
create function private.my_unit_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select t.unit_id from public.tenants t where t.id = private.my_tenant_id()
$$;
create function private.my_property_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select u.property_id from public.units u where u.id = private.my_unit_id()
$$;
grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated;

-- Stamp property/unit on records so history stays put if a tenant moves.
create function public.stamp_property() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- always derived from the tenant, so a caller cannot choose it
  new.property_id := (select u.property_id from public.tenants t
    join public.units u on u.id = t.unit_id where t.id = new.tenant_id);
  return new;
end $$;
create trigger charges_stamp before insert on public.charges for each row execute function public.stamp_property();
create trigger payments_stamp before insert on public.payments for each row execute function public.stamp_property();

create function public.stamp_repair() returns trigger
language plpgsql set search_path = '' as $$
begin
  select t.unit_id into new.unit_id from public.tenants t where t.id = new.tenant_id;
  new.created_at := now();
  return new;
end $$;
create trigger repair_stamp before insert on public.repair_requests for each row execute function public.stamp_repair();

create function public.roll_compliance() returns trigger
language plpgsql set search_path = '' as $$
declare nxt date;
begin
  if new.done and not old.done and new.recurrence <> 'none' then
    nxt := (new.due_date + case new.recurrence when 'monthly' then interval '1 month'
            when 'quarterly' then interval '3 months' else interval '1 year' end)::date;
    if not exists (select 1 from public.compliance_items c where c.title = new.title
        and c.property_id is not distinct from new.property_id and c.due_date = nxt) then
      insert into public.compliance_items (property_id,title,notes,source_url,due_date,recurrence)
      values (new.property_id,new.title,new.notes,new.source_url,nxt,new.recurrence);
    end if;
  end if;
  return new;
end $$;
create trigger compliance_roll after update on public.compliance_items for each row execute function public.roll_compliance();

create function public.post_rent(month date) returns int
language plpgsql security invoker set search_path = '' as $$
declare m date := date_trunc('month', month)::date; n int;
begin
  if not private.is_admin() then raise exception 'admins only'; end if;
  insert into public.charges (tenant_id, kind, description, amount, due_date, period)
  select t.id, 'rent', 'Rent for ' || to_char(m, 'FMMonth YYYY'), t.monthly_rent, m, m
  from public.tenants t
  where t.active and t.monthly_rent > 0
    and (t.lease_start is null or t.lease_start < (m + interval '1 month'))
  on conflict (tenant_id, period) where kind = 'rent' and not voided do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.post_rent(date) from public, anon;
grant execute on function public.post_rent(date) to authenticated;

create view public.tenant_balances with (security_invoker = true) as
select t.id as tenant_id,
  coalesce((select sum(amount) from public.charges c where c.tenant_id = t.id and not c.voided), 0) as charged,
  coalesce((select sum(amount) from public.payments p where p.tenant_id = t.id and p.status = 'confirmed'), 0) as paid
from public.tenants t;

-- Row-level security
do $$ declare t text; begin
  foreach t in array array['admins','properties','units','tenants','charges','payments','expenses','repair_requests','repair_notes','compliance_items','handover_questions','settings'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('create policy admin_all on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))', t);
  end loop;
end $$;
revoke all on public.tenant_balances from anon;
grant select on public.tenant_balances to authenticated;

create policy tenant_read on public.tenants for select to authenticated using (id = (select private.my_tenant_id()));
create policy tenant_read on public.units for select to authenticated using (id = (select private.my_unit_id()));
create policy tenant_read on public.properties for select to authenticated using (id = (select private.my_property_id()));
create policy tenant_read on public.charges for select to authenticated using (tenant_id = (select private.my_tenant_id()));
create policy tenant_read on public.payments for select to authenticated using (tenant_id = (select private.my_tenant_id()));
create policy tenant_report on public.payments for insert to authenticated with check (
  tenant_id = (select private.my_tenant_id()) and status = 'reported' and method <> 'online'
  and stripe_payment_intent is null);
create policy tenant_read on public.repair_requests for select to authenticated using (tenant_id = (select private.my_tenant_id()));
create policy tenant_create on public.repair_requests for insert to authenticated with check (
  tenant_id = (select private.my_tenant_id()) and status = 'new' and owner_reply is null and completed_at is null);
create policy tenant_read on public.settings for select to authenticated using ((select private.my_tenant_id()) is not null);

create function public.whoami() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('admin', private.is_admin(), 'tenant_id', private.my_tenant_id())
$$;
revoke execute on function public.whoami() from public, anon;
grant execute on function public.whoami() to authenticated;

-- Lease files: private bucket. Admins manage; a tenant reads only their own folder.
alter table public.tenants add column lease_file text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('leases', 'leases', false, 15728640, array['application/pdf','image/jpeg','image/png']);
create policy leases_admin on storage.objects for all to authenticated
  using (bucket_id = 'leases' and (select private.is_admin()))
  with check (bucket_id = 'leases' and (select private.is_admin()));
create policy leases_tenant_read on storage.objects for select to authenticated
  using (bucket_id = 'leases' and (storage.foldername(name))[1] = (select private.my_tenant_id())::text);

-- Automatic emails: see supabase/emails.sql
-- Rent receipts: see supabase/receipts.sql
-- Documents and the three Brooklyn buildings: see supabase/documents.sql
