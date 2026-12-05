-- Podhod: OpenAI key stored in the user's account (synced between devices).
-- Run once: Supabase -> SQL Editor -> New query -> paste -> Run.
-- AI assistants (OAuth/MCP tokens carry client_id) cannot read this table.

create table if not exists public.user_secrets (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  openai_key text,
  updated_at timestamptz not null default now()
);

alter table public.user_secrets enable row level security;

drop policy if exists "secrets_select" on public.user_secrets;
drop policy if exists "secrets_insert" on public.user_secrets;
drop policy if exists "secrets_update" on public.user_secrets;

create policy "secrets_select" on public.user_secrets for select to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

create policy "secrets_insert" on public.user_secrets for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

create policy "secrets_update" on public.user_secrets for update to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null)
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

grant select, insert, update on public.user_secrets to authenticated;
