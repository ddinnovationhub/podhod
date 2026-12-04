// «Подход» — push-уведомления. Supabase Edge Function без внешних зависимостей.
//
// Маршруты:
//   GET  /podhod-push/vapid  — публичный VAPID-ключ для подписки (ключи создаются сами при первом вызове)
//   POST /podhod-push/test   — тестовое уведомление на устройства пользователя (токен пользователя)
//   POST /podhod-push/tick   — вызывается планировщиком pg_cron (заголовок x-cron-secret):
//        kind=rest     — «отдых окончен» для заблокированного экрана
//        kind=schedule — напоминания о тренировке, долгий перерыв, итоги недели
//
// Web Push: VAPID (RFC 8292) + шифрование aes128gcm (RFC 8291), только WebCrypto.
// В настройках функции выключите «Verify JWT»: доступ проверяется внутри.

const env = (k: string): string | undefined => { try { return (globalThis as any).Deno?.env.get(k) || undefined; } catch { return undefined; } };
const SB_URL = (env('SUPABASE_URL') || 'https://rtlosdfkcenyaunxgjvs.supabase.co').replace(/\/$/, '');
const PUBLISHABLE = 'sb_publishable_l5ihtznfq2GpXHoOEq3f3Q_4e32VY6h';
function secretKey(): string {
  try { const j = JSON.parse(env('SUPABASE_SECRET_KEYS') || '{}'); if (j.default) return j.default; } catch { /* legacy */ }
  return env('SUPABASE_SERVICE_ROLE_KEY') || '';
}
const VAPID_SUB = 'https://ddinnovationhub.github.io/podhod';
const nowMs = () => (globalThis as any).__PODHOD_NOW ?? Date.now(); // подмена времени в тестах

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type, apikey, x-cron-secret',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

/* ---------------- REST (служебный ключ, только внутри функции) ---------------- */
async function db(path: string, opt: { method?: string; body?: unknown; prefer?: string } = {}): Promise<any> {
  const key = secretKey();
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`; // устаревший service_role JWT
  if (opt.prefer) h.Prefer = opt.prefer;
  const res = await fetch(`${SB_URL}/rest/v1/${path}`, { method: opt.method || 'GET', headers: h, body: opt.body === undefined ? undefined : JSON.stringify(opt.body) });
  const txt = await res.text();
  if (!res.ok) throw new Error(`db ${res.status}: ${txt.slice(0, 200)}`);
  return txt ? JSON.parse(txt) : null;
}

/* ---------------- base64url ---------------- */
const b64u = (buf: ArrayBuffer | Uint8Array) => {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ''; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const unb64u = (s: string) => { const p = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(p + '==='.slice((p.length + 3) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
const cat = (...a: Uint8Array[]) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of a) { out.set(x, o); o += x.length; } return out; };
const enc = new TextEncoder();

/* ---------------- VAPID ---------------- */
let vapidCache: { pub: string; priv: CryptoKey } | null = null;
async function vapid(): Promise<{ pub: string; priv: CryptoKey }> {
  if (vapidCache) return vapidCache;
  let row = (await db('push_config?id=eq.1&select=vapid_public,vapid_private_jwk'))?.[0];
  if (!row?.vapid_public) {
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
    const jwk = await crypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    // записываем, только если ключей ещё нет (одновременный первый запуск не перезапишет)
    await db('push_config?id=eq.1&vapid_public=is.null', { method: 'PATCH', body: { vapid_public: pub, vapid_private_jwk: jwk } });
    row = (await db('push_config?id=eq.1&select=vapid_public,vapid_private_jwk'))?.[0];
  }
  const priv = await crypto.subtle.importKey('jwk', row.vapid_private_jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  vapidCache = { pub: row.vapid_public, priv };
  return vapidCache;
}
async function vapidHeader(endpoint: string): Promise<string> {
  const { pub, priv } = await vapid();
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(nowMs() / 1000) + 12 * 3600, sub: VAPID_SUB })));
  const sig = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, priv, enc.encode(`${head}.${body}`));
  return `vapid t=${head}.${body}.${b64u(sig)}, k=${pub}`;
}

/* ---------------- Шифрование aes128gcm (RFC 8291) ---------------- */
async function hkdf(salt: Uint8Array, ikm: Uint8Array, info: Uint8Array, len: number) {
  const k = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, k, len * 8));
}
export async function encryptPayload(p256dh: string, auth: string, plaintext: Uint8Array): Promise<Uint8Array> {
  const uaPub = unb64u(p256dh), authSecret = unb64u(auth);
  const as = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const asPub = new Uint8Array(await crypto.subtle.exportKey('raw', as.publicKey));
  const uaKey = await crypto.subtle.importKey('raw', uaPub, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, as.privateKey, 256));
  const ikm = await hkdf(authSecret, shared, cat(enc.encode('WebPush: info\0'), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key, cat(plaintext, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // 4096
  return cat(salt, rs, new Uint8Array([asPub.length]), asPub, ct);
}

type Sub = { endpoint: string; user_id: string; p256dh: string; auth: string };
type Msg = { title: string; body: string; tag?: string; url?: string };

// Отправка одного уведомления. Возвращает 'ok' | 'gone' (подписка больше не действует) | 'error'
async function sendPush(sub: Sub, msg: Msg, ttl = 3600): Promise<'ok' | 'gone' | 'error'> {
  try {
    const body = await encryptPayload(sub.p256dh, sub.auth, enc.encode(JSON.stringify(msg)));
    const res = await fetch(sub.endpoint, {
      method: 'POST',
      headers: { Authorization: await vapidHeader(sub.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'high' },
      body,
    });
    if (res.status === 404 || res.status === 410) return 'gone';
    return res.ok ? 'ok' : 'error';
  } catch { return 'error'; }
}
async function sendToUser(subs: Sub[], msg: Msg, ttl?: number) {
  let sent = 0, failed = 0;
  for (const s of subs) {
    const r = await sendPush(s, msg, ttl);
    if (r === 'ok') sent++; else failed++;
    if (r === 'gone') await db(`push_subs?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: 'DELETE' }).catch(() => {});
  }
  return { sent, failed };
}
// «Застолбить» отправку (защита от дублей при повторных запусках планировщика)
async function claim(userId: string, key: string): Promise<boolean> {
  const r = await db('push_log?on_conflict=user_id,key', { method: 'POST', body: { user_id: userId, key }, prefer: 'resolution=ignore-duplicates,return=representation' });
  return Array.isArray(r) && r.length > 0;
}

/* ---------------- Расписание ---------------- */
const tr = (lang: string, ru: string, en: string) => lang === 'en' ? en : ru;
function localParts(ts: number, tz: string) {
  let f: Intl.DateTimeFormat;
  try { f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }); }
  catch { f = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' }); }
  const p: Record<string, string> = {}; for (const x of f.formatToParts(new Date(ts))) p[x.type] = x.value;
  return { date: `${p.year}-${p.month}-${p.day}`, minutes: (+p.hour % 24) * 60 + +p.minute, weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
const toMin = (t: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? +m[1] * 60 + +m[2] : -1; };
const dayDiff = (a: string, b: string) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / 864e5);
const num = (v: any) => { const n = typeof v === 'number' ? v : parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };
const e1rm = (w: number, r: number) => (r <= 0 || w <= 0) ? 0 : r === 1 ? w : w * (1 + r / 30);

export const NOTIFY_DEFAULTS = { rest: true, remind: { on: false, days: [1, 3, 5], time: '18:00' }, inactive: { on: true, days: 4 }, weekly: { on: true, day: 0, time: '20:00' } };
export function prefs(d: any) {
  const n = d?.settings?.notify || {};
  return {
    rest: n.rest !== false,
    remind: { ...NOTIFY_DEFAULTS.remind, ...(n.remind || {}) },
    inactive: { ...NOTIFY_DEFAULTS.inactive, ...(n.inactive || {}) },
    weekly: { ...NOTIFY_DEFAULTS.weekly, ...(n.weekly || {}) },
    tz: n.tz || 'UTC',
    lang: d?.settings?.lang || n.lang || 'ru',
  };
}
function nextDay(d: any) {
  const p = (d.programs || []).find((x: any) => x.id === d.activeProgram) || (d.programs || [])[0];
  const days = p?.days || []; if (!days.length) return null;
  const ws = [...(d.workouts || [])].sort((a: any, b: any) => b.start - a.start);
  const last = ws.find((w: any) => w.dayId && days.some((x: any) => x.id === w.dayId));
  return last ? days[(days.findIndex((x: any) => x.id === last.dayId) + 1) % days.length] : days[0];
}

// Какие уведомления пора отправить этому пользователю (чистая функция — легко тестировать)
export function dueMessages(d: any, now: number): { key: string; msg: Msg }[] {
  const n = prefs(d), L = n.lang, loc = localParts(now, n.tz), out: { key: string; msg: Msg }[] = [];
  const ws = [...(d.workouts || [])].sort((a: any, b: any) => b.start - a.start);
  const nd = nextDay(d);
  const ndText = nd ? `${nd.name} · ${(nd.items || []).length} ${tr(L, 'упр.', 'exercises')}` : tr(L, 'Откройте «Подход» и начните тренировку', 'Open Podhod and start a workout');
  const doneToday = ws.some((w: any) => localParts(w.start, n.tz).date === loc.date);
  const inWindow = (t: string) => { const m = toMin(t); return m >= 0 && loc.minutes >= m && loc.minutes < m + 60; };

  if (n.remind.on && (n.remind.days || []).includes(loc.weekday) && inWindow(n.remind.time) && !doneToday && !d.active)
    out.push({ key: `remind:${loc.date}`, msg: { title: tr(L, 'Сегодня тренировка 💪', 'Workout day 💪'), body: ndText, tag: 'remind' } });

  if (n.inactive.on && ws.length && inWindow('18:00') && !d.active) {
    const gap = dayDiff(loc.date, localParts(ws[0].start, n.tz).date);
    if (gap >= Math.max(2, num(n.inactive.days)))
      out.push({ key: `inactive:${ws[0].id}`, msg: { title: tr(L, `${gap} дн. без тренировок`, `${gap} days without a workout`), body: nd ? tr(L, `Следующая — ${nd.name}. Даже короткая тренировка лучше пропуска.`, `Next up: ${nd.name}. A short session beats skipping.`) : ndText, tag: 'inactive' } });
  }

  if (n.weekly.on && loc.weekday === num(n.weekly.day) && inWindow(n.weekly.time)) {
    const W = 7 * 864e5, cur = ws.filter((w: any) => w.start > now - W), prev = ws.filter((w: any) => w.start <= now - W && w.start > now - 2 * W);
    const vol = (list: any[]) => list.reduce((a, w) => a + (w.items || []).reduce((b: number, it: any) => b + it.sets.reduce((c: number, s: any) => c + num(s.w) * num(s.r), 0), 0), 0);
    const sets = cur.reduce((a: number, w: any) => a + (w.items || []).reduce((b: number, it: any) => b + it.sets.length, 0), 0);
    let prs = 0;
    for (const w of cur) for (const it of w.items || []) {
      const best = Math.max(0, ...it.sets.map((s: any) => e1rm(num(s.w), num(s.r))));
      const before = Math.max(0, ...ws.filter((x: any) => x.start < w.start).flatMap((x: any) => (x.items || []).filter((i: any) => i.exId === it.exId).flatMap((i: any) => i.sets.map((s: any) => e1rm(num(s.w), num(s.r))))));
      if (before > 0 && best > before) prs++;
    }
    const v = vol(cur), pv = vol(prev);
    const body = cur.length
      ? [tr(L, `${cur.length} трен.`, `${cur.length} workouts`), tr(L, `${sets} подх.`, `${sets} sets`), `${tr(L, 'тоннаж', 'volume')} ${(v / 1000).toFixed(1)} ${tr(L, 'т', 't')}${pv ? ` (${v >= pv ? '+' : ''}${Math.round((v / pv - 1) * 100)}%)` : ''}`, prs ? tr(L, `рекордов: ${prs} 🏆`, `${prs} PR 🏆`) : ''].filter(Boolean).join(' · ')
      : tr(L, `На этой неделе тренировок не было. ${nd ? 'Следующая — ' + nd.name : ''}`, `No workouts this week. ${nd ? 'Next up: ' + nd.name : ''}`).trim();
    out.push({ key: `weekly:${loc.date}`, msg: { title: tr(L, 'Итоги недели', 'Your week'), body, tag: 'weekly' } });
  }
  return out;
}

async function subsByUser(userIds?: string[]): Promise<Map<string, Sub[]>> {
  const q = userIds ? `&user_id=in.(${userIds.join(',')})` : '';
  const rows: Sub[] = await db(`push_subs?select=endpoint,user_id,p256dh,auth${q}`) || [];
  const m = new Map<string, Sub[]>(); for (const r of rows) { if (!m.has(r.user_id)) m.set(r.user_id, []); m.get(r.user_id)!.push(r); }
  return m;
}

async function tickRest() {
  // атомарно забираем наступившие таймеры отдыха
  const due = await db(`push_timers?fire_at=lte.${new Date(nowMs()).toISOString()}`, { method: 'DELETE', prefer: 'return=representation' }) || [];
  if (!due.length) return { rest: 0 };
  const subs = await subsByUser([...new Set(due.map((t: any) => t.user_id))] as string[]);
  let sent = 0;
  for (const t of due) {
    if (nowMs() - Date.parse(t.fire_at) > 120000) continue; // слишком старый — не беспокоим
    const r = await sendToUser(subs.get(t.user_id) || [], { title: t.title || 'Отдых окончен', body: t.body || '', tag: 'rest' }, 60);
    sent += r.sent;
  }
  return { rest: sent };
}
async function tickSchedule() {
  const subs = await subsByUser();
  if (!subs.size) return { scheduled: 0 };
  const rows = await db(`user_data?select=user_id,data&user_id=in.(${[...subs.keys()].join(',')})`) || [];
  let sent = 0;
  for (const row of rows) {
    for (const m of dueMessages(row.data || {}, nowMs())) {
      if (await claim(row.user_id, m.key)) sent += (await sendToUser(subs.get(row.user_id) || [], m.msg)).sent;
    }
  }
  return { scheduled: sent };
}

export async function handler(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const route = url.pathname.replace(/\/+$/, '').split('/').pop();
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  try {
    if (req.method === 'GET' && route === 'vapid') return json({ publicKey: (await vapid()).pub });

    if (req.method === 'POST' && route === 'tick') {
      const cfg = (await db('push_config?id=eq.1&select=cron_secret'))?.[0];
      if (!cfg?.cron_secret || req.headers.get('x-cron-secret') !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);
      const { kind } = await req.json().catch(() => ({ kind: 'rest' }));
      const r: any = await tickRest();
      if (kind === 'schedule') Object.assign(r, await tickSchedule());
      return json(r);
    }

    if (req.method === 'POST' && route === 'test') {
      const auth = req.headers.get('authorization') || '';
      const u = await fetch(`${SB_URL}/auth/v1/user`, { headers: { apikey: PUBLISHABLE, Authorization: auth } });
      if (!u.ok) return json({ error: 'unauthorized' }, 401);
      const user = await u.json();
      const { lang } = await req.json().catch(() => ({}));
      const subs = (await subsByUser([user.id])).get(user.id) || [];
      if (!subs.length) return json({ sent: 0, failed: 0, error: 'no_subscriptions' });
      return json(await sendToUser(subs, { title: tr(lang, 'Уведомления работают ✅', 'Notifications work ✅'), body: tr(lang, 'Так будут выглядеть напоминания «Подхода».', 'This is how Podhod reminders will look.'), tag: 'test' }, 300));
    }
    return json({ error: 'not found' }, 404);
  } catch (e: any) {
    return json({ error: String(e?.message || e) }, 500);
  }
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handler);
