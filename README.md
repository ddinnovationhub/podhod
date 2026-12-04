# Подход — дневник тренировок с ИИ

PWA-приложение: открываете ссылку в браузере телефона → «На экран Домой» → работает как обычное приложение, в том числе офлайн.

- Программа по дням (A/B/C…), дни идут по кругу
- Ввод веса и повторов по каждому подходу, подсказки из прошлой тренировки, таймер отдыха
- Двойная прогрессия: автоматическая цель веса на следующую тренировку
- ИИ-оценка тренировки и обзор за 30 дней (OpenAI, ключ вводится в настройках и хранится только на устройстве)
- История, графики расчётного 1ПМ, экспорт/импорт резервной копии

Без сборки: чистые HTML/CSS/JS. Публикация — GitHub Pages из корня ветки `main`.
При изменении файлов увеличьте версию `CACHE` в `sw.js`, чтобы телефоны получили обновление.

## ИИ-ассистенты (MCP, только чтение)

ChatGPT, Claude и другие MCP-клиенты могут читать дневник через коннектор.

- Сервер: `supabase/functions/podhod-mcp/index.ts` — Supabase Edge Function без зависимостей.
  Адрес: `https://<project-ref>.supabase.co/functions/v1/podhod-mcp`.
- Инструменты: `get_overview`, `list_workouts`, `get_workout`, `exercise_history`, `get_programs`, `list_exercises`.
- Вход: OAuth 2.1 через Supabase Auth; страница согласия — `oauth.html`.
- `supabase-mcp.sql` запрещает OAuth-токенам изменять данные (только приложение может писать).

Настройка Supabase: Authentication → URL Configuration → Site URL = адрес приложения (без `/` в конце);
Authentication → OAuth Server → включить, Authorization Path = `/oauth.html`, включить Dynamic client registration;
Edge Functions → создать `podhod-mcp` из файла выше, в настройках функции выключить Verify JWT.

## Push-уведомления

- Клиент: `push.js` (раздел «Уведомления» в Настройках), обработчики `push`/`notificationclick` в `sw.js`.
- Сервер: `supabase/functions/podhod-push/index.ts` — Web Push (VAPID + aes128gcm) без зависимостей; ключи VAPID создаются автоматически.
- `supabase-push.sql` — таблицы `push_subs`, `push_timers`, `push_log`, `push_config` и задания pg_cron (отдых — каждые 10 с, напоминания — каждые 5 мин).
- Типы: конец отдыха (экран заблокирован), напоминание по дням и времени, долгий перерыв, итоги недели.
- В настройках функции `podhod-push` выключить Verify JWT.
