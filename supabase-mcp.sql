-- Подход: доступ ИИ-ассистентов (MCP) только на чтение.
-- Выполнить один раз: Supabase → SQL Editor → New query → вставить → Run.
--
-- Токены, выданные ChatGPT / Claude через OAuth, содержат поле client_id.
-- Обычный вход из приложения его не содержит. Правила ниже разрешают изменять данные
-- только из приложения, а ИИ-ассистенты могут лишь читать — даже если обратятся к базе напрямую.

drop policy if exists "user_data: insert own" on public.user_data;
drop policy if exists "user_data: update own" on public.user_data;

create policy "user_data: insert own" on public.user_data for insert to authenticated
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

create policy "user_data: update own" on public.user_data for update to authenticated
  using (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null)
  with check (auth.uid() = user_id and (auth.jwt() ->> 'client_id') is null);

-- Чтение своей строки — как и раньше (приложение и ИИ-ассистенты)
-- policy "user_data: read own" остаётся без изменений.
