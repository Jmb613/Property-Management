-- Rent receipts (RPL 235-e). One receipt per confirmed payment; clients cannot edit or delete them.
alter table public.settings add column receipt_signer text, add column receipt_title text, add column copy_email text;

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  number bigint generated always as identity,
  payment_id uuid not null unique references public.payments on delete restrict,
  tenant_id uuid not null references public.tenants on delete restrict,
  tenant_name text not null, premises text not null, period text not null,
  amount numeric(12,2) not null, method text not null, reference text,
  received_on date not null,
  signer_name text, signer_title text,
  issued_at timestamptz not null default now(),
  emailed_at timestamptz, voided_at timestamptz
);
alter table public.receipts enable row level security;
revoke all on public.receipts from anon, authenticated;
grant select on public.receipts to authenticated;
create policy admin_read on public.receipts for select to authenticated using ((select private.is_admin()));
create policy tenant_read on public.receipts for select to authenticated using (tenant_id = (select private.my_tenant_id()));

create function private.send_receipts() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://rqmjoqsvjlodqwrvwccy.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_key')),
    body := '{"receipts_only": true}'::jsonb, timeout_milliseconds := 60000);
exception when others then null; -- never block a payment; the daily run retries
end $$;

-- Which months this money covers: confirmed money pays the oldest charges first.
create function private.receipt_period(p public.payments) returns text language plpgsql security definer set search_path = '' as $$
declare
  prior numeric; run numeric := 0; used numeric; c record; parts text[] := '{}'; applied numeric := 0; last_rent date; name text;
begin
  select coalesce(sum(amount), 0) into prior from public.payments where tenant_id = p.tenant_id and status = 'confirmed' and id <> p.id;
  for c in select kind, amount, due_date, period from public.charges where tenant_id = p.tenant_id and not voided order by due_date, created_at, id loop
    used := least(run + c.amount, prior + p.amount) - greatest(run, prior);
    run := run + c.amount;
    if c.kind = 'rent' then last_rent := coalesce(c.period, c.due_date); end if;
    if used > 0 then
      applied := applied + used;
      name := case when c.kind = 'rent' then to_char(coalesce(c.period, c.due_date), 'FMMonth YYYY') || ' rent'
        else replace(c.kind, '_', ' ') || ' due ' || to_char(c.due_date, 'FMMM/FMDD/YYYY') end;
      if used < c.amount then name := name || ' (part: $' || to_char(used, 'FM999,999,990.00') || ')'; end if;
      parts := parts || name;
    end if;
  end loop;
  if p.amount > applied then
    parts := parts || ('advance toward rent for ' || to_char(coalesce(last_rent + interval '1 month', p.paid_on), 'FMMonth YYYY')
      || ' ($' || to_char(p.amount - applied, 'FM999,999,990.00') || ')');
  end if;
  return array_to_string(parts, ', ');
end $$;

create function private.issue_receipt() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'void' then
    update public.receipts set voided_at = now() where payment_id = new.id and voided_at is null;
  elsif new.status = 'confirmed' and (tg_op = 'INSERT' or old.status is distinct from 'confirmed') then
    insert into public.receipts (payment_id, tenant_id, tenant_name, premises, period, amount, method, reference, received_on, signer_name, signer_title)
    select new.id, t.id, t.full_name,
      concat_ws(', ', coalesce(nullif(pr.address, ''), pr.name), 'Unit ' || u.label),
      private.receipt_period(new), new.amount, new.method, new.reference, new.paid_on, s.receipt_signer, s.receipt_title
    from public.tenants t
      left join public.units u on u.id = t.unit_id
      left join public.properties pr on pr.id = u.property_id
      left join public.settings s on s.id = 1
    where t.id = new.tenant_id
    on conflict (payment_id) do nothing;
    perform private.send_receipts();
  end if;
  return new;
end $$;
create trigger issue_receipt after insert or update of status on public.payments for each row execute function private.issue_receipt();

-- Saving the signature releases any receipts that were waiting for it.
create function private.signer_saved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.receipt_signer is not null and new.receipt_title is not null then perform private.send_receipts(); end if;
  return new;
end $$;
create trigger signer_saved after update of receipt_signer, receipt_title on public.settings for each row execute function private.signer_saved();
revoke execute on function private.send_receipts(), private.receipt_period(public.payments), private.issue_receipt(), private.signer_saved() from public, anon, authenticated;

-- Photos of checks or cash (migration "payment_photos"). Admin only: checks show account numbers.
alter table public.payments add column proof_file text;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('proofs', 'proofs', false, 15728640, array['image/jpeg','image/png','image/webp','image/heic','application/pdf']);
create policy proofs_admin on storage.objects for all to authenticated
  using (bucket_id = 'proofs' and (select private.is_admin()))
  with check (bucket_id = 'proofs' and (select private.is_admin()));
