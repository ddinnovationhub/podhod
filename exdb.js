'use strict';
/* =========================================================
   База упражнений (≈730, на основе открытой free-exercise-db, лицензия Unlicense):
   русские названия + синонимы для поиска, рабочие мышцы (p — основные, s — вспомогательные).
   Картинка упражнения — неоновая карта мышц; для своих упражнений — по группе мышц.
   ========================================================= */
const EXDB_URL = 'exdb/db.json';
let EXDB = null, exdbP = null;
const EXDB_BY = {};
const EQ_NAME = { b: ['штанга', 'barbell'], d: ['гантели', 'dumbbells'], w: ['свой вес', 'bodyweight'], c: ['блок', 'cable'], m: ['тренажёр', 'machine'], k: ['гиря', 'kettlebell'], r: ['резина', 'band'], mb: ['медбол', 'medicine ball'], eb: ['фитбол', 'exercise ball'], ez: ['EZ-гриф', 'EZ bar'], o: ['', ''] };
const EQ_COMMON = { b: 1, d: 1, w: 1, c: 1, m: 1, ez: .6 };

// Стартовая библиотека → записи базы
const LIB_DB = {
  'Жим штанги лёжа': 'Barbell_Bench_Press_-_Medium_Grip', 'Жим гантелей лёжа': 'Dumbbell_Bench_Press', 'Жим штанги на наклонной': 'Barbell_Incline_Bench_Press_-_Medium_Grip',
  'Жим гантелей на наклонной': 'Incline_Dumbbell_Press', 'Отжимания на брусьях': 'Dips_-_Chest_Version', 'Сведение рук в кроссовере': 'Cable_Crossover',
  'Подтягивания': 'Pullups', 'Тяга штанги в наклоне': 'Bent_Over_Barbell_Row', 'Тяга верхнего блока': 'Wide-Grip_Lat_Pulldown',
  'Тяга горизонтального блока': 'Seated_Cable_Rows', 'Тяга гантели одной рукой': 'One-Arm_Dumbbell_Row', 'Становая тяга': 'Barbell_Deadlift',
  'Приседания со штангой': 'Barbell_Squat', 'Жим ногами': 'Leg_Press', 'Румынская тяга': 'Romanian_Deadlift', 'Выпады': 'Dumbbell_Lunges',
  'Болгарские сплит-приседания': 'Split_Squat_with_Dumbbells', 'Разгибания ног': 'Leg_Extensions', 'Сгибания ног': 'Lying_Leg_Curls',
  'Подъёмы на носки': 'Standing_Calf_Raises', 'Жим штанги стоя': 'Standing_Military_Press', 'Жим гантелей сидя': 'Seated_Dumbbell_Press',
  'Махи гантелями в стороны': 'Side_Lateral_Raise', 'Тяга к лицу': 'Face_Pull', 'Подъём штанги на бицепс': 'Barbell_Curl',
  'Подъём гантелей на бицепс': 'Dumbbell_Bicep_Curl', 'Молотки': 'Hammer_Curls', 'Французский жим': 'EZ-Bar_Skullcrusher',
  'Разгибания на блоке': 'Triceps_Pushdown', 'Скручивания': 'Crunches', 'Подъём ног в висе': 'Hanging_Leg_Raise',
};

const exWords = s => norm(s).replace(/[«»"()\-–,./]/g, ' ').split(/\s+/).filter(Boolean);
function exdbPrep(x) {
  EXDB_BY[x.i] = x;
  x._r = exWords(x.r); x._e = exWords(x.e); x._a = exWords(x.a); x._g = exWords(x.g + ' ' + (GROUP_EN[x.g] || ''));
  x._n = norm(x.r);
}
function exdbLoad() {
  return exdbP ||= fetch(EXDB_URL).then(r => r.json()).then(a => { a.forEach(exdbPrep); EXDB = a; exdbLink(); return a; }).catch(() => { exdbP = null; return null; });
}
const exdbGet = id => EXDB_BY[id] || null;


// Привязать упражнения пользователя к базе (один раз)
function exdbLink() {
  if (!EXDB) return;
  let ch = false;
  for (const ex of data.exercises) {
    if (ex.db !== undefined) continue;
    const id = LIB_DB[ex.name] || EXDB.find(x => x._n === norm(ex.name) || norm(x.e) === norm(ex.name))?.i;
    if (id && EXDB_BY[id]) { ex.db = id; ch = true; }
  }
  if (ch) save();
  if (ch || !ui.modals.length) render(); // карты мышц из базы вместо карт по группе
}

/* ---------- Поиск ---------- */
// Слово запроса против слов поля: точное > начало слова > основа (без окончания) > вхождение
function tokScore(t, words) {
  const stem = t.length >= 6 ? t.slice(0, t.length - 2) : t.length >= 5 ? t.slice(0, t.length - 1) : null;
  let best = 0;
  for (const w of words) {
    const s = w === t ? 4 : w.startsWith(t) ? 3 : stem && w.startsWith(stem) ? 2.2 : t.length >= 4 && w.includes(t) ? 1 : 0;
    if (s > best) best = s;
    if (best === 4) break;
  }
  return best;
}
function exSearch(q, limit = 20) {
  if (!EXDB) return [];
  const toks = exWords(q);
  if (!toks.length) return [];
  const res = [];
  for (const x of EXDB) {
    let sc = 0, ok = true;
    for (const t of toks) {
      const s = Math.max(tokScore(t, x._r) * 1.25, tokScore(t, x._a), tokScore(t, x._e) * .9, tokScore(t, x._g) * .7);
      if (!s) { ok = false; break; }
      sc += s;
    }
    if (!ok) continue;
    if (x._r[0]?.startsWith(toks[0].slice(0, 4))) sc += 2;      // название начинается с запроса
    sc += Math.max(0, 6 - x._r.length) * .25;                    // короткое = базовое упражнение
    sc += (EQ_COMMON[x.q] || 0) * .8 + (x.l === 'b' ? .5 : x.l === 'i' ? .2 : 0);
    res.push([sc, x]);
  }
  return res.sort((a, b) => b[0] - a[0]).slice(0, limit).map(r => r[1]);
}
const exdbName = x => isEn() ? x.e : x.r;
const exdbSub = x => [groupName(x.g), (EQ_NAME[x.q] || EQ_NAME.o)[isEn() ? 1 : 0]].filter(Boolean).join(' · ');

// Подсказки из базы для поиска (подбор в день/тренировку и библиотека)
function exdbSection(q, mode) {
  if (!q.trim()) return '';
  if (!EXDB) { exdbLoad().then(() => exdbRefresh()); return `<div class="muted small" style="margin:8px 4px">${tr('Ищу в базе…', 'Searching the database…')}</div>`; }
  const mine = new Set(data.exercises.flatMap(e => [e.db, norm(e.name)]));
  const list = exSearch(q, 24).filter(x => !mine.has(x.i) && !mine.has(x._n)).slice(0, 15);
  if (!list.length) return '';
  return `<div class="group-label">${tr('Из базы упражнений', 'From the exercise database')}</div><div class="list">${list.map(x =>
    `<button class="row exdb-row" data-action="exdb-add" data-db="${x.i}" data-mode="${mode}"><img class="thumb" src="${exImg({ db: x.i }, true)}" alt=""><div class="grow"><div class="title">${esc(exdbName(x))}</div><div class="sub">${esc(exdbSub(x))}</div></div><span class="add-ic">${ICON.plus}</span></button>`).join('')}</div>`;
}
/* ---------- Описание техники (подгружается при открытии упражнения) ---------- */
let EXDESC = null, exdescP = null;
const exdescLoad = () => exdescP ||= fetch('exdb/desc.json').then(r => r.json()).then(d => (EXDESC = d)).catch(() => { exdescP = null; return null; });
// Шаги техники на языке интерфейса; нет описания — пусто (блок не показываем)
function exDescHtml(ex) {
  if (!ex?.db) return '';
  if (!EXDESC) { exdescLoad().then(() => { const el = document.getElementById('ex-desc'); if (el && EXDESC) el.innerHTML = exDescHtml(ex); }); return ''; }
  const steps = EXDESC[ex.db]?.[isEn() ? 'e' : 'r'];
  return steps?.length ? `<div class="ex-desc"><h4>${tr('Техника', 'How to')}</h4><ol>${steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol></div>` : '';
}
function exdbRefresh() {
  const pq = document.getElementById('pick-q'), lq = document.getElementById('lib-q');
  if (pq && document.getElementById('pick-list')) document.getElementById('pick-list').innerHTML = pickList(pq.value);
  if (lq && document.getElementById('lib-list')) {
    const m = ui.modals[ui.modals.length - 1];
    document.getElementById('lib-list').innerHTML = m?.tab === 'all' ? exdbAll(lq.value, m.g || '') : libList(lq.value);
    exdbMore();
  }
}
/* ---------- Библиотека → «Все упражнения»: вся база, группы, поиск ----------
   Строки рисуются порциями по мере прокрутки — карты мышц строятся только для видимых. */
let exdbAllList = [], exdbAllN = 0, exdbIO = null;
const EXDB_CHUNK = 40;
const exdbAllRow = (x, mine) => `<button class="row exdb-row" data-action="dbex-open" data-db="${x.i}"><img class="thumb" src="${exImg({ db: x.i }, true)}" alt="" loading="lazy"><div class="grow"><div class="title">${esc(exdbName(x))}</div><div class="sub">${esc(exdbSub(x))}</div></div>${mine.has(x.i) ? `<span class="mine-ic" title="${tr('В моих', 'In my exercises')}">${ICON.check}</span>` : ICON.chev}</button>`;
function exdbAll(q, g) {
  if (!EXDB) { exdbLoad().then(() => exdbRefresh()); return `<div class="muted small" style="margin:8px 4px">${tr('Загружаю базу…', 'Loading the database…')}</div>`; }
  let list = q.trim() ? exSearch(q, 400) : EXDB.slice().sort((a, b) => exdbName(a).localeCompare(exdbName(b), lang()));
  if (g) list = list.filter(x => x.g === g);
  exdbAllList = list; exdbAllN = Math.min(EXDB_CHUNK, list.length);
  if (!list.length) return `<div class="empty">${tr('Ничего не найдено', 'Nothing found')}</div>`;
  const mine = new Set(data.exercises.map(e => e.db));
  return `<div class="muted small lib-count">${list.length} ${pl(list.length, ['упражнение', 'упражнения', 'упражнений'], ['exercise', 'exercises'])}</div><div class="list" id="lib-all">${list.slice(0, exdbAllN).map(x => exdbAllRow(x, mine)).join('')}</div>${exdbAllN < list.length ? '<div class="lib-more" id="lib-more"></div>' : ''}`;
}
// Догружать следующую порцию, когда низ списка близко
function exdbMore() {
  exdbIO?.disconnect(); exdbIO = null;
  const m = document.getElementById('lib-more'); if (!m) return;
  exdbIO = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    const box = document.getElementById('lib-all'); if (!box) return exdbIO.disconnect();
    const mine = new Set(data.exercises.map(e => e.db)), n = Math.min(exdbAllN + EXDB_CHUNK, exdbAllList.length);
    box.insertAdjacentHTML('beforeend', exdbAllList.slice(exdbAllN, n).map(x => exdbAllRow(x, mine)).join(''));
    exdbAllN = n;
    if (n >= exdbAllList.length) { exdbIO.disconnect(); m.remove(); }
  }, { root: m.closest('.sheet-body'), rootMargin: '600px 0px' });
  exdbIO.observe(m);
}
// Создать упражнение пользователя из записи базы
function exdbCreate(dbId) {
  const x = EXDB_BY[dbId]; if (!x) return null;
  const ex = { id: uid(), name: x.r, en: x.e, group: x.g, db: x.i };
  data.exercises.push(ex); save();
  return ex;
}

// База нужна сразу: привязка существующих упражнений к карте мышц
exdbLoad();
