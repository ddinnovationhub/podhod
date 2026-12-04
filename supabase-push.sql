-- Подход: push-уведомления. Выполнить один раз: Supabase → SQL Editor → New query → вставить всё → Run.
-- Безопасно запускать повторно.

-- Планировщик и HTTP-запросы из базы (встроенные расширения Supabase)
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

-- Служебные настройки: секрет планировщика и ключи VAPID (создаются функцией сами). Доступ только у сервера.
create table if not exists public.push_config (
  id int primary key default 1 check (id = 1),
  cron_secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  vapid_public text,
  vapid_private_jwk jsonb
);
alter table public.push_config enable row level security;
revoke all on public.push_config from anon, authenticated;
insert into public.push_config (id) values (1) on conflict (id) do nothing;

-- Подписки устройств (одна строка на телефон/браузер)
create table if not exists public.push_subs (
  endpoint   text primary key,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  p256dh     text not null,
  auth       text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
drop policy if exists "push_subs: own" on public.push_subs;
create policy "push_subs: own" on public.push_subs for all to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null)
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);
grant select, insert, update, delete on public.push_subs to authenticated;
revoke all on public.push_subs from anon;

-- Таймер отдыха, пока приложение свёрнуто или экран заблокирован (одна строка на пользователя)
create table if not exists public.push_timers (
  user_id    uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  fire_at    timestamptz not null,
  title      text,
  body       text,
  created_at timestamptz not null default now()
);
alter table public.push_timers enable row level security;
drop policy if exists "push_timers: own" on public.push_timers;
create policy "push_timers: own" on public.push_timers for all to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null)
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);
grant select, insert, update, delete on public.push_timers to authenticated;
revoke all on public.push_timers from anon;
create index if not exists push_timers_fire_at on public.push_timers (fire_at);

-- Журнал отправленных напоминаний — чтобы не прислать одно и то же дважды. Доступ только у сервера.
create table if not exists public.push_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key     text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);
alter table public.push_log enable row level security;
revoke all on public.push_log from anon, authenticated;

-- Доступ для серверной функции (service_role). В новых проектах Supabase он не выдаётся автоматически.
grant select, insert, update, delete on public.push_config, public.push_subs, public.push_timers, public.push_log to service_role;
grant select on public.user_data to service_role;

-- Вызов функции отправки. Для отдыха — только если есть наступившие таймеры (не тратим вызовы впустую).
create or replace function public.podhod_push_kick(kind text) returns void
language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if kind = 'rest' and not exists (select 1 from public.push_timers where fire_at <= now()) then return; end if;
  select cron_secret into s from public.push_config where id = 1;
  perform net.http_post(
    url := 'https://rtlosdfkcenyaunxgjvs.supabase.co/functions/v1/podhod-push/tick',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', s),
    body := jsonb_build_object('kind', kind),
    timeout_milliseconds := 20000
  );
  delete from public.push_log where sent_at < now() - interval '60 days';
end $$;
revoke execute on function public.podhod_push_kick(text) from public, anon, authenticated;

-- Расписание: отдых — каждые 10 секунд, напоминания и итоги — каждые 5 минут
select cron.schedule('podhod-push-rest', '10 seconds', $$select public.podhod_push_kick('rest')$$);
select cron.schedule('podhod-push-schedule', '*/5 * * * *', $$select public.podhod_push_kick('schedule')$$);
