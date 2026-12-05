'use strict';
/* =========================================================
   Подход — дневник силовых тренировок с ИИ-анализом
   Данные хранятся только на устройстве (localStorage).
   ========================================================= */

const KEY = 'podhod.v2';
const APP_VERSION = '2.12.3';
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

/* ---------------- Язык / Language ---------------- */
// Русские названия хранятся в данных; для английского показываем перевод.
const GROUP_EN = { 'Грудь': 'Chest', 'Спина': 'Back', 'Ноги': 'Legs', 'Плечи': 'Shoulders', 'Руки': 'Arms', 'Пресс': 'Abs', 'Другое': 'Other' };
const LIB_EN = {
  'Жим штанги лёжа': 'Barbell bench press', 'Жим гантелей лёжа': 'Dumbbell bench press', 'Жим штанги на наклонной': 'Incline barbell press',
  'Жим гантелей на наклонной': 'Incline dumbbell press', 'Отжимания на брусьях': 'Dips', 'Сведение рук в кроссовере': 'Cable crossover',
  'Подтягивания': 'Pull-ups', 'Тяга штанги в наклоне': 'Barbell row', 'Тяга верхнего блока': 'Lat pulldown',
  'Тяга горизонтального блока': 'Seated cable row', 'Тяга гантели одной рукой': 'One-arm dumbbell row', 'Становая тяга': 'Deadlift',
  'Приседания со штангой': 'Barbell squat', 'Жим ногами': 'Leg press', 'Румынская тяга': 'Romanian deadlift', 'Выпады': 'Lunges',
  'Болгарские сплит-приседания': 'Bulgarian split squat', 'Разгибания ног': 'Leg extension', 'Сгибания ног': 'Leg curl', 'Подъёмы на носки': 'Calf raises',
  'Жим штанги стоя': 'Overhead press', 'Жим гантелей сидя': 'Seated dumbbell press', 'Махи гантелями в стороны': 'Lateral raises', 'Тяга к лицу': 'Face pull',
  'Подъём штанги на бицепс': 'Barbell curl', 'Подъём гантелей на бицепс': 'Dumbbell curl', 'Молотки': 'Hammer curl',
  'Французский жим': 'Skull crushers', 'Разгибания на блоке': 'Triceps pushdown',
  'Скручивания': 'Crunches', 'Подъём ног в висе': 'Hanging leg raise',
};
const sysLang = () => /^ru/i.test(navigator.language) ? 'ru' : 'en';
// data ещё может быть не инициализирован (вызов во время load/migrate) — тогда язык системы
const lang = () => { try { return data.settings.lang || sysLang(); } catch { return sysLang(); } };
const isEn = () => lang() === 'en';
const tr = (ru, en) => isEn() ? en : ru;          // tr('Начать', 'Start')
const LOC = () => isEn() ? 'en-US' : 'ru-RU';
const plEn = (n, one, many) => Math.abs(n) === 1 ? one : many;
// pl(n, ['подход','подхода','подходов'], ['set','sets'])
const pl = (n, ru, en) => isEn() ? plEn(n, en[0], en[1]) : plural(n, ru);
const groupName = g => isEn() ? (GROUP_EN[g] || g) : g;
const nameOf = e => !e ? tr('Удалённое упражнение', 'Deleted exercise') : isEn() && (LIB_EN[e.name] || e.en) ? (LIB_EN[e.name] || e.en) : e.name;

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
const fmtNum = n => Number(n).toLocaleString(LOC(), { maximumFractionDigits: 2 });
const e1rm = (w, r) => (r <= 0 || w <= 0) ? 0 : r === 1 ? w : w * (1 + r / 30);
const DAY = 864e5;
const norm = s => String(s).toLowerCase().replace(/ё/g, 'е').trim();
const matches = (name, q) => { const n = norm(name); return norm(q).split(/\s+/).filter(Boolean).every(w => n.includes(w)); };
const startOfDay = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const fmtDate = (t, o = { weekday: 'short', day: 'numeric', month: 'long' }) => new Date(t).toLocaleDateString(LOC(), o);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const fmtClock = ms => { const s = Math.max(0, Math.round(ms / 1000)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
const fmtMin = ms => { const m = Math.max(1, Math.round(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)} ${tr('ч', 'h')} ${String(m % 60).padStart(2, '0')} ${tr('мин', 'min')}` : `${m} ${tr('мин', 'min')}`; };
const fmtVol = kg => kg >= 1000 ? fmtNum(Math.round(kg / 100) / 10) + ' ' + tr('т', 't') : fmtNum(Math.round(kg)) + ' ' + tr('кг', 'kg');
const fmtSet = s => s.w > 0 ? `${fmtNum(s.w)}×${s.r}` : `${s.r} ${tr('повт.', 'reps')}`;
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
// Как вводится вес упражнения (ex.load): общий (по умолчанию) · штанга: гриф + блины · гантели: одна ×2.
// В данных всегда хранится ОБЩИЙ вес — тоннаж, 1ПМ, рекорды, ИИ считают по нему; пересчёт только при вводе и показе.
function loadOf(exId, snap) {
  const l = snap !== undefined ? snap : exById(exId)?.load;
  if (!l || l.kind === 'bar' && !(+l.bar >= 0)) return null;
  if (l.kind === 'bar') return { kind: 'bar', bar: +l.bar || 0, mult: l.side === false ? 1 : 2 };
  if (l.kind === 'db') return { kind: 'db', bar: 0, mult: l.pair === false ? 1 : 2 };
  return null;
}
const r2 = x => Math.round(x * 100) / 100;
const toTotal = (L, v) => !L || !Number.isFinite(v) ? v : r2(L.bar + v * L.mult);
const toInput = (L, t) => !L || !Number.isFinite(t) ? t : Math.max(0, r2((t - L.bar) / L.mult));
const loadCol = L => !L ? tr('кг', 'kg') : L.kind === 'bar' ? (L.mult === 2 ? tr('Блины/ст.', 'Plates/side') : tr('Блины', 'Plates')) : L.mult === 2 ? tr('1 гантель', '1 dumbbell') : tr('Гантель', 'Dumbbell');
function loadLabel(L) {
  if (!L) return tr('Вес: общий', 'Weight: total');
  if (L.kind === 'bar') return `${tr('Гриф', 'Bar')} ${fmtNum(L.bar)} · ${L.mult === 2 ? tr('блины на сторону', 'plates per side') : tr('блины всего', 'total plates')}`;
  return L.mult === 2 ? tr('Гантели ×2', 'Dumbbells ×2') : tr('Одна гантель', 'One dumbbell');
}
// Шаг прогрессии в кг ОБЩЕГО веса. Для двух гантелей шаг в программе задаётся на одну гантель → ×2.
function stepKg(exId, p) { const s = num(p?.step) > 0 ? num(p.step) : 2.5; const L = loadOf(exId); return L?.kind === 'db' ? s * L.mult : s; }
// Привязать предложенный вес к сетке шага от прошлого рабочего веса (ИИ иногда предлагает «промежуточные» веса)
function snapW(exId, w, p) {
  const last = sessionsFor(exId)[0]; if (!last || !(w > 0)) return w;
  const top = Math.max(...last.it.sets.map(x => x.w)), st = stepKg(exId, p || currentPlan(exId));
  return top > 0 && st > 0 ? Math.max(st, r2(top + Math.round((w - top) / st) * st)) : w;
}
// «36 кг (2×18)» / «85 кг (32,5/ст.)» — общий вес + как его набрать
function wLabel(exId, total, snap) {
  const L = loadOf(exId, snap), kg = `${fmtNum(total)} ${tr('кг', 'kg')}`;
  if (!L || !(total > 0)) return kg;
  if (L.kind === 'db') return L.mult === 2 ? `${kg} (2×${fmtNum(r2(total / 2))})` : kg;
  return `${kg} (${fmtNum(toInput(L, total))}${L.mult === 2 ? tr('/ст.', '/side') : ''})`;
}
// Вызов функции из features.js / onboarding.js, если файл уже загружен
const ext = (fn, ...a) => typeof window[fn] === 'function' ? window[fn](...a) : '';

/* ---------------- State ---------------- */
function fresh() {
  return {
    v: 2,
    exercises: LIB.map(([name, group]) => ({ id: uid(), name, group })),
    programs: [], activeProgram: null, workouts: [], recs: {}, active: null, review: null,
    settings: { rest: 120, apiKey: '', model: '', goal: 'Сила и масса', level: '', bw: '', notes: '', theme: 'auto', lang: '', name: '', sound: true, haptics: true },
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
    if (d.days.length && !d.programs.length) { const p = { id: uid(), name: tr('Моя программа', 'My program'), days: d.days }; d.programs.push(p); d.activeProgram = p.id; }
    delete d.days;
  }
  if (!d.programs.some(p => p.id === d.activeProgram)) d.activeProgram = d.programs[0]?.id || null;
  return d;
}
let data = load();
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { toast(tr('Не удалось сохранить — память заполнена', 'Could not save — storage is full')); }
  if (typeof cloudChanged === 'function') cloudChanged();
}

const ui = { tab: 'today', modals: [], histFilter: 'all', models: null };

function applyTheme() {
  const t = data.settings.theme, root = document.documentElement;
  if (t === 'dark' || t === 'light') root.dataset.theme = t; else delete root.dataset.theme;
  const dark = t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0B0B0D' : '#F2F2EF');
  root.lang = lang();
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => { applyTheme(); render(); }); // карты мышц перерисовать в новой палитре
// Статичные тексты из index.html (вкладки, таймер отдыха)
function applyStaticText() {
  const L = { today: ['Сегодня', 'Today'], program: ['Программа', 'Program'], history: ['История', 'History'], progress: ['Прогресс', 'Progress'], settings: ['Настройки', 'Settings'] };
  document.querySelectorAll('.tab').forEach(t => { const l = L[t.dataset.tab]; if (l) t.querySelector('span').textContent = tr(...l); });
  const r = document.querySelector('.rest-label span'); if (r) r.textContent = tr('Отдых', 'Rest');
  const sk = document.querySelector('[data-action=rest-skip]'); if (sk) sk.textContent = tr('Дальше', 'Skip');
  document.querySelector('nav.tabbar')?.setAttribute('aria-label', tr('Разделы', 'Sections'));
}

const exById = id => data.exercises.find(e => e.id === id);
const exName = id => nameOf(exById(id));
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
  const all = sessionsFor(exId), last = all.find(x => !x.w.deload) || all[0]; // разгрузочные тренировки не база для прогрессии
  if (!last) return null;
  const sets = last.it.sets;
  const top = Math.max(...sets.map(s => s.w));
  const topSets = sets.filter(s => s.w === top);
  const p = plan || currentPlan(exId) || last.it.plan; // актуальные настройки программы важнее старого снимка
  if (!p) return { w: top, r: Math.max(...topSets.map(s => s.r)), why: tr('Этого упражнения нет в программе — повторите прошлый результат.', 'This exercise is not in your program — repeat last time.') };
  const step = stepKg(exId, p), kg = tr('кг', 'kg'), range = `${p.repMin}–${p.repMax}`;
  const L = loadOf(exId), stTxt = L?.kind === 'db' && L.mult === 2 ? tr(`+${fmtNum(step / 2)} на каждую гантель`, `+${fmtNum(step / 2)} per dumbbell`) : tr(`шаг ${fmtNum(step)}`, `step ${fmtNum(step)}`);
  if (top > 0 && topSets.length >= p.sets && topSets.every(s => s.r >= p.repMax))
    return { w: top + step, r: p.repMin, why: tr(`В прошлый раз все ${topSets.length} подхода дошли до ${p.repMax} повт. (верх диапазона ${range}) → пора прибавить вес: ${wLabel(exId, top)} → ${wLabel(exId, top + step)} (${stTxt}), снова от ${p.repMin} повт.`, `Last time all ${topSets.length} sets reached ${p.repMax} reps (top of the ${range} range) → time to add weight: ${wLabel(exId, top)} → ${wLabel(exId, top + step)} (${stTxt}), starting again at ${p.repMin} reps.`) };
  const minR = Math.min(...topSets.map(s => s.r));
  if (minR < p.repMin) return { w: top, r: p.repMin, why: tr(`В прошлый раз в части подходов было меньше ${p.repMin} повт. → остаёмся на ${fmtNum(top)} ${kg}, пока все подходы не будут хотя бы по ${p.repMin}.`, `Last time some sets were below ${p.repMin} reps → stay at ${fmtNum(top)} ${kg} until every set reaches at least ${p.repMin}.`) };
  return { w: top, r: Math.min(p.repMax, minR + 1), why: tr(`Вес тот же — ${fmtNum(top)} ${kg}. Цель: ${Math.min(p.repMax, minR + 1)} повт. в каждом подходе (в прошлый раз минимум был ${minR}). Когда все подходы дойдут до ${p.repMax}, вес вырастет на ${fmtNum(step)} ${kg}.`, `Same weight — ${fmtNum(top)} ${kg}. Aim for ${Math.min(p.repMax, minR + 1)} reps in every set (last time the lowest was ${minR}). Once all sets reach ${p.repMax}, the weight goes up by ${fmtNum(step)} ${kg}.`) };
}
// Текущие настройки упражнения в программе: сначала день тренировки, затем активная программа, затем любая
function currentPlan(exId, dayId) {
  const pick = d => d?.items.find(x => x.exId === exId);
  const it = pick(dayId && dayById(dayId)) || (prog()?.days || []).map(pick).find(Boolean) || data.programs.flatMap(p => p.days).map(pick).find(Boolean);
  if (!it) return null;
  return { sets: +it.sets || 3, repMin: +it.repMin || 8, repMax: +it.repMax || +it.repMin || 12, step: num(it.step) || 2.5, rest: Math.round(num(it.rest)) || null };
}
function getRec(exId, plan) {
  const last = sessionsFor(exId)[0];
  const ai = data.recs[exId];
  if (ai && (!last || ai.at >= (last.w.end || last.w.start))) { const x = { ...ai, w: snapW(exId, ai.w, plan), src: 'ai' }; return typeof deloadRec === 'function' ? deloadRec(x, plan, exId) : x; }
  const r = ruleRec(exId, plan);
  return r ? (typeof deloadRec === 'function' ? deloadRec({ ...r, src: 'rule' }, plan, exId) : { ...r, src: 'rule' }) : null;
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
  const main = $('#main'), tabChanged = lastTab !== ui.tab;
  main.innerHTML = views[ui.tab]();
  if (tabChanged) { main.classList.remove('enter'); void main.offsetWidth; main.classList.add('enter'); clearTimeout(render.t); render.t = setTimeout(() => main.classList.remove('enter'), 700); }
  Object.entries(keep).forEach(([id, v]) => { const el = document.getElementById(id); if (el && !el.value) el.value = v; });
  if (focusId && lastTab === ui.tab) document.getElementById(focusId)?.focus({ preventScroll: true });
  lastTab = ui.tab;
  const car = document.getElementById('carousel');
  updateProgress(); syncHeadCompact();
  const ws = document.getElementById('wstrip');
  if (ws) ws.scrollLeft = (ui.wkIdx == null ? ws.children.length - 1 : ui.wkIdx) * ws.clientWidth;
  if (car && ui.heroIdx) { const c = car.children[ui.heroIdx]; if (c) car.scrollLeft = c.offsetLeft - car.firstElementChild.offsetLeft; else ui.heroIdx = 0; }
  document.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.tab === ui.tab);
    t.classList.toggle('live', t.dataset.tab === 'today' && !!data.active);
  });
  renderModal();
  ext('renderFocus');
  tick();
}

function planLabel(p) { return p ? `${p.sets}×${p.repMin === p.repMax ? p.repMin : p.repMin + '–' + p.repMax}` : ''; }

/* ----- Лента недель: свайп влево — прошлые недели, справа до упора — текущая ----- */
const monOf = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getTime(); };
const plusDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
const dm = t => { const d = new Date(t); return `${d.getDate()}.${d.getMonth() + 1}`; };
function stripWeeks() {
  const cur = monOf(Date.now()), first = data.workouts.length ? monOf(Math.min(...data.workouts.map(w => w.start))) : cur;
  const n = Math.min(52, Math.max(8, Math.round((cur - first) / (7 * DAY)) + 1));
  return Array.from({ length: n }, (_, k) => plusDays(cur, -7 * (n - 1 - k)));
}
function wkRange(ws) {
  const we = plusDays(ws, 6), o = { day: 'numeric', month: 'short' };
  let range; try { range = new Intl.DateTimeFormat(LOC(), o).formatRange(new Date(ws), new Date(we)); } catch { range = `${fmtDate(ws, o)} – ${fmtDate(we, o)}`; }
  const cnt = data.workouts.filter(w => w.start >= ws && w.start < plusDays(ws, 7)).length;
  const title = ws === monOf(Date.now()) ? tr('Эта неделя', 'This week') : ws === plusDays(monOf(Date.now()), -7) ? tr('Прошлая неделя', 'Last week') : range.replace(/\.(?=\s|$)/g, '');
  return `<b>${title}</b><span>${cnt ? `${cnt} ${tr(cnt === 1 ? 'тренировка' : cnt < 5 ? 'тренировки' : 'тренировок', cnt === 1 ? 'workout' : 'workouts')}` : tr('без тренировок', 'no workouts')}</span>`;
}
function weekStrip() {
  const t0 = startOfDay(Date.now()), byDay = {};
  for (const w of data.workouts) (byDay[startOfDay(w.start)] ||= []).push(w);
  const weeks = stripWeeks(), idx = ui.wkIdx == null || ui.wkIdx >= weeks.length ? weeks.length - 1 : ui.wkIdx;
  const cell = t => {
    const ws = byDay[t] || [], fut = t > t0, cls = [ws.length ? 'on' : '', t === t0 ? 'today' : '', fut ? 'fut' : ''].join(' ');
    return `<button class="wd ${cls}" ${ws.length ? `data-action="open-w" data-id="${ws[0].id}"` : 'tabindex="-1"'} aria-label="${fmtDate(t)}${ws.length ? ' · ' + tr('тренировка', 'workout') : ''}">
      <span>${cap(fmtDate(t, { weekday: 'short' })).replace('.', '')}</span><b>${dm(t)}</b>${ws.length > 1 ? `<em>${'<i></i>'.repeat(Math.min(3, ws.length))}</em>` : ''}</button>`;
  };
  return `<div class="sec wk-head"><span>${tr('Неделя', 'Week')}</span>
      <div class="wk-nav"><button class="icon-btn sm" data-action="wk-step" data-v="-1" aria-label="${tr('Предыдущая неделя', 'Previous week')}" ${idx === 0 ? 'disabled' : ''}>‹</button>
      <button class="wk-now" data-action="wk-now" ${idx === weeks.length - 1 ? 'hidden' : ''}>${tr('Сегодня', 'Today')}</button>
      <button class="icon-btn sm" data-action="wk-step" data-v="1" aria-label="${tr('Следующая неделя', 'Next week')}" ${idx === weeks.length - 1 ? 'disabled' : ''}>›</button></div></div>
    <div class="wk-range" id="wk-range">${wkRange(weeks[idx])}</div>
    <div class="wstrip" id="wstrip">${weeks.map(ws => `<div class="wpage" data-ws="${ws}">${Array.from({ length: 7 }, (_, k) => cell(plusDays(ws, k))).join('')}</div>`).join('')}</div>`;
}
function wkSync(strip, smooth) { // заголовок и стрелки — по видимой неделе
  const n = strip.children.length, idx = Math.max(0, Math.min(n - 1, Math.round(strip.scrollLeft / (strip.clientWidth || 1))));
  if (ui.wkIdx === idx && !smooth) return;
  ui.wkIdx = idx === n - 1 ? null : idx;
  const r = document.getElementById('wk-range'); if (r) r.innerHTML = wkRange(+strip.children[idx].dataset.ws);
  document.querySelectorAll('[data-action=wk-step]').forEach(b => b.disabled = b.dataset.v === '-1' ? idx === 0 : idx === n - 1);
  const now = document.querySelector('[data-action=wk-now]'); if (now) now.hidden = idx === n - 1;
}
function wkGo(i) {
  const s = document.getElementById('wstrip'); if (!s) return;
  i = Math.max(0, Math.min(s.children.length - 1, i));
  s.scrollTo({ left: i * s.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

/* ----- Today ----- */
function viewToday() {
  if (data.active) return viewActive();
  const nd = nextDay();
  const h = new Date().getHours();
  const hello = h < 6 ? tr('Доброй ночи', 'Good night') : h < 12 ? tr('Доброе утро', 'Good morning') : h < 18 ? tr('Добрый день', 'Good afternoon') : tr('Добрый вечер', 'Good evening');
  const wk = data.workouts.filter(w => w.start > Date.now() - 7 * DAY);
  const t0 = startOfDay(Date.now());
  const week = Array.from({ length: 7 }, (_, k) => t0 - (6 - k) * DAY);
  const trained = new Set(data.workouts.map(w => startOfDay(w.start)));
  const lastAi = data.workouts.find(w => w.ai?.status === 'done');

  let hero;
  if (nd) {
    // Карусель дней: начиная со следующего по очереди, свайп влево/вправо
    const ds = days(), k0 = ds.indexOf(nd);
    const order = ds.map((_, k) => ds[(k0 + k) % ds.length]);
    const card = (d, k) => `<section class="hero" data-idx="${k}">
      <div class="day-letter">${k === 0 ? (ds.length > 1 ? `${tr('Следующая', 'Up next')} · ${esc(prog().name)}` : tr('Ваша программа', 'Your program')) : `${tr('День', 'Day')} ${ds.indexOf(d) + 1} / ${ds.length} · ${esc(prog().name)}`}</div>
      <h2>${esc(dayTitle(d))}</h2>
      <div class="muted small">${d.items.length} ${pl(d.items.length, ['упражнение', 'упражнения', 'упражнений'], ['exercise', 'exercises'])}</div>
      ${d.items.length ? `<ul>${d.items.slice(0, 6).map(it => {
        const r = getRec(it.exId, it);
        return `<li><span>${esc(exName(it.exId))}</span><span>${r ? fmtNum(r.w) + ' ' + tr('кг', 'kg') + ' · ' : ''}${planLabel(it)}</span></li>`;
      }).join('')}${d.items.length > 6 ? `<li class="muted">${tr(`ещё ${d.items.length - 6}…`, `${d.items.length - 6} more…`)}</li>` : ''}</ul>`
        : `<p class="muted" style="margin:14px 0 18px">${tr('В этом дне пока нет упражнений.', 'No exercises in this day yet.')} <button class="link" data-action="edit-day" data-id="${d.id}">${tr('Добавить', 'Add')}</button></p>`}
      ${d.items.length ? `<button class="brief-link" data-action="brief" data-id="${d.id}">📋 ${tr('Брифинг: что делать сегодня', 'Briefing: what to do today')} ${ICON.chev}</button>` : ''}
      <button class="btn primary xl block" data-action="start" data-id="${d.id}">${ICON.play} ${tr('Начать', 'Start')}</button>
    </section>`;
    hero = `<div class="carousel ${order.length > 1 ? 'multi' : ''}" id="carousel">${order.map(card).join('')}</div>
      ${order.length > 1 ? `<div class="dots" id="dots" aria-hidden="true">${order.map((_, k) => `<i class="${k === (ui.heroIdx || 0) ? 'on' : ''}"></i>`).join('')}</div>` : ''}
      <div class="spacer"></div><button class="btn block ghost" data-action="start">${tr('Свободная тренировка', 'Free workout')}</button>`;
  } else {
    hero = `<section class="hero">
      <div class="day-letter">${tr('Начало', 'Get started')}</div>
      <h2>${tr('Создайте свою программу', 'Create your program')}</h2>
      <p class="muted" style="margin:0 0 18px">${tr('Добавьте упражнения, подходы и диапазон повторов. Приложение будет подставлять веса и следить за прогрессом.', 'Add exercises, sets and rep ranges. The app will suggest weights and track your progress.')}</p>
      <button class="btn primary xl block" data-action="new-prog">${tr('Создать программу', 'Create program')}</button>
      <div class="spacer"></div>
      <button class="btn block ghost" data-action="start">${tr('Свободная тренировка', 'Free workout')}</button>
    </section>`;
  }

  return `<header class="page-head"><div><div class="eyebrow">${cap(fmtDate(Date.now()))}</div><h1>${hello}${data.settings.name?.trim() ? `,<br><span class="hello-name">${esc(data.settings.name.trim())}</span>` : ''}</h1></div></header>
    ${ext('todayExtras')}
    ${hero}
    ${weekStrip()}
    <div class="spacer"></div>
    <div class="stats">
      <div class="stat"><b>${wk.length}</b><span>${tr('за 7 дней', 'last 7 days')}</span></div>
      <div class="stat"><b>${fmtVol(wk.reduce((a, w) => a + wVolume(w), 0))}</b><span>${tr('тоннаж недели', 'weekly volume')}</span></div>
      <div class="stat"><b>${data.workouts.length}</b><span>${tr('всего', 'total')}</span></div>
    </div>
    ${lastAi ? `<div class="sec">${tr('Последняя оценка ИИ', 'Latest AI rating')}</div>${aiSummaryCard(lastAi)}` : ''}`;
}

function aiSummaryCard(w) {
  const a = w.ai.result;
  return `<button class="ai-card tap card" data-action="open-w" data-id="${w.id}" style="width:100%;text-align:left">
    <div class="ai-head">${ring(a.score)}<div><div class="ai-badge">${ICON.spark} ${esc(w.name)}</div><h3>${esc(a.headline)}</h3></div></div>
    ${a.tip ? `<div class="ai-tip"><b>${tr('Совет:', 'Tip:')}</b> ${esc(a.tip)}</div>` : ''}</button>`;
}
const ring = s => `<div class="ring" style="--p:${(Number(s) || 0) * 10}"><b>${esc(s ?? '–')}</b></div>`;

/* ----- Active workout ----- */
function suggest(i, j) {
  const it = data.active.items[i];
  const rec = getRec(it.exId, it.plan);
  const last = sessionsFor(it.exId)[0];
  const lastSet = last?.it.sets[j] || last?.it.sets[last.it.sets.length - 1];
  let w = toInput(loadOf(it.exId), rec ? rec.w : lastSet ? lastSet.w : NaN);
  for (let k = j - 1; k >= 0; k--) { const s = it.sets[k]; if (s.done && Number.isFinite(num(s.w))) { w = num(s.w); break; } }
  const r = rec ? rec.r : lastSet ? lastSet.r : it.plan ? it.plan.repMin : NaN;
  return { w, r };
}

// Прогресс тренировки и ориентировочное время до конца:
// каждый оставшийся подход ≈ 1,5 мин работы + отдых после него (кроме последнего) + остаток текущего отдыха
const SET_WORK_MS = 90 * 1000;
function workoutProgress(a = data.active) {
  let total = 0, done = 0, left = [];
  a.items.forEach(it => it.sets.forEach(st => { total++; if (st.done) done++; else left.push((it.plan?.rest || data.settings.rest) * 1000); }));
  let ms = left.reduce((x, r) => x + SET_WORK_MS + r, 0) - (left.length ? left[left.length - 1] : 0);
  if (a.restEnd && left.length) ms += Math.max(0, a.restEnd - Date.now());
  return { total, done, pct: total ? Math.round(done / total * 100) : 0, ms };
}
function etaText(ms) {
  const min = Math.max(1, Math.round(ms / 60000));
  const fin = new Date(Date.now() + ms).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' });
  return tr(`≈ ${min} мин · финиш ~${fin}`, `≈ ${min} min · done ~${fin}`);
}
function updateProgress() {
  const a = data.active; if (!a || !$('#wprog')) return;
  const g = workoutProgress(a);
  $('#wprog-pct').textContent = g.pct + '%';
  $('#wprog-sets').textContent = tr(`${g.done} из ${g.total} подходов`, `${g.done} of ${g.total} sets`);
  $('#wprog-eta').textContent = g.done >= g.total && g.total ? tr('Все подходы выполнены 💪', 'All sets done 💪') : g.total ? etaText(g.ms) : '';
  document.querySelectorAll('.wprog-fill').forEach(i => { i.style.width = g.pct + '%'; });
}
// Вверху — карточка с % и временем; при прокрутке вниз — тонкая полоса в закреплённой шапке
function syncHeadCompact() {
  const head = document.querySelector('.w-head'), card = $('#wprog'); if (!head || !card) return;
  head.classList.toggle('compact', card.getBoundingClientRect().bottom < head.getBoundingClientRect().bottom + 4);
}

function viewActive() {
  const a = data.active;
  const g = workoutProgress(a);
  return `<header class="w-head">
      <div class="w-head-row">
        <div class="grow"><input class="title-input" id="wname" value="${esc(a.name)}" aria-label="${tr('Название тренировки', 'Workout name')}" autocomplete="off"><div class="clock" id="clock">0:00</div></div>
        <button class="btn primary sm" data-action="finish">${tr('Завершить', 'Finish')}</button>
      </div>
      <div class="head-bar"><i class="wprog-fill" style="width:${g.pct}%"></i></div>
    </header>
    <section class="wprog" id="wprog">
      <div class="wprog-top"><b id="wprog-pct">${g.pct}%</b><div class="wprog-meta"><span id="wprog-sets"></span><span id="wprog-eta"></span></div></div>
      <div class="progress-bar"><i class="wprog-fill" style="width:${g.pct}%"></i></div>
      ${a.items.length ? `<button class="brief-link" data-action="brief" data-src="active">📋 ${tr('Брифинг по упражнениям', 'Exercise briefing')}${ext('deloadOn') ? ` · <span class="chip-dl">${tr('разгрузка', 'deload')}</span>` : ''} ${ICON.chev}</button>` : ''}
    </section>
    ${a.items.length ? (typeof focusOn === 'function' && focusOn() ? focusList() : a.items.map(exCard).join('')) : `<div class="empty"><div class="big">🏋️</div><h3>${tr('Пустая тренировка', 'Empty workout')}</h3>${tr('Добавьте первое упражнение', 'Add your first exercise')}</div>`}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="pick" data-ctx="active">${ICON.plus} ${tr('Добавить упражнение', 'Add exercise')}</button>
    <div class="spacer"></div>
    <button class="btn block danger" data-action="cancel">${tr('Отменить тренировку', 'Cancel workout')}</button>`;
}

function exCard(it, i) {
  const last = sessionsFor(it.exId)[0];
  const rec = getRec(it.exId, it.plan);
  const prevSets = last ? last.it.sets : [];
  const prevBest = Math.max(0, ...sessionsFor(it.exId).map(x => bestE1(x.it.sets)));
  const pt = ext('plateauOf', it.exId);
  const L = loadOf(it.exId), tot = v => toTotal(L, num(v) || 0);
  return `<section class="card ex">
    <div class="ex-head">
      <div class="grow">
        <button class="ex-name" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
        <div class="chips ex-meta">
          ${it.plan ? `<span class="chip">${planLabel(it.plan)}</span>` : ''}
          ${it.plan?.rest ? `<span class="chip">⏱ ${fmtClock(it.plan.rest * 1000)}</span>` : ''}
          ${rec ? `<span class="chip ${rec.deload ? 'dl' : rec.src === 'ai' ? 'ai' : 'accent'}">${rec.src === 'ai' && !rec.deload ? ICON.spark : ''}${tr('Цель', 'Target')} ${wLabel(it.exId, rec.w)} × ${rec.r ?? '—'}</span>` : `<span class="chip">${tr('Первый раз', 'First time')}</span>`}
          ${pt ? `<span class="chip warn">${pt.regress ? tr('спад', 'decline') : tr('плато', 'plateau')}</span>` : ''}
          <button class="chip load${L ? ' on' : ''}" data-action="load-open" data-id="${it.exId}">${L?.kind === 'db' ? '🏋' : L ? '🏋️' : '⚖︎'} ${esc(loadLabel(L))}</button>
        </div>
      </div>
      <button class="icon-btn" data-action="remove-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.x}</button>
    </div>
    ${rec?.note ? `<div class="ex-note">${esc(rec.note)}</div>` : rec?.why && (rec.src === 'rule' || rec.deload) ? `<div class="ex-note">${esc(cap(rec.why))}</div>` : ''}
    <div class="set-row head"><span>#</span><span>${tr('Прошлый', 'Previous')}</span><span>${loadCol(L)}</span><span>${tr('Повт.', 'Reps')}</span><span></span></div>
    ${it.sets.map((s, j) => {
      const sg = suggest(i, j); const p = prevSets[j];
      const isPr = s.done && prevBest > 0 && e1rm(tot(s.w), num(s.r) || 0) > prevBest + 1e-9;
      return `<div class="set-row ${s.done ? 'done' : ''}${isPr ? ' pr' : ''}${ui.pop === i + '-' + j ? ' pop' : ''}">
        <span class="n">${j + 1}</span>
        <span class="prev">${p ? (L && p.w > 0 ? `${fmtNum(toInput(L, p.w))}×${p.r}` : fmtSet(p)) : '—'}</span>
        <span class="cellw${L ? ' has' : ''}"><input class="cell" data-i="${i}" data-j="${j}" data-k="w" inputmode="decimal" autocomplete="off" placeholder="${Number.isFinite(sg.w) ? fmtNum(sg.w) : tr('кг', 'kg')}" value="${esc(s.w)}" aria-label="${tr('Вес, подход', 'Weight, set')} ${j + 1}">${L ? `<small class="tot">${s.w !== '' ? '= ' + fmtNum(tot(s.w)) : Number.isFinite(sg.w) ? '= ' + fmtNum(toTotal(L, sg.w)) : ''}</small>` : ''}</span>
        <input class="cell" data-i="${i}" data-j="${j}" data-k="r" inputmode="numeric" autocomplete="off" placeholder="${Number.isFinite(sg.r) ? sg.r : '—'}" value="${esc(s.r)}" aria-label="${tr('Повторы, подход', 'Reps, set')} ${j + 1}">
        <button class="check" data-action="toggle-set" data-i="${i}" data-j="${j}" aria-label="${tr('Подход выполнен', 'Set done')}">${ICON.check}</button>
      </div>`;
    }).join('')}
    <div class="ex-foot">
      <button class="btn sm" data-action="add-set" data-i="${i}">${ICON.plus} ${tr('Подход', 'Set')}</button>
      ${it.sets.length > 1 ? `<button class="btn sm ghost" data-action="del-set" data-i="${i}">${ICON.minus} ${tr('Подход', 'Set')}</button>` : ''}
    </div>
  </section>`;
}

/* ----- Program ----- */
function viewProgram() {
  const p = prog();
  if (!p) return `<header class="page-head"><div><div class="eyebrow">${tr('Ваш план', 'Your plan')}</div><h1>${tr('Программы', 'Programs')}</h1></div></header>
    <div class="empty"><div class="big">📋</div><h3>${tr('Программ пока нет', 'No programs yet')}</h3><p>${tr('Создайте программу и добавьте в неё упражнения: подходы, диапазон повторов и шаг веса задаёте сами. Программ может быть сколько угодно.', 'Create a program and add exercises: you set the sets, rep range and weight step yourself. You can have as many programs as you like.')}</p>
      <button class="btn primary" data-action="new-prog">${ICON.plus} ${tr('Новая программа', 'New program')}</button><div class="spacer"></div>
      <button class="btn ghost" data-action="template">${tr('Взять шаблон «Верх / Низ»', 'Use the Upper / Lower template')}</button></div>
    <button class="btn block ghost" data-action="library">📚 ${tr('Библиотека упражнений', 'Exercise library')}</button>`;
  const one = p.days.length === 1;
  return `<header class="page-head"><div><div class="eyebrow">${tr('Активная программа', 'Active program')}</div><h1>${esc(p.name)}</h1></div>
      <button class="icon-btn" data-action="edit-prog" aria-label="${tr('Настроить программу', 'Edit program')}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button></header>
    <div class="seg" style="margin-bottom:18px">${data.programs.map(x => `<button class="${x.id === p.id ? 'on' : ''}" data-action="switch-prog" data-id="${x.id}">${esc(x.name)}</button>`).join('')}<button data-action="new-prog">＋ ${tr('Новая', 'New')}</button></div>
    ${p.days.map((d, k) => `<button class="card tap" data-action="edit-day" data-id="${d.id}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
          <div>${one ? '' : `<div class="eyebrow" style="margin:0">${tr('День', 'Day')} ${k + 1}</div>`}<h3 style="margin:2px 0 8px;font-size:20px">${esc(one ? tr('Упражнения', 'Exercises') : d.name)}</h3></div>${ICON.chev}
        </div>
        <div class="muted small" style="line-height:1.6">${d.items.length ? d.items.map(it => `${esc(exName(it.exId))} <span style="color:var(--faint)">${planLabel(it)}</span>`).join('<br>') : tr('Нажмите, чтобы добавить упражнения', 'Tap to add exercises')}</div>
      </button>`).join('')}
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="library">📚 ${tr('Библиотека упражнений', 'Exercise library')}</button>
    <div class="spacer"></div>
    <button class="btn block ghost" data-action="add-day">${ICON.plus} ${one ? tr('Разбить на дни (добавить день)', 'Split into days (add a day)') : tr('Добавить день', 'Add day')}</button>
    <p class="muted small" style="margin:16px 4px">${one ? tr('Если программа делится на дни (например, «Верх» и «Низ»), добавьте день — дни будут идти по кругу.', 'If your program is split into days (e.g. Upper and Lower), add a day — days rotate in a cycle.') : tr('Дни идут по кругу: после последнего снова первый.', 'Days rotate in a cycle: after the last one comes the first again.')} ${tr('Новые упражнения можно создать прямо при добавлении — просто введите название в поиске.', 'You can create new exercises right when adding them — just type the name in search.')}</p>`;
}

/* ----- History ----- */
function workoutCard(w) {
  const sc = w.ai?.status === 'done' ? `<span class="score">${esc(w.ai.result.score)}</span>` : '';
  return `<button class="card tap w-card" data-action="open-w" data-id="${w.id}">
    <div class="top"><span class="date">${cap(fmtDate(w.start))} · ${fmtMin((w.end || w.start) - w.start)}</span>${sc}</div>
    <h3>${esc(w.name)}</h3>
    <div class="chips" style="margin-bottom:10px"><span class="chip">${fmtVol(wVolume(w))}</span><span class="chip">${wSets(w)} ${pl(wSets(w), ['подход', 'подхода', 'подходов'], ['set', 'sets'])}</span>${w.feel ? `<span class="chip">${FEEL[w.feel - 1]}</span>` : ''}</div>
    <div class="exs">${w.items.slice(0, 5).map(it => `${it.sets.length} × ${esc(exName(it.exId))}`).join('<br>')}${w.items.length > 5 ? '<br>…' : ''}</div>
  </button>`;
}
function viewHistory() {
  if (!data.workouts.length) return `<header class="page-head"><h1>${tr('История', 'History')}</h1></header><div class="empty"><div class="big">🗓️</div><h3>${tr('Пока пусто', 'Nothing here yet')}</h3>${tr('Завершённые тренировки появятся здесь.', 'Finished workouts will appear here.')}</div>`;
  let html = `<header class="page-head"><div><div class="eyebrow">${data.workouts.length} ${pl(data.workouts.length, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])}</div><h1>${tr('История', 'History')}</h1></div></header>`;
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
  return `<header class="page-head"><div><div class="eyebrow">${tr('Динамика', 'Trends')}</div><h1>${tr('Прогресс', 'Progress')}</h1></div></header>
    ${ext('progressExtras')}
    <div class="sec">${tr('Обзор за 30 дней', '30-day review')}</div>
    ${rv?.status === 'done' ? reviewCard(rv) : rv?.status === 'loading' ? aiLoading(tr('Анализирую последние 30 дней…', 'Analyzing the last 30 days…')) : ''}
    ${rv?.status === 'error' ? `<div class="note" style="margin-bottom:10px">${tr('Ошибка ИИ:', 'AI error:')} ${esc(rv.error)}</div>` : ''}
    <button class="btn ai block" data-action="review" ${data.workouts.length < 2 || rv?.status === 'loading' ? 'disabled' : ''}>${ICON.spark} ${rv?.status === 'done' ? tr('Обновить обзор за 30 дней', 'Refresh 30-day review') : tr('ИИ-обзор за 30 дней', '30-day AI review')}</button>
    ${data.workouts.length < 2 ? `<p class="muted small" style="text-align:center">${tr('Обзор станет доступен после 2 тренировок', 'The review becomes available after 2 workouts')}</p>` : ''}
    <div class="sec">${tr('Упражнения', 'Exercises')}</div>
    ${used.length ? `<div class="list">${used.map(({ e, s }) => {
      const pts = s.slice(0, 12).reverse().map(x => bestE1(x.it.sets));
      const first = pts[0], lastV = pts[pts.length - 1];
      const d = pts.length > 1 && first ? Math.round((lastV / first - 1) * 100) : null;
      const pt = ext('plateauOf', e.id);
      return `<button class="row" data-action="open-ex" data-id="${e.id}">
        <div class="grow"><div class="title">${esc(nameOf(e))}${pt ? ` <span class="chip warn mini">${pt.regress ? tr('спад', 'decline') : tr('плато', 'plateau')}</span>` : ''}</div><div class="sub">${s.length} ${pl(s.length, ['сессия', 'сессии', 'сессий'], ['session', 'sessions'])} · ${tr('1ПМ', '1RM')} ≈ ${fmtNum(Math.round(lastV))} ${tr('кг', 'kg')}</div></div>
        ${spark(pts)}
        <div class="right" style="min-width:48px"><b style="color:${d > 0 ? 'var(--ok)' : d < 0 ? 'var(--warn)' : 'var(--muted)'}">${d == null ? '—' : (d > 0 ? '+' : '') + d + '%'}</b></div>
      </button>`;
    }).join('')}</div>` : `<div class="empty">${tr('Здесь появятся упражнения, которые вы выполняли.', 'Exercises you have done will appear here.')}</div>`}
`;
}

function spark(pts) {
  if (pts.length < 2) return '<svg class="spark"></svg>';
  const min = Math.min(...pts), max = Math.max(...pts), rg = max - min || 1;
  const d = pts.map((v, k) => `${k ? 'L' : 'M'}${(k / (pts.length - 1) * 70 + 1).toFixed(1)},${(26 - (v - min) / rg * 24).toFixed(1)}`).join('');
  return `<svg class="spark" viewBox="0 0 72 28"><path d="${d}"/></svg>`;
}

function lineChart(pts) {
  if (pts.length < 2) return `<div class="note">${tr('График появится после 2 тренировок с этим упражнением.', 'The chart will appear after 2 workouts with this exercise.')}</div>`;
  const W = 340, H = 160, L = 34, R = 10, T = 12, B = 24;
  const ys = pts.map(p => p.y); let min = Math.min(...ys), max = Math.max(...ys);
  const pad = (max - min) * 0.15 || 5; min -= pad; max += pad;
  const x = k => L + k / (pts.length - 1) * (W - L - R);
  const y = v => T + (1 - (v - min) / (max - min)) * (H - T - B);
  const line = pts.map((p, k) => `${k ? 'L' : 'M'}${x(k).toFixed(1)},${y(p.y).toFixed(1)}`).join('');
  const area = `${line}L${x(pts.length - 1).toFixed(1)},${H - B}L${L},${H - B}Z`;
  const ticks = [min + (max - min) * 0.15, (min + max) / 2, max - (max - min) * 0.15];
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${tr('Расчётный 1ПМ по тренировкам', 'Estimated 1RM per workout')}">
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
  return `<header class="page-head"><h1>${tr('Настройки', 'Settings')}</h1></header>

  <div class="sec">${tr('Оформление', 'Appearance')}</div>
  <div class="card">
    <div class="field"><span>${tr('Тема', 'Theme')}</span>
      <div class="seg">${[['auto', tr('Как в системе', 'System')], ['dark', tr('Тёмная', 'Dark')], ['light', tr('Светлая', 'Light')]].map(([v, l]) => `<button class="${(s.theme || 'auto') === v ? 'on' : ''}" data-action="set-theme" data-v="${v}">${l}</button>`).join('')}</div>
    </div>
    <div class="field" style="margin:0"><span>${tr('Язык', 'Language')}</span>
      <div class="seg">${[['ru', 'Русский'], ['en', 'English']].map(([v, l]) => `<button class="${lang() === v ? 'on' : ''}" data-action="set-lang" data-v="${v}">${l}</button>`).join('')}</div>
    </div>
  </div>

  ${ext('helpSection')}
  ${typeof cloudSection === 'function' ? cloudSection() : ''}
  ${typeof notifSection === 'function' ? notifSection() : ''}
  ${typeof aiSection === 'function' ? aiSection() : ''}

  <div class="sec">${tr('ИИ-анализ (OpenAI)', 'AI analysis (OpenAI)')}</div>
  <div class="card">
    <label class="field"><span>${tr('API-ключ', 'API key')}</span><input class="input" type="password" id="s-key" value="${esc(s.apiKey)}" placeholder="sk-..." autocomplete="off" spellcheck="false"></label>
    <div class="btn-row" style="margin-top:0"><button class="btn sm" data-action="check-key">${tr('Проверить ключ', 'Check key')}</button></div>
    ${models.length ? `<label class="field" style="margin-top:14px"><span>${tr('Модель', 'Model')}</span><select class="select" id="s-model">${models.map(m => `<option ${m === s.model ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></label>` : ''}
    <p class="muted small" style="margin:12px 4px 0">${typeof cloud !== 'undefined' && cloud.session
      ? (cloud.keyTable === false ? `<span style="color:var(--warn)">${tr('Ключ пока не сохраняется в аккаунт: в Supabase не создана таблица (supabase-secrets.sql).', 'The key is not saved to your account yet: the Supabase table is missing (supabase-secrets.sql).')}</span>` : tr('Ключ сохранён в вашем аккаунте и появится на всех ваших устройствах. ИИ-ассистентам (MCP) он недоступен. Отправляется напрямую в OpenAI.', 'The key is saved to your account and will appear on all your devices. AI assistants (MCP) cannot read it. It is sent directly to OpenAI.'))
      : tr('Ключ хранится на этом устройстве. Войдите в аккаунт (Облако), чтобы он появился и на других устройствах.', 'The key is stored on this device. Sign in (Cloud) to have it on your other devices too.')} ${s.apiKey ? `${tr('Сейчас:', 'Current:')} <b style="color:var(--text)">${esc(s.model || DEFAULT_MODEL)}</b>` : ''}</p>
  </div>

  <div class="sec">${tr('Профиль', 'Profile')}</div>
  <div class="card">
    <label class="field"><span>${tr('Имя', 'Name')}</span><input class="input" data-set="name" value="${esc(s.name || '')}" placeholder="${tr('Как к вам обращаться', 'What should we call you')}" autocomplete="given-name" maxlength="40"></label>
    <label class="field"><span>${tr('Цель', 'Goal')}</span><select class="select" data-set="goal">${[['Сила', 'Strength'], ['Масса', 'Muscle size'], ['Сила и масса', 'Strength & size'], ['Рельеф / сушка', 'Cutting / definition'], ['Общая форма', 'General fitness']].map(([g, en]) => `<option ${g === s.goal ? 'selected' : ''} value="${g}">${tr(g, en)}</option>`).join('')}</select></label>
    <label class="field"><span>${tr('Стаж тренировок', 'Training experience')}</span><select class="select" data-set="level">${[['', 'Не указан', 'Not set'], ['До 1 года', 'До 1 года', 'Under 1 year'], ['1–3 года', '1–3 года', '1–3 years'], ['3–5 лет', '3–5 лет', '3–5 years'], ['Больше 5 лет', 'Больше 5 лет', 'Over 5 years']].map(([g, ru, en]) => `<option ${g === s.level ? 'selected' : ''} value="${g}">${tr(ru, en)}</option>`).join('')}</select></label>
    <label class="field"><span>${tr('Вес тела, кг', 'Body weight, kg')}</span><input class="input" data-set="bw" inputmode="decimal" value="${esc(s.bw)}" placeholder="${tr('например, 82', 'e.g. 82')}"></label>
    <label class="field" style="margin:0"><span>${tr('Ограничения, травмы, заметки', 'Limitations, injuries, notes')}</span><textarea class="textarea" data-set="notes" placeholder="${tr('например, берегу левое плечо', 'e.g. protecting my left shoulder')}">${esc(s.notes)}</textarea></label>
  </div>

  <div class="sec">${tr('Тренировка', 'Workout')}</div>
  <div class="card">
    <div class="field" style="margin:0"><span class="muted small" style="display:block;margin:0 4px 8px;font-weight:600">${tr('Таймер отдыха', 'Rest timer')}</span>
      <div class="seg">${[60, 90, 120, 150, 180, 240].map(v => `<button class="${s.rest === v ? 'on' : ''}" data-action="set-rest" data-v="${v}">${fmtClock(v * 1000)}</button>`).join('')}</div>
    </div>
    <div class="field" style="margin:14px 0 0"><span class="muted small" style="display:block;margin:0 4px 8px;font-weight:600">${tr('Вид тренировки', 'Workout view')}</span>
      <div class="seg">${[[true, 'Фокус', 'Focus'], [false, 'Список', 'List']].map(([v, ru, en]) => `<button class="${(typeof focusOn === 'function' ? focusOn() : true) === v ? 'on' : ''}" data-action="set-focus" data-v="${v}">${tr(ru, en)}</button>`).join('')}</div>
      <p class="muted small" style="margin:8px 4px 0">${tr('Фокус: одно упражнение на весь экран с картой рабочих мышц; потяните вниз или нажмите ✕ — список всех упражнений.', 'Focus: one exercise full-screen with a map of the muscles worked; pull down or tap ✕ for the list of all exercises.')}</p>
    </div>
    <div class="field" style="margin:14px 0 0"><span class="muted small" style="display:block;margin:0 4px 8px;font-weight:600">${tr('Звук: отсчёт 5 секунд и сигнал', 'Sound: 5-second countdown and alert')}</span>
      <div class="seg">${[[true, 'Вкл', 'On'], [false, 'Выкл', 'Off']].map(([v, ru, en]) => `<button class="${soundOn() === v ? 'on' : ''}" data-action="set-sound" data-v="${v}">${tr(ru, en)}</button>`).join('')}</div>
      <button class="btn block" style="margin-top:10px" data-action="test-sound">🔊 ${tr('Проверить звук', 'Test sound')}</button>${ext('diagNote', 'sound')}
    </div>
    <div class="field" style="margin:14px 0 0"><span class="muted small" style="display:block;margin:0 4px 8px;font-weight:600">${tr('Вибрация (тактильный отклик)', 'Haptic feedback')}</span>
      <div class="seg">${[[true, 'Вкл', 'On'], [false, 'Выкл', 'Off']].map(([v, ru, en]) => `<button class="${(s.haptics !== false) === v ? 'on' : ''}" data-action="set-haptics" data-v="${v}">${tr(ru, en)}</button>`).join('')}</div>
      <button class="btn block" style="margin-top:10px" data-action="test-haptic">📳 ${tr('Проверить вибрацию', 'Test vibration')}</button>${ext('diagNote', 'haptic')}
    </div>
  </div>

  <div class="sec">${tr('Установка', 'Install')}</div>
  <div class="card">
    ${isStandalone() ? `<b>✓ ${tr('Приложение установлено', 'App installed')}</b>` : installEvt ? `<button class="btn primary block" data-action="install">${tr('Установить на экран', 'Install app')}</button>` :
      isIOS ? `<b>${tr('Как установить на iPhone', 'How to install on iPhone')}</b><ol class="steps muted"><li>${tr('Откройте сайт в', 'Open the site in')} <b style="color:var(--text)">Safari</b></li><li>${tr('Нажмите «Поделиться»', 'Tap Share')} <span style="color:var(--text)">⬆︎</span></li><li>${tr('«На экран „Домой“» → «Добавить»', '“Add to Home Screen” → “Add”')}</li></ol>` :
      `<b>${tr('Как установить на Android', 'How to install on Android')}</b><ol class="steps muted"><li>${tr('Откройте сайт в Chrome', 'Open the site in Chrome')}</li><li>${tr('Меню ⋮ → «Установить приложение» / «Добавить на главный экран»', 'Menu ⋮ → “Install app” / “Add to Home screen”')}</li></ol>`}
  </div>

  <div class="sec">${tr('Данные', 'Data')}</div>
  <div class="card">
    <p class="muted small" style="margin:0 0 12px">${typeof cloud !== 'undefined' && cloud.session ? tr('Данные синхронизируются с облаком. Экспорт — на всякий случай.', 'Data is synced with the cloud. Export is just in case.') : tr('Данные лежат на этом телефоне. Войдите в облако выше или время от времени делайте резервную копию.', 'Data is stored on this phone. Sign in to the cloud above or make a backup from time to time.')}</p>
    <div class="btn-row" style="margin-top:0"><button class="btn sm" data-action="export">${tr('Экспорт', 'Export')}</button><button class="btn sm" data-action="import">${tr('Импорт', 'Import')}</button></div>
    <div class="btn-row"><button class="btn sm ai" data-action="ai-export">${ICON.spark} ${tr('Экспорт для ИИ-чата', 'Export for an AI chat')}</button></div>
    <div class="btn-row"><button class="btn sm danger ghost" data-action="reset">${tr('Удалить все данные', 'Delete all data')}</button></div>
    <input type="file" id="import-file" accept="application/json,.json" hidden>
  </div>
  <p class="muted small" style="text-align:center;margin-top:24px">${tr('Подход', 'Podhod')} v${APP_VERSION}</p>`;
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
      <div class="sheet-head"><h2>${esc(c.title)}</h2>${c.headBtn || ''}<button class="icon-btn" data-action="close" aria-label="${tr('Закрыть', 'Close')}">${ICON.x}</button></div>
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
      title: tr('Упражнение', 'Exercise'), full: true,
      body: `<div class="search">${ICON.search}<input class="input" id="pick-q" type="search" placeholder="${tr('Поиск или новое название', 'Search or new name')}" autocomplete="off" value="${esc(m.q || '')}"></div>
        <div id="pick-list">${pickList(m.q || '')}</div>`,
      after() { const q = $('#pick-q'); if (!m.q && matchMedia('(hover:hover)').matches) q.focus(); },
    };
  },

  library(m) {
    const tab = m.tab || 'mine', q = m.q || '';
    return {
      title: tr('Библиотека', 'Library'), full: true,
      body: `<div class="seg lib-tabs">${[['mine', 'Мои упражнения', 'My exercises'], ['all', 'Все упражнения', 'All exercises']].map(([v, ru, en]) => `<button class="${tab === v ? 'on' : ''}" data-action="lib-tab" data-v="${v}">${tr(ru, en)}</button>`).join('')}</div>
        <div class="search">${ICON.search}<input class="input" id="lib-q" type="search" placeholder="${tab === 'all' ? tr('Поиск по базе', 'Search the database') : tr('Поиск', 'Search')}" autocomplete="off" value="${esc(q)}"></div>
        ${tab === 'all' ? `<div class="lib-groups" id="lib-g">${['', ...GROUPS].map(g => `<button class="chip-d${(m.g || '') === g ? ' on' : ''}" data-action="lib-group" data-v="${g}">${g ? groupName(g) : tr('Все', 'All')}</button>`).join('')}</div>` : ''}
        <div id="lib-list">${tab === 'all' ? ext('exdbAll', q, m.g || '') : libList(q)}</div>
        ${tab === 'mine' ? `${data.exercises.length ? `<div class="muted small lib-hint">${tr('Смахните упражнение влево, чтобы удалить его', 'Swipe an exercise left to delete it')}</div>` : ''}<div class="spacer"></div><button class="btn block primary" data-action="new-ex">${ICON.plus} ${tr('Новое упражнение', 'New exercise')}</button>` : ''}`,
      after() { ext('exdbMore'); },
    };
  },

  // Упражнение из общей базы: карта, техника, «Добавить в мои»
  dbex(m) {
    const x = typeof exdbGet === 'function' ? exdbGet(m.db) : null;
    if (!x) return { title: tr('Упражнение', 'Exercise'), body: '' };
    const e = { db: x.i, name: x.r, en: x.e, group: x.g }, mine = data.exercises.find(z => z.db === x.i);
    return {
      title: isEn() ? x.e : x.r, full: true,
      body: `<div class="muted small" style="margin:-6px 0 12px">${esc(typeof exdbSub === 'function' ? exdbSub(x) : '')}</div>
        <div class="f-hero ex-hero">${ext('mmHero', e, 'd:' + x.i)}<div class="f-title">${(p => p ? `<span>${tr('Основные:', 'Primary:')} ${esc(p)}</span>` : '')(ext('exMuscles', e, 0))}</div></div>
        ${(s2 => s2 ? `<div class="ex-mus"><div><span>${tr('Помогают', 'Assisting')}</span>${esc(s2)}</div></div>` : '')(ext('exMuscles', e, 1))}
        <div id="ex-desc">${ext('exDescHtml', e)}</div>
        <div class="spacer"></div>
        ${mine ? `<button class="btn block" data-action="open-ex" data-id="${mine.id}">${ICON.check} ${tr('Уже в моих — открыть', 'In my exercises — open')}</button>`
          : `<button class="btn block primary" data-action="dbex-add" data-db="${x.i}">${ICON.plus} ${tr('Добавить в мои упражнения', 'Add to my exercises')}</button>`}`,
    };
  },

  progForm(m) {
    const p = m.id ? data.programs.find(x => x.id === m.id) : null;
    return {
      title: p ? tr('Программа', 'Program') : tr('Новая программа', 'New program'),
      body: `<label class="field"><span>${tr('Название', 'Name')}</span><input class="input" id="pf-name" value="${esc(p?.name || '')}" placeholder="${tr('например, Сила — зима', 'e.g. Winter strength')}" autocomplete="off"></label>
        <button class="btn primary block" data-action="save-prog" data-id="${p?.id || ''}">${p ? tr('Сохранить', 'Save') : tr('Создать и добавить упражнения', 'Create and add exercises')}</button>
        ${p ? `<div class="spacer"></div><button class="btn block" data-action="dup-prog">${tr('Сделать копию', 'Duplicate')}</button>
        <div class="spacer"></div><button class="btn block danger" data-action="del-prog" data-id="${p.id}">${tr('Удалить программу', 'Delete program')}</button>` : ''}`,
      after() { if (!p) $('#pf-name').focus(); },
    };
  },

  exForm(m) {
    const e = m.id ? exById(m.id) : { name: m.name || '', group: m.group || 'Другое' };
    const shown = m.id ? nameOf(e) : e.name;
    return {
      title: m.id ? tr('Упражнение', 'Exercise') : tr('Новое упражнение', 'New exercise'),
      body: `${m.id ? `<div class="f-hero ex-hero">${ext('mmHero', e, 'e:' + m.id)}<div class="f-title"><h2>${esc(shown)}</h2>${(p => p ? `<span>${esc(p)}</span>` : '')(ext('exMuscles', e, 0))}</div></div>${(s => s ? `<div class="ex-mus"><div><span>${tr('Помогают', 'Assisting')}</span>${esc(s)}</div></div>` : '')(ext('exMuscles', e, 1))}` : ''}
        <label class="field"><span>${tr('Название', 'Name')}</span><input class="input" id="ef-name" value="${esc(shown)}" autocomplete="off"></label>
        <label class="field"><span>${tr('Группа мышц', 'Muscle group')}</span><select class="select" id="ef-group">${GROUPS.map(g => `<option ${g === e.group ? 'selected' : ''} value="${g}">${groupName(g)}</option>`).join('')}</select></label>
        ${m.id ? `<div class="field"><span>${tr('Как вводить вес', 'How you enter weight')}</span><button class="btn block ghost" data-action="load-open" data-id="${m.id}">${esc(loadLabel(loadOf(m.id)))} ${ICON.chev}</button></div>` : ''}
        <button class="btn primary block" data-action="save-ex" data-id="${m.id || ''}">${tr('Сохранить', 'Save')}</button>
        ${m.id ? `<div class="spacer"></div><button class="btn block danger" data-action="delete-ex" data-id="${m.id}">${tr('Удалить упражнение', 'Delete exercise')}</button>` : ''}`,
    };
  },

  day(m) {
    const d = dayById(m.id);
    if (!d) return { title: tr('День', 'Day'), body: '' };
    return {
      title: progOfDay(d.id)?.days.length === 1 ? progOfDay(d.id).name : tr('День программы', 'Program day'), full: true,
      body: `${progOfDay(d.id)?.days.length === 1 ? '' : `<label class="field"><span>${tr('Название дня', 'Day name')}</span><input class="input" id="day-name" data-d="${d.id}" value="${esc(d.name)}" placeholder="${tr('например, Верх A', 'e.g. Upper A')}" autocomplete="off"></label>`}
        <div class="sec" style="margin-top:8px">${tr('Упражнения', 'Exercises')}</div>
        <div class="card" style="padding:4px 14px">${d.items.length ? d.items.map((it, i) => `<div class="plan-row">
            <button class="ex-name" style="font-size:16px" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
            <div class="plan-tools">
              <button class="icon-btn" data-action="day-move" data-i="${i}" data-dir="-1" ${i === 0 ? 'disabled style="opacity:.3"' : ''} aria-label="${tr('Выше', 'Move up')}">${ICON.up}</button>
              <button class="icon-btn" data-action="day-move" data-i="${i}" data-dir="1" ${i === d.items.length - 1 ? 'disabled style="opacity:.3"' : ''} aria-label="${tr('Ниже', 'Move down')}">${ICON.down}</button>
              <button class="icon-btn" data-action="day-del" data-i="${i}" aria-label="${tr('Удалить', 'Delete')}">${ICON.trash}</button>
            </div>
            <div class="plan-fields">
              ${[['sets', tr('Подходы', 'Sets'), 'numeric'], ['repMin', tr('Повт. от', 'Reps min'), 'numeric'], ['repMax', tr('Повт. до', 'Reps max'), 'numeric'], ['step', loadOf(it.exId)?.kind === 'db' && loadOf(it.exId).mult === 2 ? tr('Шаг/гант.', 'Step/db') : tr('Шаг, кг', 'Step, kg'), 'decimal'], ['rest', tr('Отдых, с', 'Rest, s'), 'numeric']].map(([k, l, im]) =>
                `<label>${l}<input class="cell plan-in" data-i="${i}" data-k="${k}" inputmode="${im}" value="${esc(it[k] ?? '')}"${k === 'rest' ? ` placeholder="${data.settings.rest}"` : ''}></label>`).join('')}
            </div></div>`).join('') : `<p class="muted" style="padding:10px 0">${tr('Добавьте упражнения этого дня', 'Add exercises for this day')}</p>`}</div>
        <div class="spacer"></div>
        <button class="btn block" data-action="pick" data-ctx="day">${ICON.plus} ${tr('Добавить упражнение', 'Add exercise')}</button>
        <p class="muted small" style="margin:14px 4px">${tr('«Шаг» — на сколько кг повышать вес, когда все подходы сделаны на верхней границе повторов.', '“Step” is how many kg to add once all sets are done at the top of the rep range.')}</p>
        ${progOfDay(d.id)?.days.length > 1 ? `<button class="btn block danger" data-action="del-day" data-id="${d.id}">${tr('Удалить день', 'Delete day')}</button>` : ''}`,
    };
  },

  exercise(m) {
    const e = exById(m.id);
    if (!e) return { title: tr('Упражнение', 'Exercise'), body: '' };
    const s = sessionsFor(e.id);
    const pts = s.slice(0, 20).reverse().map(x => ({ x: x.w.start, y: Math.round(bestE1(x.it.sets) * 10) / 10 }));
    const maxW = Math.max(0, ...s.flatMap(x => x.it.sets.map(z => z.w)));
    const best = Math.max(0, ...pts.map(p => p.y));
    const rec = getRec(e.id);
    return {
      title: nameOf(e), full: true,
      headBtn: `<button class="icon-btn" data-action="edit-ex" data-id="${e.id}" aria-label="${tr('Редактировать', 'Edit')}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>`,
      body: `<div class="f-hero ex-hero">${ext('mmHero', e, 'x:' + e.id)}<div class="f-title">${(p => p ? `<span>${tr('Основные:', 'Primary:')} ${esc(p)}</span>` : '')(ext('exMuscles', e, 0))}</div></div>
        ${(s2 => s2 ? `<div class="ex-mus"><div><span>${tr('Помогают', 'Assisting')}</span>${esc(s2)}</div></div>` : '')(ext('exMuscles', e, 1))}
        <div id="ex-desc">${ext('exDescHtml', e)}</div>
        ${data.active && !data.active.items.some(it => it.exId === e.id) ? `<button class="btn block primary" data-action="add-to-active" data-id="${e.id}">${ICON.plus} ${tr('В текущую тренировку', 'Add to current workout')}</button>` : ''}
        ${s.length ? `<div class="spacer"></div><div class="kpis"><div><b>${s.length}</b><span>${pl(s.length, ['сессия', 'сессии', 'сессий'], ['session', 'sessions'])}</span></div><div><b>${fmtNum(maxW)}</b><span>${tr('макс. кг', 'max kg')}</span></div><div><b>${fmtNum(Math.round(best))}</b><span>${tr('1ПМ', '1RM')} ≈</span></div><div><b>${rec ? fmtNum(rec.w) : '—'}</b><span>${tr('цель, кг', 'target, kg')}</span></div></div>
        ${rec?.note ? `<div class="ai-tip" style="margin-bottom:12px"><b>${tr('ИИ:', 'AI:')}</b> ${esc(rec.note)}</div>` : ''}
        <div class="card"><div class="eyebrow">${tr('Расчётный 1ПМ, кг', 'Estimated 1RM, kg')}</div>${lineChart(pts)}</div>` : ''}
        <div class="sec">${tr('История', 'History')}</div>
        ${s.length ? `<div class="list">${s.map(({ w, it }) => `<div class="row"><div class="grow"><div class="title">${cap(fmtDate(w.start, { day: 'numeric', month: 'long', year: 'numeric' }))}</div><div class="sub">${it.sets.map(fmtSet).join(' · ')}</div></div><div class="right"><b>${fmtNum(Math.round(bestE1(it.sets)))}</b><span class="muted small">${tr('1ПМ', '1RM')}</span></div></div>`).join('')}</div>` : `<div class="empty">${tr('Ещё не выполнялось', 'Not done yet')}</div>`}`,
    };
  },

  finish() {
    const a = data.active;
    const undone = a.items.reduce((x, it) => x + it.sets.filter(s => !s.done).length, 0);
    return {
      title: tr('Завершить тренировку', 'Finish workout'),
      body: `<div class="field"><span>${tr('Как самочувствие?', 'How do you feel?')}</span><div class="feel">${FEEL.map((f, k) => `<button class="${a.feel === k + 1 ? 'on' : ''}" data-action="feel" data-v="${k + 1}">${f}</button>`).join('')}</div></div>
        <label class="field"><span>${tr('Заметка (по желанию)', 'Note (optional)')}</span><textarea class="textarea" id="fin-note" placeholder="${tr('Сон, питание, что-то болело…', 'Sleep, nutrition, any pain…')}">${esc(a.note || '')}</textarea></label>
        ${undone ? `<div class="note" style="margin-bottom:14px">${tr(`Невыполненные подходы (${undone}) не сохранятся.`, `Unfinished sets (${undone}) will not be saved.`)}</div>` : ''}
        <button class="btn primary block xl" data-action="do-finish">${tr('Сохранить тренировку', 'Save workout')}</button>`,
    };
  },

  workout(m) {
    const w = data.workouts.find(x => x.id === m.id);
    if (!w) return { title: tr('Тренировка', 'Workout'), body: '' };
    const res = w.ai?.result;
    const byName = {}; (res?.exercises || []).forEach(x => { byName[x.name] = x; });
    const verdictTxt = { progress: tr('Прогресс', 'Progress'), stable: tr('Стабильно', 'Stable'), regress: tr('Спад', 'Decline'), new: tr('Новое', 'New') };
    return {
      title: w.name, full: true,
      headBtn: `<button class="icon-btn" data-action="we-open" data-id="${w.id}" aria-label="${tr('Редактировать', 'Edit')}"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>`,
      body: `<div class="muted small" style="margin:-6px 0 12px">${cap(fmtDate(w.start, { weekday: 'long', day: 'numeric', month: 'long' }))} · ${new Date(w.start).toLocaleTimeString(LOC(), { hour: '2-digit', minute: '2-digit' })}${w.feel ? ' · ' + FEEL[w.feel - 1] : ''}${w.deload ? ' · ' + tr('разгрузка', 'deload') : ''}</div>
        <div class="kpis"><div><b>${fmtMin((w.end || w.start) - w.start).replace(' ' + tr('мин', 'min'), '′')}</b><span>${tr('время', 'time')}</span></div><div><b>${fmtVol(wVolume(w))}</b><span>${tr('тоннаж', 'volume')}</span></div><div><b>${wSets(w)}</b><span>${tr('подходов', 'sets')}</span></div><div><b>${w.items.filter(it => exMetrics(it, w).is_e1rm_record).length}</b><span>${tr('рекордов', 'PRs')}</span></div></div>
        ${aiBlock(w)}
        ${w.note ? `<div class="note" style="margin-top:12px">${esc(w.note)}</div>` : ''}
        <div class="sec">${tr('Упражнения', 'Exercises')}</div>
        ${w.items.map(it => {
          const mt = exMetrics(it, w); const ai = byName[exName(it.exId)] || byName[exById(it.exId)?.name];
          return `<div class="card">
            <div style="display:flex;justify-content:space-between;gap:10px;align-items:center">
              <button class="ex-name" style="font-size:17px" data-action="open-ex" data-id="${it.exId}">${esc(exName(it.exId))}</button>
              ${ai?.verdict ? `<span class="verdict ${esc(ai.verdict)}">${verdictTxt[ai.verdict] || esc(ai.verdict)}</span>` : mt.is_e1rm_record ? `<span class="verdict progress">${tr('Рекорд', 'PR')}</span>` : ''}
            </div>
            <div class="chips" style="margin-top:8px">${it.plan ? `<span class="chip">${tr('план', 'plan')} ${planLabel(it.plan)}</span>` : ''}<span class="chip">${tr('1ПМ', '1RM')} ≈ ${fmtNum(Math.round(mt.best_e1rm))}</span>${mt.e1rm_change_pct != null ? `<span class="chip ${mt.e1rm_change_pct > 0 ? 'ok' : mt.e1rm_change_pct < 0 ? 'warn' : ''}">${mt.e1rm_change_pct > 0 ? '+' : ''}${mt.e1rm_change_pct}%</span>` : ''}</div>
            <table class="sets-table">${it.sets.map((s, j) => `<tr><td>${j + 1}</td><td><b>${s.w > 0 ? (it.load ? wLabel(it.exId, s.w, it.load) : fmtNum(s.w) + ' ' + tr('кг', 'kg')) : tr('свой вес', 'bodyweight')}</b> × ${s.r}</td><td>${s.w > 0 ? fmtNum(Math.round(s.w * s.r)) + ' ' + tr('кг', 'kg') : ''}</td></tr>`).join('')}</table>
            ${ai?.comment ? `<p class="small" style="margin:10px 0 0">${esc(ai.comment)}</p>` : ''}
            ${ai?.next ? `<div class="chips" style="margin-top:8px"><span class="chip ai">${ICON.spark}${tr('В следующий раз:', 'Next time:')} ${wLabel(it.exId, snapW(it.exId, num(ai.next.weight)))} × ${esc(ai.next.reps)}${ai.next.sets ? ' · ' + esc(ai.next.sets) + ' ' + tr('подх.', 'sets') : ''}</span></div>` : ''}
          </div>`;
        }).join('')}
        <div class="btn-row"><button class="btn" data-action="we-open" data-id="${w.id}">✏️ ${tr('Изменить', 'Edit')}</button><button class="btn" data-action="repeat" data-id="${w.id}">${tr('Повторить', 'Repeat')}</button><button class="btn danger" data-action="del-w" data-id="${w.id}">${tr('Удалить', 'Delete')}</button></div>`,
    };
  },
};

function aiLoading(text) {
  return `<div class="ai-card" style="margin-bottom:10px"><div class="ai-badge">${ICON.spark} ${tr('ИИ-тренер', 'AI coach')}</div><p class="muted" style="margin:10px 0 0">${esc(text)}</p><div class="shimmer" style="width:90%"></div><div class="shimmer" style="width:70%"></div><div class="shimmer" style="width:80%"></div></div>`;
}

function aiBlock(w) {
  const ai = w.ai || {};
  if (ai.status === 'loading') return aiLoading(tr('Анализирую тренировку…', 'Analyzing workout…'));
  if (ai.status === 'queued') return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ${tr('ИИ-тренер', 'AI coach')}</div><p class="muted" style="margin:10px 0 0">${tr('Нет интернета — анализ выполнится автоматически, когда появится сеть.', 'No internet — the analysis will run automatically once you are back online.')}</p></div>`;
  if (ai.status === 'done') {
    const a = ai.result;
    return `<div class="ai-card">
      ${ai.stale ? `<div class="note" style="margin-bottom:10px">${tr('Тренировка изменена после разбора — оценка может быть неточной.', 'The workout was edited after this review — it may be outdated.')} <button class="link" data-action="analyze" data-id="${w.id}">${tr('Пересчитать', 'Re-analyze')}</button></div>` : ''}
      <div class="ai-head">${ring(a.score)}<div><div class="ai-badge">${ICON.spark} ${tr('Оценка ИИ', 'AI rating')}</div><h3>${esc(a.headline)}</h3></div></div>
      <p>${esc(a.summary)}</p>
      ${a.wins?.length ? `<ul class="ai-list">${a.wins.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${a.watch?.length ? `<ul class="ai-list warn">${a.watch.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      ${a.tip ? `<div class="ai-tip"><b>${tr('Совет:', 'Tip:')}</b> ${esc(a.tip)}</div>` : ''}
      <button class="btn sm ghost" style="margin-top:12px" data-action="analyze" data-id="${w.id}">${tr('Пересчитать', 'Re-analyze')}</button>
    </div>`;
  }
  if (!data.settings.apiKey) return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ${tr('ИИ-тренер', 'AI coach')}</div><p class="muted" style="margin:10px 0 12px">${tr('Добавьте ключ OpenAI в настройках, чтобы получать оценку тренировок и рекомендации весов.', 'Add your OpenAI key in Settings to get workout ratings and weight recommendations.')}</p><button class="btn sm" data-action="goto-settings">${tr('Открыть настройки', 'Open Settings')}</button></div>`;
  return `<div class="ai-card"><div class="ai-badge">${ICON.spark} ${tr('ИИ-тренер', 'AI coach')}</div>
    ${ai.status === 'error' ? `<p class="muted" style="margin:10px 0 0">${tr('Не получилось:', 'Failed:')} ${esc(ai.error)}</p>` : ''}
    <button class="btn ai block" style="margin-top:12px" data-action="analyze" data-id="${w.id}">${ICON.spark} ${tr('Проанализировать', 'Analyze')}</button></div>`;
}

function reviewCard(rv) {
  const a = rv.result;
  return `<div class="ai-card" style="margin-bottom:10px">
    <div class="ai-badge">${ICON.spark} ${tr('Обзор 30 дней', '30-day review')} · ${fmtDate(rv.at, { day: 'numeric', month: 'short' })}</div>
    <h3 style="margin:8px 0 8px">${esc(a.headline)}</h3>
    <p>${esc(a.summary)}</p>
    ${a.progress?.length ? `<div class="eyebrow">${tr('Растёт', 'Improving')}</div><ul class="ai-list">${a.progress.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.plateaus?.length ? `<div class="eyebrow">${tr('Плато и риски', 'Plateaus & risks')}</div><ul class="ai-list warn">${a.plateaus.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${a.balance ? `<p class="small muted">${esc(a.balance)}</p>` : ''}
    ${a.plan?.length ? `<div class="ai-tip"><b>${tr('План:', 'Plan:')}</b><ol class="steps" style="margin-top:4px">${a.plan.map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
  </div>`;
}

const thumb = e => { const src = ext('exImg', e, true); return src ? `<img class="thumb" src="${src}" loading="lazy" alt="">` : ''; };
function pickList(q) {
  const ql = q.trim().toLowerCase();
  const m = ui.modals[ui.modals.length - 1];
  const wed = ui.modals.find(x => x.type === 'wedit');
  const already = new Set(m?.ctx === 'active' ? data.active?.items.map(i => i.exId) : m?.ctx === 'wedit' ? (wed?.d.items || []).map(i => i.exId) : (dayById(m?.dayId)?.items || []).map(i => i.exId));
  const list = data.exercises.filter(e => !ql || matches(e.name, ql) || matches(nameOf(e), ql) || norm(groupName(e.group)).startsWith(norm(ql)) || norm(e.group).startsWith(norm(ql)));
  const exact = data.exercises.some(e => norm(e.name) === norm(ql) || norm(nameOf(e)) === norm(ql));
  let html = '';
  const byG = GROUPS.map(g => [g, list.filter(e => e.group === g)]).filter(([, l]) => l.length);
  if (!byG.length && !ql) return `<div class="empty">${tr('Нет упражнений', 'No exercises')}</div>`;
  if (byG.length) html += `${ql ? `<div class="group-label">${tr('Мои упражнения', 'My exercises')}</div>` : ''}<div class="list">${byG.map(([g, l]) => `<div class="group-label">${groupName(g)}</div>${l.map(e => `<button class="row" data-action="pick-add" data-id="${e.id}">${thumb(e)}<div class="grow"><div class="title">${esc(nameOf(e))}</div></div>${already.has(e.id) ? `<span class="chip accent">${tr('добавлено', 'added')}</span>` : ICON.plus.replace('<svg', '<svg class="chev"')}</button>`).join('')}`).join('')}</div>`;
  if (ql) html += ext('exdbSection', q, 'pick');
  if (ql && !exact) html += `<button class="card tap" style="margin-top:12px" data-action="pick-new" data-name="${esc(q.trim())}"><b class="link">${ICON.plus.replace('<svg', '<svg style="display:inline;width:16px;height:16px;vertical-align:-2px;fill:none;stroke:currentColor;stroke-width:2.4"')} ${tr(`Создать «${esc(q.trim())}»`, `Create “${esc(q.trim())}”`)}</b></button>`;
  return html;
}
// Удалить упражнение пользователя. ask=false — спросить, только если оно есть в тренировках
function deleteExercise(id, ask) {
  const a = data.active;
  const used = data.workouts.filter(w => w.items.some(it => it.exId === id)).length;
  if ((ask || used) && !confirm(used ? tr(`Упражнение есть в ${used} ${pl(used, ['тренировке', 'тренировках', 'тренировках'], ['workout', 'workouts'])}. Удалить его вместе с этими записями?`, `This exercise is in ${used} ${pl(used, ['тренировке', 'тренировках', 'тренировках'], ['workout', 'workouts'])}. Delete it along with those records?`) : tr('Удалить упражнение?', 'Delete exercise?'))) return false;
  data.exercises = data.exercises.filter(x => x.id !== id);
  data.workouts.forEach(w => { w.items = w.items.filter(it => it.exId !== id); });
  data.workouts = data.workouts.filter(w => w.items.length);
  data.programs.forEach(p => p.days.forEach(d => { d.items = d.items.filter(it => it.exId !== id); }));
  if (a) a.items = a.items.filter(it => it.exId !== id);
  delete data.recs[id];
  save(); return true;
}
// Строка «моего» упражнения: смахивание влево открывает «Удалить», длинное смахивание — удаляет
const libRow = e => `<div class="swr" data-id="${e.id}"><button class="swr-del" data-action="lib-del" data-id="${e.id}" tabindex="-1">${ICON.trash}<span>${tr('Удалить', 'Delete')}</span></button><button class="row" data-action="open-ex" data-id="${e.id}">${thumb(e)}<div class="grow"><div class="title">${esc(nameOf(e))}</div></div>${ICON.chev}</button></div>`;
function libList(q) {
  const ql = q.trim().toLowerCase();
  const list = data.exercises.filter(e => !ql || matches(e.name, ql) || matches(nameOf(e), ql) || norm(groupName(e.group)).startsWith(norm(ql)));
  const byG = GROUPS.map(g => [g, list.filter(e => e.group === g)]).filter(([, l]) => l.length);
  if (ql) return (byG.length ? `<div class="list">${byG.map(([g, l]) => `<div class="group-label">${groupName(g)}</div>${l.map(e => libRow(e)).join('')}`).join('')}</div>` : '') + ext('exdbSection', q, 'lib');
  return byG.length ? `<div class="list">${byG.map(([g, l]) => `<div class="group-label">${groupName(g)}</div>${l.map(e => libRow(e)).join('')}`).join('')}</div>` : `<div class="empty">${tr('Ничего не найдено', 'Nothing found')}</div>`;
}

/* ---------------- Workout actions ---------------- */
function startWorkout(dayId) {
  if (data.active) { ui.tab = 'today'; render(); return; }
  const d = dayId ? dayById(dayId) : null;
  const h = new Date().getHours();
  ui.fOpen = true; ui.fIdx = undefined;
  data.active = {
    id: uid(), dayId: d?.id || null, start: Date.now(), restEnd: 0, restTotal: 0,
    name: d ? dayTitle(d) : (h < 12 ? tr('Утренняя тренировка', 'Morning workout') : h < 18 ? tr('Дневная тренировка', 'Afternoon workout') : tr('Вечерняя тренировка', 'Evening workout')),
    items: d ? d.items.map(it => newItem(it.exId, it)) : [],
  };
  ui.heroIdx = 0;
  save(); ui.tab = 'today'; ui.modals = []; render(); keepAwake();
  $('#main').scrollTo(0, 0);
}
function newItem(exId, plan) {
  const p = plan ? { sets: +plan.sets || 3, repMin: +plan.repMin || 8, repMax: +plan.repMax || +plan.repMin || 12, step: num(plan.step) || 2.5, rest: Math.round(num(plan.rest)) || null } : null;
  const last = sessionsFor(exId)[0];
  let n = p ? p.sets : last ? last.it.sets.length : 3;
  if (ext('deloadOn') && n > 1) n -= 1; // разгрузка: на подход меньше
  return { exId, plan: p, sets: Array.from({ length: n }, () => ({ w: '', r: '', done: false })) };
}

function finishWorkout() {
  const a = data.active;
  const note = $('#fin-note')?.value.trim() || '';
  const items = a.items.map(it => {
    const L = loadOf(it.exId), ld = exById(it.exId)?.load;
    const o = { exId: it.exId, plan: it.plan, sets: it.sets.filter(s => s.done).map(s => ({ w: Math.max(0, toTotal(L, Math.max(0, num(s.w) || 0))), r: Math.max(0, Math.round(num(s.r) || 0)) })) };
    if (L) o.load = { ...ld }; // как вводили — чтобы правка истории показывала те же блины/гантели
    return o;
  }).filter(it => it.sets.length);
  if (!items.length) { toast(tr('Нет выполненных подходов', 'No completed sets')); return; }
  const w = { id: a.id, dayId: a.dayId, name: a.name.trim() || tr('Тренировка', 'Workout'), start: a.start, end: Date.now(), feel: a.feel || null, note, items, ai: null };
  if (ext('deloadOn')) w.deload = true;
  data.workouts.unshift(w);
  data.workouts.sort((x, y) => y.start - x.start);
  data.active = null; save(); releaseAwake();
  ui.modals = []; ui.tab = 'history'; render();
  openModal({ type: 'workout', id: w.id });
  const prs = ext('prsIn', w) || [];
  if (prs.length) { ext('celebrate'); ext('haptic', 'pr'); toast(tr(`Тренировка сохранена · рекордов: ${prs.length} 🏆`, `Workout saved · PRs: ${prs.length} 🏆`)); }
  else { ext('haptic', 'success'); toast(tr('Тренировка сохранена 💪', 'Workout saved 💪')); }
  if (data.settings.apiKey) analyzeWorkout(w.id);
}

/* ---------------- Rest timer ---------------- */
let actx = null, restAlerted = 0, restCount = 0, lastEta = 0;
// iOS: звук Web Audio молчит, пока (1) контекст не «разбужен» касанием и (2) включён беззвучный режим.
// (2) обходим через Audio Session API (Safari 17+): тип 'transient' — короткие сигналы поверх музыки, без учёта переключателя «Без звука».
let audioArmed = false;
function audioSessionType(t) { try { if (navigator.audioSession && navigator.audioSession.type !== t) navigator.audioSession.type = t; } catch {} }
function unlockAudio() {
  if (!soundOn()) return;
  try {
    audioSessionType('transient');
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state !== 'running') actx.resume();   // 'suspended' и iOS-овское 'interrupted'
    if (!audioArmed) { // пустой буфер внутри жеста — классическая «разблокировка» iOS
      const src = actx.createBufferSource(); src.buffer = actx.createBuffer(1, 1, 22050); src.connect(actx.destination); src.start(0); audioArmed = true;
    }
  } catch {}
}
// «Будим» аудио при любом касании (после сворачивания iOS снова его усыпляет)
['touchend', 'click'].forEach(ev => document.addEventListener(ev, unlockAudio, { passive: true, capture: true }));
document.addEventListener('visibilitychange', () => { if (document.hidden) audioArmed = false; });
// Короткий тон через Web Audio (без файлов)
function tone(freq, start, dur, vol = 0.35) {
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'sine'; o.frequency.value = freq; o.connect(g); g.connect(actx.destination);
  const st = actx.currentTime + start;
  g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(vol, st + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
  o.start(st); o.stop(st + dur + 0.02);
}
const soundOn = () => data.settings.sound !== false;
// Отсчёт последних 5 секунд: короткий «тик», чуть выше на последней секунде
function countBeep(sec) { if (!actx || !soundOn()) return; try { if (actx.state !== 'running') actx.resume(); tone(sec === 1 ? 990 : 740, 0, 0.12, 0.3); } catch {} }
// Конец отдыха: восходящий тройной сигнал
function beep() {
  if (!actx || !soundOn()) return;
  try { if (actx.state !== 'running') actx.resume(); tone(880, 0, 0.18); tone(1100, 0.2, 0.18); tone(1320, 0.4, 0.45, 0.4); } catch {}
}
// Отдых: из плана упражнения, иначе общий из настроек
function startRest(it) {
  const a = data.active; if (!a) return;
  a.restTotal = (it?.plan?.rest || data.settings.rest) * 1000; a.restEnd = Date.now() + a.restTotal; restAlerted = 0; restCount = 0;
}
function tick() {
  const a = data.active;
  const c = $('#clock'); if (c && a) c.textContent = fmtClock(Date.now() - a.start);
  if (a && Date.now() - lastEta > 5000) { lastEta = Date.now(); updateProgress(); }
  const bar = $('#rest');
  if (a && a.restEnd) {
    const left = a.restEnd - Date.now();
    if (left <= 0) {
      if (restAlerted !== a.restEnd && left > -4000) { beep(); if (navigator.vibrate) vibrate([200, 100, 200]); else ext('haptic', 'warn'); toast(tr('Отдых окончен — следующий подход', 'Rest is over — next set')); }
      restAlerted = a.restEnd; a.restEnd = 0; save(); bar.hidden = true;
    } else {
      bar.hidden = false;
      const sec = Math.ceil(left / 1000);
      if (sec <= 5 && sec !== restCount && left < a.restTotal) { restCount = sec; countBeep(sec); }
      else if (sec > 5) restCount = 0;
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
  if (!apiKey) throw new Error(tr('Не указан API-ключ', 'API key is missing'));
  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + apiKey },
    body: JSON.stringify({
      model: model || DEFAULT_MODEL,
      response_format: { type: 'json_object' },
      messages: [{ role: 'system', content: aiLangHead() + system + aiLang() }, { role: 'user', content: JSON.stringify({ response_language: isEn() ? 'English' : 'Russian (русский)', ...user }) }],
    }),
  });
  if (!res.ok) {
    let msg = 'HTTP ' + res.status;
    try { const j = await res.json(); msg = j.error?.message || msg; } catch {}
    if (res.status === 401) msg = tr('Неверный API-ключ', 'Invalid API key');
    if (res.status === 429) msg = tr('Лимит запросов или закончился баланс OpenAI', 'Rate limit reached or OpenAI balance is empty');
    throw new Error(msg);
  }
  const j = await res.json();
  const txt = j.choices?.[0]?.message?.content || '';
  try { return JSON.parse(txt); } catch { throw new Error(tr('ИИ вернул ответ в неожиданном формате', 'AI returned a response in an unexpected format')); }
}

// Язык ответа ИИ следует языку приложения
// Указание языка в начале и в конце системного промпта + поле response_language в данных
const aiLangHead = () => isEn()
  ? 'RESPONSE LANGUAGE: English. These instructions are written in Russian, but every text value in your JSON must be in English.\n\n'
  : 'ЯЗЫК ОТВЕТА: русский. Все текстовые значения в JSON — только на русском языке, даже если часть входных данных на английском.\n\n';
const aiLang = () => `\n\n${isEn() ? 'Reminder: write every text field in English. Keep exercise "name" values exactly as in the input.' : 'Напоминание: все текстовые поля — на русском. Значения "name" упражнений — точно как во входных данных.'}`;

const profile = () => {
  const s = data.settings;
  return { goal: s.goal || null, experience: s.level || null, bodyweight_kg: num(s.bw) || null, notes: s.notes || null };
};

const SYS_WORKOUT = `Ты — опытный тренер по силовому тренингу. Оцениваешь одну завершённую тренировку пользователя, который занимается по собственной программе.
Правила:
- Опирайся только на переданные данные. Метрики (тоннаж, расчётный 1ПМ по Эпли, изменения в %) уже посчитаны — не пересчитывай их, интерпретируй.
- Сравнивай с предыдущими сессиями этого же упражнения и с планом (подходы × диапазон повторов).
- Прогрессия по умолчанию двойная: если все подходы выполнены на верхней границе диапазона — повышай вес ровно на шаг plan.step (кг общего веса; next.weight = прошлый рабочий вес + целое число шагов plan.step, другие значения недопустимы — таких гантелей/блинов может не быть; plan — актуальные настройки программы пользователя, они важнее твоих прошлых рекомендаций и истории), иначе держи вес и добавляй повторы. Учитывай падение повторов от первого к последнему подходу и самочувствие.
- Если у упражнения нет истории — verdict "new", рекомендация осторожная.
- Если deload_week=true — это разгрузочная неделя (веса снижены намеренно): не считай это спадом, а next давай для обычной тренировки после разгрузки.
- Пиши коротко, конкретно, без воды и общих фраз. Никаких медицинских диагнозов; при упоминании боли советуй снизить нагрузку и обратиться к специалисту.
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
        date: new Date(w.start).toISOString().slice(0, 10), name: w.name, deload_week: !!w.deload,
        duration_min: Math.round((w.end - w.start) / 60000), feel_1_to_5: w.feel, note: w.note || null,
        total_volume_kg: Math.round(wVolume(w)),
        exercises: w.items.map(it0 => { const cp = currentPlan(it0.exId, w.dayId) || it0.plan; const it = { ...it0, plan: cp && { ...cp, step: stepKg(it0.exId, cp) } }; const L = loadOf(it0.exId); return {
          weight_entry: !L ? 'total weight' : L.kind === 'db' ? (L.mult === 2 ? `two dumbbells: all weights are the TOTAL of both; one dumbbell = half; step ${fmtNum(it.plan?.step / 2)} kg per dumbbell` : 'one dumbbell') : `barbell, bar ${L.bar} kg; all weights are TOTAL incl. bar`,
          name: exName(it.exId), plan: it.plan, sets: it.sets.map(s => ({ weight_kg: s.w, reps: s.r })),
          metrics: exMetrics(it, w),
          previous_sessions: sessionsFor(it.exId, w.start).slice(0, 4).map(p => ({ date: new Date(p.w.start).toISOString().slice(0, 10), sets: p.it.sets.map(s => `${s.w}x${s.r}`).join(', ') })),
        }; }),
      },
    };
    const r = await openai(SYS_WORKOUT, payload);
    const cur = data.workouts.find(x => x.id === id); if (!cur) return;
    cur.ai = { status: 'done', result: r, at: Date.now() };
    // Рекомендации ИИ → цели на следующую тренировку (только если это последняя сессия упражнения)
    for (const x of r.exercises || []) {
      const ex = data.exercises.find(e => exName(e.id) === x.name || e.name === x.name);
      if (!ex || !x.next || !Number.isFinite(num(x.next.weight))) continue;
      if (sessionsFor(ex.id)[0]?.w.id !== cur.id) continue;
      data.recs[ex.id] = { w: snapW(ex.id, num(x.next.weight)), r: Math.round(num(x.next.reps)) || null, note: x.comment || '', at: Date.now() };
    }
    save();
  } catch (e) {
    const cur = data.workouts.find(x => x.id === id);
    if (cur) { cur.ai = { status: 'error', error: e.message || String(e) }; save(); }
  }
  render();
}

const SYS_REVIEW = `Ты — опытный тренер по силовому тренингу. Делаешь обзор тренировок пользователя за последние 30 дней.
Опирайся только на переданные данные и уже посчитанные метрики. Оцени: динамику силы по упражнениям, плато (нет роста 3+ сессии), регулярность, баланс групп мышц, объём. Пиши конкретно, с названиями упражнений и цифрами.
Верни строго JSON:
{"headline": "вывод до 70 символов", "summary": "3-4 предложения", "progress": ["до 4 пунктов: что растёт"], "plateaus": ["до 4 пунктов: плато, спады, риски"], "balance": "1-2 предложения о балансе групп мышц и регулярности", "plan": ["3 конкретных шага на следующие 2 недели"]}`;

async function runReview() {
  if (!data.settings.apiKey) { toast(tr('Сначала добавьте API-ключ', 'Add an API key first')); ui.tab = 'settings'; render(); return; }
  if (!navigator.onLine) { toast(tr('Нужен интернет', 'Internet connection required')); return; }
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
    volume_by_muscle_group_kg: GROUPS.reduce((o, g) => { const v = ws.reduce((a, w) => a + w.items.filter(it => exById(it.exId)?.group === g).reduce((b, it) => b + volume(it.sets), 0), 0); if (v) o[groupName(g)] = Math.round(v); return o; }, {}),
    exercises: exIds.map(id => {
      const s = sessionsFor(id).filter(x => x.w.start >= since).reverse();
      const e = s.map(x => Math.round(bestE1(x.it.sets) * 10) / 10);
      return { name: exName(id), group: groupName(exById(id)?.group), sessions: s.length, e1rm_by_session: e, e1rm_change_pct: e.length > 1 && e[0] ? Math.round((e[e.length - 1] / e[0] - 1) * 1000) / 10 : null, last_sets: s.length ? s[s.length - 1].it.sets.map(x => `${x.w}x${x.r}`).join(', ') : null };
    }),
    feel_avg: ws.filter(w => w.feel).length ? Math.round(ws.filter(w => w.feel).reduce((a, w) => a + w.feel, 0) / ws.filter(w => w.feel).length * 10) / 10 : null,
  };
  try { data.review = { status: 'done', result: await openai(SYS_REVIEW, payload), at: Date.now() }; }
  catch (e) { data.review = { status: 'error', error: e.message }; }
  save(); render();
}

async function checkKey() {
  const key = $('#s-key').value.trim();
  if (key !== data.settings.apiKey) { data.settings.apiKey = key; save(); ext('keyChanged'); }
  if (!key) { toast(tr('Введите ключ', 'Enter a key')); return; }
  try {
    const res = await fetch('https://api.openai.com/v1/models', { headers: { Authorization: 'Bearer ' + key } });
    if (!res.ok) throw new Error(res.status === 401 ? tr('Неверный ключ', 'Invalid key') : tr('Ошибка ', 'Error ') + res.status);
    const j = await res.json();
    const ids = (j.data || []).map(m => m.id)
      .filter(id => /^(gpt-|o\d|chatgpt)/.test(id) && !/(audio|realtime|tts|transcribe|image|embedding|search|instruct|codex|moderation|preview)/.test(id))
      .sort((a, b) => b.localeCompare(a, 'en', { numeric: true }));
    if (!ids.length) throw new Error(tr('Нет доступных моделей', 'No models available'));
    ui.models = ids;
    if (!ids.includes(data.settings.model)) {
      data.settings.model = ids.find(id => /^gpt-[\d.]+-mini$/.test(id)) || ids.find(id => /mini/.test(id)) || ids[0];
    }
    save(); render(); toast(tr('Ключ работает ✓', 'Key works ✓'));
  } catch (e) { toast(e.message || tr('Не удалось проверить ключ', 'Could not check the key')); }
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
  const { action } = el.dataset; let id = el.dataset.id;
  const i = +el.dataset.i, j = +el.dataset.j;
  const a = data.active;
  const top = ui.modals[ui.modals.length - 1];

  switch (action) {
    case 'tab': ui.tab = el.dataset.tab; ui.modals = []; ui.diag = null; render(); $('#main').scrollTo(0, 0); break;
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
        if (!(num(s.r) > 0)) { toast(tr('Укажите количество повторов', 'Enter the number of reps')); return; }
        if (s.w === '') s.w = '0';
        s.done = true; startRest(it);
        const prevBest = Math.max(0, ...sessionsFor(it.exId).map(x => bestE1(x.it.sets)));
        const L = loadOf(it.exId);
        const cur = e1rm(toTotal(L, num(s.w) || 0), num(s.r) || 0);
        const before = Math.max(0, ...it.sets.filter((x, k) => k !== j && x.done).map(x => e1rm(toTotal(L, num(x.w) || 0), num(x.r) || 0)));
        if (prevBest > 0 && cur > prevBest + 1e-9 && cur > before) { ext('haptic', 'pr'); toast(tr('Новый рекорд! 🏆', 'New record! 🏆')); }
        else if (typeof haptic === 'function') haptic('light'); else vibrate(15);
        ui.pop = i + '-' + j;
      } else { s.done = false; }
      save(); render(); ui.pop = null; break;
    }
    case 'add-set': { const it = a.items[i]; it.sets.push({ w: '', r: '', done: false }); save(); render(); break; }
    case 'del-set': { const it = a.items[i]; if (it.sets.length > 1) it.sets.pop(); save(); render(); break; }
    case 'remove-ex': if (confirm(tr(`Убрать «${exName(a.items[i].exId)}» из тренировки?`, `Remove “${exName(a.items[i].exId)}” from the workout?`))) { a.items.splice(i, 1); save(); render(); } break;
    case 'finish': if (!a.items.some(it => it.sets.some(s => s.done))) { toast(tr('Отметьте хотя бы один подход', 'Check off at least one set')); break; } openModal({ type: 'finish' }); break;
    case 'feel': a.feel = +el.dataset.v; a.note = $('#fin-note')?.value || ''; save(); renderModal(); break;
    case 'do-finish': finishWorkout(); break;
    case 'cancel': if (confirm(tr('Отменить тренировку? Введённые данные будут удалены.', 'Cancel the workout? Entered data will be lost.'))) { data.active = null; save(); releaseAwake(); render(); } break;
    case 'rest-add': if (a?.restEnd) { a.restEnd += +el.dataset.s * 1000; a.restTotal = Math.max(a.restTotal + +el.dataset.s * 1000, 1000); save(); tick(); } break;
    case 'rest-skip': if (a) { a.restEnd = 0; restAlerted = 0; save(); tick(); } break;

    case 'pick': openModal({ type: 'picker', ctx: el.dataset.ctx, dayId: top?.type === 'day' ? top.id : null }); break;
    case 'exdb-add': {
      const ex = ext('exdbCreate', el.dataset.db); if (!ex) break;
      ext('haptic', 'light');
      if (el.dataset.mode === 'lib') { toast(tr('Добавлено в библиотеку', 'Added to your library')); ext('exdbRefresh'); break; }
      id = ex.id;
    } // → дальше как обычный выбор из списка
    // falls through
    case 'pick-add': {
      if (top.ctx === 'active') {
        if (!a.items.some(it => it.exId === id)) { const fromDay = dayById(a.dayId)?.items.find(x => x.exId === id); a.items.push(newItem(id, fromDay)); }
        save(); ui.modals = []; render();
        setTimeout(() => { const m = $('#main'); m.scrollTo({ top: m.scrollHeight, behavior: 'smooth' }); }, 50);
      } else if (top.ctx === 'wedit') {
        const ed = ui.modals.find(x => x.type === 'wedit');
        if (ed && !ed.d.items.some(it => it.exId === id)) ed.d.items.push({ exId: id, plan: null, load: exById(id)?.load || null, sets: [{ w: '', r: '' }] });
        closeModal();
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
      let name = $('#ef-name').value.trim(); const group = $('#ef-group').value;
      if (id && name === nameOf(exById(id))) name = exById(id).name; // переведённое название не меняем
      if (!name) { toast(tr('Введите название', 'Enter a name')); return; }
      if (data.exercises.some(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== id)) { toast(tr('Такое упражнение уже есть', 'This exercise already exists')); return; }
      if (id) { const ex = exById(id); if (ex.name !== name) delete ex.en; Object.assign(ex, { name, group }); save(); closeModal(); render(); break; }
      const ex = { id: uid(), name, group }; data.exercises.push(ex); save();
      closeModal();
      const p = ui.modals[ui.modals.length - 1];
      if (top.fromPicker && p?.type === 'picker') { el.dataset.id = ex.id; p.q = ''; /* добавить сразу */
        if (p.ctx === 'active') { a.items.push(newItem(ex.id)); ui.modals = []; }
        else if (p.ctx === 'wedit') { ui.modals.find(x => x.type === 'wedit')?.d.items.push({ exId: ex.id, plan: null, load: null, sets: [{ w: '', r: '' }] }); ui.modals.pop(); }
        else { dayById(p.dayId)?.items.push({ exId: ex.id, sets: 3, repMin: 8, repMax: 12, step: 2.5 }); ui.modals.pop(); }
        save();
      }
      render(); break;
    }
    case 'delete-ex': if (deleteExercise(id, true)) { ui.modals = ui.modals.filter(m => m.id !== id && m.type !== 'exForm'); render(); } break;
    case 'lib-del': {
      const row = el.closest('.swr');
      if (!deleteExercise(id, false)) { if (row) ext('swrClose', row); break; }
      ext('haptic', 'light'); toast(tr('Упражнение удалено', 'Exercise deleted'));
      if (row && !matchMedia('(prefers-reduced-motion: reduce)').matches) { row.style.height = row.offsetHeight + 'px'; void row.offsetHeight; row.classList.add('gone'); setTimeout(render, 260); } else render();
      break;
    }
    case 'lib-tab': if (top) { top.tab = el.dataset.v; renderModal(); const b = $('.sheet-body'); if (b) b.scrollTop = 0; } break;
    case 'lib-group': if (top) { top.g = el.dataset.v; document.querySelectorAll('#lib-g .chip-d').forEach(b => b.classList.toggle('on', b === el)); $('#lib-list').innerHTML = ext('exdbAll', top.q || '', top.g); ext('exdbMore'); } break;
    case 'dbex-open': openModal({ type: 'dbex', db: el.dataset.db }); break;
    case 'dbex-add': { const ex = ext('exdbCreate', el.dataset.db); if (!ex) break; ext('haptic', 'light'); toast(tr('Добавлено в мои упражнения', 'Added to my exercises')); renderModal(); break; }
    case 'open-ex': openModal({ type: 'exercise', id }); break;
    case 'add-to-active': if (a && !a.items.some(it => it.exId === id)) { a.items.push(newItem(id)); save(); ui.modals = []; ui.tab = 'today'; render(); toast(tr('Добавлено', 'Added')); } break;

    case 'add-day': { const p = prog(); if (!p) { openModal({ type: 'progForm' }); break; } const d = { id: uid(), name: `${tr('День', 'Day')} ${String.fromCharCode(65 + p.days.length)}`, items: [] }; p.days.push(d); save(); render(); openModal({ type: 'day', id: d.id }); break; }
    case 'new-prog': openModal({ type: 'progForm' }); break;
    case 'edit-prog': openModal({ type: 'progForm', id: data.activeProgram }); break;
    case 'switch-prog': data.activeProgram = id; save(); render(); toast(tr('Активная программа: ', 'Active program: ') + prog().name); break;
    case 'save-prog': {
      const name = $('#pf-name').value.trim(); if (!name) { toast(tr('Введите название', 'Enter a name')); return; }
      if (id) { data.programs.find(p => p.id === id).name = name; save(); closeModal(); render(); break; }
      const p = { id: uid(), name, days: [{ id: uid(), name: tr('День A', 'Day A'), items: [] }] };
      data.programs.push(p); data.activeProgram = p.id; save(); ui.modals = []; ui.tab = 'program'; render();
      openModal({ type: 'day', id: p.days[0].id }); break;
    }
    case 'dup-prog': {
      const src = prog(); if (!src) break;
      const p = { id: uid(), name: src.name + tr(' (копия)', ' (copy)'), days: src.days.map(d => ({ id: uid(), name: d.name, items: d.items.map(it => ({ ...it })) })) };
      data.programs.push(p); data.activeProgram = p.id; save(); ui.modals = []; render(); toast(tr('Создана копия — меняйте её', 'Copy created — edit it as you like')); break;
    }
    case 'del-prog': if (confirm(tr('Удалить программу? История тренировок сохранится.', 'Delete this program? Workout history will be kept.'))) { data.programs = data.programs.filter(p => p.id !== id); data.activeProgram = data.programs[0]?.id || null; save(); ui.modals = []; render(); } break;
    case 'edit-day': openModal({ type: 'day', id }); break;
    case 'del-day': if (confirm(tr('Удалить этот день программы? История тренировок сохранится.', 'Delete this program day? Workout history will be kept.'))) { const p = progOfDay(id); if (p) p.days = p.days.filter(d => d.id !== id); save(); closeModal(); render(); } break;
    case 'day-move': { const d = dayById(top.id), k = i + +el.dataset.dir; [d.items[i], d.items[k]] = [d.items[k], d.items[i]]; save(); renderModal(); render(); break; }
    case 'day-del': { const d = dayById(top.id); d.items.splice(i, 1); save(); renderModal(); render(); break; }
    case 'template': applyTemplate(); break;

    case 'open-w': openModal({ type: 'workout', id }); break;
    case 'wk-step': { const s = $('#wstrip'); if (s) wkGo(Math.round(s.scrollLeft / s.clientWidth) + +el.dataset.v); break; }
    case 'wk-now': { const s = $('#wstrip'); if (s) wkGo(s.children.length - 1); break; }
    case 'del-w': if (confirm(tr('Удалить тренировку из истории?', 'Delete this workout from history?'))) { data.workouts = data.workouts.filter(w => w.id !== id); save(); closeModal(); render(); } break;
    case 'repeat': {
      const w = data.workouts.find(x => x.id === id);
      if (data.active) { toast(tr('Сначала завершите текущую тренировку', 'Finish the current workout first')); break; }
      startWorkout(null);
      data.active.name = w.name; data.active.dayId = w.dayId && dayById(w.dayId) ? w.dayId : null;
      data.active.items = w.items.map(it => { const n = newItem(it.exId, it.plan); if (!it.plan) n.sets = it.sets.map(() => ({ w: '', r: '', done: false })); return n; });
      save(); render(); break;
    }
    case 'analyze': analyzeWorkout(id); break;
    case 'review': runReview(); break;

    case 'check-key': checkKey(); break;
    case 'set-rest': data.settings.rest = +el.dataset.v; save(); render(); break;
    case 'set-sound': data.settings.sound = el.dataset.v === 'true'; save(); render(); break;
    case 'test-sound': {
      unlockAudio(); if (!soundOn()) { toast(tr('Звук выключен', 'Sound is off')); break; }
      [5, 4, 3, 2, 1].forEach((n, k) => setTimeout(() => countBeep(n), k * 1000)); setTimeout(beep, 5000);
      const st = actx ? actx.state : 'none', ses = !!navigator.audioSession;
      toast(tr('🔊 Проигрываю сигнал…', '🔊 Playing the alert…'));
      ext('setDiag', 'sound', st === 'running'
        ? (ses ? tr('<b>Не слышно?</b> Прибавьте громкость кнопками сбоку.', '<b>Can’t hear it?</b> Turn the volume up with the side buttons.')
               : tr('<b>Не слышно?</b> Выключите режим «Без звука» — эта версия iOS не умеет его обходить.', '<b>Can’t hear it?</b> Turn off silent mode — this iOS version cannot bypass it.'))
        : tr(`<b>Звук заблокирован системой</b> (${st}). Закройте приложение и откройте снова.`, `<b>Audio is blocked by the system</b> (${st}). Close the app and open it again.`), st === 'running' ? 'info' : 'warn');
      break;
    }
    case 'set-theme': data.settings.theme = el.dataset.v; save(); applyTheme(); render(); break;
    case 'set-lang': data.settings.lang = el.dataset.v; save(); applyTheme(); applyStaticText(); render(); break;
    case 'install': if (installEvt) { installEvt.prompt(); installEvt.userChoice.finally(() => { installEvt = null; render(); }); } break;
    case 'export': exportData(); break;
    case 'import': $('#import-file').click(); break;
    case 'reset': if (confirm(tr('Удалить ВСЕ данные с этого телефона: программу, историю, настройки? Копия в облаке (если вы входили) останется.', 'Delete ALL data from this phone: programs, history, settings? The cloud copy (if you signed in) will remain.')) && confirm(tr('Точно удалить?', 'Are you sure?'))) { if (typeof cloud !== 'undefined') { clearTimeout(cloud.timer); cloud.session = null; cloud.meta = { syncedAt: null, dirty: false, lastOk: 0 }; } ['podhod.auth', 'podhod.sync'].forEach(k => localStorage.removeItem(k)); localStorage.removeItem(KEY); data = fresh(); ui.modals = []; ui.tab = 'today'; save(); render(); } break;
  }
});

document.addEventListener('input', e => {
  const t = e.target;
  if (t.matches('.cell[data-k]') && !t.classList.contains('plan-in') && data.active) {
    const s = data.active.items[+t.dataset.i]?.sets[+t.dataset.j]; if (!s) return;
    s[t.dataset.k] = t.value.replace(',', '.').replace(/[^\d.]/g, ''); save();
    const tt = t.parentElement.querySelector('.tot'); if (tt && t.dataset.k === 'w') { const L = loadOf(data.active.items[+t.dataset.i].exId); tt.textContent = s.w !== '' ? '= ' + fmtNum(toTotal(L, num(s.w) || 0)) : ''; }
  } else if (t.classList.contains('plan-in')) {
    const d = dayById(ui.modals[ui.modals.length - 1]?.id); if (!d) return;
    let v = num(t.value);
    if (t.dataset.k === 'rest' && /^\s*\d+\s*:\s*\d{1,2}\s*$/.test(t.value)) { const [m, x] = t.value.split(':').map(Number); v = m * 60 + x; }
    const pit = d.items[+t.dataset.i]; pit[t.dataset.k] = Number.isFinite(v) ? v : '';
    // Цель ИИ считалась по старым настройкам — сбрасываем, чтобы сразу работали новые подходы/повторы/шаг
    if (['sets', 'repMin', 'repMax', 'step'].includes(t.dataset.k)) { delete data.recs[pit.exId]; if (data.brief) data.brief = null; }
    save();
  } else if (t.id === 'wname' && data.active) { data.active.name = t.value; save(); }
  else if (t.id === 'day-name') { const d = dayById(t.dataset.d); if (d) { d.name = t.value; save(); } }
  else if (t.id === 'pick-q') { ui.modals[ui.modals.length - 1].q = t.value; $('#pick-list').innerHTML = pickList(t.value); }
  else if (t.id === 'lib-q') { const m = ui.modals[ui.modals.length - 1]; m.q = t.value; $('#lib-list').innerHTML = m.tab === 'all' ? ext('exdbAll', t.value, m.g || '') : libList(t.value); ext('exdbMore'); }
  else if (t.id === 'fin-note' && data.active) { data.active.note = t.value; save(); }
  else if (t.dataset.set) { data.settings[t.dataset.set] = t.value; save(); }
  else if (t.id === 's-key') { data.settings.apiKey = t.value.trim(); save(); ext('keyChanged'); }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 's-model') { data.settings.model = t.value; save(); toast(tr('Модель: ', 'Model: ') + t.value); }
  else if (t.classList.contains('plan-in')) $('#main').innerHTML = views[ui.tab](); // обновить фон, не трогая открытый редактор
  else if (t.id === 'import-file' && t.files[0]) importData(t.files[0]);
});
// Enter в поле веса → к повторам, в повторах → отметить подход
document.addEventListener('keydown', e => {
  const t = e.target;
  if (e.key !== 'Enter' || !t.matches('.cell[data-k]') || t.classList.contains('plan-in')) return;
  e.preventDefault();
  if (t.dataset.k === 'w') t.closest('.set-row').querySelector('[data-k="r"]').focus();
  else { t.blur(); t.closest('.set-row').querySelector('.check').click(); }
});
// iOS: после закрытия клавиатуры вернуть окно на место
document.addEventListener('focusout', () => setTimeout(() => {
  if (!document.activeElement?.matches?.('input, textarea, select') && (window.scrollY || document.documentElement.scrollTop)) window.scrollTo(0, 0);
}, 60));
document.addEventListener('focusin', e => { if (e.target.matches('.cell')) setTimeout(() => e.target.select?.(), 0); });

// Карусель: какая карточка сейчас по центру → точки
document.addEventListener('scroll', e => {
  if (e.target.id === 'main') { syncHeadCompact(); return; }
  if (e.target.id === 'wstrip') { wkSync(e.target); return; }
  const car = e.target;
  if (car.id !== 'carousel') return;
  const w = car.firstElementChild?.offsetWidth || 1;
  const idx = Math.round(car.scrollLeft / (w + 12));
  if (idx === ui.heroIdx) return;
  ui.heroIdx = idx;
  document.querySelectorAll('#dots i').forEach((d, k) => d.classList.toggle('on', k === idx));
}, true);

// Плашка отдыха: смахнуть влево/вправо — отменить отдых
(() => {
  const bar = document.getElementById('rest');
  let x0 = null, y0 = 0, dx = 0, horiz = null;
  const setX = (x, anim) => { bar.style.transition = anim ? 'transform .2s ease, opacity .2s ease' : 'none'; bar.style.transform = `translateX(calc(-50% + ${x}px))`; bar.style.opacity = String(Math.max(0.2, 1 - Math.abs(x) / 300)); };
  const reset = () => { bar.style.transition = ''; bar.style.transform = ''; bar.style.opacity = ''; };
  bar.addEventListener('touchstart', e => { if (e.target.closest('button')) return; x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = null; }, { passive: true });
  bar.addEventListener('touchmove', e => {
    if (x0 == null) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (horiz == null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) horiz = Math.abs(mx) > Math.abs(my);
    if (!horiz) return;
    e.preventDefault(); dx = mx; setX(dx, false);
  }, { passive: false });
  bar.addEventListener('touchend', () => {
    if (x0 == null) return; x0 = null;
    if (horiz && Math.abs(dx) > 90) {
      setX(dx > 0 ? 500 : -500, true);
      setTimeout(() => { const a = data.active; if (a) { a.restEnd = 0; restAlerted = 0; save(); } tick(); reset(); }, 200);
      vibrate(10);
    } else setX(0, true), setTimeout(reset, 220);
  });
})();

/* ---------------- Template / Export / Import ---------------- */
function applyTemplate() {
  const find = n => data.exercises.find(e => e.name === n)?.id;
  const mk = (name, list) => ({ id: uid(), name, items: list.map(([n, s, a, b, st]) => ({ exId: find(n), sets: s, repMin: a, repMax: b, step: st })).filter(x => x.exId) });
  const prg = { id: uid(), name: tr('Верх / Низ', 'Upper / Lower'), days: [] };
  prg.days = [
    mk(tr('Верх A', 'Upper A'), [['Жим штанги лёжа', 4, 6, 8, 2.5], ['Тяга штанги в наклоне', 4, 6, 10, 2.5], ['Жим гантелей сидя', 3, 8, 12, 2], ['Тяга верхнего блока', 3, 8, 12, 2.5], ['Подъём гантелей на бицепс', 3, 10, 15, 1], ['Разгибания на блоке', 3, 10, 15, 2.5]]),
    mk(tr('Низ A', 'Lower A'), [['Приседания со штангой', 4, 5, 8, 2.5], ['Румынская тяга', 3, 8, 10, 2.5], ['Жим ногами', 3, 10, 15, 5], ['Сгибания ног', 3, 10, 15, 2.5], ['Подъёмы на носки', 4, 10, 15, 5], ['Скручивания', 3, 12, 20, 2.5]]),
    mk(tr('Верх B', 'Upper B'), [['Жим штанги стоя', 4, 6, 8, 2.5], ['Подтягивания', 4, 6, 10, 2.5], ['Жим гантелей на наклонной', 3, 8, 12, 2], ['Тяга горизонтального блока', 3, 10, 12, 2.5], ['Махи гантелями в стороны', 3, 12, 20, 1], ['Молотки', 3, 10, 12, 1]]),
    mk(tr('Низ B', 'Lower B'), [['Становая тяга', 3, 4, 6, 5], ['Болгарские сплит-приседания', 3, 8, 12, 2], ['Разгибания ног', 3, 12, 15, 2.5], ['Сгибания ног', 3, 10, 15, 2.5], ['Подъём ног в висе', 3, 10, 15, 2.5]]),
  ];
  data.programs.push(prg); data.activeProgram = prg.id;
  save(); render(); toast(tr('Шаблон добавлен — отредактируйте под себя', 'Template added — adjust it to suit you'));
}
function exportData() {
  const blob = new Blob([JSON.stringify({ ...data, settings: { ...data.settings, apiKey: '' }, exportedAt: new Date().toISOString(), app: 'podhod', version: APP_VERSION }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const aEl = document.createElement('a'); aEl.href = url; aEl.download = `podhod-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(aEl); aEl.click(); aEl.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast(tr('Файл резервной копии сохранён', 'Backup file saved'));
}
function importData(file) {
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!Array.isArray(d.exercises) || !Array.isArray(d.workouts)) throw 0;
      if (!confirm(tr(`Заменить текущие данные? В файле ${d.workouts.length} ${pl(d.workouts.length, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])}.`, `Replace current data? The file contains ${d.workouts.length} ${pl(d.workouts.length, ['тренировка', 'тренировки', 'тренировок'], ['workout', 'workouts'])}.`))) return;
      const key = data.settings.apiKey, model = data.settings.model;
      const f = fresh(); data = Object.assign(f, d, { settings: Object.assign(f.settings, d.settings, { apiKey: key, model: d.settings?.model || model }) });
      delete data.exportedAt; delete data.app; delete data.version;
      save(); ui.modals = []; render(); toast(tr('Данные восстановлены', 'Data restored'));
    } catch { toast(tr('Файл не подходит', 'Invalid file')); }
  };
  r.readAsText(file);
  $('#import-file').value = '';
}

/* ---------------- Toast ---------------- */
let toastT;
// Короткое сообщение — «таблетка»; длинное — карточка с выравниванием влево и временем показа по длине текста. Тап — закрыть.
/* Прокрутить к элементу только его собственный контейнер (окно, фокус-экран, вкладка).
   scrollIntoView на iOS заодно сдвигает всю страницу — фиксированные панели уезжают вверх. */
function scrollToEl(el, where = 'center', smooth = false) {
  const sc = el?.closest('.sheet-body, #f-scroll, #main'); if (!sc) return;
  const b = el.getBoundingClientRect(), c = sc.getBoundingClientRect();
  const off = where === 'start' ? b.top - c.top - 12 : b.top - c.top - (c.height - b.height) / 2;
  sc.scrollTo({ top: sc.scrollTop + off, behavior: smooth ? 'smooth' : 'auto' });
}
// Сама страница никогда не прокручивается (всё живёт во внутренних контейнерах) — вернуть, если её сдвинули
function pinPage() {
  if (document.activeElement?.matches('input, textarea, select')) return; // клавиатура iOS двигает страницу сама
  for (const e of [document.documentElement, document.body]) if (e.scrollTop || e.scrollLeft) { e.scrollTop = 0; e.scrollLeft = 0; }
  if (scrollX || scrollY) scrollTo(0, 0);
}
document.addEventListener('scroll', e => { if (e.target === document || e.target === document.body || e.target === document.documentElement) pinPage(); }, true);
addEventListener('focusout', () => setTimeout(pinPage, 300));
function toast(msg) {
  const t = $('#toast'); msg = String(msg); t.textContent = msg;
  t.classList.remove('long'); if (t.offsetHeight > 52) t.classList.add('long'); // больше одной строки → карточка
  t.classList.add('show'); clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove('show'), Math.min(7000, 2200 + msg.length * 45));
}
document.addEventListener('click', e => { if (e.target.id === 'toast') { clearTimeout(toastT); e.target.classList.remove('show'); } });

/* ---------------- Boot ---------------- */
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; if (ui.tab === 'settings') render(); });
window.addEventListener('appinstalled', () => { installEvt = null; toast(tr('Приложение установлено', 'App installed')); });
// Обновления: при возврате в приложение проверяем новую версию; когда она установилась —
// перезагружаемся сами, но не посреди ввода и не при открытом окне (данные всё равно в памяти телефона)
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  const hadSW = !!navigator.serviceWorker.controller;
  let swReg = null, swNew = false;
  navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => {});
  const swReload = () => {
    if (!swNew || document.activeElement?.matches('input, textarea, select') || ui.modals.length || document.getElementById('tour')) return;
    swNew = false; location.reload();
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadSW) { swNew = true; swReload(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { swReg?.update().catch(() => {}); swReload(); } });
}
try { navigator.storage?.persist?.(); } catch {}
applyTheme();
applyStaticText();
render();
if (data.active) keepAwake();
processQueue();
