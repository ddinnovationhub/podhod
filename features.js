'use strict';
/* =========================================================
   v2.0: тактильность и анимации, плато и разгрузка, рекорды,
   календарь и серия, брифинг, разбор недели, редактирование
   истории, экспорт для ИИ.
   ========================================================= */

/* ---------------- Тактильный отклик ---------------- */
// Android — navigator.vibrate. iOS 18+ — нажатие на скрытый переключатель <input switch> даёт системный «тик».
// iOS не даёт вибрировать из браузера напрямую. Единственный способ — «тик» системного переключателя
// <input switch> (Safari 18+), и только внутри касания пользователя: из таймера (конец отдыха) iOS вибрировать не даст.
const hapticsOn = () => data.settings.haptics !== false;
const isIOS = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const iosVer = () => { const m = navigator.userAgent.match(/OS (\d+)_/); return m ? +m[1] : 0; };
const switchHaptics = () => isIOS() && 'switch' in HTMLInputElement.prototype;
function hapTick() { // свежий элемент на каждый тик — так надёжнее
  const l = document.createElement('label'); l.setAttribute('aria-hidden', 'true'); l.style.display = 'none';
  const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', '');
  l.appendChild(i); document.head.appendChild(l); l.click(); l.remove();
}
// iOS 26.5+ запретил программный «тик» — работает только НАСТОЯЩЕЕ касание переключателя.
// Поэтому поверх ключевых кнопок кладём прозрачную <label> со скрытым <input switch>:
// палец нажимает label → iOS переключает switch → системный тактильный отклик. Клик всплывает к кнопке как обычно.
const HAP_SEL = '.check, .seg > button, .btn.primary, [data-action=test-haptic], nav.tabbar button, [data-action=finish], [data-action=onb-lang]';
let hapAt = 0;
function hapOverlays() {
  if (!switchHaptics()) return;
  const on = hapticsOn();
  document.querySelectorAll(HAP_SEL).forEach(h => {
    const ov = h.querySelector(':scope > .hap-ov');
    if (!on) { ov?.remove(); return; }
    if (ov || h.disabled) return;
    if (getComputedStyle(h).position === 'static') h.classList.add('hap-host');
    const l = document.createElement('label'); l.className = 'hap-ov'; l.setAttribute('aria-hidden', 'true');
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1; i.className = 'hap-sw';
    l.appendChild(i); h.appendChild(l);
  });
}
// Клик, который label пересылает в switch, — служебный: до обработчиков приложения его не пускаем
document.addEventListener('click', e => {
  if (e.target.classList?.contains('hap-sw')) { e.stopPropagation(); return; }
  if (e.target.classList?.contains('hap-ov')) hapAt = Date.now();
}, true);
if (switchHaptics()) {
  let q = 0;
  new MutationObserver(() => { if (!q) q = requestAnimationFrame(() => { q = 0; hapOverlays(); }); }).observe(document.body, { childList: true, subtree: true });
}
function haptic(kind = 'light') {
  if (!hapticsOn()) return;
  if (Date.now() - hapAt < 400) return; // это касание уже «тикнуло» через switch
  const pat = { light: 12, medium: 25, success: [20, 60, 30], warn: [40, 60, 40], pr: [30, 50, 30, 50, 60] }[kind] || 12;
  try { if (!isIOS() && navigator.vibrate && navigator.vibrate(pat)) return; } catch {}
  try {
    hapTick();
    const n = Array.isArray(pat) ? Math.ceil(pat.length / 2) : 1;
    for (let k = 1; k < n; k++) setTimeout(hapTick, k * 120);
  } catch {}
}
// Результат проверки — карточкой под кнопкой в Настройках (длинный текст в тосте читается плохо)
function setDiag(k, text, tone = 'info') { ui.diag = { k, text, tone }; if (ui.tab === 'settings') render(); }
function diagNote(k) {
  const d = ui.diag; if (!d || d.k !== k) return '';
  return `<div class="note diag ${d.tone}" role="status">${d.text}</div>`;
}
function testHaptic() {
  if (!hapticsOn()) return toast(tr('Вибрация выключена', 'Haptics are off'));
  haptic('success');
  if (!isIOS()) return setDiag('haptic', navigator.vibrate ? tr('Телефон должен был коротко завибрировать.', 'Your phone should have vibrated briefly.') : tr('Этот браузер не поддерживает вибрацию.', 'This browser does not support vibration.'), navigator.vibrate ? 'ok' : 'warn');
  if (!switchHaptics()) return setDiag('haptic', tr(`Вибрация из браузера работает с <b>iOS 18</b>${iosVer() ? ` (у вас iOS ${iosVer()})` : ''}. Обновите iPhone.`, `Browser haptics need <b>iOS 18</b>${iosVer() ? ` (you have iOS ${iosVer()})` : ''}. Please update your iPhone.`), 'warn');
  toast(tr('📳 Тик отправлен', '📳 Haptic sent'));
  setDiag('haptic', tr(
    '<b>Не почувствовали?</b> Включите: Настройки iPhone → Звуки и тактильные сигналы → <b>Системные тактильные сигналы</b>.<br>Отклик срабатывает при нажатии кнопок. В конце отдыха iOS вибрировать не разрешает — для этого включите уведомления.',
    '<b>Didn’t feel it?</b> Turn on: iPhone Settings → Sounds & Haptics → <b>System Haptics</b>.<br>Haptics fire when you tap buttons. iOS does not allow vibration at the end of rest — turn on notifications for that.'));
}

/* ---------------- Анимации ---------------- */
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Конфетти при рекорде (DOM, без библиотек)
function celebrate() {
  if (reducedMotion()) return;
  const box = document.createElement('div'); box.className = 'confetti'; box.setAttribute('aria-hidden', 'true');
  const colors = ['var(--accent)', 'var(--ok)', 'var(--warn)', '#7AA7FF', '#FF7AB6'];
  for (let k = 0; k < 36; k++) {
    const i = document.createElement('i');
    const ang = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 180;
    i.style.setProperty('--x', Math.round(Math.cos(ang) * dist) + 'px');
    i.style.setProperty('--y', Math.round(Math.sin(ang) * dist - 120) + 'px');
    i.style.setProperty('--r', Math.round(Math.random() * 720 - 360) + 'deg');
    i.style.background = colors[k % colors.length];
    i.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
    box.appendChild(i);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1800);
}

/* ---------------- Плато и разгрузка ---------------- */
const DELOAD_PCT = 10;
function deloadOn() { return !!(data.deload && data.deload.until > Date.now()); }
const roundStep = (w, step) => { const s = step > 0 ? step : 2.5; return Math.max(0, Math.floor(w / s + 1e-9) * s); };
// Во время разгрузки цели: вес −10% (с шагом упражнения)
function deloadRec(r, plan, exId) {
  if (!r || !deloadOn() || !(r.w > 0)) return r;
  const w = roundStep(r.w * (1 - DELOAD_PCT / 100), exId ? stepKg(exId, plan) : plan?.step || 2.5) || r.w;
  return { ...r, w, deload: true, note: '', why: tr(`разгрузка: −${DELOAD_PCT}% веса`, `deload: −${DELOAD_PCT}% weight`) };
}
// Плато: 3+ тренировки подряд без нового лучшего расчётного 1ПМ (разгрузочные не считаем)
function plateauOf(exId) {
  const s = sessionsFor(exId).filter(x => !x.w.deload);
  if (s.length < 4) return null;
  const e = s.map(x => bestE1(x.it.sets)); // новые → старые
  const best = Math.max(...e); if (!best) return null;
  const since = e.indexOf(best); // сколько тренировок прошло после рекорда
  if (since < 3) return null;
  const regress = e[0] < best * 0.95 && e[1] < best * 0.95;
  return { n: since, best, regress };
}
// Нужна ли разгрузка: несколько плато, спад или плохое самочувствие
function deloadAdvice() {
  if (deloadOn() || data.workouts.length < 6) return null;
  if (data.deloadSkip && data.deloadSkip > Date.now() - 14 * DAY) return null;
  if (data.deload && data.deload.until > Date.now() - 28 * DAY) return null; // недавно уже разгружались
  const recentEx = [...new Set(data.workouts.filter(w => w.start > Date.now() - 21 * DAY).flatMap(w => w.items.map(i => i.exId)))];
  const pls = recentEx.map(id => ({ id, p: plateauOf(id) })).filter(x => x.p);
  const feels = data.workouts.slice(0, 3).map(w => w.feel).filter(Boolean);
  const feelAvg = feels.length >= 2 ? feels.reduce((a, b) => a + b, 0) / feels.length : null;
  const regress = pls.filter(x => x.p.regress).length;
  if (pls.length >= 2 || regress >= 1 || (feelAvg != null && feelAvg <= 2.2) || (pls.length && feelAvg != null && feelAvg <= 3))
    return { pls, feelAvg, regress };
  return null;
}
function deloadCard() {
  if (deloadOn()) {
    const left = Math.max(1, Math.ceil((data.deload.until - Date.now()) / DAY));
    return `<div class="card deload-card on"><div class="dl-top"><span class="dl-ic">🧘</span><div class="grow"><b>${tr('Неделя разгрузки', 'Deload week')}</b>
      <div class="muted small">${tr(`Веса −${DELOAD_PCT}%, на подход меньше. Осталось ${left} ${pl(left, ['день', 'дня', 'дней'], ['day', 'days'])}.`, `Weights −${DELOAD_PCT}%, one set fewer. ${left} ${pl(left, ['day', 'days'], ['day', 'days'])} left.`)}</div></div></div>
      <button class="btn sm ghost" data-action="deload-stop">${tr('Завершить разгрузку', 'End deload')}</button></div>`;
  }
  const adv = deloadAdvice(); if (!adv) return '';
  const names = adv.pls.slice(0, 3).map(x => exName(x.id)).join(', ');
  const why = [adv.pls.length ? tr(`плато: ${names}`, `plateau: ${names}`) : '', adv.feelAvg != null && adv.feelAvg <= 3 ? tr('самочувствие ниже обычного', 'you have been feeling worse than usual') : ''].filter(Boolean).join('; ');
  return `<div class="card deload-card"><div class="dl-top"><span class="dl-ic">⚠️</span><div class="grow"><b>${tr('Похоже, пора разгрузиться', 'Looks like it is time to deload')}</b>
    <div class="muted small">${esc(cap(why))}. ${tr(`Неделя с весами −${DELOAD_PCT}% и на подход меньше обычно снимает усталость, и после неё рост продолжается.`, `A week at −${DELOAD_PCT}% weight with one set fewer usually clears fatigue so progress can resume.`)}</div></div></div>
    <div class="btn-row"><button class="btn sm primary" data-action="deload-start">${tr('Начать разгрузку', 'Start deload')}</button><button class="btn sm ghost" data-action="deload-skip">${tr('Не сейчас', 'Not now')}</button></div></div>`;
}

/* ---------------- Рекорды ---------------- */
// Лучшие значения по упражнению (дата — когда впервые достигнуто)
function recordsOf(exId) {
  const s = sessionsFor(exId).slice().reverse(); // старые → новые
  if (!s.length) return null;
  const r = { e1: null, w: null, vol: null, reps: null, sessions: s.length };
  const bump = (k, v, w, extra) => { if (v > 0 && (!r[k] || v > r[k].v + 1e-9)) r[k] = { v, at: w.start, wid: w.id, prev: r[k]?.v || 0, ...extra }; };
  for (const { w, it } of s) {
    const top = it.sets.reduce((b, x) => !b || x.w > b.w || (x.w === b.w && x.r > b.r) ? x : b, null);
    const e1s = it.sets.reduce((b, x) => !b || e1rm(x.w, x.r) > e1rm(b.w, b.r) ? x : b, null);
    bump('e1', bestE1(it.sets), w, { set: e1s });
    bump('w', top.w, w, { r: top.r });
    bump('reps', Math.max(...it.sets.map(x => x.r)), w, {});
    bump('vol', volume(it.sets), w, {});
  }
  return r;
}
const isNewRec = x => x && x.prev > 0 && x.at > Date.now() - 7 * DAY;
const lastRecAt = r => Math.max(...['e1', 'w', 'reps', 'vol'].map(k => r[k] && r[k].prev > 0 ? r[k].at : 0));
function allRecords() {
  return data.exercises.map(e => ({ e, r: recordsOf(e.id) })).filter(x => x.r)
    .sort((a, b) => lastRecAt(b.r) - lastRecAt(a.r) || b.r.sessions - a.r.sessions);
}
// Рекорды в конкретной тренировке (по сравнению с предыдущими)
function prsIn(w) {
  const out = [];
  for (const it of w.items) {
    const prev = sessionsFor(it.exId, w.start); if (!prev.length) continue;
    const pe = Math.max(0, ...prev.map(x => bestE1(x.it.sets))), pw = Math.max(0, ...prev.flatMap(x => x.it.sets.map(s => s.w)));
    const e = bestE1(it.sets), tw = Math.max(0, ...it.sets.map(s => s.w));
    if ((pe > 0 && e > pe + 1e-9) || (pw > 0 && tw > pw)) out.push(it.exId);
  }
  return out;
}
function recRow(e, r) {
  const bw = !(r.w && r.w.v > 0);
  const nw = ['e1', 'w', 'reps', 'vol'].some(k => isNewRec(r[k]));
  const d = x => fmtDate(x.at, { day: 'numeric', month: 'short' });
  const line = (k, label, val) => r[k] ? `<span class="rec-k ${isNewRec(r[k]) ? 'new' : ''}"><i>${label}</i> <b>${val}</b> <em>${d(r[k])}</em></span>` : '';
  return `<button class="row rec-row" data-action="open-ex" data-id="${e.id}"><div class="grow">
    <div class="title">${esc(nameOf(e))}${nw ? ` <span class="badge-new">${tr('новый', 'new')}</span>` : ''}</div>
    <div class="rec-ks">${bw ? line('reps', tr('Повторы', 'Reps'), r.reps.v) : line('e1', tr('1ПМ ≈', '1RM ≈'), fmtNum(Math.round(r.e1.v)) + ' ' + tr('кг', 'kg')) + line('w', tr('Макс.', 'Max'), `${fmtNum(r.w.v)} ${tr('кг', 'kg')} × ${r.w.r}`)}
    ${bw ? '' : line('vol', tr('Тоннаж', 'Volume'), fmtVol(r.vol.v))}</div></div>${ICON.chev}</button>`;
}
function recordsCard() {
  const all = allRecords(); if (!all.length) return '';
  const fresh7 = all.filter(x => ['e1', 'w', 'reps', 'vol'].some(k => isNewRec(x.r[k]))).length;
  return `<div class="sec">${tr('Рекорды', 'Records')}${fresh7 ? ` <span class="badge-new">${tr(`+${fresh7} за неделю`, `+${fresh7} this week`)}</span>` : ''}</div>
    <div class="list">${all.slice(0, 3).map(x => recRow(x.e, x.r)).join('')}</div>
    ${all.length > 3 ? `<div class="spacer"></div><button class="btn block ghost" data-action="records">🏆 ${tr(`Все рекорды (${all.length})`, `All records (${all.length})`)}</button>` : ''}`;
}

/* ---------------- Календарь и серия ---------------- */
const weekStart = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
function streakInfo() {
  const weeks = new Set(data.workouts.map(w => weekStart(w.start)));
  const thisW = weekStart(Date.now());
  let cur = 0, t = weeks.has(thisW) ? thisW : addDays(thisW, -7);
  while (weeks.has(t)) { cur++; t = addDays(t, -7); }
  let best = 0, run = 0, prev = null;
  [...weeks].sort((a, b) => a - b).forEach(x => { run = prev != null && addDays(prev, 7) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; });
  return { cur, best, thisWeek: weeks.has(thisW) };
}
const HEAT_WEEKS = 17;
function heatmap() {
  const byDay = new Map();
  data.workouts.forEach(w => { const k = startOfDay(w.start); const o = byDay.get(k) || { sets: 0, ids: [] }; o.sets += wSets(w); o.ids.push(w.id); byDay.set(k, o); });
  const today = startOfDay(Date.now()), first = addDays(weekStart(today), -7 * (HEAT_WEEKS - 1));
  const max = Math.max(1, ...[...byDay.values()].map(o => o.sets));
  const lvl = n => Math.min(4, Math.max(1, Math.ceil(n / max * 4))); // относительно самого насыщенного дня
  let cells = '', months = '', lastM = -1;
  for (let c = 0; c < HEAT_WEEKS; c++) {
    const ws = addDays(first, c * 7), m = new Date(addDays(ws, 6)).getMonth();
    months += `<span>${m !== lastM ? esc(fmtDate(addDays(ws, 6), { month: 'short' }).replace('.', '')) : ''}</span>`; lastM = m;
    for (let r = 0; r < 7; r++) {
      const t = addDays(ws, r), o = byDay.get(t);
      if (t > today) { cells += '<i class="fut"></i>'; continue; }
      const lbl = `${fmtDate(t, { day: 'numeric', month: 'long' })}${o ? ` · ${o.sets} ${pl(o.sets, ['подход', 'подхода', 'подходов'], ['set', 'sets'])}` : ''}`;
      cells += o ? `<button class="l${lvl(o.sets)}${t === today ? ' today' : ''}" data-action="open-w" data-id="${o.ids[0]}" title="${esc(lbl)}" aria-label="${esc(lbl)}"></button>` : `<i class="${t === today ? 'today' : ''}" title="${esc(lbl)}"></i>`;
    }
  }
  const wd = [0, 2, 4].map(k => fmtDate(addDays(weekStart(today), k), { weekday: 'short' }));
  return `<div class="heat-wrap"><div class="heat-days"><span></span><span>${wd[0]}</span><span></span><span>${wd[1]}</span><span></span><span>${wd[2]}</span><span></span></div>
    <div class="heat-main"><div class="heat-months" style="grid-template-columns:repeat(${HEAT_WEEKS},1fr)">${months}</div><div class="heat" style="grid-template-columns:repeat(${HEAT_WEEKS},1fr)">${cells}</div></div></div>
    <div class="heat-legend"><span>${tr('меньше', 'less')}</span><i></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i><span>${tr('больше подходов', 'more sets')}</span></div>`;
}
function calendarCard() {
  if (!data.workouts.length) return '';
  const s = streakInfo();
  const monthN = data.workouts.filter(w => w.start >= new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime()).length;
  return `<div class="card cal-card">
    <div class="streak">
      <div class="st-main"><span class="flame ${s.cur ? 'on' : ''}">🔥</span><div><b>${s.cur}</b> <span>${pl(s.cur, ['неделя', 'недели', 'недель'], ['week', 'weeks'])} ${tr('подряд', 'in a row')}</span>
        <div class="muted small">${s.cur && !s.thisWeek ? tr('Потренируйтесь на этой неделе, чтобы не прервать серию', 'Train this week to keep the streak') : s.cur ? tr('Эта неделя засчитана ✓', 'This week counts ✓') : tr('Серия — недели хотя бы с одной тренировкой', 'A streak = weeks with at least one workout')}</div></div></div>
      <div class="st-side"><div><b>${s.best}</b><span>${tr('рекорд серии', 'best streak')}</span></div><div><b>${monthN}</b><span>${tr('в этом месяце', 'this month')}</span></div></div>
    </div>
    ${heatmap()}
  </div>`;
}

/* ---------------- Неделя: итоги и ИИ-разбор ---------------- */
function weekStats(ws) {
  return {
    count: ws.length, sets: ws.reduce((a, w) => a + wSets(w), 0), vol: ws.reduce((a, w) => a + wVolume(w), 0),
    min: ws.reduce((a, w) => a + Math.round(((w.end || w.start) - w.start) / 60000), 0), prs: ws.reduce((a, w) => a + prsIn(w).length, 0),
  };
}
const inWeek = t0 => data.workouts.filter(w => w.start >= t0 && w.start < addDays(t0, 7));
const lastWeekStart = () => addDays(weekStart(Date.now()), -7);
const dIso = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const weekRange = t0 => `${fmtDate(t0, { day: 'numeric', month: 'short' })} – ${fmtDate(addDays(t0, 6), { day: 'numeric', month: 'short' })}`;
function pctDelta(a, b) { if (!b) return ''; const d = Math.round((a / b - 1) * 100); return `<em class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}%</em>`; }
function weekCard() {
  if (!data.workouts.length) return '';
  const tw = weekStart(Date.now()), lw = lastWeekStart();
  const a = weekStats(inWeek(tw)), b = weekStats(inWeek(lw)), c = weekStats(inWeek(addDays(lw, -7)));
  const col = (title, sub, s, prev) => `<div class="wk-col"><div class="eyebrow">${title}</div><div class="wk-sub">${sub}</div>
    <div class="wk-big">${s.count} <span>${pl(s.count, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])}</span></div>
    <div class="wk-line">${s.sets} ${pl(s.sets, ['подход', 'подхода', 'подходов'], ['set', 'sets'])} ${prev ? pctDelta(s.sets, prev.sets) : ''}</div>
    <div class="wk-line">${fmtVol(s.vol)} ${prev ? pctDelta(s.vol, prev.vol) : ''}</div>
    ${s.prs ? `<div class="wk-line">🏆 ${s.prs} ${pl(s.prs, ['рекорд', 'рекорда', 'рекордов'], ['PR', 'PRs'])}</div>` : ''}</div>`;
  const wr = data.weekly && data.weekly.week === dIso(lw) ? data.weekly : null;
  let ai = '';
  if (wr?.status === 'done') ai = weeklyAiCard(wr);
  else if (wr?.status === 'loading') ai = aiLoading(tr('Разбираю прошлую неделю…', 'Reviewing last week…'));
  else if (wr?.status === 'error') ai = `<div class="note" style="margin:10px 0">${tr('Ошибка ИИ:', 'AI error:')} ${esc(wr.error)}</div>`;
  const canAi = b.count > 0;
  return `<div class="sec">${tr('Неделя', 'Week')}</div>
    <div class="card wk-card"><div class="wk-cols">${col(tr('Эта неделя', 'This week'), weekRange(tw), a, null)}${col(tr('Прошлая', 'Last week'), weekRange(lw), b, c.count ? c : null)}</div>
    ${b.count && c.count ? `<p class="muted small" style="margin:10px 0 0">${tr('% — сравнение с позапрошлой неделей', '% — compared with the week before')}</p>` : ''}</div>
    ${ai}
    ${canAi && wr?.status !== 'done' && wr?.status !== 'loading' ? `<button class="btn ai block" data-action="weekly-ai">${ICON.spark} ${tr('ИИ-разбор прошлой недели', 'AI review of last week')}</button>` : ''}
    ${canAi && wr?.status === 'done' ? `<button class="btn sm ghost block" data-action="weekly-ai">${tr('Обновить разбор недели', 'Refresh weekly review')}</button>` : ''}`;
}
function weeklyAiCard(wr) {
  const a = wr.result || {};
  return `<div class="ai-card" style="margin:10px 0">
    <div class="ai-badge">${ICON.spark} ${tr('Разбор недели', 'Weekly review')} · ${weekRange(new Date(wr.week + 'T00:00').getTime())}</div>
    <h3 style="margin:8px 0 8px">${esc(a.headline)}</h3><p>${esc(a.summary)}</p>
    ${a.highlights?.length ? `<div class="eyebrow">${tr('Хорошо', 'Went well')}</div><ul class="ai-list">${a.highlights.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.concerns?.length ? `<div class="eyebrow">${tr('Обратить внимание', 'Watch out')}</div><ul class="ai-list warn">${a.concerns.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.next_week?.length ? `<div class="ai-tip"><b>${tr('На эту неделю:', 'This week:')}</b><ol class="steps" style="margin-top:4px">${a.next_week.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
  </div>`;
}
const SYS_WEEK = `Ты — опытный тренер по силовому тренингу. Разбираешь одну прошедшую неделю тренировок пользователя (пн–вс) и сравниваешь с предыдущей.
Опирайся только на переданные данные и уже посчитанные метрики. Отметь: регулярность, рекорды, плато (plateau), объём и его изменение, самочувствие и заметки, баланс групп мышц. Если неделя была разгрузочной (deload) — оценивай её как восстановление, а не как спад.
Пиши коротко и конкретно, с названиями упражнений и цифрами. Без медицинских диагнозов.
Верни строго JSON:
{"headline": "вывод до 70 символов", "summary": "2-3 предложения", "highlights": ["до 3 пунктов"], "concerns": ["до 3 пунктов"], "next_week": ["3 конкретных шага на текущую неделю"]}`;
async function runWeekly(auto) {
  const lw = lastWeekStart(), ws = inWeek(lw);
  if (!ws.length) return;
  if (!data.settings.apiKey) { if (!auto) { toast(tr('Сначала добавьте ключ OpenAI', 'Add an OpenAI key first')); openModal({ type: 'aihelp' }); } return; }
  if (!navigator.onLine) { if (!auto) toast(tr('Нужен интернет', 'Internet connection required')); return; }
  const week = dIso(lw);
  data.weekly = { week, status: 'loading', t: Date.now() }; render();
  const prev = inWeek(addDays(lw, -7));
  const exIds = [...new Set(ws.flatMap(w => w.items.map(i => i.exId)))];
  const payload = {
    profile: profile(), week_start: week, deload_week: ws.some(w => w.deload),
    this_week: weekStats(ws), previous_week: weekStats(prev),
    workouts: ws.slice().reverse().map(w => ({ date: dIso(w.start), name: w.name, duration_min: Math.round(((w.end || w.start) - w.start) / 60000), feel_1_to_5: w.feel, note: w.note || null,
      exercises: w.items.map(it => ({ name: exName(it.exId), sets: it.sets.map(s => `${s.w}x${s.r}`).join(', '), e1rm: Math.round(bestE1(it.sets) * 10) / 10 })) })),
    exercises: exIds.map(id => { const p = plateauOf(id), r = recordsOf(id); return { name: exName(id), group: groupName(exById(id)?.group), plateau_sessions: p ? p.n : 0, best_e1rm_all_time: r?.e1 ? Math.round(r.e1.v * 10) / 10 : null, new_record_this_week: !!(r?.e1 && r.e1.at >= lw && r.e1.prev > 0) }; }),
    volume_by_muscle_group_kg: GROUPS.reduce((o, g) => { const v = ws.reduce((a, w) => a + w.items.filter(it => exById(it.exId)?.group === g).reduce((b, it) => b + volume(it.sets), 0), 0); if (v) o[groupName(g)] = Math.round(v); return o; }, {}),
  };
  try { data.weekly = { week, status: 'done', result: await openai(SYS_WEEK, payload), at: Date.now() }; }
  catch (e) { data.weekly = { week, status: 'error', error: e.message || String(e) }; }
  save(); render();
}
// Раз в неделю — автоматически (если есть ключ и прошлая неделя не пустая)
function autoWeekly() {
  const lw = lastWeekStart();
  if (!data.settings.apiKey || !navigator.onLine || !inWeek(lw).length) return;
  const w = data.weekly;
  if (w && w.week === dIso(lw) && (w.status === 'done' || (w.status === 'loading' && Date.now() - (w.t || 0) < 60000) || w.status === 'error')) return;
  runWeekly(true);
}

/* ---------------- Брифинг перед тренировкой ---------------- */
function briefFor(it) {
  const plan = it.plan || it;
  const p = plan && plan.sets ? plan : null;
  const rec = getRec(it.exId, p);
  const s = sessionsFor(it.exId), last = s.find(x => !x.w.deload) || s[0];
  const pt = plateauOf(it.exId);
  const lastTop = last ? Math.max(...last.it.sets.map(x => x.w)) : 0;
  let tag = '', tagCls = '', text = '';
  if (!last) { tag = tr('Новое', 'New'); text = tr('Первый раз: начните с комфортного веса и оставьте 2–3 повтора в запасе — от этого результата приложение начнёт расчёт.', 'First time: start with a comfortable weight and leave 2–3 reps in reserve. The app will build on this result.'); }
  else if (rec?.deload) { tag = tr('Разгрузка', 'Deload'); tagCls = 'dl'; text = tr(`Неделя разгрузки: ${fmtNum(rec.w)} кг (−${DELOAD_PCT}%) и на подход меньше. Работайте легко, без отказа.`, `Deload week: ${fmtNum(rec.w)} kg (−${DELOAD_PCT}%) and one set fewer. Keep it easy, no failure.`); }
  else if (rec?.src === 'ai' && rec.note) { tag = rec.w > lastTop ? `+${fmtNum(Math.round((rec.w - lastTop) * 100) / 100)} ${tr('кг', 'kg')}` : tr('ИИ', 'AI'); tagCls = rec.w > lastTop ? 'up' : 'ai'; text = rec.note; }
  else if (rec && rec.w > lastTop) {
    const d = Math.round((rec.w - lastTop) * 100) / 100;
    tag = `+${fmtNum(d)} ${tr('кг', 'kg')}`; tagCls = 'up';
    text = tr(`Я бы добавил ${fmtNum(d)} кг: в прошлый раз все подходы дошли до верха диапазона (${p?.repMax ?? ''}). Цель — ${fmtNum(rec.w)} кг × ${rec.r}, дальше снова набирайте повторы.`, `I would add ${fmtNum(d)} kg: last time every set reached the top of the range (${p?.repMax ?? ''}). Target ${fmtNum(rec.w)} kg × ${rec.r}, then build reps again.`);
  } else if (rec && p && rec.r > Math.min(...last.it.sets.filter(x => x.w === lastTop).map(x => x.r))) {
    tag = tr('+1 повтор', '+1 rep'); tagCls = 'reps';
    text = tr(`Вес тот же — ${fmtNum(rec.w)} кг. Добавьте повтор: цель ${rec.r} в каждом подходе. Когда все подходы будут по ${p.repMax} — прибавим вес.`, `Same weight — ${fmtNum(rec.w)} kg. Add a rep: aim for ${rec.r} in every set. Once all sets hit ${p.repMax}, the weight goes up.`);
  } else if (rec && p) {
    tag = tr('Закрепить', 'Hold'); tagCls = 'hold';
    text = tr(`Закрепите ${fmtNum(rec.w)} кг: доберите хотя бы ${p.repMin} повторов во всех подходах, вес пока не повышаем.`, `Consolidate ${fmtNum(rec.w)} kg: get at least ${p.repMin} reps in every set before adding weight.`);
  } else if (rec) { tag = tr('Как в прошлый раз', 'Same as last'); text = tr('Повторите прошлый результат и попробуйте добавить повтор в последнем подходе.', 'Repeat last time and try to add a rep on the last set.'); }
  const plTxt = pt ? (pt.regress
    ? tr(`Спад: ${pt.n} ${pl(pt.n, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])} без рекорда, результат ниже лучшего на 5%+. Проверьте сон и восстановление; если повторится — разгрузка.`, `Decline: ${pt.n} workouts without a PR, more than 5% below your best. Check sleep and recovery; if it continues, deload.`)
    : tr(`Плато: ${pt.n} ${pl(pt.n, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])} без роста 1ПМ. Попробуйте сменить диапазон повторов (напр. 5–7 вместо 8–12), добавить подход или сделать лёгкую неделю.`, `Plateau: ${pt.n} workouts without 1RM growth. Try another rep range (e.g. 5–7 instead of 8–12), add a set or take an easy week.`)) : '';
  return { rec, last, tag, tagCls, text, plTxt };
}
function briefSource(m) {
  if (m.src === 'active' && data.active) return { title: data.active.name, items: data.active.items.map(it => ({ exId: it.exId, plan: it.plan })), key: data.active.id };
  const d = dayById(m.id);
  if (d) return { title: dayTitle(d), items: d.items.map(it => ({ exId: it.exId, plan: it })), key: d.id, dayId: d.id };
  return null;
}
function briefBody(m) {
  const src = briefSource(m); if (!src) return '';
  const lastW = data.workouts[0];
  const daysOff = lastW ? Math.floor((startOfDay(Date.now()) - startOfDay(lastW.start)) / DAY) : null;
  const head = [];
  if (daysOff != null) head.push(daysOff === 0 ? tr('Сегодня уже была тренировка', 'You already trained today') : tr(`${daysOff} ${pl(daysOff, ['день', 'дня', 'дней'], ['day', 'days'])} отдыха`, `${daysOff} ${pl(daysOff, ['day', 'days'], ['day', 'days'])} of rest`));
  if (lastW?.feel) head.push(tr('прошлое самочувствие ', 'last time felt ') + FEEL[lastW.feel - 1]);
  if (daysOff >= 10) head.push(tr('после перерыва начните на 5–10% легче', 'after a break start 5–10% lighter'));
  const br = data.brief && data.brief.key === src.key ? data.brief : null;
  const aiBy = {}; (br?.status === 'done' ? br.result.exercises || [] : []).forEach(x => { aiBy[x.name] = x; });
  return `${head.length ? `<div class="muted small" style="margin:-4px 0 12px">${esc(cap(head.join(' · ')))}</div>` : ''}
    ${deloadCard()}
    ${br?.status === 'done' ? `<div class="ai-card" style="margin-bottom:12px"><div class="ai-badge">${ICON.spark} ${tr('Брифинг ИИ', 'AI briefing')}</div><h3 style="margin:8px 0">${esc(br.result.headline)}</h3>${br.result.focus ? `<p>${esc(br.result.focus)}</p>` : ''}${br.result.warmup ? `<div class="ai-tip"><b>${tr('Разминка:', 'Warm-up:')}</b> ${esc(br.result.warmup)}</div>` : ''}</div>`
      : br?.status === 'loading' ? aiLoading(tr('Готовлю брифинг…', 'Preparing the briefing…')) : br?.status === 'error' ? `<div class="note" style="margin-bottom:12px">${tr('Ошибка ИИ:', 'AI error:')} ${esc(br.error)}</div>` : ''}
    ${src.items.length ? src.items.map(it => {
      const b = briefFor(it), ai = aiBy[exName(it.exId)];
      return `<div class="card brief-ex">
        <div class="br-top"><button class="ex-name" style="font-size:17px" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>${b.tag ? `<span class="br-tag ${b.tagCls}">${esc(b.tag)}</span>` : ''}</div>
        ${b.rec ? `<div class="br-target"><b>${fmtNum(b.rec.w)} ${tr('кг', 'kg')} × ${b.rec.r ?? '—'}</b>${loadOf(it.exId) && b.rec.w > 0 ? `<span class="muted small"> (${loadCol(loadOf(it.exId)).toLowerCase()}: ${fmtNum(toInput(loadOf(it.exId), b.rec.w))})</span>` : ''}${it.plan?.sets ? `<span class="muted"> · ${deloadOn() ? Math.max(1, it.plan.sets - 1) : it.plan.sets} ${pl(it.plan.sets, ['подход', 'подхода', 'подходов'], ['set', 'sets'])}</span>` : ''}</div>` : ''}
        ${b.text ? `<p class="small" style="margin:6px 0 0">${esc(b.text)}</p>` : ''}
        ${b.plTxt ? `<div class="br-warn">⚠️ ${esc(b.plTxt)}</div>` : ''}
        ${ai?.advice ? `<div class="ai-tip" style="margin-top:8px"><b>${tr('ИИ:', 'AI:')}</b> ${esc(ai.advice)}</div>` : ''}
        ${b.last ? `<div class="br-last">${tr('Прошлый раз', 'Last time')} · ${fmtDate(b.last.w.start, { day: 'numeric', month: 'short' })}: ${b.last.it.sets.map(fmtSet).join(' · ')}</div>` : ''}
      </div>`;
    }).join('') : `<div class="empty">${tr('В этом дне нет упражнений', 'No exercises in this day')}</div>`}
    ${src.items.length ? `<button class="btn ai block" data-action="brief-ai" ${br?.status === 'loading' ? 'disabled' : ''}>${ICON.spark} ${br?.status === 'done' ? tr('Обновить брифинг ИИ', 'Refresh AI briefing') : tr('Брифинг от ИИ', 'AI briefing')}</button>` : ''}
    ${m.src !== 'active' && src.dayId ? `<div class="spacer"></div><button class="btn primary block xl" data-action="start" data-id="${src.dayId}">${ICON.play} ${tr('Начать', 'Start')}</button>` : ''}`;
}
const SYS_BRIEF = `Ты — опытный тренер по силовому тренингу. Пользователь собирается на тренировку. Дай короткий брифинг: на чём сфокусироваться и что сделать с весом в каждом упражнении.
Для каждого упражнения уже есть расчётная цель (target) по двойной прогрессии и история последних сессий; если цель разумна — подтверди её своими словами («я бы добавил 2,5 кг», «держим вес, добавляем повтор»), если видишь причину изменить (плато, спад, плохое самочувствие, перерыв, разгрузка) — предложи и объясни в одном предложении.
Без воды и медицинских диагнозов. При боли — снизить нагрузку и обратиться к специалисту.
Верни строго JSON:
{"headline": "до 60 символов", "focus": "1-2 предложения о главном на сегодня", "warmup": "1 предложение о разминке", "exercises": [{"name": "название точно как во входных данных", "advice": "1 предложение"}]}`;
async function runBrief(m) {
  const src = briefSource(m); if (!src) return;
  if (!data.settings.apiKey) { toast(tr('Нужен ключ OpenAI', 'An OpenAI key is required')); openModal({ type: 'aihelp' }); return; }
  if (!navigator.onLine) { toast(tr('Нужен интернет', 'Internet connection required')); return; }
  data.brief = { key: src.key, status: 'loading' }; renderModal();
  const lastW = data.workouts[0];
  const payload = {
    profile: profile(), workout: src.title, deload_week: deloadOn(),
    days_since_last_workout: lastW ? Math.floor((Date.now() - lastW.start) / DAY) : null,
    recent_feel_1_to_5: data.workouts.slice(0, 3).map(w => w.feel).filter(Boolean),
    exercises: src.items.map(it => { const b = briefFor(it), pt = plateauOf(it.exId); return {
      name: exName(it.exId), plan: it.plan?.sets ? planLabel(it.plan) : null, weight_step_kg_total: it.plan?.sets ? stepKg(it.exId, it.plan) : null, weight_entry: loadOf(it.exId) ? loadLabel(loadOf(it.exId)) : 'total',
      target: b.rec ? { weight_kg: b.rec.w, reps: b.rec.r, source: b.rec.src } : null,
      plateau_sessions: pt ? pt.n : 0, declining: !!pt?.regress,
      last_sessions: sessionsFor(it.exId).slice(0, 3).map(p => ({ date: dIso(p.w.start), sets: p.it.sets.map(s => `${s.w}x${s.r}`).join(', ') })),
    }; }),
  };
  try { data.brief = { key: src.key, status: 'done', result: await openai(SYS_BRIEF, payload), at: Date.now() }; }
  catch (e) { data.brief = { key: src.key, status: 'error', error: e.message || String(e) }; }
  save(); renderModal();
}

/* ---------------- Редактирование тренировки из истории ---------------- */
const pad2 = n => String(n).padStart(2, '0');
const tIso = t => { const d = new Date(t); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
function editDraft(w) {
  return {
    name: w.name, date: dIso(w.start), time: tIso(w.start), dur: String(Math.max(1, Math.round(((w.end || w.start) - w.start) / 60000))),
    feel: w.feel || null, note: w.note || '',
    items: w.items.map(it => { const L = loadOf(it.exId, it.load || null); return { exId: it.exId, plan: it.plan || null, load: it.load || null, sets: it.sets.map(s => ({ w: String(L && s.w > 0 ? toInput(L, s.w) : s.w), r: String(s.r) })) }; }),
  };
}
function wEditBody(m) {
  const d = m.d;
  return `<label class="field"><span>${tr('Название', 'Name')}</span><input class="input" data-we="name" value="${esc(d.name)}" autocomplete="off"></label>
    <div class="we-grid">
      <label class="field"><span>${tr('Дата', 'Date')}</span><input class="input" type="date" data-we="date" value="${esc(d.date)}"></label>
      <label class="field"><span>${tr('Начало', 'Start')}</span><input class="input" type="time" data-we="time" value="${esc(d.time)}"></label>
      <label class="field"><span>${tr('Мин', 'Min')}</span><input class="input" data-we="dur" inputmode="numeric" value="${esc(d.dur)}"></label>
    </div>
    <div class="field"><span>${tr('Самочувствие', 'How you felt')}</span><div class="feel">${FEEL.map((f, k) => `<button class="${d.feel === k + 1 ? 'on' : ''}" data-action="we-feel" data-v="${k + 1}">${f}</button>`).join('')}</div></div>
    <label class="field"><span>${tr('Заметка', 'Note')}</span><textarea class="textarea" data-we="note">${esc(d.note)}</textarea></label>
    <div class="sec">${tr('Упражнения', 'Exercises')}</div>
    ${d.items.map((it, i) => `<section class="card ex we-ex">
      <div class="ex-head"><div class="grow"><b class="ex-name" style="font-size:17px">${esc(exName(it.exId))}</b></div>
        <button class="icon-btn" data-action="we-del-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.trash}</button></div>
      <div class="set-row head we-row"><span>#</span><span>${loadCol(loadOf(it.exId, it.load || null))}</span><span>${tr('Повт.', 'Reps')}</span><span></span></div>
      ${it.sets.map((s, j) => `<div class="set-row we-row"><span class="n">${j + 1}</span>
        <input class="cell" data-wi="${i}" data-wj="${j}" data-wk="w" inputmode="decimal" autocomplete="off" value="${esc(s.w)}" placeholder="0" aria-label="${tr('Вес, подход', 'Weight, set')} ${j + 1}">
        <input class="cell" data-wi="${i}" data-wj="${j}" data-wk="r" inputmode="numeric" autocomplete="off" value="${esc(s.r)}" placeholder="—" aria-label="${tr('Повторы, подход', 'Reps, set')} ${j + 1}">
        <button class="icon-btn" data-action="we-del-set" data-i="${i}" data-j="${j}" aria-label="${tr('Удалить подход', 'Delete set')}">${ICON.x}</button></div>`).join('')}
      <div class="ex-foot"><button class="btn sm" data-action="we-add-set" data-i="${i}">${ICON.plus} ${tr('Подход', 'Set')}</button></div>
    </section>`).join('')}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="pick" data-ctx="wedit">${ICON.plus} ${tr('Добавить упражнение', 'Add exercise')}</button>
    <div class="spacer"></div>
    <button class="btn primary block xl" data-action="we-save">${tr('Сохранить изменения', 'Save changes')}</button>
    <p class="muted small" style="margin:12px 4px 0">${tr('Подходы без повторов не сохранятся. Если у тренировки был разбор ИИ, его можно будет пересчитать.', 'Sets without reps will not be saved. If the workout had an AI review, you can re-run it.')}</p>`;
}
function saveEdit(m) {
  const w = data.workouts.find(x => x.id === m.id); if (!w) { closeModal(); return; }
  const d = m.d;
  const name = d.name.trim() || tr('Тренировка', 'Workout');
  const start = new Date(`${d.date}T${d.time || '00:00'}`).getTime();
  if (!Number.isFinite(start)) { toast(tr('Проверьте дату и время', 'Check the date and time')); return; }
  if (start > Date.now() + 3600e3) { toast(tr('Дата в будущем', 'The date is in the future')); return; }
  const dur = Math.round(num(d.dur));
  if (!(dur > 0 && dur <= 600)) { toast(tr('Длительность: от 1 до 600 минут', 'Duration: 1 to 600 minutes')); return; }
  const items = d.items.map(it => {
    const L = loadOf(it.exId, it.load || null);
    const o = { exId: it.exId, plan: it.plan, sets: it.sets.map(s => ({ w: toTotal(L, Math.max(0, num(s.w) || 0)), r: Math.max(0, Math.round(num(s.r) || 0)) })).filter(s => s.r > 0) };
    if (L) o.load = { ...it.load };
    return o;
  }).filter(it => it.sets.length);
  if (!items.length) { toast(tr('Нужен хотя бы один подход с повторами', 'At least one set with reps is required')); return; }
  const before = JSON.stringify({ s: w.start, f: w.feel, i: w.items.map(x => [x.exId, x.sets]) });
  const changedEx = new Set();
  const old = new Map(w.items.map(x => [x.exId, JSON.stringify(x.sets)]));
  items.forEach(x => { if (old.get(x.exId) !== JSON.stringify(x.sets)) changedEx.add(x.exId); });
  old.forEach((_, id) => { if (!items.some(x => x.exId === id)) changedEx.add(id); });
  Object.assign(w, { name, start, end: start + dur * 60000, feel: d.feel || null, note: d.note.trim(), items });
  data.workouts.sort((x, y) => y.start - x.start);
  const after = JSON.stringify({ s: w.start, f: w.feel, i: w.items.map(x => [x.exId, x.sets]) });
  if (before !== after && w.ai?.status === 'done') w.ai.stale = true;
  // Цели ИИ, посчитанные по старым данным, больше не актуальны
  changedEx.forEach(id => { if (sessionsFor(id)[0]?.w.id === w.id || !sessionsFor(id).length) delete data.recs[id]; });
  save(); closeModal(); render(); haptic('success');
  toast(tr('Изменения сохранены', 'Changes saved'));
}

/* ---------------- Экспорт для ИИ ---------------- */
function aiExportText() {
  const L = isEn(), s = data.settings;
  const since = Date.now() - 90 * DAY;
  const ws = data.workouts.filter(w => w.start >= since).slice(0, 60);
  const out = [];
  out.push(L ? '# Podhod — training diary export for an AI consultation' : '# «Подход» — выгрузка дневника тренировок для консультации с ИИ');
  out.push(`${L ? 'Exported' : 'Дата выгрузки'}: ${dIso(Date.now())}. ${L ? 'Weights in kg; e1RM = estimated one-rep max (Epley).' : 'Веса в кг; 1ПМ — расчётный разовый максимум (формула Эпли).'}`);
  out.push('', L ? '## Profile' : '## Профиль');
  out.push(`- ${L ? 'Goal' : 'Цель'}: ${s.goal || '—'}`, `- ${L ? 'Experience' : 'Стаж'}: ${s.level || '—'}`, `- ${L ? 'Bodyweight' : 'Вес тела'}: ${s.bw || '—'}`, `- ${L ? 'Limitations / notes' : 'Ограничения / заметки'}: ${s.notes || '—'}`);
  if (deloadOn()) out.push(`- ${L ? 'Currently in a deload week' : 'Сейчас неделя разгрузки'}`);
  const p = prog();
  if (p) {
    out.push('', `## ${L ? 'Program' : 'Программа'}: ${p.name}`);
    p.days.forEach(d => { out.push(`### ${dayTitle(d)}`); d.items.forEach(it => out.push(`- ${exName(it.exId)}: ${planLabel(it)}${it.step ? `, ${L ? 'step' : 'шаг'} ${it.step} ${L ? 'kg' : 'кг'}` : ''}`)); });
  }
  const st = streakInfo();
  out.push('', L ? '## Summary (last 90 days)' : '## Сводка (последние 90 дней)');
  out.push(`- ${L ? 'Workouts' : 'Тренировок'}: ${ws.length} (${Math.round(ws.length / 90 * 7 * 10) / 10} ${L ? 'per week' : 'в неделю'})`, `- ${L ? 'Weekly streak' : 'Серия недель подряд'}: ${st.cur} (${L ? 'best' : 'рекорд'} ${st.best})`);
  const exIds = [...new Set(ws.flatMap(w => w.items.map(i => i.exId)))];
  if (exIds.length) {
    out.push('', L ? '## Exercises: trend and records' : '## Упражнения: динамика и рекорды');
    out.push(L ? '| Exercise | Sessions | e1RM first → last | Best e1RM | Max weight | Plateau |' : '| Упражнение | Сессий | 1ПМ первый → последний | Лучший 1ПМ | Макс. вес | Плато |', '|---|---|---|---|---|---|');
    exIds.forEach(id => {
      const ss = sessionsFor(id).filter(x => x.w.start >= since), r = recordsOf(id), pt = plateauOf(id);
      const e = ss.map(x => Math.round(bestE1(x.it.sets)));
      out.push(`| ${exName(id)} | ${ss.length} | ${e[e.length - 1] ?? '—'} → ${e[0] ?? '—'} | ${r?.e1 ? Math.round(r.e1.v) : '—'} | ${r?.w ? `${r.w.v}×${r.w.r}` : '—'} | ${pt ? (L ? `${pt.n} sessions without growth` : `${pt.n} трен. без роста`) : '—'} |`);
    });
  }
  out.push('', L ? '## Workouts (newest first)' : '## Тренировки (сначала новые)');
  ws.forEach(w => {
    out.push(`### ${dIso(w.start)} — ${w.name} (${Math.round(((w.end || w.start) - w.start) / 60000)} ${L ? 'min' : 'мин'}${w.feel ? `, ${L ? 'feel' : 'самочувствие'} ${w.feel}/5` : ''}${w.deload ? (L ? ', deload' : ', разгрузка') : ''})`);
    if (w.note) out.push(`${L ? 'Note' : 'Заметка'}: ${w.note}`);
    w.items.forEach(it => out.push(`- ${exName(it.exId)}${it.plan ? ` [${L ? 'plan' : 'план'} ${planLabel(it.plan)}]` : ''}: ${it.sets.map(x => `${x.w}×${x.r}`).join(', ')}`));
  });
  if (!ws.length) out.push(L ? 'No workouts in the last 90 days.' : 'За последние 90 дней тренировок нет.');
  return out.join('\n');
}
const aiPrompt = () => tr(
  'Ты — опытный тренер по силовому тренингу. Ниже (или во вложенном файле) — выгрузка моего дневника тренировок из приложения «Подход». Проанализируй её: 1) где есть прогресс, а где плато или спад; 2) баланс групп мышц и регулярность; 3) для каждого упражнения — какой вес и сколько повторов делать на следующей тренировке (где стоит добавить вес, где держать); 4) нужна ли разгрузка; 5) план на ближайшие 2 недели. Учитывай мой профиль и заметки. Отвечай на русском, конкретно, с цифрами.',
  'You are an experienced strength coach. Below (or in the attached file) is an export of my training diary from the Podhod app. Analyze it: 1) where I am progressing and where I have plateaued or declined; 2) muscle-group balance and consistency; 3) for each exercise, what weight and reps to do next workout (where to add weight, where to hold); 4) whether I need a deload; 5) a plan for the next 2 weeks. Take my profile and notes into account. Answer in English, concretely, with numbers.');
async function copyText(t, okMsg) {
  try { await navigator.clipboard.writeText(t); toast(okMsg); haptic('light'); }
  catch {
    const ta = document.createElement('textarea'); ta.value = t; ta.style.cssText = 'position:fixed;opacity:0;top:0'; document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch { toast(tr('Не удалось скопировать', 'Could not copy')); }
    ta.remove();
  }
}
async function exportForAI() {
  const txt = aiExportText(), name = `podhod-${isEn() ? 'for-ai' : 'dlya-ii'}-${dIso(Date.now())}.txt`;
  const file = new File([txt], name, { type: 'text/plain' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: tr('Подход — для ИИ', 'Podhod — for AI') }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(tr('Файл сохранён', 'File saved'));
}

/* ---------------- Модальные окна ---------------- */
Object.assign(modalViews, {
  wedit(m) {
    if (!m.d) { const w = data.workouts.find(x => x.id === m.id); if (!w) return { title: '', body: '' }; m.d = editDraft(w); }
    return { title: tr('Редактирование', 'Edit workout'), full: true, body: wEditBody(m) };
  },
  records() {
    const all = allRecords();
    return { title: tr('Рекорды', 'Records'), full: true,
      body: `<p class="muted small" style="margin:-4px 4px 12px">${tr('Лучший расчётный 1ПМ, максимальный вес и тоннаж за тренировку. «Новый» — рекорд за последние 7 дней.', 'Best estimated 1RM, heaviest weight and best session volume. “New” — set in the last 7 days.')}</p>
        ${all.length ? `<div class="list">${all.map(x => recRow(x.e, x.r)).join('')}</div>` : `<div class="empty">${tr('Пока нет данных', 'No data yet')}</div>`}` };
  },
  brief(m) {
    const src = briefSource(m);
    return { title: src ? `${tr('Брифинг', 'Briefing')}: ${src.title}` : tr('Брифинг', 'Briefing'), full: true, body: briefBody(m) };
  },
  aiexport() {
    return { title: tr('Экспорт для ИИ', 'Export for AI'),
      body: `<p class="muted" style="margin:0 0 12px">${tr('Нет ключа OpenAI и коннектора? Не страшно: выгрузите дневник в текстовый файл и спросите любой ИИ-чат — ChatGPT, Claude, Gemini, DeepSeek.', 'No OpenAI key or connector? No problem: export your diary as a text file and ask any AI chat — ChatGPT, Claude, Gemini, DeepSeek.')}</p>
        <ol class="steps">
          <li>${tr('Нажмите «Скачать файл» (на телефоне можно сразу отправить его в приложение ChatGPT/Claude).', 'Tap “Download file” (on a phone you can share it straight to the ChatGPT/Claude app).')}</li>
          <li>${tr('Откройте ИИ-чат и прикрепите файл скрепкой 📎.', 'Open the AI chat and attach the file with the 📎 button.')}</li>
          <li>${tr('Нажмите «Скопировать запрос», вставьте его в чат и отправьте.', 'Tap “Copy prompt”, paste it into the chat and send.')}</li>
        </ol>
        <div class="btn-col">
          <button class="btn primary block" data-action="ai-file">⬇︎ ${tr('Скачать файл', 'Download file')}</button>
          <button class="btn block" data-action="ai-prompt">📋 ${tr('Скопировать запрос', 'Copy prompt')}</button>
          <button class="btn block ghost" data-action="ai-all">${tr('Скопировать всё одним текстом', 'Copy all as one text')}</button>
        </div>
        <p class="muted small" style="margin:12px 4px 0">${tr('В выгрузку попадают тренировки за 90 дней, программа и профиль. Имя, email и ключи — нет.', 'The export includes 90 days of workouts, your program and profile. No name, email or keys.')}</p>` };
  },
});

/* ---------------- Как вводить вес: штанга / гантели ---------------- */
function loadBody(m) {
  const e = exById(m.id); if (!e) return '';
  const l = e.load || {}, k = l.kind || 'total', L = loadOf(e.id);
  const bars = [20, 15, 10, 7];
  const custom = k === 'bar' && !bars.includes(+l.bar);
  const ex = L ? (L.kind === 'bar' ? (L.mult === 2 ? 20 : 40) : 20) : 60;
  const unmigrated = data.workouts.filter(w => w.items.some(it => it.exId === e.id && !it.load)).length;
  return `<p class="muted" style="margin:-4px 0 12px">${tr('Вы вводите то, что удобно, а тоннаж, 1ПМ, рекорды и ИИ считают общий вес.', 'Enter what is convenient; volume, 1RM, records and AI use the total weight.')}</p>
    <div class="seg" style="margin-bottom:14px">${[['total', tr('Общий вес', 'Total')], ['bar', tr('Штанга', 'Barbell')], ['db', tr('Гантели', 'Dumbbells')]].map(([v, t]) => `<button class="${k === v ? 'on' : ''}" data-action="load-kind" data-v="${v}">${t}</button>`).join('')}</div>
    ${k === 'bar' ? `<div class="field"><span>${tr('Вес грифа, кг', 'Bar weight, kg')}</span>
        <div class="seg">${bars.map(b => `<button class="${+l.bar === b ? 'on' : ''}" data-action="load-bar" data-v="${b}">${b}</button>`).join('')}<button class="${custom ? 'on' : ''}" data-action="load-bar" data-v="custom">${tr('Свой', 'Other')}</button></div>
        ${custom ? `<input class="input" id="load-bar-in" inputmode="decimal" value="${esc(l.bar)}" placeholder="${tr('например, 12,5', 'e.g. 12.5')}" style="margin-top:8px">` : ''}</div>
      <div class="field"><span>${tr('Блины вводите', 'Enter plates')}</span>
        <div class="seg">${[[true, tr('На одну сторону', 'Per side')], [false, tr('Сумму обеих сторон', 'Both sides total')]].map(([v, t]) => `<button class="${(l.side !== false) === v ? 'on' : ''}" data-action="load-side" data-v="${v}">${t}</button>`).join('')}</div></div>` : ''}
    ${k === 'db' ? `<div class="field"><span>${tr('В упражнении', 'In this exercise')}</span>
        <div class="seg">${[[true, tr('Две гантели (×2)', 'Two dumbbells (×2)')], [false, tr('Одна гантель', 'One dumbbell')]].map(([v, t]) => `<button class="${(l.pair !== false) === v ? 'on' : ''}" data-action="load-pair" data-v="${v}">${t}</button>`).join('')}</div>
        <p class="muted small" style="margin:8px 4px 0">${tr('Вводите вес одной гантели.', 'Enter the weight of one dumbbell.')}</p></div>` : ''}
    <div class="note" style="margin-bottom:12px">${L ? tr(`Пример: вводите <b>${ex}</b> → в расчётах <b>${fmtNum(toTotal(L, ex))} кг</b>.`, `Example: enter <b>${ex}</b> → counted as <b>${fmtNum(toTotal(L, ex))} kg</b>.`) : tr('Вводите полный вес снаряда, как раньше.', 'Enter the full weight, as before.')}
      ${L ? `<br>${L.kind === 'db' && L.mult === 2 ? tr('«Шаг» в программе — на одну гантель: шаг 2 → 16 → 18 кг в каждой руке.', 'The program “step” is per dumbbell: step 2 → 16 → 18 kg in each hand.') : L.kind === 'bar' ? tr('«Шаг» в программе — прибавка на всю штангу: 2,5 = по 1,25 на сторону.', 'The program “step” is added to the whole bar: 2.5 = 1.25 per side.') : tr('«Шаг» в программе — прибавка веса гантели.', 'The program “step” is added to the dumbbell.')}` : ''}</div>
    ${L && unmigrated ? `<button class="btn block ghost wrap" data-action="load-migrate">${tr(`Пересчитать старые записи (${unmigrated})`, `Convert past entries (${unmigrated})`)}</button>
      <p class="muted small" style="margin:8px 4px 0">${tr('Нажимайте, только если раньше записывали вес блинов или одной гантели. Если записывали общий вес — не нужно.', 'Tap only if you previously logged plates or one dumbbell. If you logged the total — no need.')}</p>` : ''}
    <div class="spacer"></div><button class="btn primary block" data-action="close">${tr('Готово', 'Done')}</button>`;
}
Object.assign(modalViews, {
  load(m) { return { title: `${tr('Вес', 'Weight')}: ${exName(m.id)}`, body: loadBody(m) }; },
});
function setLoad(id, patch) {
  const e = exById(id); if (!e) return;
  if (patch === null) delete e.load; else e.load = { ...(e.load || {}), ...patch };
  save(); render();
}

/* ---------------- Разметка для app.js ---------------- */
function progressExtras() { return calendarCard() + weekCard() + recordsCard(); }
function todayExtras() { return deloadCard(); }

/* ---------------- События ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const a = el.dataset.action, top = ui.modals[ui.modals.length - 1];
  switch (a) {
    case 'we-open': { const w = data.workouts.find(x => x.id === el.dataset.id); if (w) openModal({ type: 'wedit', id: w.id, d: editDraft(w) }); break; }
    case 'we-feel': if (top?.type === 'wedit') { top.d.feel = top.d.feel === +el.dataset.v ? null : +el.dataset.v; renderModal(); } break;
    case 'we-add-set': if (top?.type === 'wedit') { const it = top.d.items[+el.dataset.i]; const l = it.sets[it.sets.length - 1]; it.sets.push({ w: l ? l.w : '', r: l ? l.r : '' }); renderModal(); haptic('light'); } break;
    case 'we-del-set': if (top?.type === 'wedit') { const it = top.d.items[+el.dataset.i]; it.sets.splice(+el.dataset.j, 1); if (!it.sets.length) top.d.items.splice(+el.dataset.i, 1); renderModal(); } break;
    case 'we-del-ex': if (top?.type === 'wedit' && confirm(tr(`Убрать «${exName(top.d.items[+el.dataset.i].exId)}» из тренировки?`, `Remove “${exName(top.d.items[+el.dataset.i].exId)}” from the workout?`))) { top.d.items.splice(+el.dataset.i, 1); renderModal(); } break;
    case 'we-save': if (top?.type === 'wedit') saveEdit(top); break;
    case 'records': openModal({ type: 'records' }); break;
    case 'brief': openModal({ type: 'brief', id: el.dataset.id, src: el.dataset.src }); break;
    case 'brief-ai': if (top?.type === 'brief') runBrief(top); break;
    case 'weekly-ai': runWeekly(false); break;
    case 'deload-start': data.deload = { start: Date.now(), until: addDays(startOfDay(Date.now()), 7) }; save(); render(); haptic('success'); toast(tr(`Разгрузка на 7 дней: веса −${DELOAD_PCT}%`, `7-day deload: weights −${DELOAD_PCT}%`)); break;
    case 'deload-stop': if (data.deload) data.deload.until = Date.now(); save(); render(); toast(tr('Разгрузка завершена', 'Deload finished')); break;
    case 'deload-skip': data.deloadSkip = Date.now(); save(); render(); break;
    case 'ai-export': openModal({ type: 'aiexport' }); break;
    case 'ai-file': exportForAI(); break;
    case 'ai-prompt': copyText(aiPrompt(), tr('Запрос скопирован — вставьте его в чат', 'Prompt copied — paste it into the chat')); break;
    case 'ai-all': copyText(aiPrompt() + '\n\n' + aiExportText(), tr('Скопировано — вставьте в чат и отправьте', 'Copied — paste it into the chat and send')); break;
    case 'load-open': openModal({ type: 'load', id: el.dataset.id }); break;
    case 'load-kind': if (top?.type === 'load') { const v = el.dataset.v; setLoad(top.id, v === 'total' ? null : v === 'bar' ? { kind: 'bar', bar: exById(top.id)?.load?.bar ?? 20, side: exById(top.id)?.load?.side ?? true, pair: undefined } : { kind: 'db', pair: exById(top.id)?.load?.pair ?? true, bar: undefined, side: undefined }); haptic('light'); } break;
    case 'load-bar': if (top?.type === 'load') { if (el.dataset.v === 'custom') { setLoad(top.id, { bar: '' }); setTimeout(() => $('#load-bar-in')?.focus(), 50); } else setLoad(top.id, { bar: +el.dataset.v }); } break;
    case 'load-side': if (top?.type === 'load') setLoad(top.id, { side: el.dataset.v === 'true' }); break;
    case 'load-pair': if (top?.type === 'load') setLoad(top.id, { pair: el.dataset.v === 'true' }); break;
    case 'load-migrate': if (top?.type === 'load') {
      const e = exById(top.id), L = loadOf(top.id); if (!L) break;
      const its = data.workouts.flatMap(w => w.items.filter(it => it.exId === e.id && !it.load));
      if (!confirm(tr(`Пересчитать ${its.length} старых записей «${exName(e.id)}» как ${loadLabel(L).toLowerCase()}? Например, ${fmtNum(its[0]?.sets[0]?.w ?? 0)} станет ${fmtNum(toTotal(L, its[0]?.sets[0]?.w ?? 0))} кг.`, `Convert ${its.length} past entries of “${exName(e.id)}” as ${loadLabel(L).toLowerCase()}? E.g. ${fmtNum(its[0]?.sets[0]?.w ?? 0)} becomes ${fmtNum(toTotal(L, its[0]?.sets[0]?.w ?? 0))} kg.`))) break;
      its.forEach(it => { it.sets.forEach(x => { x.w = toTotal(L, x.w); }); it.load = { ...e.load }; });
      delete data.recs[e.id]; save(); render(); toast(tr(`Пересчитано: ${its.length}`, `Converted: ${its.length}`));
    } break;
    case 'test-haptic': testHaptic(); break;
    case 'set-haptics': data.settings.haptics = el.dataset.v === 'true'; save(); render(); haptic('medium'); break;
  }
});
document.addEventListener('input', e => {
  const t = e.target, top = ui.modals[ui.modals.length - 1];
  if (t.id === 'load-bar-in' && top?.type === 'load') { const v = num(t.value); const ex = exById(top.id); if (ex?.load) { ex.load.bar = Number.isFinite(v) && v >= 0 ? v : ''; save(); } return; }
  if (top?.type !== 'wedit') return;
  if (t.dataset.we) top.d[t.dataset.we] = t.value;
  else if (t.dataset.wk) {
    const s = top.d.items[+t.dataset.wi]?.sets[+t.dataset.wj]; if (!s) return;
    s[t.dataset.wk] = t.value.replace(',', '.').replace(/[^\d.]/g, '');
  }
});

document.addEventListener('change', e => { if (e.target.id === 'load-bar-in') renderModal(); });
// v2.2: цели ИИ, посчитанные по старому шагу программы (сильно больше текущего шага), больше не показываем
if (data.recsFix !== '2.2') {
  Object.entries(data.recs || {}).forEach(([id, r]) => {
    const last = sessionsFor(id)[0], p = currentPlan(id); if (!last || !p || !(r.w > 0)) return;
    const top = Math.max(...last.it.sets.map(x => x.w));
    if (Math.abs(r.w - top) > p.step * 2 + 1e-9) delete data.recs[id];
  });
  data.recsFix = '2.2'; save();
}
render();
setTimeout(autoWeekly, 2500);
window.addEventListener('online', () => setTimeout(autoWeekly, 1500));
