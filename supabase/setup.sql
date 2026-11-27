-- =====================================================================
-- ELYA v3 — setup.sql
-- Как запустить: Supabase → SQL Editor → New query → вставьте ВЕСЬ файл → Run.
-- Файл можно запускать повторно: он ничего не удаляет и не ломает данные.
-- =====================================================================

create extension if not exists pg_cron;
create extension if not exists pg_net;
create extension if not exists supabase_vault with schema vault;

-- ---------- Таблицы ----------
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default 'null'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.secrets (
  name text primary key,
  ciphertext text not null,
  last4 text,
  updated_at timestamptz not null default now()
);

create table if not exists public.cohorts (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid references public.cohorts(id) on delete set null,
  name text not null,
  category text, city text, district text, address text,
  website text, phone text, whatsapp text, email text,
  telegram text, instagram text, linkedin text, tiktok text,
  contact_name text, comment text,
  stage text not null default 'new',
  do_not_contact boolean not null default false,
  sources jsonb not null default '{}'::jsonb,
  source text,
  osm_id text,
  notion_page_id text,
  last_ai_call_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists companies_cohort_idx on public.companies(cohort_id);
create index if not exists companies_stage_idx on public.companies(stage);
create index if not exists companies_phone_idx on public.companies(phone);
create index if not exists companies_email_idx on public.companies(lower(email));

create table if not exists public.campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cohort_id uuid references public.cohorts(id) on delete set null,
  filters jsonb not null default '{}'::jsonb,
  offer text not null default '',
  tone text not null default 'friendly',
  channels text[] not null default '{}',
  templates jsonb not null default '{}'::jsonb,
  followups jsonb not null default '{"d3":false,"d7":false}'::jsonb,
  status text not null default 'draft',
  created_at timestamptz not null default now(),
  launched_at timestamptz
);

create table if not exists public.queue_items (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid references public.campaigns(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  channel text not null,
  step int not null default 0,
  scheduled_for date not null,
  subject text,
  body text not null default '',
  status text not null default 'pending',
  sent_at timestamptz,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists queue_due_idx on public.queue_items(status, scheduled_for);
create index if not exists queue_company_idx on public.queue_items(company_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  channel text not null,
  direction text not null,
  subject text,
  body text not null default '',
  external_id text unique,
  from_label text,
  ai_stage text,
  ai_draft text,
  handled boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists messages_company_idx on public.messages(company_id);

create table if not exists public.calls (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  mode text not null default 'self',
  status text not null default 'done',
  outcome text,
  note text,
  callback_at timestamptz,
  provider_call_id text,
  transcript text,
  summary text,
  recording_url text,
  duration_sec int,
  cost_usd numeric not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid references public.companies(id) on delete cascade,
  title text not null,
  due_at timestamptz not null default now(),
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.voice_notes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  cohort_id uuid references public.cohorts(id) on delete set null,
  path text not null,
  mime text not null default 'audio/webm',
  duration_sec int,
  created_at timestamptz not null default now()
);

create table if not exists public.usage_counters (
  period text not null,
  kind text not null,
  count numeric not null default 0,
  primary key (period, kind)
);

create table if not exists public.worker_runs (
  id bigserial primary key,
  ran_at timestamptz not null default now(),
  ok boolean not null default true,
  summary jsonb not null default '{}'::jsonb
);

create table if not exists public.stop_list (
  value text primary key,
  kind text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.push_subs (
  endpoint text primary key,
  sub jsonb not null,
  created_at timestamptz not null default now()
);

-- Будущие версии добавляют колонки только так (безопасно при повторном запуске):
alter table public.companies add column if not exists tiktok text;
alter table public.messages add column if not exists handled boolean not null default false;

-- ---------- Служебные функции ----------
create or replace function public.elya_touch() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;

create or replace trigger companies_touch before update on public.companies
  for each row execute function public.elya_touch();

-- Владелец рабочего пространства = первый пользователь. Читает auth.users,
-- поэтому ОБЯЗАТЕЛЬНО security definer + пустой search_path.
create or replace function public.elya_owner() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users order by created_at asc limit 1
$$;
revoke all on function public.elya_owner() from public;
grant execute on function public.elya_owner() to anon, authenticated, service_role;

create or replace function public.elya_user_count() returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from auth.users
$$;
revoke all on function public.elya_user_count() from public, anon, authenticated;
grant execute on function public.elya_user_count() to service_role;

create or replace function public.elya_user_exists(p_email text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists(select 1 from auth.users where lower(email) = lower(p_email))
$$;
revoke all on function public.elya_user_exists(text) from public, anon, authenticated;
grant execute on function public.elya_user_exists(text) to service_role;

create or replace function public.elya_usage_add(p_period text, p_kind text, p_delta numeric)
returns numeric language plpgsql security definer set search_path = '' as $$
declare v numeric;
begin
  insert into public.usage_counters(period, kind, count) values (p_period, p_kind, p_delta)
  on conflict (period, kind) do update set count = public.usage_counters.count + excluded.count
  returning count into v;
  return v;
end $$;
revoke all on function public.elya_usage_add(text, text, numeric) from public, anon, authenticated;
grant execute on function public.elya_usage_add(text, text, numeric) to service_role;

-- Сохраняет адрес воркера и секрет в Vault и ставит задачу pg_cron «раз в минуту».
create or replace function public.elya_setup_cron(p_url text, p_secret text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select id into v_id from vault.secrets where name = 'elya_worker_url';
  if v_id is null then perform vault.create_secret(p_url, 'elya_worker_url');
  else perform vault.update_secret(v_id, p_url); end if;

  v_id := null;
  select id into v_id from vault.secrets where name = 'elya_cron_secret';
  if v_id is null then perform vault.create_secret(p_secret, 'elya_cron_secret');
  else perform vault.update_secret(v_id, p_secret); end if;

  perform cron.schedule('elya-worker', '* * * * *', $job$
    select net.http_post(
      url := (select decrypted_secret from vault.decrypted_secrets where name = 'elya_worker_url'),
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'elya_cron_secret')),
      body := '{}'::jsonb,
      timeout_milliseconds := 55000)
  $job$);

  perform cron.schedule('elya-cleanup', '17 3 * * *', $job$
    delete from cron.job_run_details where end_time < now() - interval '3 days';
    delete from public.worker_runs where ran_at < now() - interval '3 days';
  $job$);

  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.elya_setup_cron(text, text) from public, anon, authenticated;
grant execute on function public.elya_setup_cron(text, text) to service_role;

-- Состояние для мастера настройки и /api/health.
create or replace function public.elya_health() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_cron boolean := false; v_url boolean := false; v_sec boolean := false;
  v_last timestamptz; v_http jsonb := null;
begin
  begin
    select exists(select 1 from cron.job where jobname = 'elya-worker' and active) into v_cron;
  exception when others then v_cron := false; end;
  begin
    select exists(select 1 from vault.secrets where name = 'elya_worker_url') into v_url;
    select exists(select 1 from vault.secrets where name = 'elya_cron_secret') into v_sec;
  exception when others then v_url := false; v_sec := false; end;
  select max(ran_at) into v_last from public.worker_runs;
  begin
    select jsonb_build_object('status', status_code, 'error', error_msg, 'at', created)
      into v_http from net._http_response order by created desc limit 1;
  exception when others then v_http := null; end;
  return jsonb_build_object(
    'schema_version', 3,
    'users', (select count(*) from auth.users),
    'cron_job', v_cron, 'vault_url', v_url, 'vault_secret', v_sec,
    'last_worker_run', v_last, 'last_http', v_http);
end $$;
revoke all on function public.elya_health() from public, anon, authenticated;
grant execute on function public.elya_health() to service_role;

-- ---------- Доступ: только владелец ----------
do $$
declare t text;
begin
  foreach t in array array['app_settings','secrets','cohorts','companies','campaigns','queue_items',
    'messages','calls','tasks','voice_notes','usage_counters','worker_runs','stop_list','push_subs']
  loop
    execute format('alter table public.%I enable row level security', t);
    if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = t and policyname = 'owner_only') then
      execute format('create policy owner_only on public.%I for all to authenticated
        using ((select auth.uid()) = public.elya_owner())
        with check ((select auth.uid()) = public.elya_owner())', t);
    end if;
  end loop;
end $$;

-- Секреты не читаются даже владельцем через браузер — только сервером.
revoke all on public.secrets from anon, authenticated;

grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

-- ---------- Хранилище голосовых ----------
insert into storage.buckets (id, name, public)
values ('voice', 'voice', false)
on conflict (id) do nothing;

select 'ELYA: база готова ✔' as result;
