'use strict';
/* =========================================================
   Облачная синхронизация через Supabase (без сторонних библиотек).
   - Вход по email и паролю (без писем — подтверждение email отключено в Supabase).
   - Все данные пользователя — один JSON-документ в таблице user_data.
   - Ключ OpenAI не входит в общий JSON с тренировками: он хранится в отдельной таблице user_secrets,
     закрытой от ИИ-ассистентов (MCP). Синхронизируется между устройствами пользователя.
   - Без сети изменения копятся локально и отправляются позже.
   ========================================================= */

const CLOUD = window.PODHOD_CONFIG || {};
const CLOUD_ON = !!(CLOUD.supabaseUrl && CLOUD.supabaseAnonKey);
const AUTH_KEY = 'podhod.auth';
const SYNC_KEY = 'podhod.sync';

const cloud = {
  session: readJSON(AUTH_KEY),           // { access_token, refresh_token, expires_at, email, user_id }
  meta: readJSON(SYNC_KEY) || { syncedAt: null, dirty: false, lastOk: 0 },
  status: 'idle',                         // idle | syncing | ok | offline | error
  error: '',
  mode: 'signup',                         // signup | login
  busy: false,
  timer: null,
  applying: false,
};

function readJSON(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function writeJSON(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} }
const saveMeta = () => writeJSON(SYNC_KEY, cloud.meta);

/* ---------- HTTP ---------- */
async function sb(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const h = { apikey: CLOUD.supabaseAnonKey, 'Content-Type': 'application/json', ...headers };
  if (auth) h.Authorization = 'Bearer ' + (await accessToken());
  const res = await fetch(CLOUD.supabaseUrl.replace(/\/$/, '') + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined });
  const txt = await res.text();
  let j = null; try { j = txt ? JSON.parse(txt) : null; } catch {}
  if (!res.ok) {
    const msg = j?.msg || j?.message || j?.error_description || j?.error || (tr('Ошибка ', 'Error ') + res.status);
    const err = new Error(msg); err.status = res.status; throw err;
  }
  return j;
}

function setSession(s) {
  cloud.session = s ? {
    access_token: s.access_token, refresh_token: s.refresh_token,
    expires_at: Date.now() + (s.expires_in || 3600) * 1000,
    email: s.user?.email || cloud.session?.email, user_id: s.user?.id || cloud.session?.user_id,
  } : null;
  writeJSON(AUTH_KEY, cloud.session);
}

async function accessToken() {
  const s = cloud.session;
  if (!s) throw new Error(tr('Не выполнен вход', 'Not signed in'));
  if (Date.now() < s.expires_at - 60000) return s.access_token;
  try {
    const r = await sb('/auth/v1/token?grant_type=refresh_token', { method: 'POST', auth: false, body: { refresh_token: s.refresh_token } });
    setSession(r);
    return cloud.session.access_token;
  } catch (e) {
    if (e.status && e.status < 500) { setSession(null); cloud.status = 'idle'; cloud.error = tr('Сессия истекла — войдите снова', 'Session expired — please sign in again'); render(); }
    throw e;
  }
}

/* ---------- Auth (email + пароль) ---------- */
async function afterLogin(r) {
  if (!r?.access_token) throw new Error(tr('Аккаунт создан, но требуется подтверждение email. Отключите «Confirm email» в Supabase и войдите снова.', 'Account created, but email confirmation is required. Disable “Confirm email” in Supabase and sign in again.'));
  setSession(r); cloud.grants = null;
  cloud.meta = { syncedAt: null, dirty: true, lastOk: 0 }; saveMeta();
  await syncNow(true);
}
async function signIn(email, password) {
  await afterLogin(await sb('/auth/v1/token?grant_type=password', { method: 'POST', auth: false, body: { email, password } }));
}
async function signUp(email, password) {
  await afterLogin(await sb('/auth/v1/signup', { method: 'POST', auth: false, body: { email, password } }));
}
async function logout() {
  try { await sb('/auth/v1/logout', { method: 'POST' }); } catch {}
  setSession(null); cloud.meta = { syncedAt: null, dirty: false, lastOk: 0 }; saveMeta();
  cloud.grants = null; cloud.status = 'idle'; render();
}

/* ---------- Data ---------- */
function forCloud(d) {
  const c = JSON.parse(JSON.stringify(d));
  if (c.settings) c.settings.apiKey = '';
  return c;
}
function isEmptyLocal(d) { return !d.workouts.length && !d.programs.length && !d.active; }

// Объединение двух версий (локальная побеждает при совпадении id).
// Упражнения с одинаковым названием считаются одним и тем же — ссылки переназначаются.
function mergeData(local, remote) {
  const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
  const remap = {};
  const exByName = new Map(remote.exercises.map(e => [norm(e.name), e]));
  for (const e of local.exercises) { const r = exByName.get(norm(e.name)); if (r && r.id !== e.id) remap[e.id] = r.id; }
  const fix = id => remap[id] || id;
  const L = JSON.parse(JSON.stringify(local));
  L.exercises = L.exercises.filter(e => !remap[e.id]);
  L.workouts.forEach(w => w.items.forEach(it => { it.exId = fix(it.exId); }));
  L.programs.forEach(p => p.days.forEach(d => d.items.forEach(it => { it.exId = fix(it.exId); })));
  if (L.active) L.active.items.forEach(it => { it.exId = fix(it.exId); });
  const recs = {}; Object.entries(L.recs || {}).forEach(([k, v]) => { recs[fix(k)] = v; }); L.recs = recs;

  const union = (a, b) => { const m = new Map(); b.forEach(x => m.set(x.id, x)); a.forEach(x => m.set(x.id, x)); return [...m.values()]; };
  return {
    ...remote, ...L,
    exercises: union(L.exercises, remote.exercises),
    workouts: union(L.workouts, remote.workouts).sort((x, y) => y.start - x.start),
    programs: union(L.programs, remote.programs),
    recs: { ...(remote.recs || {}), ...L.recs },
    active: L.active || remote.active || null,
    activeProgram: L.activeProgram || remote.activeProgram,
    settings: { ...(remote.settings || {}), ...L.settings, apiKey: local.settings.apiKey },
    review: L.review || remote.review || null,
  };
}

function applyRemote(remoteData) {
  const apiKey = data.settings.apiKey, keep = { name: data.settings.name, lang: data.settings.lang };
  const f = fresh();
  cloud.applying = true;
  data = migrate(Object.assign(f, remoteData, { settings: Object.assign(f.settings, remoteData.settings, { apiKey }) }));
  for (const k of ['name', 'lang']) if (!data.settings[k] && keep[k]) data.settings[k] = keep[k]; // не терять то, что ввели при первом запуске
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
  cloud.applying = false;
}

async function fetchRemote() {
  const rows = await sb(`/rest/v1/user_data?select=data,updated_at&user_id=eq.${cloud.session.user_id}`);
  return rows && rows[0] ? rows[0] : null;
}
async function pushRemote() {
  const rows = await sb('/rest/v1/user_data?on_conflict=user_id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
    body: { user_id: cloud.session.user_id, data: forCloud(data) },
  });
  return rows?.[0]?.updated_at || new Date().toISOString();
}

/* ---------- Ключ OpenAI в аккаунте ---------- */
// Побеждает более свежая версия: локальное время изменения (podhod.keyAt) против updated_at на сервере.
const KEY_AT = 'podhod.keyAt';
const keyAt = () => { try { return +localStorage.getItem(KEY_AT) || 0; } catch { return 0; } };
const setKeyAt = t => { try { localStorage.setItem(KEY_AT, String(t)); } catch {} };
let keyTimer = null;
// Вызывается при изменении ключа в Настройках
function keyChanged() { setKeyAt(Date.now()); clearTimeout(keyTimer); keyTimer = setTimeout(syncKey, 1200); }
async function syncKey() {
  if (!CLOUD_ON || !cloud.session || !navigator.onLine) return;
  try {
    const rows = await sb(`/rest/v1/user_secrets?select=openai_key,updated_at&user_id=eq.${cloud.session.user_id}`);
    cloud.keyTable = true;
    const r = rows?.[0], remote = r?.openai_key || '', rt = r ? Date.parse(r.updated_at) : 0, local = data.settings.apiKey || '';
    if (remote === local) return;
    if (r && (rt > keyAt() || !local)) {
      if (!remote && local && !keyAt()) { /* ключ есть только здесь — отправим ниже */ }
      else { data.settings.apiKey = remote; setKeyAt(rt); save(); render(); if (remote) toast(tr('Ключ OpenAI загружен из аккаунта 🔑', 'OpenAI key loaded from your account 🔑')); return; }
    }
    await sb('/rest/v1/user_secrets?on_conflict=user_id', {
      method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: { user_id: cloud.session.user_id, openai_key: local || null, updated_at: new Date().toISOString() },
    });
    if (!keyAt()) setKeyAt(Date.now());
  } catch (e) {
    if (e.status === 404 || /user_secrets/.test(e.message || '')) { cloud.keyTable = false; render(); }
  }
}

/* ---------- Sync ---------- */
async function syncNow(firstLogin = false) {
  if (!CLOUD_ON || !cloud.session || cloud.busy) return;
  if (!navigator.onLine) { cloud.status = 'offline'; renderCloudBadge(); return; }
  cloud.busy = true; cloud.status = 'syncing'; renderCloudBadge();
  try {
    const remote = await fetchRemote();
    let changedLocal = false;
    if (remote && remote.updated_at !== cloud.meta.syncedAt) {
      if (firstLogin && isEmptyLocal(data)) { applyRemote(remote.data); cloud.meta.dirty = false; }
      else if (!cloud.meta.dirty) applyRemote(remote.data);
      else { applyRemote(mergeData(data, remote.data)); cloud.meta.dirty = true; }
      cloud.meta.syncedAt = remote.updated_at; changedLocal = true;
    }
    if (cloud.meta.dirty || !remote) {
      cloud.meta.syncedAt = await pushRemote();
      cloud.meta.dirty = false;
    }
    cloud.meta.lastOk = Date.now(); saveMeta();
    cloud.status = 'ok'; cloud.error = '';
    syncKey();
    if (changedLocal) { render(); if (firstLogin) toast(tr('Данные из облака загружены', 'Cloud data loaded')); }
    else if (firstLogin) toast(tr('Данные сохранены в облако ☁️', 'Data saved to the cloud ☁️'));
  } catch (e) {
    cloud.status = navigator.onLine ? 'error' : 'offline';
    cloud.error = e.message || String(e);
  } finally {
    cloud.busy = false; renderCloudBadge();
    if (cloud.meta.dirty && cloud.status === 'ok') schedulePush();
  }
}

function schedulePush() {
  clearTimeout(cloud.timer);
  cloud.timer = setTimeout(syncNow, 2500);
}

// Вызывается из save() в app.js
function cloudChanged() {
  if (!CLOUD_ON || !cloud.session || cloud.applying) return;
  cloud.meta.dirty = true; saveMeta();
  schedulePush();
}

/* ---------- UI ---------- */
function cloudStatusText() {
  if (cloud.status === 'syncing') return tr('Синхронизация…', 'Syncing…');
  if (cloud.status === 'offline') return cloud.meta.dirty ? tr('Нет сети — изменения отправятся позже', 'Offline — changes will be sent later') : tr('Нет сети', 'Offline');
  if (cloud.status === 'error') return tr('Ошибка: ', 'Error: ') + cloud.error;
  if (cloud.meta.dirty) return tr('Есть несохранённые изменения', 'Unsaved changes');
  if (cloud.meta.lastOk) return tr('Сохранено в облаке · ', 'Saved to cloud · ') + new Date(cloud.meta.lastOk).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
  return tr('Подключено', 'Connected');
}
function renderCloudBadge() {
  const el = document.getElementById('cloud-status');
  if (el) { el.textContent = cloudStatusText(); el.dataset.state = cloud.status; }
}

function cloudSection() {
  if (!CLOUD_ON) return '';
  let body;
  if (cloud.session) {
    body = `<div style="display:flex;align-items:center;gap:12px">
        <div style="font-size:28px">☁️</div>
        <div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis">${esc(cloud.session.email || '')}</b>
        <span class="muted small" id="cloud-status" data-state="${cloud.status}">${esc(cloudStatusText())}</span></div>
      </div>
      <div class="btn-row"><button class="btn sm" data-action="cloud-sync">${tr('Синхронизировать', 'Sync now')}</button><button class="btn sm ghost" data-action="cloud-logout">${tr('Выйти', 'Sign out')}</button></div>`;
  } else {
    const signup = cloud.mode === 'signup';
    body = `<p class="muted small" style="margin:0 0 12px">${signup ? tr('Создайте аккаунт — тренировки будут автоматически сохраняться в облако и не пропадут при смене телефона.', 'Create an account — your workouts will be saved to the cloud automatically and will not be lost if you change phones.') : tr('Войдите, и все тренировки будут автоматически сохраняться в облако.', 'Sign in and all your workouts will be saved to the cloud automatically.')}</p>
      ${cloud.error ? `<div class="note" style="margin-bottom:12px">${esc(cloud.error)}</div>` : ''}
      <label class="field"><span>Email</span><input class="input" id="cloud-email" type="email" inputmode="email" autocomplete="username" autocapitalize="off" placeholder="you@example.com" value="${esc(cloud.lastEmail || '')}"></label>
      <label class="field"><span>${tr('Пароль', 'Password')}${signup ? tr(' (минимум 6 символов)', ' (at least 6 characters)') : ''}</span><input class="input" id="cloud-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}"></label>
      <button class="btn primary block" data-action="cloud-${signup ? 'signup' : 'login'}">${signup ? tr('Создать аккаунт', 'Create account') : tr('Войти', 'Sign in')}</button>
      <div class="btn-row"><button class="btn sm ghost" data-action="cloud-mode">${signup ? tr('Уже есть аккаунт? Войти', 'Already have an account? Sign in') : tr('Нет аккаунта? Создать', 'No account? Create one')}</button></div>`;
  }
  return `<div class="sec">${tr('Облако', 'Cloud')}</div><div class="card">${body}</div>`;
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action^="cloud-"]');
  if (!el || cloud.busy) return;
  const a = el.dataset.action;
  try {
    if (a === 'cloud-login' || a === 'cloud-signup') {
      const email = document.getElementById('cloud-email').value.trim(), pass = document.getElementById('cloud-pass').value;
      cloud.lastEmail = email;
      if (!/^\S+@\S+\.\S+$/.test(email)) { toast(tr('Введите корректный email', 'Enter a valid email')); return; }
      if (pass.length < 6) { toast(tr('Пароль — минимум 6 символов', 'Password must be at least 6 characters')); return; }
      el.disabled = true; cloud.error = '';
      await (a === 'cloud-login' ? signIn(email, pass) : signUp(email, pass));
      render(); ext('onbAfterLogin');
    } else if (a === 'cloud-mode') { cloud.mode = cloud.mode === 'signup' ? 'login' : 'signup'; cloud.error = ''; render(); }
    else if (a === 'cloud-sync') { await syncNow(); render(); }
    else if (a === 'cloud-copy-mcp') { try { await navigator.clipboard.writeText(MCP_URL); toast(tr('Адрес скопирован', 'URL copied')); } catch { toast(MCP_URL); } }
    else if (a === 'cloud-revoke') {
      if (!confirm(tr('Отключить этого ассистента? Он больше не сможет читать ваши тренировки.', 'Revoke this assistant? It will no longer be able to read your workouts.'))) return;
      el.disabled = true;
      await sb('/auth/v1/user/oauth/grants?client_id=' + encodeURIComponent(el.dataset.id), { method: 'DELETE' });
      cloud.grants = cloud.grants.filter(g => g.client?.id !== el.dataset.id); toast(tr('Доступ отключён', 'Access revoked')); render();
    }
    else if (a === 'cloud-logout') { if (confirm(tr('Выйти из облака? Данные на этом телефоне останутся.', 'Sign out of the cloud? Data on this phone will stay.'))) await logout(); }
  } catch (err) {
    el.disabled = false;
    const m = err.message || String(err);
    const msg = /invalid login|invalid_credentials|invalid grant/i.test(m) ? tr('Неверный email или пароль', 'Invalid email or password')
      : /already registered|already exists/i.test(m) ? tr('Такой аккаунт уже есть — нажмите «Войти»', 'This account already exists — tap “Sign in”')
      : /not confirmed/i.test(m) ? tr('Email не подтверждён — отключите «Confirm email» в Supabase', 'Email not confirmed — disable “Confirm email” in Supabase')
      : /rate limit|seconds/i.test(m) ? tr('Слишком часто — подождите минуту', 'Too many attempts — wait a minute') : m;
    cloud.error = msg; toast(msg); render();
  }
});
/* ---------- ИИ-ассистенты (MCP, только чтение) ---------- */
const MCP_URL = CLOUD_ON ? CLOUD.supabaseUrl.replace(/\/$/, '') + '/functions/v1/podhod-mcp' : '';
cloud.grants = null; cloud.grantsLoading = false; cloud.grantsErr = '';
async function loadGrants() {
  if (!cloud.session || cloud.grantsLoading || !navigator.onLine) return;
  cloud.grantsLoading = true;
  try { const g = await sb('/auth/v1/user/oauth/grants'); cloud.grants = Array.isArray(g) ? g : []; cloud.grantsErr = ''; }
  catch (e) { cloud.grants = []; cloud.grantsErr = e.status === 404 ? 'off' : (e.message || ''); }
  cloud.grantsLoading = false;
  if (ui.tab === 'settings') render();
}
function aiSection() {
  if (!CLOUD_ON) return '';
  let list = '';
  if (!cloud.session) list = `<p class="muted small" style="margin:12px 0 0">${tr('Сначала войдите в облако выше — ассистент читает данные из облака.', 'Sign in to the cloud above first — the assistant reads your data from the cloud.')}</p>`;
  else {
    if (cloud.grants === null) { setTimeout(loadGrants, 0); list = `<p class="muted small" style="margin:12px 0 0">${tr('Загрузка…', 'Loading…')}</p>`; }
    else if (cloud.grants.length) list = `<div class="eyebrow" style="margin-top:16px">${tr('Подключены', 'Connected')}</div>` + cloud.grants.map(g => `
      <div style="display:flex;align-items:center;gap:10px;margin-top:10px">
        <div style="flex:1;min-width:0"><b style="display:block;overflow:hidden;text-overflow:ellipsis">${esc(g.client?.name || tr('ИИ-ассистент', 'AI assistant'))}</b>
        <span class="muted small">${g.granted_at ? tr('с ', 'since ') + new Date(g.granted_at).toLocaleDateString(LOC()) : ''}</span></div>
        <button class="btn sm ghost" data-action="cloud-revoke" data-id="${esc(g.client?.id || '')}">${tr('Отключить', 'Revoke')}</button>
      </div>`).join('');
    else if (cloud.grantsErr === 'off') list = `<p class="muted small" style="margin:12px 0 0">${tr('Сервер ещё не настроен в Supabase (OAuth Server выключен).', 'Not set up in Supabase yet (OAuth Server is off).')}</p>`;
    else list = `<p class="muted small" style="margin:12px 0 0">${tr('Пока ни один ассистент не подключён.', 'No assistants connected yet.')}</p>`;
  }
  return `<div class="sec">${tr('ИИ-ассистенты', 'AI assistants')}</div><div class="card">
    <p class="muted small" style="margin:0 0 10px">${tr('Подключите «Подход» к ChatGPT или Claude как коннектор (MCP) — и спрашивайте про свои тренировки прямо в чате. Доступ только на чтение.', 'Connect Podhod to ChatGPT or Claude as a connector (MCP) and ask about your workouts right in the chat. Read-only access.')}</p>
    <label class="field" style="margin:0"><span>${tr('Адрес сервера', 'Server URL')}</span><input class="input" readonly value="${esc(MCP_URL)}" style="font-size:13px" onfocus="this.select()"></label>
    <div class="btn-row"><button class="btn sm" data-action="cloud-copy-mcp">${tr('Копировать адрес', 'Copy URL')}</button></div>
    ${list}
  </div>`;
}

document.addEventListener('keydown', e => {
  if (e.key !== 'Enter') return;
  if (e.target.id === 'cloud-email') document.getElementById('cloud-pass')?.focus();
  if (e.target.id === 'cloud-pass') document.querySelector('[data-action=cloud-login],[data-action=cloud-signup]')?.click();
});

window.addEventListener('online', () => syncNow());
window.addEventListener('offline', () => { cloud.status = 'offline'; renderCloudBadge(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') syncNow();
  else if (cloud.meta.dirty) { clearTimeout(cloud.timer); syncNow(); } // отправить при сворачивании
});

if (CLOUD_ON) { render(); syncNow(); }
