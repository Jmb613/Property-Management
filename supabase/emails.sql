-- Automatic emails (applied as migration "automatic_emails"). No secrets in this file.
create extension if not exists pg_cron;
create extension if not exists pg_net;

create table public.email_log (
  tenant_id uuid not null references public.tenants on delete cascade,
  kind text not null, ref date not null, recipient text not null,
  sent_at timestamptz not null default now(),
  primary key (tenant_id, kind, ref)
);
alter table public.email_log enable row level security;
revoke all on public.email_log from anon, authenticated;
grant select on public.email_log to authenticated;
create policy admin_read on public.email_log for select to authenticated using ((select private.is_admin()));

select vault.create_secret(replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''), 'cron_key');

create function public.set_mail_password(password text) returns void
language plpgsql security definer set search_path = '' as $$
declare existing uuid; clean text := regexp_replace(password, '\s', '', 'g');
begin
  if not private.is_admin() then raise exception 'admins only'; end if;
  if length(clean) <> 16 then raise exception 'A Google app password has 16 letters.'; end if;
  select id into existing from vault.secrets where name = 'gmail_app_password';
  if existing is null then perform vault.create_secret(clean, 'gmail_app_password');
  else perform vault.update_secret(existing, clean); end if;
end $$;
create function public.mail_ready() returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then return false; end if;
  return exists (select 1 from vault.secrets where name = 'gmail_app_password');
end $$;
create function public.mail_config() returns jsonb
language sql security definer set search_path = '' as $$
  select jsonb_build_object(
    'password', (select decrypted_secret from vault.decrypted_secrets where name = 'gmail_app_password'),
    'cron_key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_key'))
$$;
revoke execute on function public.set_mail_password(text), public.mail_ready(), public.mail_config() from public, anon, authenticated;
grant execute on function public.set_mail_password(text), public.mail_ready() to authenticated;
grant execute on function public.mail_config() to service_role;

select cron.schedule('send-reminders', '0 14 * * *', $job$
  select net.http_post(
    url := 'https://rqmjoqsvjlodqwrvwccy.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-key', (select decrypted_secret from vault.decrypted_secrets where name = 'cron_key')),
    body := '{}'::jsonb, timeout_milliseconds := 60000)
$job$);
