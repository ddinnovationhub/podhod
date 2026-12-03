'use strict';
/* =========================================================
   Подход — дневник силовых тренировок с ИИ-анализом
   Данные хранятся только на устройстве (localStorage).
   ========================================================= */

const KEY = 'podhod.v2';
const APP_VERSION = '1.2.0';
const DEFAULT_MODEL = 'gpt-5-mini';
const GROUPS = ['Грудь', 'Спина', 'Ноги', 'Плечи', 'Руки', 'Пресс', 'Другое'];
const LIB = [
  ['Жим штанги лёжа', 'Грудь'], ['Жим гантелей лёжа', 'Грудь'], ['Жим штанги на наклонной', 'Грудь'],
  ['Жим гантелей на наклонной', 'Грудь'], ['Отжимания на брусьях', 'Грудь'], ['Сведение рук в кроссовере', 'Грудь'],
  ['Подтягивания', 'Спина'], ['Тяга штанги в наклоне', 'Спина'], ['Тяга верхнего блока', 'Спина'],
  ['Тяга горизонтального блока', 'Спина'], ['Тяга гантели одной рукой', 'Спина'], ['Становая тяга', 'Спина'],
  ['Приседания со штангой', 'Ноги'], ['Жим ногами', 'Ноги'], ['Румынская тяга', 'Ноги'], ['Выпады', 'Ноги'],
  ['Болгарские сплит-приседания', 'Ноги'], ['Разгибания ног', 'Ноги'], ['Сгибания ног', 'Ноги'], ['Подъёмы на носки', 'Ноги'],
  ['Жим штанги стоя', 'Плечи'], ['Жим гантелей сидя', 'Плечи'], ['Махи гантелями в стороны', 'Плечи'], ['Тяга к лицу', 'Плечи'],
  ['Подъём штанги на бицепс', 'Руки'], ['Подъём гантелей на бицепс', 'Руки'], ['Молотки', 'Руки'],
  ['Французский жим', 'Руки'], ['Разгибания на блоке', 'Руки'],
  ['Скручивания', 'Пресс'], ['Подъём ног в висе', 'Пресс'],
];
const FEEL = ['😫', '😕', '😐', '🙂', '🔥'];

const ICON = {
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  chev: '<svg class="chev" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
  up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
  down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
  trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>',
  spark: '<svg viewBox="0 0 24 24"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.5 10.5l6.3-2.2z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
};

/* ---------------- Utils ---------------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let _seq = 0;
const uid = () => Date.now().toString(36) + (_seq++).toString(36) + Math.random().toString(36).slice(2, 6);
const num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : NaN; };
const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; return f[a > 10 && a < 20 ? 2 : b === 1 ? 0 : b >= 2 && b <= 4 ? 1 : 2]; };
const fmtNum = n => Number(n).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
const e1rm = (w, r) => (r <= 0 || w <= 0) ? 0 : r === 1 ? w : w * (1 + r / 30);
const DAY = 864e5;
const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
const matches = (name, q) => { const n = norm(name); return norm(q).split(/\s+/).filter(Boolean).every(w => n.includes(w)); };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtDate = (t, o = { weekday: 'short', day: 'numeric', month: 'long' }) => new Date(t).toLocaleDateString('ru-RU', o);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtClock = ms => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtMin = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} ч ${String(m % 60).padStart(2, '0')} мин` : `${m} мин`; };
const fmtVol = kg => kg >= 1000 ? fmtNum(Math.round(kg / 100) / 10) + ' т' : fmtNum(Math.round(kg)) + ' кг';
const fmtSet = s => s.w > 0 ? `${fmtNum(s.w)}×${s.r}` : `${s.r} повт.`;
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };

/* ---------------- State ---------------- */
function fresh() {
  return {
    v: 2,
    exercises: LIB.map(([name, group]) => ({ id: uid(), name, group })),
    programs: [], activeProgram: null, workouts: [], recs: {}, active: null, review: null,
    settings: { rest: 120, apiKey: '', model: '', goal: 'Сила и масса', level: '', bw: '', notes: '' },
  };
}
function load() {
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (d && Array.isArray(d.exercises)) { const f = fresh(); return migrate(Object.assign(f, d, { settings: Object.assign(f.settings, d.settings) })); }
  } catch {}
  return fresh();
}
// Старый формат (одна программа с днями) → список программ
function migrate(d) {
  if (Array.isArray(d.days)) {
    if (d.days.length && !d.programs.length) { const p = { id: uid(), name: 'Моя программа', days: d.days }; d.programs.push(p); d.activeProgram = p.id; }
    delete d.days;
  }
  if (!d.programs.some(p => p.id === d.activeProgram)) d.activeProgram = d.programs[0]?.id || null;
  return d;
}
let data = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { toast('Не удалось сохранить — память заполнена'); }
  if (typeof cloudChanged === 'function') cloudChanged();
}

const ui = { tab: 'today', modals: [], histFilter: 'all', models: null };

const exById = id => data.exercises.find(e => e.id === id);
const exName = id => exById(id)?.name || 'Удалённое упражнение';
const prog = () => data.programs.find(p => p.id === data.activeProgram) || null;
const days = () => prog()?.days || [];
const dayById = id => { for (const p of data.programs) { const d = p.days.find(x => x.id === id); if (d) return d; } return null; };
const dayTitle = d => { const p = progOfDay(d.id); return p && p.days.length === 1 ? p.name : d.name; };
const progOfDay = id => data.programs.find(p => p.days.some(d => d.id === id));

/* ---------------- Analytics ---------------- */
function sessionsFor(exId, beforeTs = Infinity) {
  const out = [];
  for (const w of data.workouts) {
    if (w.start >= beforeTs) continue;
    const it = w.items.find(i => i.exId === exId);
    if (it && it.sets.length) out.push({ w, it });
  }
  return out; // newest first
}
const bestE1 = sets => Math.max(0, ...sets.map(s => e1rm(s.w, s.r)));
const volume = sets => sets.reduce((a, s) => a + s.w * s.r, 0);
const wVolume = w => w.items.reduce((a, it) => a + volume(it.sets), 0);
const wSets = w => w.items.reduce((a, it) => a + it.sets.length, 0);

function exMetrics(it, w) {
  const prev = sessionsFor(it.exId, w.start)[0];
  const sets = it.sets;
  const best = bestE1(sets), prevBest = prev ? bestE1(prev.it.sets) : 0;
  const top = Math.max(0, ...sets.map(s => s.w));
  const allTimeBest = Math.max(0, ...sessionsFor(it.exId, w.start).map(s => bestE1(s.it.sets)));
  const p = it.plan;
  return {
    sets: sets.length,
    reps_total: sets.reduce((a, s) => a + s.r, 0),
    volume_kg: Math.round(volume(sets)),
    top_weight: top,
    best_e1rm: Math.round(best * 10) / 10,
    prev_best_e1rm: prev ? Math.round(prevBest * 10) / 10 : null,
    e1rm_change_pct: prev && prevBest ? Math.round((best / prevBest - 1) * 1000) / 10 : null,
    prev_volume_kg: prev ? Math.round(volume(prev.it.sets)) : null,
    is_e1rm_record: best > 0 && best > allTimeBest && allTimeBest > 0,
    reps_drop_first_to_last_pct: sets.length > 1 && sets[0].r ? Math.round((1 - sets[sets.length - 1].r / sets[0].r) * 100) : null,
    plan_sets_done: p ? `${sets.length}/${p.sets}` : null,
    sets_in_rep_range: p ? sets.filter(s => s.r >= p.repMin && s.r <= p.repMax).length : null,
    sets_at_top_of_range: p ? sets.filter(s => s.r >= p.repMax).length : null,
  };
}

// Двойная прогрессия: базовая рекомендация без ИИ
function ruleRec(exId, plan) {
  const last = sessionsFor(exId)[0];
  if (!last) return null;
  const sets = last.it.sets;
  const top = Math.max(...sets.map(s => s.w));
  const topSets = sets.filter(s => s.w === top);
  const p = plan || last.it.plan;
  if (!p) return { w: top, r: Math.max(...topSets.map(s => s.r)), why: 'как в прошлый раз' };
  const step = p.step || 2.5;
  if (top > 0 && topSets.length >= p.sets && topSets.every(s => s.r >= p.repMax))
    return { w: top + step, r: p.repMin, why: `все подходы на ${p.repMax}+ → +${fmtNum(step)} кг` };
  const minR = Math.min(...topSets.map(s => s.r));
  if (minR < p.repMin) return { w: top, r: p.repMin, why: 'закрепить вес' };
  return { w: top, r: Math.min(p.repMax, minR + 1), why: 'добавить повтор' };
}
function getRec(exId, plan) {
  const last = sessionsFor(exId)[0];
  const ai = data.recs[exId];
  if (ai && (!last || ai.at >= (last.w.end || last.w.start))) return { ...ai, src: 'ai' };
  const r = ruleRec(exId, plan);
  return r ? { ...r, src: 'rule' } : null;
}

function nextDay() {
  const ds = days();
  if (!ds.length) return null;
  const last = data.workouts.find(w => w.dayId && ds.some(d => d.id === w.dayId));
  if (!last) return ds[0];
  const i = ds.findIndex(d => d.id === last.dayId);
  return ds[(i + 1) % ds.length];
}

/* ---------------- Rendering ---------------- */
const views = { today: viewToday, program: viewProgram, history: viewHistory, progress: viewProgress, settings: viewSettings };

let lastTab = null;
function render() {
  // Не терять то, что пользователь печатает, при фоновой перерисовке
  const keep = {}, focusId = document.activeElement?.closest?.('#main') ? document.activeElement.id : null;
  if (lastTab === ui.tab) document.querySelectorAll('#main input[id], #main textarea[id]').forEach(i => { if (i.type !== 'file' && i.value) keep[i.id] = i.value; });
  $('#main').innerHTML = views[ui.tab]();
  Object.entries(keep).forEach(([id, v]) => { const el = document.getElementById(id); if (el && !el.value) el.value = v; });
  if (focusId && lastTab === ui.tab) document.getElementById(focusId)?.focus({ preventScroll: true });
  lastTab = ui.tab;
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === ui.tab);
    t.classList.toggle('live', t.dataset.tab === 'today' && !!data.active);
  });
  renderModal();
  tick();
}

function planLabel(p) { return p ? `${p.sets}×${p.repMin === p.repMax ? p.repMin : p.repMin + '–' + p.repMax}` : ''; }

/* ----- Today ----- */
function viewToday() {
  if (data.active) return viewActive();
  const nd = nextDay();
  const h = new Date().getHours();
  const hello = h < 6 ? 'Доброй ночи' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер';
  const wk = data.workouts.filter(w => w.start > Date.now() - 7 * DAY);
  const t0 = startOfDay(Date.now());
  const week = Array.from({ length: 7 }, (_, k) => t0 - (6 - k) * DAY);
  const trained = new Set(data.workouts.map(w => startOfDay(w.start)));
  const lastAi = data.workouts.find(w => w.ai?.status === 'done');

  let hero;
  if (nd) {
    hero = `<section class="hero">
      <div class="day-letter">${days().length > 1 ? `Следующая · ${esc(prog().name)}` : 'Ваша программа'}</div>
      <h2>${esc(dayTitle(nd))}</h2>
      <div class="muted small">${nd.items.length} ${plural(nd.items.length, ['упражнение', 'упражнения', 'упражнений'])}</div>
      <ul>${nd.items.slice(0, 6).map(it => {
        const r = getRec(it.exId, it);
        return `<li><span>${esc(exName(it.exId))}</span><span>${r ? fmtNum(r.w) + ' кг · ' : ''}${planLabel(it)}</span></li>`;
      }).join('')}${nd.items.length > 6 ? `<li class="muted">ещё ${nd.items.length - 6}…</li>` : ''}</ul>
      <button class="btn primary xl block" data-action="start" data-id="${nd.id}">${ICON.play} Начать</button>
    </section>
    ${days().length > 1 ? `<div class="sec">Другой день</div><div class="chips">${days().filter(d => d.id !== nd.id).map(d => `<button class="btn sm" data-action="start" data-id="${d.id}">${esc(d.name)}</button>`).join('')}<button class="btn sm ghost" data-action="start">Свободная</button></div>` : `<div class="spacer"></div><button class="btn block ghost" data-action="start">Свободная тренировка</button>`}`;
  } else {
    hero = `<section class="hero">
      <div class="day-letter">Начало</div>
      <h2>Создайте свою программу</h2>
      <p class="muted" style="margin:0 0 18px">Добавьте упражнения, подходы и диапазон повторов. Приложение будет подставлять веса и следить за прогрессом.</p>
      <button class="btn primary xl block" data-action="new-prog">Создать программу</button>
      <div class="spacer"></div>
      <button class="btn block ghost" data-action="start">Свободная тренировка</button>
    </section>`;
  }

  return `<header class="page-head"><div><div class="eyebrow">${cap(fmtDate(Date.now()))}</div><h1>${hello}</h1></div></header>
    ${hero}
    <div class="sec">Неделя</div>
    <div class="week">${week.map(t => `<div class="${trained.has(t) ? 'on' : ''} ${t === t0 ? 'today' : ''}"><i></i><b>${fmtDate(t, { weekday: 'short' })}</b></div>`).join('')}</div>
    <div class="spacer"></div>
    <div class="stats">
      <div class="stat"><b>${wk.length}</b><span>за 7 дней</span></div>
      <div class="stat"><b>${fmtVol(wk.reduce((a, w) => a + wVolume(w), 0))}</b><span>тоннаж недели</span></div>
      <div class="stat"><b>${data.workouts.length}</b><span>всего</span></div>
    </div>
    ${lastAi ? `<div class="sec">Последняя оценка ИИ</div>${aiSummaryCard(lastAi)}` : ''}`;
}

function aiSummaryCard(w) {
  const a = w.ai.result;
  return `<button class="ai-card tap card" data-action="open-w" data-id="${w.id}" style="width:100%;text-align:left">
    <div class="ai-head">${ring(a.score)}<div><div class="ai-badge">${ICON.spark} ${esc(w.name)}</div><h3>${esc(a.headline)}</h3></div></div>
    ${a.tip ? `<div class="ai-tip"><b>Совет:</b> ${esc(a.tip)}</div>` : ''}</button>`;
}
const ring = s => `<div class="ring" style="--p:${(Number(s) || 0) * 10}"><b>${esc(s ?? '–')}</b></div>`;

/* ----- Active workout ----- */
function suggest(i, j) {
  const it = data.active.items[i];
  const rec = getRec(it.exId, it.plan);
  const last = sessionsFor(it.exId)[0];
  const lastSet = last?.it.sets[j] || last?.it.sets[last.it.sets.length - 1];
  let w = rec ? rec.w : lastSet ? lastSet.w : NaN;
  for (let k = j - 1; k >= 0; k--) { const s = it.sets[k]; if (s.done && Number.isFinite(num(s.w))) { w = num(s.w); break; } }
  const r = rec ? rec.r : lastSet ? lastSet.r : it.plan ? it.plan.repMin : NaN;
  return { w, r };
}

function viewActive() {
  const a = data.active;
  const total = a.items.reduce((x, it) => x + it.sets.length, 0);
  const done = a.items.reduce((x, it) => x + it.sets.filter(s => s.done).length, 0);
  return `<header class="w-head">
      <div class="grow"><input class="title-input" id="wname" value="${esc(a.name)}" aria-label="Название тренировки" autocomplete="off"><div class="clock" id="clock">0:00</div></div>
      <button class="btn primary sm" data-action="finish">Завершить</button>
    </header>
    <div class="progress-bar"><i style="width:${total ? done / total * 100 : 0}%"></i></div>
    ${a.items.length ? a.items.map(exCard).join('') : `<div class="empty"><div class="big">🏋️</div><h3>Пустая тренировка</h3>Добавьте первое упражнение</div>`}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="pick" data-ctx="active">${ICON.plus} Добавить упражнение</button>
    <div class="spacer"></div>
    <button class="btn block danger" data-action="cancel">Отменить тренировку</button>`;
}

function exCard(it, i) {
  const last = sessionsFor(it.exId)[0];
  const rec = getRec(it.exId, it.plan);
  const prevSets = last ? last.it.sets : [];
  return `<section class="card ex">
    <div class="ex-head">
      <div class="grow">
        <button class="ex-name" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
        <div class="chips ex-meta">
          ${it.plan ? `<span class="chip">${planLabel(it.plan)}</span>` : ''}
          ${rec ? `<span class="chip ${rec.src === 'ai' ? 'ai' : 'accent'}">${rec.src === 'ai' ? ICON.spark : ''}Цель ${fmtNum(rec.w)} кг × ${rec.r}</span>` : '<span class="chip">Первый раз</span>'}
        </div>
      </div>
      <button class="icon-btn" data-action="remove-ex" data-i="${i}" aria-label="Убрать упражнение">${ICON.x}</button>
    </div>
    ${rec?.note ? `<div class="ex-note">${esc(rec.note)}</div>` : rec?.why && rec.src === 'rule' ? `<div class="ex-note">${esc(cap(rec.why))}</div>` : ''}
    <div class="set-row head"><span>#</span><span>Прошлый</span><span>кг</span><span>Повт.</span><span></span></div>
    ${it.sets.map((s, j) => {
      const sg = suggest(i, j); const p = prevSets[j];
      return `<div class="set-row ${s.done ? 'done' : ''}">
        <span class="n">${j + 1}</span>
        <span class="prev">${p ? fmtSet(p) : '—'}</span>
        <input class="cell" data-i="${i}" data-j="${j}" data-k="w" inputmode="decimal" autocomplete="off" placeholder="${Number.isFinite(sg.w) ? fmtNum(sg.w) : 'кг'}" value="${esc(s.w)}" aria-label="Вес, подход ${j + 1}">
        <input class="cell" data-i="${i}" data-j="${j}" data-k="r" inputmode="numeric" autocomplete="off" placeholder="${Number.isFinite(sg.r) ? sg.r : '—'}" value="${esc(s.r)}" aria-label="Повторы, подход ${j + 1}">
        <button class="check" data-action="toggle-set" data-i="${i}" data-j="${j}" aria-label="Подход выполнен">${ICON.check}</button>
      </div>`;
    }).join('')}
    <div class="ex-foot">
      <button class="btn sm" data-action="add-set" data-i="${i}">${ICON.plus} Подход</button>
      ${it.sets.length > 1 ? `<button class="btn sm ghost" data-action="del-set" data-i="${i}">${ICON.minus} Подход</button>` : ''}
    </div>
  </section>`;
}

/* ----- Program ----- */
function viewProgram() {
  const p = prog();
  if (!p) return `<header class="page-head"><div><div class="eyebrow">Ваш план</div><h1>Программы</h1></div></header>
    <div class="empty"><div class="big">📋</div><h3>Программ пока нет</h3><p>Создайте программу и добавьте в неё упражнения: подходы, диапазон повторов и шаг веса задаёте сами. Программ может быть сколько угодно.</p>
      <button class="btn primary" data-action="new-prog">${ICON.plus} Новая программа</button><div class="spacer"></div>
      <button class="btn ghost" data-action="template">Взять шаблон «Верх / Низ»</button></div>`;
  const one = p.days.length === 1;
  return `<header class="page-head"><div><div class="eyebrow">Активная программа</div><h1>${esc(p.name)}</h1></div>
      <button class="icon-btn" data-action="edit-prog" aria-label="Настроить программу"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button></header>
    <div class="seg" style="margin-bottom:18px">${data.programs.map(x => `<button class="${x.id === p.id ? 'on' : ''}" data-action="switch-prog" data-id="${x.id}">${esc(x.name)}</button>`).join('')}<button data-action="new-prog">＋ Новая</button></div>
    ${p.days.map((d, k) => `<button class="card tap" data-action="edit-day" data-id="${d.id}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
          <div>${one ? '' : `<div class="eyebrow" style="margin:0">День ${k + 1}</div>`}<h3 style="margin:2px 0 8px;font-size:20px">${esc(one ? 'Упражнения' : d.name)}</h3></div>${ICON.chev}
        </div>
        <div class="muted small" style="line-height:1.6">${d.items.length ? d.items.map(it => `${esc(exName(it.exId))} <span style="color:var(--faint)">${planLabel(it)}</span>`).join('<br>') : 'Нажмите, чтобы добавить упражнения'}</div>
      </button>`).join('')}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="add-day">${ICON.plus} ${one ? 'Разбить на дни (добавить день)' : 'Добавить день'}</button>
    <p class="muted small" style="margin:16px 4px">${one ? 'Если программа делится на дни (например, «Верх» и «Низ»), добавьте день — дни будут идти по кругу.' : 'Дни идут по кругу: после последнего снова первый.'} Новые упражнения можно создать прямо при добавлении — просто введите название в поиске.</p>`;
}

/* ----- History ----- */
function workoutCard(w) {
  const sc = w.ai?.status === 'done' ? `<span class="score">${esc(w.ai.result.score)}</span>` : '';
  return `<button class="card tap w-card" data-action="open-w" data-id="${w.id}">
    <div class="top"><span class="date">${cap(fmtDate(w.start))} · ${fmtMin((w.end || w.start) - w.start)}</span>${sc}</div>
    <h3>${esc(w.name)}</h3>
    <div class="chips" style="margin-bottom:10px"><span class="chip">${fmtVol(wVolume(w))}</span><span class="chip">${wSets(w)} ${plural(wSets(w), ['подход', 'подхода', 'подходов'])}</span>${w.feel ? `<span class="chip">${FEEL[w.feel - 1]}</span>` : ''}</div>
    <div class="exs">${w.items.slice(0, 5).map(it => `${it.sets.length} × ${esc(exName(it.exId))}`).join('<br>')}${w.items.length > 5 ? '<br>…' : ''}</div>
  </button>`;
}
function viewHistory() {
  if (!data.workouts.length) return `<header class="page-head"><h1>История</h1></header><div class="empty"><div class="big">🗓️</div><h3>Пока пусто</h3>Завершённые тренировки появятся здесь.</div>`;
  let html = `<header class="page-head"><div><div class="eyebrow">${data.workouts.length} ${plural(data.workouts.length, ['тренировка', 'тренировки', 'тренировок'])}</div><h1>История</h1></div></header>`;
  let month = '';
  for (const w of data.workouts) {
    const m = cap(fmtDate(w.start, { month: 'long', year: 'numeric' }));
    if (m !== month) { html += `<div class="sec">${m}</div>`; month = m; }
    html += workoutCard(w);
  }
  return html;
}

/* ----- Progress ----- */
function viewProgress() {
  const used = data.exercises.map(e => ({ e, s: sessionsFor(e.id) })).filter(x => x.s.length)
    .sort((a, b) => b.s[0].w.start - a.s[0].w.start);
  const rv = data.review;
  return `<header class="page-head"><div><div class="eyebrow">Динамика</div><h1>Прогресс</h1></div></header>
    ${rv?.status === 'done' ? reviewCard(rv) : rv?.status === 'loading' ? aiLoading('Анализирую последние 30 дней…') : ''}
    ${rv?.status === 'error' ? `<div class="note" style="margin-bottom:10px">Ошибка ИИ: ${esc(rv.error)}</div>` : ''}
    <button class="btn ai block" data-action="review" ${data.workouts.length < 2 || rv?.status === 'loading' ? 'disabled' : ''}>${ICON.spark} ${rv?.status === 'done' ? 'Обновить обзор за 30 дней' : 'ИИ-обзор за 30 дней'}</button>
    ${data.workouts.length < 2 ? '<p class="muted small" style="text-align:center">Обзор станет доступен после 2 тренировок</p>' : ''}
    <div class="sec">Упражнения</div>
    ${used.length ? `<div class="list">${used.map(({ e, s }) => {
      const pts = s.slice(0, 12).reverse().map(x => bestE1(x.it.sets));
      const first = pts[0], lastV = pts[pts.length - 1];
      const d = pts.length > 1 && first ? Math.round((lastV / first - 1) * 100) : null;
      return `<button class="row" data-action="open-ex" data-id="${e.id}">
        <div class="grow"><div class="title">${esc(e.name)}</div><div class="sub">${s.length} ${plural(s.length, ['сессия', 'сессии', 'сессий'])} · 1ПМ ≈ ${fmtNum(Math.round(lastV))} кг</div></div>
        ${spark(pts)}
        <div class="right" style="min-width:48px"><b style="color:${d > 0 ? 'var(--ok)' : d < 0 ? 'var(--warn)' : 'var(--muted)'}">${d == null ? '—' : (d > 0 ? '+' : '') + d + '%'}</b></div>
      </button>`;
    }).join('')}</div>` : `<div class="empty">Здесь появятся упражнения, которые вы выполняли.</div>`}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="library">Библиотека упражнений</button>`;
}

function spark(pts) {
  if (pts.length < 2) return '<svg class="spark"></svg>';
  const min = Math.min(...pts), max = Math.max(...pts), rg = max - min || 1;
  const d = pts.map((v, k) => `${k ? 'L' : 'M'}${(k / (pts.length - 1) * 70 + 1).toFixed(1)},${(26 - (v - min) / rg * 24).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 72 28"><path d="${d}"/></svg>`;
}

function lineChart(pts) {
  if (pts.length < 2) return '<div class="note">График появится после 2 тренировок с этим упражнением.</div>';
  const W = 340, H = 160, L = 34, R = 10, T = 12, B = 24;
  const ys = pts.map(p => p.y); let min = Math.min(...ys), max = Math.max(...ys);
  const pad = (max - min) * 0.15 || 5; min -= pad; max += pad;
  const x = k => L + k / (pts.length - 1) * (W - L - R);
  const y = v => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${H - B}L${L},${H - B}Z`;
  const ticks = [min + (max - min) * 0.15, (min + max) / 2, max - (max - min) * 0.15];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Расчётный 1ПМ по тренировкам">
    <defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".28"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>
    ${ticks.map(t => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(t)}" y2="${y(t)}"/><text class="lbl" x="${L - 6}" y="${y(t) + 4}" text-anchor="end">${Math.round(t)}</text>`).join('')}
    <path class="area" d="${area}"/><path class="line" d="${line}"/>
    ${pts.map((p, k) => `<circle class="dot" cx="${x(k)}" cy="${y(p.y)}" r="3.5"/>`).join('')}
    <text class="lbl" x="${L}" y="${H - 6}">${fmtDate(pts[0].x, { day: 'numeric', month: 'short' })}</text>
    <text class="lbl" x="${W - R}" y="${H - 6}" text-anchor="end">${fmtDate(pts[pts.length - 1].x, { day: 'numeric', month: 'short' })}</text>
  </svg>`;
}

/* ----- Settings ----- */
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
let installEvt = null;
function viewSettings() {
  const s = data.settings;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const models = ui.models || (s.model ? [s.model] : []);
  return `<header class="page-head"><h1>Настройки</h1></header>

  ${typeof cloudSection === 'function' ? cloudSection() : ''}

  <div class="sec">ИИ-анализ (OpenAI)</div>
  <div class="card">
    <label class="field"><span>API-ключ</span><input class="input" type="password" id="s-key" value="${esc(s.apiKey)}" placeholder="sk-..." autocomplete="off" spellcheck="false"></label>
    <div class="btn-row" style="margin-top:0"><button class="btn sm" data-action="check-key">Проверить ключ</button></div>
    ${models.length ? `<label class="field" style="margin-top:14px"><span>Модель</span><select class="select" id="s-model">${models.map(m => `<option ${m === s.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>` : ''}
    <p class="muted small" style="margin:12px 4px 0">Ключ хранится только на этом устройстве и отправляется напрямую в OpenAI. ${s.apiKey ? `Сейчас: <b style="color:var(--text)">${esc(s.model || DEFAULT_MODEL)}</b>` : ''}</p>
  </div>

  <div class="sec">Профиль для ИИ</div>
  <div class="card">
    <label class="field"><span>Цель</span><select class="select" data-set="goal">${['Сила', 'Масса', 'Сила и масса', 'Рельеф / сушка', 'Общая форма'].map(g => `<option ${g === s.goal ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
    <label class="field"><span>Стаж тренировок</span><select class="select" data-set="level">${['', 'До 1 года', '1–3 года', '3–5 лет', 'Больше 5 лет'].map(g => `<option ${g === s.level ? 'selected' : ''} value="${g}">${g || 'Не указан'}</option>`).join('')}</select></label>
    <label class="field"><span>Вес тела, кг</span><input class="input" data-set="bw" inputmode="decimal" value="${esc(s.bw)}" placeholder="например, 82"></label>
    <label class="field" style="margin:0"><span>Ограничения, травмы, заметки</span><textarea class="textarea" data-set="notes" placeholder="например, берегу левое плечо">${esc(s.notes)}</textarea></label>
  </div>

  <div class="sec">Тренировка</div>
  <div class="card">
    <div class="field" style="margin:0"><span class="muted small" style="display:block;margin:0 4px 8px;font-weight:600">Таймер отдыха</span>
      <div class="seg">${[60, 90, 120, 150, 180, 240].map(v => `<button class="${s.rest === v ? 'on' : ''}" data-action="set-rest" data-v="${v}">${fmtClock(v * 1000)}</button>`).join('')}</div>
    </div>
  </div>

  <div class="sec">Установка</div>
  <div class="card">
    ${isStandalone() ? '<b>✓ Приложение установлено</b>' : installEvt ? `<button class="btn primary block" data-action="install">Установить на экран</button>` :
      isIOS ? `<b>Как установить на iPhone</b><ol class="steps muted"><li>Откройте сайт в <b style="color:var(--text)">Safari</b></li><li>Нажмите «Поделиться» <span style="color:var(--text)">⬆︎</span></li><li>«На экран „Домой“» → «Добавить»</li></ol>` :
      `<b>Как установить на Android</b><ol class="steps muted"><li>Откройте сайт в Chrome</li><li>Меню ⋮ → «Установить приложение» / «Добавить на главный экран»</li></ol>`}
  </div>

  <div class="sec">Данные</div>
  <div class="card">
    <p class="muted small" style="margin:0 0 12px">${typeof cloud !== 'undefined' && cloud.session ? 'Данные синхронизируются с облаком. Экспорт — на всякий случай.' : 'Данные лежат на этом телефоне. Войдите в облако выше или время от времени делайте резервную копию.'}</p>
    <div class="btn-row" style="margin-top:0"><button class="btn sm" data-action="export">Экспорт</button><button class="btn sm" data-action="import">Импорт</button></div>
    <div class="btn-row"><button class="btn sm danger ghost" data-action="reset">Удалить все данные</button></div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </div>
  <p class="muted small" style="text-align:center;margin-top:24px">Подход v${APP_VERSION}</p>`;
}

/* ---------------- Modals ---------------- */
function openModal(m) { ui.modals.push(m); renderModal(); }
function closeModal() { ui.modals.pop(); renderModal(); }
function renderModal() {
  const root = $('#modal-root');
  const m = ui.modals[ui.modals.length - 1];
  document.body.classList.toggle('locked', !!m);
  if (!m) { root.innerHTML = ''; return; }
  const c = modalViews[m.type](m);
  const prevScroll = root.querySelector('.sheet-body')?.scrollTop;
  const sameType = root.dataset.type === m.type + (m.id || '');
  root.dataset.type = m.type + (m.id || '');
  root.innerHTML = `<div class="backdrop" data-action="close"></div>
    <div class="sheet ${c.full ? 'full' : ''}" role="dialog" aria-modal="true" aria-label="${esc(c.title)}">
      <div class="sheet-grip"></div>
      <div class="sheet-head"><h2>${esc(c.title)}</h2>${c.headBtn || ''}<button class="icon-btn" data-action="close" aria-label="Закрыть">${ICON.x}</button></div>
      <div class="sheet-body">${c.body}</div>
    </div>`;
  if (sameType && prevScroll) root.querySelector('.sheet-body').scrollTop = prevScroll;
  root.querySelector('.backdrop').style.animation = sameType ? 'none' : '';
  root.querySelector('.sheet').style.animation = sameType ? 'none' : '';
  c.after && c.after();
}

const modalViews = {
  picker(m) {
    return {
      title: 'Упражнение', full: true,
      body: `<div class="search">${ICON.search}<input class="input" id="pick-q" type="search" placeholder="Поиск или новое название" autocomplete="off" value="${esc(m.q || '')}"></div>
        <div id="pick-list">${pickList(m.q || '')}</div>`,
      after() { const q = $('#pick-q'); if (!m.q && matchMedia('(hover:hover)').matches) q.focus(); },
    };
  },

  library(m) {
    return {
      title: 'Библиотека', full: true,
      body: `<div class="search">${ICON.search}<input class="input" id="lib-q" type="search" placeholder="Поиск" autocomplete="off"></div>
        <div id="lib-list">${libList('')}</div>
        <div class="spacer"></div><button class="btn block primary" data-action="new-ex">${ICON.plus} Новое упражнение</button>`,
    };
  },

  progForm(m) {
    const p = m.id ? data.programs.find(x => x.id === m.id) : null;
    return {
      title: p ? 'Программа' : 'Новая программа',
      body: `<label class="field"><span>Название</span><input class="input" id="pf-name" value="${esc(p?.name || '')}" placeholder="например, Сила — зима" autocomplete="off"></label>
        <button class="btn primary block" data-action="save-prog" data-id="${p?.id || ''}">${p ? 'Сохранить' : 'Создать и добавить упражнения'}</button>
        ${p ? `<div class="spacer"></div><button class="btn block" data-action="dup-prog">Сделать копию</button>
        <div class="spacer"></div><button class="btn block danger" data-action="del-prog" data-id="${p.id}">Удалить программу</button>` : ''}`,
      after() { if (!p) $('#pf-name').focus(); },
    };
  },

  exForm(m) {
    const e = m.id ? exById(m.id) : { name: m.name || '', group: m.group || 'Другое' };
    return {
      title: m.id ? 'Упражнение' : 'Новое упражнение',
      body: `<label class="field"><span>Название</span><input class="input" id="ef-name" value="${esc(e.name)}" autocomplete="off"></label>
        <label class="field"><span>Группа мышц</span><select class="select" id="ef-group">${GROUPS.map(g => `<option ${g === e.group ? 'selected' : ''}>${g}</option>`).join('')}</select></label>
        <button class="btn primary block" data-action="save-ex" data-id="${m.id || ''}">Сохранить</button>
        ${m.id ? `<div class="spacer"></div><button class="btn block danger" data-action="delete-ex" data-id="${m.id}">Удалить упражнение</button>` : ''}`,
    };
  },

  day(m) {
    const d = dayById(m.id);
    if (!d) return { title: 'День', body: '' };
    return {
      title: progOfDay(d.id)?.days.length === 1 ? progOfDay(d.id).name : 'День программы', full: true,
      body: `${progOfDay(d.id)?.days.length === 1 ? '' : `<label class="field"><span>Название дня</span><input class="input" id="day-name" data-d="${d.id}" value="${esc(d.name)}" placeholder="например, Верх A" autocomplete="off"></label>`}
        <div class="sec" style="margin-top:8px">Упражнения</div>
        <div class="card" style="padding:4px 14px">${d.items.length ? d.items.map((it, i) => `<div class="plan-row">
            <button class="ex-name" style="font-size:16px" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
            <div class="plan-tools">
              <button class="icon-btn" data-action="day-move" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="Выше">${ICON.up}</button>
              <button class="icon-btn" data-action="day-move" data-i="${i}" data-dir="1" ${i === d.items.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Ниже">${ICON.down}</button>
              <button class="icon-btn" data-action="day-del" data-i="${i}" aria-label="Удалить">${ICON.trash}</button>
            </div>
            <div class="plan-fields">
              ${[['sets', 'Подходы', 'numeric'], ['repMin', 'Повт. от', 'numeric'], ['repMax', 'Повт. до', 'numeric'], ['step', 'Шаг, кг', 'decimal']].map(([k, l, im]) =>
                `<label>${l}<input class="cell plan-in" data-i="${i}" data-k="${k}" inputmode="${im}" value="${esc(it[k])}"></label>`).join('')}
            </div></div>`).join('') : '<p class="muted" style="padding:10px 0">Добавьте упражнения этого дня</p>'}</div>
        <div class="spacer"></div>
        <button class="btn block" data-action="pick" data-ctx="day">${ICON.plus} Добавить упражнение</button>
        <p class="muted small" style="margin:14px 4px">«Шаг» — на сколько кг повышать вес, когда все подходы сделаны на верхней границе повторов.</p>
        ${progOfDay(d.id)?.days.length > 1 ? `<button class="btn block danger" data-action="del-day" data-id="${d.id}">Удалить день</button>` : ''}`,
    };
  },

  exercise(m) {
    const e = exById(m.id);
    if (!e) return { title: 'Упражнение', body: '' };
    const s = sessionsFor(e.id);
    const pts = s.slice(0, 20).reverse().map(x => ({ x: x.w.start, y: Math.round(bestE1(x.it.sets) * 10) / 10 }));
    const maxW = Math.max(0, ...s.flatMap(x => x.it.sets.map(z => z.w)));
    const best = Math.max(0, ...pts.map(p => p.y));
    const rec = getRec(e.id);
    return {
      title: e.name, full: true,
      headBtn: `<button class="icon-btn" data-action="edit-ex" data-id="${e.id}" aria-label="Редактировать"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>`,
      body: `<div class="kpis"><div><b>${s.length}</b><span>${plural(s.length, ['сессия', 'сессии', 'сессий'])}</span></div><div><b>${fmtNum(maxW)}</b><span>макс. кг</span></div><div><b>${fmtNum(Math.round(best))}</b><span>1ПМ ≈</span></div><div><b>${rec ? fmtNum(rec.w) : '—'}</b><span>цель, кг</span></div></div>
        ${rec?.note ? `<div class="ai-tip" style="margin-bottom:12px"><b>ИИ:</b> ${esc(rec.note)}</div>` : ''}
        <div class="card"><div class="eyebrow">Расчётный 1ПМ, кг</div>${lineChart(pts)}</div>
        ${data.active && !data.active.items.some(it => it.exId === e.id) ? `<div class="spacer"></div><button class="btn block primary" data-action="add-to-active" data-id="${e.id}">${ICON.plus} В текущую тренировку</button>` : ''}
        <div class="sec">История</div>
        ${s.length ? `<div class="list">${s.map(({ w, it }) => `<div class="row"><div class="grow"><div class="title">${cap(fmtDate(w.start, { day: 'numeric', month: 'long', year: 'numeric' }))}</div><div class="sub">${it.sets.map(fmtSet).join(' · ')}</div></div><div class="right"><b>${fmtNum(Math.round(bestE1(it.sets)))}</b><span class="muted small">1ПМ</span></div></div>`).join('')}</div>` : '<div class="empty">Ещё не выполнялось</div>'}`,
    };
  },

  finish() {
    const a = data.active;
    const undone = a.items.reduce((x, it) => x + it.sets.filter(s => !s.done).length, 0);
    return {
      title: 'Завершить тренировку',
      body: `<div class="field"><span>Как самочувствие?</span><div class="feel">${FEEL.map((f, k) => `<button class="${a.feel === k + 1 ? 'on' : ''}" data-action="feel" data-v="${k + 1}">${f}</button>`).join('')}</div></div>
        <label class="field"><span>Заметка (по желанию)</span><textarea class="textarea" id="fin-note" placeholder="Сон, питание, что-то болело…">${esc(a.note || '')}</textarea></label>
        ${undone ? `<div class="note" style="margin-bottom:14px">Невыполненные подходы (${undone}) не сохранятся.</div>` : ''}
        <button class="btn primary block xl" data-action="do-finish">Сохранить тренировку</button>`,
    };
  },

  workout(m) {
    const w = data.workouts.find(x => x.id === m.id);
    if (!w) return { title: 'Тренировка', body: '' };
    const res = w.ai?.result;
    const byName = {}; (res?.exercises || []).forEach(x => { byName[x.name] = x; });
    const verdictTxt = { progress: 'Прогресс', stable: 'Стабильно', regress: 'Спад', new: 'Новое' };
    return {
      title: w.name, full: true,
      body: `<div class="muted small" style="margin:-6px 0 12px">${cap(fmtDate(w.start, { weekday: 'long', day: 'numeric', month: 'long' }))}${w.feel ? ' · ' + FEEL[w.feel - 1] : ''}</div>
        <div class="kpis"><div><b>${fmtMin((w.end || w.start) - w.start).replace(' мин', '′')}</b><span>время</span></div><div><b>${fmtVol(wVolume(w))}</b><span>тоннаж</span></div><div><b>${wSets(w)}</b><span>подходов</span></div><div><b>${w.items.filter(it => exMetrics(it, w).is_e1rm_record).length}</b><span>рекордов</span></div></div>
        ${aiBlock(w)}
        ${w.note ? `<div class="note" style="margin-top:12px">${esc(w.note)}</div>` : ''}
        <div class="sec">Упражнения</div>
        ${w.items.map(it => {
          const mt = exMetrics(it, w); const ai = byName[exName(it.exId)];
          return `<div class="card">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
              <button class="ex-name" style="font-size:17px" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
              ${ai?.verdict ? `<span class="verdict ${esc(ai.verdict)}">${verdictTxt[ai.verdict] || esc(ai.verdict)}</span>` : mt.is_e1rm_record ? '<span class="verdict progress">Рекорд</span>' : ''}
            </div>
            <div class="chips" style="margin-top:8px">${it.plan ? `<span class="chip">план ${planLabel(it.plan)}</span>` : ''}<span class="chip">1ПМ ≈ ${fmtNum(Math.round(mt.best_e1rm))}</span>${mt.e1rm_change_pct != null ? `<span class="chip ${mt.e1rm_change_pct > 0 ? 'ok' : mt.e1rm_change_pct < 0 ? 'warn' : ''}">${mt.e1rm_change_pct > 0 ? '+' : ''}${mt.e1rm_change_pct}%</span>` : ''}</div>
            <table class="sets-table">${it.sets.map((s, j) => `<tr><td>${j + 1}</td><td><b>${s.w > 0 ? fmtNum(s.w) + ' кг' : 'свой вес'}</b> × ${s.r}</td><td>${s.w > 0 ? fmtNum(Math.round(s.w * s.r)) + ' кг' : ''}</td></tr>`).join('')}</table>
            ${ai?.comment ? `<p class="small" style="margin:10px 0 0">${esc(ai.comment)}</p>` : ''}
            ${ai?.next ? `<div class="chips" style="margin-top:8px"><span class="chip ai">${ICON.spark}В следующий раз: ${fmtNum(ai.next.weight)} кг × ${esc(ai.next.reps)}${ai.next.sets ? ' · ' + esc(ai.next.sets) + ' подх.' : ''}</span></div>` : ''}
          </div>`;
        }).join('')}
        <div class="btn-row"><button class="btn" data-action="repeat" data-id="${w.id}">Повторить</button><button class="btn danger" data-action="del-w" data-id="${w.id}">Удалить</button></div>`,
    };
  },
};

function aiLoading(text) {
  return `<div class="ai-card" style="margin-bottom:10px"><div class="ai-badge">${ICON.spark} ИИ-тренер</div><p class="muted" style="margin:10px 0 0">${esc(text)}</p><div class="shimmer" style="width:90%"></div><div class="shimmer" style="width:70%"></div><div class="shimmer" style="width:80%"></div></div>`;
}

function aiBlock(w) {
  const ai = w.ai || {};
  if (ai.status === 'loading') return aiLoading('Анализирую тренировку…');
  if (ai.status === 'queued') return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ИИ-тренер</div><p class="muted" style="margin:10px 0 0">Нет интернета — анализ выполнится автоматически, когда появится сеть.</p></div>`;
  if (ai.status === 'done') {
    const a = ai.result;
    return `<div class="ai-card">
      <div class="ai-head">${ring(a.score)}<div><div class="ai-badge">${ICON.spark} Оценка ИИ</div><h3>${esc(a.headline)}</h3></div></div>
      <p>${esc(a.summary)}</p>
      ${a.wins?.length ? `<ul class="ai-list">${a.wins.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${a.watch?.length ? `<ul class="ai-list warn">${a.watch.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${a.tip ? `<div class="ai-tip"><b>Совет:</b> ${esc(a.tip)}</div>` : ''}
      <button class="btn sm ghost" style="margin-top:12px" data-action="analyze" data-id="${w.id}">Пересчитать</button>
    </div>`;
  }
  if (!data.settings.apiKey) return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ИИ-тренер</div><p class="muted" style="margin:10px 0 12px">Добавьте ключ OpenAI в настройках, чтобы получать оценку тренировок и рекомендации весов.</p><button class="btn sm" data-action="goto-settings">Открыть настройки</button></div>`;
  return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ИИ-тренер</div>
    ${ai.status === 'error' ? `<p class="muted" style="margin:10px 0 0">Не получилось: ${esc(ai.error)}</p>` : ''}
    <button class="btn ai block" style="margin-top:12px" data-action="analyze" data-id="${w.id}">${ICON.spark} Проанализировать</button></div>`;
}

function reviewCard(rv) {
  const a = rv.result;
  return `<div class="ai-card" style="margin-bottom:10px">
    <div class="ai-badge">${ICON.spark} Обзор 30 дней · ${fmtDate(rv.at, { day: 'numeric', month: 'short' })}</div>
    <h3 style="margin:8px 0 8px">${esc(a.headline)}</h3>
    <p>${esc(a.summary)}</p>
    ${a.progress?.length ? `<div class="eyebrow">Растёт</div><ul class="ai-list">${a.progress.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.plateaus?.length ? `<div class="eyebrow">Плато и риски</div><ul class="ai-list warn">${a.plateaus.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.balance ? `<p class="small muted">${esc(a.balance)}</p>` : ''}
    ${a.plan?.length ? `<div class="ai-tip"><b>План:</b><ol class="steps" style="margin-top:4px">${a.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
  </div>`;
}

function pickList(q) {
  const ql = q.trim().toLowerCase();
  const m = ui.modals[ui.modals.length - 1];
  const already = new Set(m?.ctx === 'active' ? data.active?.items.map(i => i.exId) : (dayById(m?.dayId)?.items || []).map(i => i.exId));
  const list = data.exercises.filter(e => !ql || matches(e.name, ql));
  const exact = data.exercises.some(e => norm(e.name) === norm(ql));
  let html = '';
  if (ql && !exact) html += `<button class="card tap" style="margin-bottom:12px" data-action="pick-new" data-name="${esc(q.trim())}"><b class="link">${ICON.plus.replace('<svg', '<svg style="display:inline;width:16px;height:16px;vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:2.4"')} Создать «${esc(q.trim())}»</b></button>`;
  const byG = GROUPS.map(g => [g, list.filter(e => e.group === g)]).filter(([, l]) => l.length);
  if (!byG.length && !ql) return '<div class="empty">Нет упражнений</div>';
  html += `<div class="list">${byG.map(([g, l]) => `<div class="group-label">${g}</div>${l.map(e => `<button class="row" data-action="pick-add" data-id="${e.id}"><div class="grow"><div class="title">${esc(e.name)}</div></div>${already.has(e.id) ? '<span class="chip accent">добавлено</span>' : ICON.plus.replace('<svg', '<svg class="chev"')}</button>`).join('')}`).join('')}</div>`;
  return html;
}
function libList(q) {
  const ql = q.trim().toLowerCase();
  const list = data.exercises.filter(e => !ql || matches(e.name, ql));
  const byG = GROUPS.map(g => [g, list.filter(e => e.group === g)]).filter(([, l]) => l.length);
  return byG.length ? `<div class="list">${byG.map(([g, l]) => `<div class="group-label">${g}</div>${l.map(e => `<button class="row" data-action="open-ex" data-id="${e.id}"><div class="grow"><div class="title">${esc(e.name)}</div></div>${ICON.chev}</button>`).join('')}`).join('')}</div>` : '<div class="empty">Ничего не найдено</div>';
}

/* ---------------- Workout actions ---------------- */
function startWorkout(dayId) {
  if (data.active) { ui.tab = 'today'; render(); return; }
  const d = dayId ? dayById(dayId) : null;
  const h = new Date().getHours();
  data.active = {
    id: uid(), dayId: d?.id || null, start: Date.now(), restEnd: 0, restTotal: 0,
    name: d ? dayTitle(d) : (h < 12 ? 'Утренняя тренировка' : h < 18 ? 'Дневная тренировка' : 'Вечерняя тренировка'),
    items: d ? d.items.map(it => newItem(it.exId, it)) : [],
  };
  save(); ui.tab = 'today'; ui.modals = []; render(); keepAwake();
  window.scrollTo(0, 0);
}
function newItem(exId, plan) {
  const p = plan ? { sets: +plan.sets || 3, repMin: +plan.repMin || 8, repMax: +plan.repMax || +plan.repMin || 12, step: num(plan.step) || 2.5 } : null;
  const last = sessionsFor(exId)[0];
  const n = p ? p.sets : last ? last.it.sets.length : 3;
  return { exId, plan: p, sets: Array.from({ length: n }, () => ({ w: '', r: '', done: false })) };
}

function finishWorkout() {
  const a = data.active;
  const note = $('#fin-note')?.value.trim() || '';
  const items = a.items.map(it => ({
    exId: it.exId, plan: it.plan,
    sets: it.sets.filter(s => s.done).map(s => ({ w: Math.max(0, num(s.w) || 0), r: Math.max(0, Math.round(num(s.r) || 0)) })),
  })).filter(it => it.sets.length);
  if (!items.length) { toast('Нет выполненных подходов'); return; }
  const w = { id: a.id, dayId: a.dayId, name: a.name.trim() || 'Тренировка', start: a.start, end: Date.now(), feel: a.feel || null, note, items, ai: null };
  data.workouts.unshift(w);
  data.workouts.sort((x, y) => y.start - x.start);
  data.active = null; save(); releaseAwake();
  ui.modals = []; ui.tab = 'history'; render();
  openModal({ type: 'workout', id: w.id });
  toast('Тренировка сохранена 💪');
  if (data.settings.apiKey) analyzeWorkout(w.id);
}

/* ---------------- Rest timer ---------------- */
let actx = null, restAlerted = 0;
function unlockAudio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} }
function beep() {
  if (!actx) return;
  try {
    [0, 0.22, 0.44].forEach((t, k) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = k === 2 ? 1320 : 880; o.connect(g); g.connect(actx.destination);
      const st = actx.currentTime + t;
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.35, st + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, st + 0.18);
      o.start(st); o.stop(st + 0.2);
    });
  } catch {}
}
function startRest() {
  const a = data.active; if (!a) return;
  a.restTotal = data.settings.rest * 1000; a.restEnd = Date.now() + a.restTotal; restAlerted = 0;
}
function tick() {
  const a = data.active;
  const c = $('#clock'); if (c && a) c.textContent = fmtClock(Date.now() - a.start);
  const bar = $('#rest');
  if (a && a.restEnd) {
    const left = a.restEnd - Date.now();
    if (left <= 0) {
      if (restAlerted !== a.restEnd && left > -4000) { beep(); vibrate([200, 100, 200]); toast('Отдых окончен — следующий подход'); }
      restAlerted = a.restEnd; a.restEnd = 0; save(); bar.hidden = true;
    } else {
      bar.hidden = false;
      $('#rest-left').textContent = fmtClock(left);
      $('#rest-fill').style.transform = `scaleX(${Math.min(1, left / (a.restTotal || 1))})`;
    }
  } else bar.hidden = true;
}
setInterval(tick, 250);

let wakeLock = null;
async function keepAwake() { try { if (data.active && 'wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch {} }
function releaseAwake() { try { wakeLock && wakeLock.release(); } catch {} wakeLock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); tick(); } });

/* ---------------- AI (OpenAI) ---------------- */
async function openai(system, user) {
  const { apiKey, model } = data.settings;
  if (!apiKey) throw new Error('Не указан API-ключ');
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(user) }],
    }),
  });
  if (!res.ok) {
    let msg = 'HTTP ' + res.status;
    try { const j = await res.json(); msg = j.error?.message || msg; } catch {}
    if (res.status === 401) msg = 'Неверный API-ключ';
    if (res.status === 429) msg = 'Лимит запросов или закончился баланс OpenAI';
    throw new Error(msg);
  }
  const j = await res.json();
  const txt = j.choices?.[0]?.message?.content || '';
  try { return JSON.parse(txt); } catch { throw new Error('ИИ вернул ответ в неожиданном формате'); }
}

const profile = () => {
  const s = data.settings;
  return { goal: s.goal || null, experience: s.level || null, bodyweight_kg: num(s.bw) || null, notes: s.notes || null };
};

const SYS_WORKOUT = `Ты — опытный тренер по силовому тренингу. Оцениваешь одну завершённую тренировку пользователя, который занимается по собственной программе.
Правила:
- Опирайся только на переданные данные. Метрики (тоннаж, расчётный 1ПМ по Эпли, изменения в %) уже посчитаны — не пересчитывай их, интерпретируй.
- Сравнивай с предыдущими сессиями этого же упражнения и с планом (подходы × диапазон повторов).
- Прогрессия по умолчанию двойная: если все подходы выполнены на верхней границе диапазона — повышай вес на шаг (plan.step), иначе держи вес и добавляй повторы. Учитывай падение повторов от первого к последнему подходу и самочувствие.
- Если у упражнения нет истории — verdict "new", рекомендация осторожная.
- Пиши по-русски, коротко, конкретно, без воды и общих фраз. Никаких медицинских диагнозов; при упоминании боли советуй снизить нагрузку и обратиться к специалисту.
Верни строго JSON:
{"score": целое 1-10, "headline": "вывод до 60 символов", "summary": "2-3 предложения", "wins": ["до 3 пунктов"], "watch": ["до 3 пунктов, на что обратить внимание"], "exercises": [{"name": "название точно как во входных данных", "verdict": "progress|stable|regress|new", "comment": "1 предложение", "next": {"weight": число_кг, "reps": целое, "sets": целое}}], "tip": "один главный совет на следующую тренировку"}`;

async function analyzeWorkout(id) {
  const w = data.workouts.find(x => x.id === id); if (!w) return;
  if (!navigator.onLine) { w.ai = { status: 'queued' }; save(); render(); return; }
  w.ai = { status: 'loading' }; save(); render();
  try {
    const payload = {
      profile: profile(),
      workout: {
        date: new Date(w.start).toISOString().slice(0, 10), name: w.name,
        duration_min: Math.round((w.end - w.start) / 60000), feel_1_to_5: w.feel, note: w.note || null,
        total_volume_kg: Math.round(wVolume(w)),
        exercises: w.items.map(it => ({
          name: exName(it.exId), plan: it.plan, sets: it.sets.map(s => ({ weight_kg: s.w, reps: s.r })),
          metrics: exMetrics(it, w),
          previous_sessions: sessionsFor(it.exId, w.start).slice(0, 4).map(p => ({ date: new Date(p.w.start).toISOString().slice(0, 10), sets: p.it.sets.map(s => `${s.w}x${s.r}`).join(', ') })),
        })),
      },
    };
    const r = await openai(SYS_WORKOUT, payload);
    const cur = data.workouts.find(x => x.id === id); if (!cur) return;
    cur.ai = { status: 'done', result: r, at: Date.now() };
    // Рекомендации ИИ → цели на следующую тренировку (только если это последняя сессия упражнения)
    for (const x of r.exercises || []) {
      const ex = data.exercises.find(e => e.name === x.name);
      if (!ex || !x.next || !Number.isFinite(num(x.next.weight))) continue;
      if (sessionsFor(ex.id)[0]?.w.id !== cur.id) continue;
      data.recs[ex.id] = { w: num(x.next.weight), r: Math.round(num(x.next.reps)) || null, note: x.comment || '', at: Date.now() };
    }
    save();
  } catch (e) {
    const cur = data.workouts.find(x => x.id === id);
    if (cur) { cur.ai = { status: 'error', error: e.message || String(e) }; save(); }
  }
  render();
}

const SYS_REVIEW = `Ты — опытный тренер по силовому тренингу. Делаешь обзор тренировок пользователя за последние 30 дней.
Опирайся только на переданные данные и уже посчитанные метрики. Оцени: динамику силы по упражнениям, плато (нет роста 3+ сессии), регулярность, баланс групп мышц, объём. Пиши по-русски, конкретно, с названиями упражнений и цифрами.
Верни строго JSON:
{"headline": "вывод до 70 символов", "summary": "3-4 предложения", "progress": ["до 4 пунктов: что растёт"], "plateaus": ["до 4 пунктов: плато, спады, риски"], "balance": "1-2 предложения о балансе групп мышц и регулярности", "plan": ["3 конкретных шага на следующие 2 недели"]}`;

async function runReview() {
  if (!data.settings.apiKey) { toast('Сначала добавьте API-ключ'); ui.tab = 'settings'; render(); return; }
  if (!navigator.onLine) { toast('Нужен интернет'); return; }
  data.review = { status: 'loading' }; render();
  const since = Date.now() - 30 * DAY;
  const ws = data.workouts.filter(w => w.start >= since);
  const exIds = [...new Set(ws.flatMap(w => w.items.map(i => i.exId)))];
  const payload = {
    profile: profile(),
    period_days: 30, workouts_count: ws.length,
    workouts_per_week: Math.round(ws.length / 30 * 7 * 10) / 10,
    program: prog()?.name || null,
    program_days: days().map(d => ({ name: d.name, exercises: d.items.map(it => `${exName(it.exId)} ${planLabel(it)}`) })),
    volume_by_muscle_group_kg: GROUPS.reduce((o, g) => { const v = ws.reduce((a, w) => a + w.items.filter(it => exById(it.exId)?.group === g).reduce((b, it) => b + volume(it.sets), 0), 0); if (v) o[g] = Math.round(v); return o; }, {}),
    exercises: exIds.map(id => {
      const s = sessionsFor(id).filter(x => x.w.start >= since).reverse();
      const e = s.map(x => Math.round(bestE1(x.it.sets) * 10) / 10);
      return { name: exName(id), group: exById(id)?.group, sessions: s.length, e1rm_by_session: e, e1rm_change_pct: e.length > 1 && e[0] ? Math.round((e[e.length - 1] / e[0] - 1) * 1000) / 10 : null, last_sets: s.length ? s[s.length - 1].it.sets.map(x => `${x.w}x${x.r}`).join(', ') : null };
    }),
    feel_avg: ws.filter(w => w.feel).length ? Math.round(ws.filter(w => w.feel).reduce((a, w) => a + w.feel, 0) / ws.filter(w => w.feel).length * 10) / 10 : null,
  };
  try { data.review = { status: 'done', result: await openai(SYS_REVIEW, payload), at: Date.now() }; }
  catch (e) { data.review = { status: 'error', error: e.message }; }
  save(); render();
}

async function checkKey() {
  const key = $('#s-key').value.trim();
  data.settings.apiKey = key; save();
  if (!key) { toast('Введите ключ'); return; }
  try {
    const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + key } });
    if (!res.ok) throw new Error(res.status === 401 ? 'Неверный ключ' : 'Ошибка ' + res.status);
    const j = await res.json();
    const ids = (j.data || []).map(m => m.id)
      .filter(id => /^(gpt-|o\d|chatgpt)/.test(id) && !/(audio|realtime|tts|transcribe|image|embedding|search|instruct|codex|moderation|preview)/.test(id))
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
    if (!ids.length) throw new Error('Нет доступных моделей');
    ui.models = ids;
    if (!ids.includes(data.settings.model)) {
      data.settings.model = ids.find(id => /^gpt-[\d.]+-mini$/.test(id)) || ids.find(id => /mini/.test(id)) || ids[0];
    }
    save(); render(); toast('Ключ работает ✓');
  } catch (e) { toast(e.message || 'Не удалось проверить ключ'); }
}

function processQueue() {
  if (!navigator.onLine || !data.settings.apiKey) return;
  data.workouts.filter(w => w.ai?.status === 'queued' || w.ai?.status === 'loading').forEach(w => analyzeWorkout(w.id));
}
window.addEventListener('online', processQueue);

/* ---------------- Events ---------------- */
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  const { action, id } = el.dataset;
  const i = +el.dataset.i, j = +el.dataset.j;
  const a = data.active;
  const top = ui.modals[ui.modals.length - 1];

  switch (action) {
    case 'tab': ui.tab = el.dataset.tab; ui.modals = []; render(); window.scrollTo(0, 0); break;
    case 'close': closeModal(); break;
    case 'goto-settings': ui.modals = []; ui.tab = 'settings'; render(); break;

    case 'start': startWorkout(id); break;
    case 'toggle-set': {
      unlockAudio();
      const it = a.items[i], s = it.sets[j];
      if (!s.done) {
        const sg = suggest(i, j);
        if (s.w === '' && Number.isFinite(sg.w)) s.w = String(sg.w);
        if (s.r === '' && Number.isFinite(sg.r)) s.r = String(sg.r);
        if (!(num(s.r) > 0)) { toast('Укажите количество повторов'); return; }
        if (s.w === '') s.w = '0';
        s.done = true; vibrate(15); startRest();
      } else { s.done = false; }
      save(); render(); break;
    }
    case 'add-set': { const it = a.items[i]; it.sets.push({ w: '', r: '', done: false }); save(); render(); break; }
    case 'del-set': { const it = a.items[i]; if (it.sets.length > 1) it.sets.pop(); save(); render(); break; }
    case 'remove-ex': if (confirm(`Убрать «${exName(a.items[i].exId)}» из тренировки?`)) { a.items.splice(i, 1); save(); render(); } break;
    case 'finish': if (!a.items.some(it => it.sets.some(s => s.done))) { toast('Отметьте хотя бы один подход'); break; } openModal({ type: 'finish' }); break;
    case 'feel': a.feel = +el.dataset.v; a.note = $('#fin-note')?.value || ''; save(); renderModal(); break;
    case 'do-finish': finishWorkout(); break;
    case 'cancel': if (confirm('Отменить тренировку? Введённые данные будут удалены.')) { data.active = null; save(); releaseAwake(); render(); } break;
    case 'rest-add': if (a?.restEnd) { a.restEnd += +el.dataset.s * 1000; a.restTotal = Math.max(a.restTotal + +el.dataset.s * 1000, 1000); save(); tick(); } break;
    case 'rest-skip': if (a) { a.restEnd = 0; restAlerted = 0; save(); tick(); } break;

    case 'pick': openModal({ type: 'picker', ctx: el.dataset.ctx, dayId: top?.type === 'day' ? top.id : null }); break;
    case 'pick-add': {
      if (top.ctx === 'active') {
        if (!a.items.some(it => it.exId === id)) { const fromDay = dayById(a.dayId)?.items.find(x => x.exId === id); a.items.push(newItem(id, fromDay)); }
        save(); ui.modals = []; render();
        setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' }), 50);
      } else {
        const d = dayById(top.dayId);
        if (d && !d.items.some(it => it.exId === id)) d.items.push({ exId: id, sets: 3, repMin: 8, repMax: 12, step: 2.5 });
        save(); closeModal(); render();
      }
      break;
    }
    case 'pick-new': openModal({ type: 'exForm', name: el.dataset.name, fromPicker: true }); break;
    case 'library': openModal({ type: 'library' }); break;
    case 'new-ex': openModal({ type: 'exForm' }); break;
    case 'edit-ex': openModal({ type: 'exForm', id }); break;
    case 'save-ex': {
      const name = $('#ef-name').value.trim(), group = $('#ef-group').value;
      if (!name) { toast('Введите название'); return; }
      if (data.exercises.some(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) { toast('Такое упражнение уже есть'); return; }
      if (id) { Object.assign(exById(id), { name, group }); save(); closeModal(); render(); break; }
      const ex = { id: uid(), name, group }; data.exercises.push(ex); save();
      closeModal();
      const p = ui.modals[ui.modals.length - 1];
      if (top.fromPicker && p?.type === 'picker') { el.dataset.id = ex.id; p.q = ''; /* добавить сразу */
        if (p.ctx === 'active') { a.items.push(newItem(ex.id)); ui.modals = []; }
        else { dayById(p.dayId)?.items.push({ exId: ex.id, sets: 3, repMin: 8, repMax: 12, step: 2.5 }); ui.modals.pop(); }
        save();
      }
      render(); break;
    }
    case 'delete-ex': {
      const used = data.workouts.filter(w => w.items.some(it => it.exId === id)).length;
      if (!confirm(used ? `Упражнение есть в ${used} ${plural(used, ['тренировке', 'тренировках', 'тренировках'])}. Удалить его вместе с этими записями?` : 'Удалить упражнение?')) break;
      data.exercises = data.exercises.filter(x => x.id !== id);
      data.workouts.forEach(w => { w.items = w.items.filter(it => it.exId !== id); });
      data.workouts = data.workouts.filter(w => w.items.length);
      data.programs.forEach(p => p.days.forEach(d => { d.items = d.items.filter(it => it.exId !== id); }));
      if (a) a.items = a.items.filter(it => it.exId !== id);
      delete data.recs[id];
      save(); ui.modals = ui.modals.filter(m => m.id !== id && m.type !== 'exForm'); render(); break;
    }
    case 'open-ex': openModal({ type: 'exercise', id }); break;
    case 'add-to-active': if (a && !a.items.some(it => it.exId === id)) { a.items.push(newItem(id)); save(); ui.modals = []; ui.tab = 'today'; render(); toast('Добавлено'); } break;

    case 'add-day': { const p = prog(); if (!p) { openModal({ type: 'progForm' }); break; } const d = { id: uid(), name: `День ${String.fromCharCode(65 + p.days.length)}`, items: [] }; p.days.push(d); save(); render(); openModal({ type: 'day', id: d.id }); break; }
    case 'new-prog': openModal({ type: 'progForm' }); break;
    case 'edit-prog': openModal({ type: 'progForm', id: data.activeProgram }); break;
    case 'switch-prog': data.activeProgram = id; save(); render(); toast('Активная программа: ' + prog().name); break;
    case 'save-prog': {
      const name = $('#pf-name').value.trim(); if (!name) { toast('Введите название'); return; }
      if (id) { data.programs.find(p => p.id === id).name = name; save(); closeModal(); render(); break; }
      const p = { id: uid(), name, days: [{ id: uid(), name: 'День A', items: [] }] };
      data.programs.push(p); data.activeProgram = p.id; save(); ui.modals = []; ui.tab = 'program'; render();
      openModal({ type: 'day', id: p.days[0].id }); break;
    }
    case 'dup-prog': {
      const src = prog(); if (!src) break;
      const p = { id: uid(), name: src.name + ' (копия)', days: src.days.map(d => ({ id: uid(), name: d.name, items: d.items.map(it => ({ ...it })) })) };
      data.programs.push(p); data.activeProgram = p.id; save(); ui.modals = []; render(); toast('Создана копия — меняйте её'); break;
    }
    case 'del-prog': if (confirm('Удалить программу? История тренировок сохранится.')) { data.programs = data.programs.filter(p => p.id !== id); data.activeProgram = data.programs[0]?.id || null; save(); ui.modals = []; render(); } break;
    case 'edit-day': openModal({ type: 'day', id }); break;
    case 'del-day': if (confirm('Удалить этот день программы? История тренировок сохранится.')) { const p = progOfDay(id); if (p) p.days = p.days.filter(d => d.id !== id); save(); closeModal(); render(); } break;
    case 'day-move': { const d = dayById(top.id), k = i + +el.dataset.dir; [d.items[i], d.items[k]] = [d.items[k], d.items[i]]; save(); renderModal(); render(); break; }
    case 'day-del': { const d = dayById(top.id); d.items.splice(i, 1); save(); renderModal(); render(); break; }
    case 'template': applyTemplate(); break;

    case 'open-w': openModal({ type: 'workout', id }); break;
    case 'del-w': if (confirm('Удалить тренировку из истории?')) { data.workouts = data.workouts.filter(w => w.id !== id); save(); closeModal(); render(); } break;
    case 'repeat': {
      const w = data.workouts.find(x => x.id === id);
      if (data.active) { toast('Сначала завершите текущую тренировку'); break; }
      startWorkout(null);
      data.active.name = w.name; data.active.dayId = w.dayId && dayById(w.dayId) ? w.dayId : null;
      data.active.items = w.items.map(it => { const n = newItem(it.exId, it.plan); if (!it.plan) n.sets = it.sets.map(() => ({ w: '', r: '', done: false })); return n; });
      save(); render(); break;
    }
    case 'analyze': analyzeWorkout(id); break;
    case 'review': runReview(); break;

    case 'check-key': checkKey(); break;
    case 'set-rest': data.settings.rest = +el.dataset.v; save(); render(); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } break;
    case 'export': exportData(); break;
    case 'import': $('#import-file').click(); break;
    case 'reset': if (confirm('Удалить ВСЕ данные с этого телефона: программу, историю, настройки? Копия в облаке (если вы входили) останется.') && confirm('Точно удалить?')) { if (typeof cloud !== 'undefined') { clearTimeout(cloud.timer); cloud.session = null; cloud.meta = { syncedAt: null, dirty: false, lastOk: 0 }; } ['podhod.auth', 'podhod.sync'].forEach(k => localStorage.removeItem(k)); localStorage.removeItem(KEY); data = fresh(); ui.modals = []; ui.tab = 'today'; save(); render(); } break;
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('.cell[data-k]') && !t.classList.contains('plan-in') && data.active) {
    const s = data.active.items[+t.dataset.i]?.sets[+t.dataset.j]; if (!s) return;
    s[t.dataset.k] = t.value.replace(',', '.').replace(/[^\d.]/g, ''); save();
  } else if (t.classList.contains('plan-in')) {
    const d = dayById(ui.modals[ui.modals.length - 1]?.id); if (!d) return;
    const v = num(t.value); d.items[+t.dataset.i][t.dataset.k] = Number.isFinite(v) ? v : ''; save();
  } else if (t.id === 'wname' && data.active) { data.active.name = t.value; save(); }
  else if (t.id === 'day-name') { const d = dayById(t.dataset.d); if (d) { d.name = t.value; save(); } }
  else if (t.id === 'pick-q') { ui.modals[ui.modals.length - 1].q = t.value; $('#pick-list').innerHTML = pickList(t.value); }
  else if (t.id === 'lib-q') { $('#lib-list').innerHTML = libList(t.value); }
  else if (t.id === 'fin-note' && data.active) { data.active.note = t.value; save(); }
  else if (t.dataset.set) { data.settings[t.dataset.set] = t.value; save(); }
  else if (t.id === 's-key') { data.settings.apiKey = t.value.trim(); save(); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 's-model') { data.settings.model = t.value; save(); toast('Модель: ' + t.value); }
  else if (t.classList.contains('plan-in')) $('#main').innerHTML = views[ui.tab](); // обновить фон, не трогая открытый редактор
  else if (t.id === 'import-file' && t.files[0]) importData(t.files[0]);
});
// Enter в поле веса → к повторам, в повторах → отметить подход
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key !== 'Enter' || !t.matches('.cell[data-k]') || t.classList.contains('plan-in')) return;
  e.preventDefault();
  if (t.dataset.k === 'w') t.parentElement.querySelector('[data-k="r"]').focus();
  else { t.blur(); t.parentElement.querySelector('.check').click(); }
});
document.addEventListener('focusin', e => { if (e.target.matches('.cell')) setTimeout(() => e.target.select?.(), 0); });

/* ---------------- Template / Export / Import ---------------- */
function applyTemplate() {
  const find = n => data.exercises.find(e => e.name === n)?.id;
  const mk = (name, list) => ({ id: uid(), name, items: list.map(([n, s, a, b, st]) => ({ exId: find(n), sets: s, repMin: a, repMax: b, step: st })).filter(x => x.exId) });
  const prg = { id: uid(), name: 'Верх / Низ', days: [] };
  prg.days = [
    mk('Верх A', [['Жим штанги лёжа', 4, 6, 8, 2.5], ['Тяга штанги в наклоне', 4, 6, 10, 2.5], ['Жим гантелей сидя', 3, 8, 12, 2], ['Тяга верхнего блока', 3, 8, 12, 2.5], ['Подъём гантелей на бицепс', 3, 10, 15, 1], ['Разгибания на блоке', 3, 10, 15, 2.5]]),
    mk('Низ A', [['Приседания со штангой', 4, 5, 8, 2.5], ['Румынская тяга', 3, 8, 10, 2.5], ['Жим ногами', 3, 10, 15, 5], ['Сгибания ног', 3, 10, 15, 2.5], ['Подъёмы на носки', 4, 10, 15, 5], ['Скручивания', 3, 12, 20, 2.5]]),
    mk('Верх B', [['Жим штанги стоя', 4, 6, 8, 2.5], ['Подтягивания', 4, 6, 10, 2.5], ['Жим гантелей на наклонной', 3, 8, 12, 2], ['Тяга горизонтального блока', 3, 10, 12, 2.5], ['Махи гантелями в стороны', 3, 12, 20, 1], ['Молотки', 3, 10, 12, 1]]),
    mk('Низ B', [['Становая тяга', 3, 4, 6, 5], ['Болгарские сплит-приседания', 3, 8, 12, 2], ['Разгибания ног', 3, 12, 15, 2.5], ['Сгибания ног', 3, 10, 15, 2.5], ['Подъём ног в висе', 3, 10, 15, 2.5]]),
  ];
  data.programs.push(prg); data.activeProgram = prg.id;
  save(); render(); toast('Шаблон добавлен — отредактируйте под себя');
}
function exportData() {
  const blob = new Blob([JSON.stringify({ ...data, settings: { ...data.settings, apiKey: '' }, exportedAt: new Date().toISOString(), app: 'podhod', version: APP_VERSION }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a'); aEl.href = url; aEl.download = `podhod-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(aEl); aEl.click(); aEl.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Файл резервной копии сохранён');
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.exercises) || !Array.isArray(d.workouts)) throw 0;
      if (!confirm(`Заменить текущие данные? В файле ${d.workouts.length} ${plural(d.workouts.length, ['тренировка', 'тренировки', 'тренировок'])}.`)) return;
      const key = data.settings.apiKey, model = data.settings.model;
      const f = fresh(); data = Object.assign(f, d, { settings: Object.assign(f.settings, d.settings, { apiKey: key, model: d.settings?.model || model }) });
      delete data.exportedAt; delete data.app; delete data.version;
      save(); ui.modals = []; render(); toast('Данные восстановлены');
    } catch { toast('Файл не подходит'); }
  };
  r.readAsText(file);
  $('#import-file').value = '';
}

/* ---------------- Toast ---------------- */
let toastT;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

/* ---------------- Boot ---------------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (ui.tab === 'settings') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast('Приложение установлено'); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
try { navigator.storage?.persist?.(); } catch {}
render();
if (data.active) keepAwake();
processQueue();
