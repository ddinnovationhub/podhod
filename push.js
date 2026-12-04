'use strict';
/* =========================================================
   Push-уведомления: подписка устройства, настройки по типам,
   таймер отдыха для заблокированного экрана.
   Отправляет сервер (Supabase Edge Function podhod-push по расписанию pg_cron).
   ========================================================= */

const PUSH_FN = CLOUD_ON ? CLOUD.supabaseUrl.replace(/\/$/, '') + '/functions/v1/podhod-push' : '';
const PUSH_FLAG = 'podhod.push';    // endpoint подписки этого устройства
const VAPID_KEY = 'podhod.vapid';
const push = { state: null, reg: null, key: null, open: false, busy: false, timerSet: false };
const NOTIFY_DEF = { rest: true, remind: { on: false, days: [1, 3, 5], time: '18:00' }, inactive: { on: true, days: 4 }, weekly: { on: true, day: 0, time: '20:00' } };

function notifyPrefs() {
  const n = data.settings.notify || {};
  data.settings.notify = {
    ...n, rest: n.rest !== false,
    remind: { ...NOTIFY_DEF.remind, ...(n.remind || {}) },
    inactive: { ...NOTIFY_DEF.inactive, ...(n.inactive || {}) },
    weekly: { ...NOTIFY_DEF.weekly, ...(n.weekly || {}) },
  };
  return data.settings.notify;
}
function notifyChanged() {
  const n = notifyPrefs();
  try { n.tz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch {}
  n.lang = lang();
  save();
}

const isIOSDevice = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const b64uBytes = s => { const p = s.replace(/-/g, '+').replace(/_/g, '/'); return Uint8Array.from(atob(p + '==='.slice((p.length + 3) % 4)), c => c.charCodeAt(0)); };
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

// Готовим всё заранее, чтобы по нажатию сразу вызвать subscribe (iOS требует жест пользователя)
async function pushPrepare() {
  let s;
  if (isIOSDevice() && !isStandalone()) s = 'ios-install';
  else if (!pushSupported()) s = 'unsupported';
  else if (Notification.permission === 'denied') s = 'denied';
  else {
    push.reg = push.reg || await withTimeout(navigator.serviceWorker.ready, 4000);
    const sub = push.reg ? await push.reg.pushManager.getSubscription().catch(() => null) : null;
    s = sub && localStorage.getItem(PUSH_FLAG) === sub.endpoint ? 'on' : 'off';
    if (!push.key) {
      push.key = localStorage.getItem(VAPID_KEY);
      if (!push.key && navigator.onLine) {
        try { const r = await fetch(PUSH_FN + '/vapid'); const j = await r.json(); if (j.publicKey) { push.key = j.publicKey; localStorage.setItem(VAPID_KEY, j.publicKey); } } catch {}
      }
    }
  }
  if (s !== push.state) { push.state = s; if (ui.tab === 'settings') render(); }
}

async function pushEnable() {
  if (!cloud.session) { toast(tr('Сначала войдите в облако', 'Sign in to the cloud first')); return; }
  if (!push.reg || !push.key) { await pushPrepare(); if (!push.reg || !push.key) { toast(tr('Сервер уведомлений недоступен. Проверьте интернет и настройку Supabase.', 'Notification server unavailable. Check your connection and Supabase setup.')); return; } }
  let sub;
  try { sub = await push.reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBytes(push.key) }); }
  catch (e) {
    push.state = Notification.permission === 'denied' ? 'denied' : 'off'; render();
    toast(Notification.permission === 'denied' ? tr('Уведомления запрещены в настройках iPhone', 'Notifications are blocked in iPhone settings') : tr('Не удалось включить уведомления', 'Could not enable notifications'));
    return;
  }
  const j = sub.toJSON();
  await sb('/rest/v1/push_subs?on_conflict=endpoint', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: { endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: cloud.session.user_id } });
  localStorage.setItem(PUSH_FLAG, j.endpoint);
  notifyChanged(); push.state = 'on'; render();
  toast(tr('Уведомления включены', 'Notifications enabled'));
}
async function pushDisable() {
  const ep = localStorage.getItem(PUSH_FLAG);
  try { const sub = await push.reg?.pushManager.getSubscription(); await sub?.unsubscribe(); } catch {}
  if (ep && cloud.session) await sb('/rest/v1/push_subs?endpoint=eq.' + encodeURIComponent(ep), { method: 'DELETE' }).catch(() => {});
  localStorage.removeItem(PUSH_FLAG); push.state = 'off'; render();
  toast(tr('Уведомления на этом телефоне выключены', 'Notifications turned off on this phone'));
}
async function pushTest() {
  const r = await fetch(PUSH_FN + '/test', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + await accessToken() }, body: JSON.stringify({ lang: lang() }) });
  const j = await r.json().catch(() => ({}));
  toast(j.sent ? tr('Отправлено — уведомление придёт через пару секунд', 'Sent — it will arrive in a few seconds') : j.error === 'no_subscriptions' ? tr('Телефон не подписан — нажмите «Включить»', 'This phone is not subscribed — tap “Enable”') : tr('Не удалось отправить', 'Could not send'));
}

/* ---------- Отдых при заблокированном экране ---------- */
function restTimerReq(method, body) {
  const s = cloud.session; if (!s) return;
  const q = method === 'DELETE' ? '?user_id=eq.' + s.user_id : '?on_conflict=user_id';
  try {
    fetch(CLOUD.supabaseUrl.replace(/\/$/, '') + '/rest/v1/push_timers' + q, {
      method, keepalive: true,
      headers: { apikey: CLOUD.supabaseAnonKey, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: body ? JSON.stringify(body) : undefined,
    }).catch(() => {});
  } catch {}
}
function restTimerArm() {
  const a = data.active;
  if (!CLOUD_ON || !cloud.session || !localStorage.getItem(PUSH_FLAG) || !notifyPrefs().rest) return;
  if (!a?.restEnd || a.restEnd - Date.now() < 3000 || push.timerSet) return;
  let body = '';
  for (const it of a.items) { const k = it.sets.findIndex(s => !s.done); if (k >= 0) { body = `${exName(it.exId)} · ${tr('подход', 'set')} ${k + 1}/${it.sets.length}`; break; } }
  restTimerReq('POST', { user_id: cloud.session.user_id, fire_at: new Date(a.restEnd).toISOString(), title: tr('Отдых окончен ⏱', 'Rest is over ⏱'), body: body || tr('Следующий подход', 'Next set') });
  push.timerSet = true;
}
function restTimerDisarm() { if (push.timerSet) { restTimerReq('DELETE'); push.timerSet = false; } }
document.addEventListener('visibilitychange', () => { document.visibilityState === 'hidden' ? restTimerArm() : restTimerDisarm(); });
window.addEventListener('pagehide', restTimerArm);

/* ---------- Раздел в настройках ---------- */
const WDAYS = () => [[1, 'Пн', 'Mo'], [2, 'Вт', 'Tu'], [3, 'Ср', 'We'], [4, 'Чт', 'Th'], [5, 'Пт', 'Fr'], [6, 'Сб', 'Sa'], [0, 'Вс', 'Su']];
const sw = (k, on) => `<button class="sw" role="switch" aria-checked="${on}" data-action="push-sw" data-k="${k}" aria-label="${k}"></button>`;

function notifSection() {
  if (!CLOUD_ON) return '';
  if (push.state === null) setTimeout(pushPrepare, 0);
  const n = notifyPrefs(), st = push.state;
  const count = [n.rest, n.remind.on, n.inactive.on, n.weekly.on].filter(Boolean).length;
  const status = st === 'on' ? tr(`Включены · ${count} из 4`, `On · ${count} of 4`) : st === 'ios-install' ? tr('Нужна установка на экран «Домой»', 'Requires installing to Home Screen') : tr('Выключены', 'Off');
  const head = `<button class="nrow${push.open ? ' open' : ''}" data-action="push-open" aria-expanded="${push.open}">
      <span class="nic">🔔</span><span class="grow"><b>${tr('Уведомления', 'Notifications')}</b><span class="muted small">${status}</span></span>${ICON.chev}</button>`;
  if (!push.open) return `<div class="sec">${tr('Уведомления', 'Notifications')}</div><div class="card">${head}</div>`;

  let device;
  if (!cloud.session) device = `<div class="note">${tr('Войдите в облако выше — уведомления отправляет сервер, ему нужен ваш аккаунт.', 'Sign in to the cloud above — notifications are sent by the server, which needs your account.')}</div>`;
  else if (st === 'ios-install') device = `<div class="note">${tr('Откройте «Подход» с экрана «Домой». В Safari уведомления на iPhone недоступны.', 'Open Podhod from the Home Screen. Safari on iPhone cannot show notifications.')}</div>`;
  else if (st === 'unsupported') device = `<div class="note">${tr('Этот браузер не поддерживает уведомления.', 'This browser does not support notifications.')}</div>`;
  else if (st === 'denied') device = `<div class="note">${tr('Уведомления запрещены. Разрешите их: Настройки iPhone → Уведомления → Подход.', 'Notifications are blocked. Allow them: iPhone Settings → Notifications → Podhod.')}</div>`;
  else if (st === 'on') device = `<div style="display:flex;align-items:center;gap:8px"><b>✓ ${tr('Включены на этом телефоне', 'On for this phone')}</b></div>
      <div class="btn-row"><button class="btn sm" data-action="push-test">${tr('Проверить', 'Send test')}</button><button class="btn sm ghost" data-action="push-disable">${tr('Выключить', 'Turn off')}</button></div>`;
  else device = `<button class="btn primary block" data-action="push-enable">${tr('Включить уведомления на этом телефоне', 'Enable notifications on this phone')}</button>`;

  const dim = st === 'on' ? '' : ' dim';
  const type = (k, on, title, desc, extra = '') => `<div class="ntype${dim}"><div class="ntop"><div class="grow"><b>${title}</b><span class="muted small">${desc}</span></div>${sw(k, on)}</div>${on && extra ? `<div class="nextra">${extra}</div>` : ''}</div>`;
  const remindExtra = `<div class="chips">${WDAYS().map(([d, ru, en]) => `<button class="chip-d${n.remind.days.includes(d) ? ' on' : ''}" data-action="push-day" data-v="${d}">${tr(ru, en)}</button>`).join('')}</div>
      <label class="tline">${tr('Время', 'Time')} <input class="input time" type="time" data-ntime="remind" value="${esc(n.remind.time)}"></label>`;
  const inactiveExtra = `<div class="seg" style="margin-top:10px">${[3, 4, 5, 7].map(v => `<button class="${+n.inactive.days === v ? 'on' : ''}" data-action="push-inactive" data-v="${v}">${v} ${pl(v, ['день', 'дня', 'дней'], ['day', 'days'])}</button>`).join('')}</div>`;
  const weeklyExtra = `<div class="seg" style="margin-top:10px">${[[0, 'Воскресенье', 'Sunday'], [1, 'Понедельник', 'Monday']].map(([v, ru, en]) => `<button class="${+n.weekly.day === v ? 'on' : ''}" data-action="push-wday" data-v="${v}">${tr(ru, en)}</button>`).join('')}</div>
      <label class="tline">${tr('Время', 'Time')} <input class="input time" type="time" data-ntime="weekly" value="${esc(n.weekly.time)}"></label>`;

  return `<div class="sec">${tr('Уведомления', 'Notifications')}</div><div class="card">${head}
    <div class="nbody">
      ${device}
      ${type('rest', n.rest, tr('Конец отдыха', 'Rest finished'), tr('Когда экран заблокирован или приложение свёрнуто', 'When the screen is locked or the app is in the background'))}
      ${type('remind', n.remind.on, tr('Напоминание о тренировке', 'Workout reminder'), tr('В выбранные дни, если вы ещё не тренировались', 'On chosen days, if you have not trained yet'), remindExtra)}
      ${type('inactive', n.inactive.on, tr('Долгий перерыв', 'Long break'), tr(`Если нет тренировок ${+n.inactive.days} ${pl(+n.inactive.days, ['день', 'дня', 'дней'], ['day', 'days'])} (в 18:00)`, `If no workouts for ${+n.inactive.days} ${pl(+n.inactive.days, ['день', 'дня', 'дней'], ['day', 'days'])} (at 6 pm)`), inactiveExtra)}
      ${type('weekly', n.weekly.on, tr('Итоги недели', 'Weekly summary'), tr('Тренировки, тоннаж и рекорды за неделю', 'Workouts, volume and records for the week'), weeklyExtra)}
      <p class="muted small" style="margin:12px 0 0">${tr('Звук — системный. В режимах «Без звука» и «Фокус» уведомления приходят тихо. Нужен интернет.', 'System sound only. In Silent and Focus modes notifications arrive quietly. Requires internet.')}</p>
    </div></div>`;
}

document.addEventListener('click', async e => {
  const el = e.target.closest('[data-action^="push-"]');
  if (!el || push.busy) return;
  const a = el.dataset.action, n = notifyPrefs();
  try {
    if (a === 'push-open') { push.open = !push.open; render(); if (push.open) pushPrepare(); return; }
    if (a === 'push-sw') {
      const k = el.dataset.k;
      if (k === 'rest') n.rest = !n.rest; else n[k].on = !n[k].on;
      if (k === 'remind' && n.remind.on && !n.remind.days.length) n.remind.days = [1, 3, 5];
      notifyChanged(); render(); return;
    }
    if (a === 'push-day') {
      const d = +el.dataset.v; const set = new Set(n.remind.days); set.has(d) ? set.delete(d) : set.add(d);
      n.remind.days = [...set].sort(); notifyChanged(); render(); return;
    }
    if (a === 'push-inactive') { n.inactive.days = +el.dataset.v; notifyChanged(); render(); return; }
    if (a === 'push-wday') { n.weekly.day = +el.dataset.v; notifyChanged(); render(); return; }
    push.busy = true; el.disabled = true;
    if (a === 'push-enable') await pushEnable();
    else if (a === 'push-disable') await pushDisable();
    else if (a === 'push-test') await pushTest();
  } catch (err) {
    toast(err.message || String(err));
  } finally { push.busy = false; if (el.isConnected) el.disabled = false; }
});
document.addEventListener('change', e => {
  const t = e.target; if (!t.dataset?.ntime) return;
  if (/^\d{1,2}:\d{2}$/.test(t.value)) { notifyPrefs()[t.dataset.ntime].time = t.value; notifyChanged(); }
});
