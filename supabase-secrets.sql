-- Подход: ключ OpenAI в аккаунте (синхронизация между устройствами).
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
--
-- Отдельная таблица, а не общий JSON с тренировками: ИИ-ассистенты (MCP / OAuth-токены с client_id)
-- её не видят и не могут прочитать даже при прямом обращении к базе.

create table if not exists public.user_secrets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  openai_key text,
  updated_at timestamptz not null default now()
);

alter table public.user_secrets enable row level security;

drop policy if exists "user_secrets: read own"   on public.user_secrets;
drop policy if exists "user_secrets: insert own" on public.user_secrets;
drop policy if exists "user_secrets: update own" on public.user_secrets;

-- Только сам пользователь и только из приложения (токены ИИ-ассистентов содержат client_id — им запрещено всё)
create policy "user_secrets: read own" on public.user_secrets for select to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);
create policy "user_secrets: insert own" on public.user_secrets for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);
create policy "user_secrets: update own" on public.user_secrets for update to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null)
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

grant select, insert, update on public.user_secrets to authenticated;
revoke all on public.user_secrets from anon;

create or replace function public.user_secrets_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;

drop trigger if exists user_secrets_touch on public.user_secrets;
create trigger user_secrets_touch before insert or update on public.user_secrets
  for each row execute function public.user_secrets_touch();
