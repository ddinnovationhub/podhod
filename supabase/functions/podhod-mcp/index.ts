// «Подход» — MCP-сервер (только чтение) для ChatGPT, Claude и других MCP-клиентов.
// Supabase Edge Function без внешних зависимостей: вставляется целиком в редактор функций Supabase.
//
// • Транспорт: Streamable HTTP, ответы JSON. Поддерживает новые (2026-07-28, без initialize)
//   и прежние версии MCP (2025-11-25 … 2024-11-05, с initialize).
// • Вход: OAuth 2.1 через Supabase Auth. Без токена отвечает 401 + ссылка на метаданные,
//   по которым клиент сам находит сервер авторизации, регистрируется и открывает страницу согласия.
// • Данные читаются токеном пользователя через REST → работают правила RLS: видны только свои данные.
// • Инструментов записи нет. Плюс правило в БД запрещает OAuth-токенам изменять данные.
//
// В настройках функции отключите «Verify JWT»: функция проверяет токен сама,
// иначе клиент не сможет получить 401 с подсказкой, куда идти за входом.

const FN_NAME = 'podhod-mcp';
const SERVER_INFO = { name: 'podhod', title: 'Подход — дневник тренировок', version: '1.0.0' };
// Публичные значения проекта (те же, что в config.js приложения). На Supabase берутся из окружения.
const env = (k: string): string | undefined => { try { return (globalThis as any).Deno?.env.get(k) || undefined; } catch { return undefined; } };
const SB_URL = (env('SUPABASE_URL') || 'https://rtlosdfkcenyaunxgjvs.supabase.co').replace(/\/$/, '');
const SB_KEY = env('PODHOD_PUBLISHABLE_KEY') || 'sb_publishable_l5ihtznfq2GpXHoOEq3f3Q_4e32VY6h';
const RESOURCE = `${SB_URL}/functions/v1/${FN_NAME}`;
const RESOURCE_METADATA = `${RESOURCE}/oauth-protected-resource`;

const MODERN = ['2026-07-28'];
const LEGACY = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const META_VER = 'io.modelcontextprotocol/protocolVersion';

const INSTRUCTIONS = `Read-only access to the user's strength-training diary "Podhod".
Exercise and muscle-group names are stored as the user typed them (usually Russian); match them loosely and answer in the user's language.
Weights are kg; e1RM is estimated with the Epley formula; volume = sum of weight × reps.
Start with get_overview, then use list_workouts / get_workout / exercise_history / get_programs for details.
Times are UTC unless you pass "timezone" (IANA, e.g. "Europe/Moscow"). This server cannot change any data.`;

/* ---------------- HTTP helpers ---------------- */
const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, accept, mcp-protocol-version, mcp-session-id, mcp-method, mcp-name, last-event-id',
  'Access-Control-Expose-Headers': 'www-authenticate, mcp-session-id',
};
function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(body === null ? null : JSON.stringify(body), {
    status, headers: { ...CORS, ...(body === null ? {} : { 'Content-Type': 'application/json; charset=utf-8' }), ...extra },
  });
}
const challenge = (err?: string) =>
  `Bearer resource_metadata="${RESOURCE_METADATA}"` + (err ? `, error="${err}"` : '') + ', scope="email offline_access"';
const unauthorized = (err?: string, desc?: string) => json(
  { jsonrpc: '2.0', id: null, error: { code: -32001, message: desc || 'Authentication required: connect your Podhod account' } },
  401, { 'WWW-Authenticate': challenge(err) });

const protectedResourceMetadata = () => ({
  resource: RESOURCE,
  authorization_servers: [`${SB_URL}/auth/v1`],
  bearer_methods_supported: ['header'],
  scopes_supported: ['email', 'offline_access'],
  resource_name: 'Podhod — training diary (read-only)',
});

/* ---------------- Data access ---------------- */
async function loadData(token: string): Promise<{ ok: true; data: any; updatedAt: string | null } | { ok: false; status: number }> {
  const res = await fetch(`${SB_URL}/rest/v1/user_data?select=data,updated_at`, {
    headers: { apikey: SB_KEY, Authorization: `Bearer ${token}`, Accept: 'application/json' },
  });
  if (res.status === 401 || res.status === 403) return { ok: false, status: 401 };
  if (!res.ok) return { ok: false, status: 502 };
  const rows = await res.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  return { ok: true, data: row?.data || null, updatedAt: row?.updated_at || null };
}

/* ---------------- Analytics (как в приложении) ---------------- */
const num = (v: any) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const r1 = (n: number) => Math.round(n * 10) / 10;
const e1rm = (w: number, r: number) => (r <= 0 || w <= 0) ? 0 : r === 1 ? w : w * (1 + r / 30);
const bestE1 = (sets: any[]) => Math.max(0, ...sets.map(s => e1rm(num(s.w), num(s.r))));
const volume = (sets: any[]) => sets.reduce((a, s) => a + num(s.w) * num(s.r), 0);
const norm = (s: string) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function fmtTime(ts: number | null | undefined, tz?: string): string | null {
  if (!ts) return null;
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: tz || 'UTC', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .format(new Date(ts)) + (tz ? '' : ' UTC');
  } catch { return new Date(ts).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'; }
}
const dayKey = (ts: number, tz?: string) => (fmtTime(ts, tz) || '').slice(0, 10);

class Ctx {
  d: any; tz?: string;
  ex: Map<string, any>; dayInfo: Map<string, { day: string; program: string }>;
  constructor(d: any, tz?: string) {
    this.d = d; this.tz = tz;
    this.ex = new Map((d.exercises || []).map((e: any) => [e.id, e]));
    this.dayInfo = new Map();
    for (const p of d.programs || []) for (const day of p.days || []) this.dayInfo.set(day.id, { day: day.name, program: p.name });
  }
  get workouts(): any[] { return [...(this.d.workouts || [])].sort((a, b) => b.start - a.start); }
  name(id: string) { return this.ex.get(id)?.name || 'Unknown exercise'; }
  group(id: string) { return this.ex.get(id)?.group || null; }
  sessionsFor(exId: string, beforeTs = Infinity) {
    return this.workouts.filter(w => w.start < beforeTs).map(w => ({ w, it: (w.items || []).find((i: any) => i.exId === exId) }))
      .filter(x => x.it && x.it.sets?.length);
  }
  setsText(sets: any[]) { return sets.map(s => `${r1(num(s.w))}×${num(s.r)}`).join(', '); }
  planText(p: any) { return p ? `${p.sets}×${p.repMin === p.repMax ? p.repMin : `${p.repMin}–${p.repMax}`}` : null; }
  findExercise(q: string) {
    const all = [...this.ex.values()];
    const nq = norm(q); if (!nq) return { exact: null, candidates: [] as any[] };
    const exact = all.find(e => norm(e.name) === nq);
    if (exact) return { exact, candidates: [] };
    const words = nq.split(' ');
    const hits = all.filter(e => { const n = norm(e.name); return words.every(w => n.includes(w)); });
    return { exact: hits.length === 1 ? hits[0] : null, candidates: hits };
  }
  workoutSummary(w: any) {
    const items = w.items || [];
    const info = w.dayId ? this.dayInfo.get(w.dayId) : null;
    const sets = items.reduce((a: number, it: any) => a + it.sets.length, 0);
    return {
      id: w.id, start: fmtTime(w.start, this.tz), name: w.name,
      program: info?.program || null, program_day: info?.day || null,
      duration_min: w.end ? Math.round((w.end - w.start) / 60000) : null,
      feel: w.feel || null, note: w.note || null, sets, volume_kg: Math.round(items.reduce((a: number, it: any) => a + volume(it.sets), 0)),
      exercises: items.map((it: any) => ({ name: this.name(it.exId), sets: this.setsText(it.sets), best_e1rm: r1(bestE1(it.sets)) })),
      ai_review: w.ai?.status === 'done' && w.ai.result ? { score: w.ai.result.score ?? null, headline: w.ai.result.headline ?? null } : null,
    };
  }
  exMetrics(it: any, w: any) {
    const prev = this.sessionsFor(it.exId, w.start)[0];
    const sets = it.sets, best = bestE1(sets), prevBest = prev ? bestE1(prev.it.sets) : 0;
    const allTimeBest = Math.max(0, ...this.sessionsFor(it.exId, w.start).map(s => bestE1(s.it.sets)));
    const p = it.plan;
    return {
      sets: sets.length, reps_total: sets.reduce((a: number, s: any) => a + num(s.r), 0), volume_kg: Math.round(volume(sets)),
      top_weight: Math.max(0, ...sets.map((s: any) => num(s.w))), best_e1rm: r1(best),
      prev_best_e1rm: prev ? r1(prevBest) : null,
      e1rm_change_pct: prev && prevBest ? r1((best / prevBest - 1) * 100) : null,
      is_e1rm_record: best > 0 && allTimeBest > 0 && best > allTimeBest,
      plan_sets_done: p ? `${sets.length}/${p.sets}` : null,
      sets_in_rep_range: p ? sets.filter((s: any) => num(s.r) >= p.repMin && num(s.r) <= p.repMax).length : null,
    };
  }
  // Двойная прогрессия — та же логика, что в приложении
  ruleRec(exId: string, plan: any) {
    const last = this.sessionsFor(exId)[0]; if (!last) return null;
    const sets = last.it.sets, top = Math.max(...sets.map((s: any) => num(s.w)));
    const topSets = sets.filter((s: any) => num(s.w) === top);
    const p = plan || last.it.plan;
    if (!p) return { weight_kg: top, reps: Math.max(...topSets.map((s: any) => num(s.r))), why: 'same as last time' };
    const step = p.step || 2.5;
    if (top > 0 && topSets.length >= p.sets && topSets.every((s: any) => num(s.r) >= p.repMax)) return { weight_kg: top + step, reps: p.repMin, why: `all sets at ${p.repMax}+ reps → +${step} kg` };
    const minR = Math.min(...topSets.map((s: any) => num(s.r)));
    if (minR < p.repMin) return { weight_kg: top, reps: p.repMin, why: 'hold the weight until the bottom of the rep range is reached' };
    return { weight_kg: top, reps: Math.min(p.repMax, minR + 1), why: 'add a rep' };
  }
  activeProgram() { return (this.d.programs || []).find((p: any) => p.id === this.d.activeProgram) || (this.d.programs || [])[0] || null; }
  planFor(exId: string) {
    const p = this.activeProgram();
    for (const day of p?.days || []) { const it = (day.items || []).find((i: any) => i.exId === exId); if (it) return it; }
    return null;
  }
}

/* ---------------- Tools ---------------- */
const TZ_PROP = { type: 'string', description: 'Optional IANA time zone for displayed dates, e.g. "Europe/Moscow". Default UTC.' };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

const TOOLS = [
  {
    name: 'get_overview', title: 'Training overview',
    description: 'Overview of the user\'s training: profile (goal, experience, bodyweight, notes), totals, training frequency, active program with its days, next planned day, sets per muscle group over the last 28 days, the 5 latest workouts and a workout in progress, if any. Call this first.',
    inputSchema: { type: 'object', properties: { timezone: TZ_PROP }, additionalProperties: false },
  },
  {
    name: 'list_workouts', title: 'List workouts',
    description: 'Completed workouts, newest first, with per-exercise sets (weight×reps), volume, duration, feel and AI score. Filter by date range and/or exercise name.',
    inputSchema: {
      type: 'object', additionalProperties: false,
      properties: {
        from: { type: 'string', description: 'Start date YYYY-MM-DD (inclusive)' },
        to: { type: 'string', description: 'End date YYYY-MM-DD (inclusive)' },
        exercise: { type: 'string', description: 'Only workouts containing this exercise (loose name match)' },
        limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
        timezone: TZ_PROP,
      },
    },
  },
  {
    name: 'get_workout', title: 'Workout details',
    description: 'Full details of one workout: every set, plan vs actual, metrics vs the previous session of each exercise (e1RM change, records) and the stored AI review. Pass the id from list_workouts, or a date (YYYY-MM-DD) to get the workout(s) of that day.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { id: { type: 'string' }, date: { type: 'string', description: 'YYYY-MM-DD' }, timezone: TZ_PROP } },
  },
  {
    name: 'exercise_history', title: 'Exercise history',
    description: 'History of one exercise across workouts: every session\'s sets, top weight, best e1RM and volume, all-time records, trend and the next-session recommendation (double progression or the latest AI suggestion).',
    inputSchema: {
      type: 'object', additionalProperties: false, required: ['exercise'],
      properties: { exercise: { type: 'string', description: 'Exercise name, e.g. "жим лёжа" or "bench press"' }, limit: { type: 'integer', minimum: 1, maximum: 200, default: 20 }, timezone: TZ_PROP },
    },
  },
  {
    name: 'get_programs', title: 'Training programs',
    description: 'All training programs with their days and planned exercises (sets, rep range, weight step, rest time). Marks the active program.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  },
  {
    name: 'list_exercises', title: 'Exercise list',
    description: 'All exercises in the user\'s library with muscle group, number of sessions, last date and best e1RM. Useful to find exact exercise names.',
    inputSchema: { type: 'object', additionalProperties: false, properties: { include_unused: { type: 'boolean', default: false }, timezone: TZ_PROP } },
  },
].map(t => ({ ...t, annotations: { title: t.title, ...RO } }));

function inRange(ts: number, from: string | undefined, to: string | undefined, tz?: string) {
  const k = dayKey(ts, tz);
  return (!from || k >= from) && (!to || k <= to);
}

function runTool(name: string, args: any, data: any, updatedAt: string | null): unknown {
  const c = new Ctx(data, typeof args?.timezone === 'string' ? args.timezone : undefined);
  const W = c.workouts;
  switch (name) {
    case 'get_overview': {
      const s = data.settings || {}, now = Date.now(), DAY = 864e5;
      const prog = c.activeProgram();
      const days = prog?.days || [];
      const lastInProg = W.find(w => w.dayId && days.some((d: any) => d.id === w.dayId));
      const next = days.length ? (lastInProg ? days[(days.findIndex((d: any) => d.id === lastInProg.dayId) + 1) % days.length] : days[0]) : null;
      const groupSets: Record<string, number> = {};
      for (const w of W.filter(w => w.start > now - 28 * DAY)) for (const it of w.items || []) { const g = c.group(it.exId) || 'other'; groupSets[g] = (groupSets[g] || 0) + it.sets.length; }
      const a = data.active;
      return {
        data_synced_at: updatedAt,
        profile: { goal: s.goal || null, experience: s.level || null, bodyweight_kg: num(s.bw) || null, notes: s.notes || null, default_rest_s: s.rest || null },
        totals: {
          workouts: W.length, first: fmtTime(W[W.length - 1]?.start, c.tz), last: fmtTime(W[0]?.start, c.tz),
          sets: W.reduce((x, w) => x + (w.items || []).reduce((y: number, it: any) => y + it.sets.length, 0), 0),
          volume_kg: Math.round(W.reduce((x, w) => x + (w.items || []).reduce((y: number, it: any) => y + volume(it.sets), 0), 0)),
        },
        frequency: {
          last_7_days: W.filter(w => w.start > now - 7 * DAY).length,
          last_28_days: W.filter(w => w.start > now - 28 * DAY).length,
          avg_per_week_last_12_weeks: r1(W.filter(w => w.start > now - 84 * DAY).length / 12),
        },
        active_program: prog ? { name: prog.name, days: days.map((d: any) => d.name), next_day: next?.name || null } : null,
        sets_per_muscle_group_last_28_days: groupSets,
        latest_workouts: W.slice(0, 5).map(w => c.workoutSummary(w)),
        workout_in_progress: a ? { name: a.name, started: fmtTime(a.start, c.tz), sets_done: (a.items || []).reduce((x: number, it: any) => x + it.sets.filter((s: any) => s.done).length, 0) } : null,
      };
    }
    case 'list_workouts': {
      let list = W.filter(w => inRange(w.start, args?.from, args?.to, c.tz));
      let note: string | undefined;
      if (args?.exercise) {
        const f = c.findExercise(args.exercise);
        const ids = new Set((f.exact ? [f.exact] : f.candidates).map((e: any) => e.id));
        if (!ids.size) note = `No exercise matches "${args.exercise}". Use list_exercises to see names.`;
        list = list.filter(w => (w.items || []).some((it: any) => ids.has(it.exId)));
      }
      const limit = Math.min(100, Math.max(1, Number(args?.limit) || 20));
      return { total_matching: list.length, returned: Math.min(limit, list.length), ...(note ? { note } : {}), workouts: list.slice(0, limit).map(w => c.workoutSummary(w)) };
    }
    case 'get_workout': {
      const list = args?.id ? W.filter(w => w.id === args.id) : args?.date ? W.filter(w => dayKey(w.start, c.tz) === args.date) : W.slice(0, 1);
      if (!list.length) return { error: 'Workout not found. Use list_workouts to get ids.' };
      return {
        workouts: list.map(w => ({
          ...c.workoutSummary(w),
          exercises: (w.items || []).map((it: any) => ({
            name: c.name(it.exId), muscle_group: c.group(it.exId), plan: c.planText(it.plan), plan_rest_s: it.plan?.rest || null,
            sets: it.sets.map((s: any) => ({ weight_kg: num(s.w), reps: num(s.r) })),
            metrics: c.exMetrics(it, w),
          })),
          ai_review: w.ai?.status === 'done' ? w.ai.result : null,
        })),
      };
    }
    case 'exercise_history': {
      const f = c.findExercise(String(args?.exercise || ''));
      if (!f.exact) {
        return f.candidates.length
          ? { error: 'Several exercises match — call again with one exact name.', candidates: f.candidates.map((e: any) => e.name) }
          : { error: `No exercise matches "${args?.exercise}". Use list_exercises to see names.` };
      }
      const ex = f.exact, ss = c.sessionsFor(ex.id);
      const limit = Math.min(200, Math.max(1, Number(args?.limit) || 20));
      const sessions = ss.map(({ w, it }) => ({
        date: fmtTime(w.start, c.tz), workout_id: w.id, sets: c.setsText(it.sets), plan: c.planText(it.plan),
        top_weight: Math.max(0, ...it.sets.map((s: any) => num(s.w))), best_e1rm: r1(bestE1(it.sets)), volume_kg: Math.round(volume(it.sets)),
      }));
      const best = sessions.reduce((b: any, s: any) => (!b || s.best_e1rm > b.best_e1rm ? s : b), null);
      const heaviest = sessions.reduce((b: any, s: any) => (!b || s.top_weight > b.top_weight ? s : b), null);
      const last4 = sessions.slice(0, 4).map((s: any) => s.best_e1rm);
      const plan = c.planFor(ex.id);
      const ai = data.recs?.[ex.id];
      const lastTs = ss[0] ? (ss[0].w.end || ss[0].w.start) : 0;
      return {
        exercise: ex.name, muscle_group: ex.group || null, sessions_total: sessions.length,
        records: best ? { best_e1rm: best.best_e1rm, best_e1rm_date: best.date, max_weight: heaviest.top_weight, max_weight_date: heaviest.date } : null,
        trend_e1rm_last_sessions_newest_first: last4,
        change_e1rm_first_to_last_pct: sessions.length > 1 && sessions[sessions.length - 1].best_e1rm ? r1((sessions[0].best_e1rm / sessions[sessions.length - 1].best_e1rm - 1) * 100) : null,
        current_plan: plan ? { sets: plan.sets, reps: plan.repMin === plan.repMax ? `${plan.repMin}` : `${plan.repMin}–${plan.repMax}`, weight_step_kg: plan.step || 2.5, rest_s: plan.rest || data.settings?.rest || null } : null,
        next_session_recommendation: ai && ai.at >= lastTs ? { weight_kg: num(ai.w), reps: num(ai.r), why: ai.note || null, source: 'ai' } : (() => { const r = c.ruleRec(ex.id, plan); return r ? { ...r, source: 'double_progression' } : null; })(),
        sessions: sessions.slice(0, limit),
      };
    }
    case 'get_programs': {
      const active = c.activeProgram();
      return {
        programs: (data.programs || []).map((p: any) => ({
          name: p.name, active: p.id === active?.id,
          days: (p.days || []).map((d: any) => ({
            name: d.name,
            exercises: (d.items || []).map((it: any) => ({ name: c.name(it.exId), muscle_group: c.group(it.exId), sets: it.sets, reps: it.repMin === it.repMax ? `${it.repMin}` : `${it.repMin}–${it.repMax}`, weight_step_kg: it.step || 2.5, rest_s: it.rest || data.settings?.rest || null })),
          })),
        })),
      };
    }
    case 'list_exercises': {
      const rows = [...c.ex.values()].map((e: any) => {
        const ss = c.sessionsFor(e.id);
        return { name: e.name, muscle_group: e.group || null, sessions: ss.length, last: ss[0] ? fmtTime(ss[0].w.start, c.tz) : null, best_e1rm: ss.length ? r1(Math.max(...ss.map(s => bestE1(s.it.sets)))) : null };
      }).filter(r => args?.include_unused || r.sessions > 0).sort((a, b) => b.sessions - a.sessions || a.name.localeCompare(b.name));
      return { exercises: rows };
    }
  }
  throw Object.assign(new Error(`Unknown tool: ${name}`), { code: -32602 });
}

/* ---------------- JSON-RPC ---------------- */
type Rpc = { jsonrpc: '2.0'; id?: string | number | null; method?: string; params?: any };
const ok = (id: any, result: any) => ({ jsonrpc: '2.0', id, result: { resultType: 'complete', ...result } });
const fail = (id: any, code: number, message: string, data?: unknown) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } });

async function handleMessage(msg: Rpc, token: string, headerVer: string | null): Promise<{ status: number; body: any }> {
  const id = msg.id ?? null;
  const isNotification = msg.id === undefined;
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return { status: 400, body: fail(id, -32600, 'Invalid Request') };
  if (isNotification) return { status: 202, body: null };

  const metaVer: string | undefined = msg.params?._meta?.[META_VER];
  const modern = !!metaVer || (!!headerVer && MODERN.includes(headerVer) && msg.method !== 'initialize');
  const ver = metaVer || headerVer || '2025-03-26';
  if (modern) {
    if (metaVer && headerVer && metaVer !== headerVer) return { status: 400, body: fail(id, -32020, 'MCP-Protocol-Version header does not match _meta protocolVersion') };
    if (!MODERN.includes(ver) && !LEGACY.includes(ver)) return { status: 400, body: fail(id, -32022, 'Unsupported protocol version', { supported: [...MODERN, ...LEGACY], requested: ver }) };
  }
  const withInfo = (r: any) => modern ? { ...r, _meta: { 'io.modelcontextprotocol/serverInfo': SERVER_INFO } } : r;
  const caps = { tools: { listChanged: false } };

  switch (msg.method) {
    case 'initialize': {
      const req = msg.params?.protocolVersion;
      const pv = LEGACY.includes(req) ? req : LEGACY[0];
      return { status: 200, body: ok(id, { protocolVersion: pv, capabilities: caps, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS }) };
    }
    case 'server/discover':
      return { status: 200, body: ok(id, withInfo({ supportedVersions: [...MODERN, ...LEGACY], capabilities: caps, instructions: INSTRUCTIONS, ttlMs: 3600000, cacheScope: 'public' })) };
    case 'ping':
      return { status: 200, body: ok(id, {}) };
    case 'tools/list':
      return { status: 200, body: ok(id, withInfo({ tools: TOOLS, ttlMs: 3600000, cacheScope: 'public' })) };
    case 'tools/call': {
      const name = msg.params?.name;
      if (!TOOLS.some(t => t.name === name)) return { status: 200, body: fail(id, -32602, `Unknown tool: ${name}`) };
      const loaded = await loadData(token);
      if (!loaded.ok) return loaded.status === 401 ? { status: 401, body: 'unauthorized' } : { status: 200, body: ok(id, withInfo({ isError: true, content: [{ type: 'text', text: 'Could not read data from the Podhod cloud. Try again later.' }] })) };
      if (!loaded.data) return { status: 200, body: ok(id, withInfo({ content: [{ type: 'text', text: 'No data has been synced to the cloud yet. Ask the user to sign in to the cloud in the Podhod app settings.' }] })) };
      try {
        const result = runTool(name, msg.params?.arguments || {}, loaded.data, loaded.updatedAt);
        const isErr = !!(result && typeof result === 'object' && 'error' in (result as any));
        return { status: 200, body: ok(id, withInfo({ content: [{ type: 'text', text: JSON.stringify(result) }], isError: isErr })) };
      } catch (e: any) {
        return { status: 200, body: ok(id, withInfo({ isError: true, content: [{ type: 'text', text: `Tool error: ${e?.message || e}` }] })) };
      }
    }
    case 'resources/list': return { status: 200, body: ok(id, withInfo({ resources: [], ttlMs: 3600000, cacheScope: 'public' })) };
    case 'prompts/list': return { status: 200, body: ok(id, withInfo({ prompts: [], ttlMs: 3600000, cacheScope: 'public' })) };
    default:
      return { status: modern ? 404 : 200, body: fail(id, -32601, `Method not found: ${msg.method}`) };
  }
}

export async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  // Метаданные защищённого ресурса (RFC 9728): где входить
  if (req.method === 'GET' && /\/(\.well-known\/)?oauth-protected-resource(\/.*)?$/.test(url.pathname)) return json(protectedResourceMetadata());
  if (req.method !== 'POST') return json({ error: 'Use POST for MCP requests' }, 405, { Allow: 'POST, OPTIONS' });

  const auth = req.headers.get('authorization') || '';
  const m = auth.match(/^Bearer\s+(.+)$/i);
  if (!m) return unauthorized();
  const token = m[1].trim();

  let body: any;
  try { body = await req.json(); } catch { return json(fail(null, -32700, 'Parse error'), 400); }
  const headerVer = req.headers.get('mcp-protocol-version');

  // Проверяем токен заранее (для любого запроса, не только вызова инструментов)
  const check = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: SB_KEY, Authorization: `Bearer ${token}` } });
  if (check.status === 401 || check.status === 403) return unauthorized('invalid_token', 'The access token is invalid or expired');

  const batch = Array.isArray(body);
  const msgs: Rpc[] = batch ? body : [body];
  const out: any[] = [];
  let status = 202;
  for (const msg of msgs) {
    const r = await handleMessage(msg, token, headerVer);
    if (r.body === 'unauthorized') return unauthorized('invalid_token', 'The access token is invalid or expired');
    if (r.body !== null) { out.push(r.body); status = batch ? 200 : r.status; }
  }
  if (!out.length) return new Response(null, { status: 202, headers: CORS });
  return json(batch ? out : out[0], status);
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handler);
