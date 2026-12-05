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

/* ---------- Неоновая карта мышц (картинка упражнения) ----------
   Рабочие мышцы светятся лаймом, вспомогательные — приглушённо. */
const MM = { // левая половина (x<=0); y: 0 — макушка, 300 — стопы
  front: {
    ne: [[-8,40],[8,40],[10,54],[-10,54]],
    tp: [[-10,50],[-30,57],[-14,59]],
    sh: [[-31,58],[-46,62],[-53,80],[-47,97],[-39,84],[-35,67]],
    ch: [[-3,62],[-29,61],[-37,69],[-38,85],[-30,100],[-14,104],[-3,100]],
    bi: [[-40,88],[-48,99],[-54,121],[-51,131],[-45,124],[-41,105]],
    fa: [[-51,135],[-57,141],[-61,169],[-59,185],[-53,185],[-49,160],[-47,139]],
    ab: [[-3,106],[-14,106],[-15,121],[-3,121]], ab2: [[-3,124],[-15,124],[-15,139],[-3,139]], ab3: [[-3,142],[-15,142],[-14,156],[-3,156]], ab4: [[-3,159],[-13,159],[-8,174],[-3,177]],
    ob: [[-17,106],[-31,103],[-35,130],[-32,155],[-17,168],[-18,140]],
    abd: [[-33,158],[-38,168],[-39,188],[-33,178]],
    qu: [[-18,174],[-35,172],[-40,196],[-36,226],[-28,238],[-20,236],[-14,214],[-12,190]],
    ad: [[-4,176],[-15,176],[-11,193],[-13,214],[-7,206],[-3,188]],
    ca: [[-30,250],[-37,262],[-35,286],[-29,292],[-21,292],[-19,262],[-21,250]],
  },
  back: {
    ne: [[-8,40],[8,40],[10,54],[-10,54]],
    tp: [[0,40],[-10,50],[-32,58],[-20,66],[-8,84],[0,94]],
    sh: [[-33,58],[-46,62],[-53,80],[-47,95],[-39,81],[-31,66]],
    mb: [[-7,86],[-19,68],[-31,63],[-36,75],[-27,96],[-7,104]],
    la: [[-27,99],[-37,78],[-39,94],[-35,124],[-25,144],[-12,141],[-9,122],[-9,107]],
    lb: [[-2,108],[-7,109],[-10,140],[-13,160],[-2,164]],
    tr: [[-40,88],[-48,99],[-54,121],[-51,131],[-45,124],[-41,105]],
    fa: [[-51,135],[-57,141],[-61,169],[-59,185],[-53,185],[-49,160],[-47,139]],
    gl: [[-2,166],[-16,161],[-34,165],[-38,183],[-30,199],[-12,199],[-2,191]],
    hm: [[-12,202],[-34,200],[-38,215],[-32,236],[-22,240],[-14,228],[-10,213]],
    ad: [[-3,197],[-10,201],[-10,223],[-4,213]],
    ca: [[-22,245],[-34,249],[-38,267],[-30,289],[-22,291],[-18,267]],
  },
};
const MM_DIM = { hands: [[-59,188],[-52,188],[-50,203],[-58,204]], knee: [[-28,239],[-19,239],[-19,248],[-29,248]], foot: [[-29,295],[-19,295],[-15,303],[-31,303]] };
const MM_KEY = { ab2: 'ab', ab3: 'ab', ab4: 'ab', ob: 'ab' };
function mmPoly(pts, mirror, cls) {
  const s = pts.map(([x, y]) => `${mirror ? -x : x},${y}`).join(' ');
  return `<polygon points="${s}" class="${cls}"/>`;
}
function mmFigure(view, ox, pri, sec) {
  let out = `<g transform="translate(${ox},10)"><ellipse cx="0" cy="21" rx="14" ry="18" class="d"/>`;
  for (const [k, pts] of Object.entries({ ...MM[view], ...MM_DIM })) {
    const m = MM_KEY[k] || k, cls = pri.includes(m) ? 'p' : sec.includes(m) ? 's' : 'd';
    const center = k === 'ne';
    out += mmPoly(pts, false, cls) + (center ? '' : mmPoly(pts, true, cls));
  }
  return out + `<text x="0" y="322" class="t">${view === 'front' ? 'FRONT' : 'BACK'}</text></g>`;
}
// Палитры карты: тёмная — неон на графите; светлая — насыщенный лайм на светло-сером
const MM_PAL = {
  dark: { bg0: '#18202b', bg1: '#07090c', grid: '#ffffff', gridO: '.035', d: '#1b2430', dS: '#3a4858', s: '#D4FF3A', sO: '.32', p0: '#E9FF7A', p1: '#B8F000', pS: '#F4FFC2', glow: 4, t: '#5d6b7b' },
  light: { bg0: '#FFFFFF', bg1: '#E7EAE2', grid: '#0B0B0D', gridO: '.045', d: '#D9DED4', dS: '#AEB6A8', s: '#8CBE00', sO: '.38', p0: '#C6F21A', p1: '#86B800', pS: '#5E8500', glow: 2.5, t: '#9AA294' },
};
const mmDark = () => { const t = data.settings.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
function muscleSvg(pri = [], sec = [], one, theme = 'dark') { // one: 'front' | 'back' — одна фигура (миниатюра)
  const W = one ? 340 : 480, C = MM_PAL[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 340">
<defs><radialGradient id="bg" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="${C.bg0}"/><stop offset="1" stop-color="${C.bg1}"/></radialGradient>
<pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${C.grid}" stroke-opacity="${C.gridO}"/></pattern>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${C.glow}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.p0}"/><stop offset="1" stop-color="${C.p1}"/></linearGradient></defs>
<style>.d{fill:${C.d};stroke:${C.dS};stroke-width:.8}.s{fill:${C.s};fill-opacity:${C.sO};stroke:${C.s};stroke-opacity:.7;stroke-width:.8}.p{fill:url(#hp);stroke:${C.pS};stroke-width:.9;filter:url(#glow)}.t{fill:${C.t};font:600 9px -apple-system,Segoe UI,sans-serif;letter-spacing:2px;text-anchor:middle}</style>
<rect width="${W}" height="340" fill="url(#bg)"/><rect width="${W}" height="340" fill="url(#grid)"/>
${one ? mmFigure(one, 170, pri, sec) : mmFigure('front', 140, pri, sec) + mmFigure('back', 340, pri, sec)}</svg>`;
}

// Своё упражнение вне базы — карта по группе мышц
const G_MUS = { 'Грудь': [['ch'], ['sh', 'tr']], 'Спина': [['la', 'mb'], ['bi', 'lb']], 'Ноги': [['qu', 'gl', 'hm'], ['ca']], 'Плечи': [['sh'], ['tp', 'tr']], 'Руки': [['bi', 'tr'], ['fa']], 'Пресс': [['ab'], []], 'Другое': [[], []] };
const MM_BACK = new Set(['la', 'mb', 'lb', 'tr', 'gl', 'hm']), MM_FRONT = new Set(['ch', 'bi', 'ab', 'qu', 'abd']);
const mmCache = new Map();
function musclesOf(ex) {
  const x = ex?.db && EXDB_BY[ex.db];
  if (x?.p?.length) return [x.p, x.s || []];
  return G_MUS[ex?.group] || G_MUS['Другое'];
}
function mmUri(pri, sec, thumb) {
  let one;
  let vb;
  if (thumb) {
    const b = pri.filter(m => MM_BACK.has(m)).length, f = pri.filter(m => MM_FRONT.has(m)).length; one = b > f ? 'back' : 'front';
    // миниатюра: квадрат 210 вокруг рабочих мышц, чтобы фигура была крупнее
    const ys = Object.entries(MM[one]).filter(([k]) => pri.includes(MM_KEY[k] || k)).flatMap(([, pts]) => pts.map(p => p[1] + 10));
    const cy = ys.length ? (Math.min(...ys) + Math.max(...ys)) / 2 : 150;
    vb = `65 ${Math.round(Math.max(0, Math.min(130, cy - 105)))} 210 210`;
  }
  const th = mmDark() ? 'dark' : 'light', k = pri.join() + '|' + sec.join() + '|' + (vb || '') + '|' + th;
  if (!mmCache.has(k)) { let svg = muscleSvg(pri, sec, one, th).replace(/\n/g, ''); if (vb) svg = svg.replace('viewBox="0 0 340 340"', `viewBox="${vb}"`); mmCache.set(k, 'data:image/svg+xml,' + encodeURIComponent(svg)); }
  return mmCache.get(k);
}
const MM_NAME = { ch: ['грудь', 'chest'], sh: ['плечи', 'shoulders'], bi: ['бицепс', 'biceps'], tr: ['трицепс', 'triceps'], fa: ['предплечья', 'forearms'], ab: ['пресс', 'abs'], la: ['широчайшие', 'lats'], mb: ['середина спины', 'mid back'], lb: ['поясница', 'lower back'], tp: ['трапеции', 'traps'], qu: ['квадрицепсы', 'quads'], hm: ['бицепс бедра', 'hamstrings'], gl: ['ягодицы', 'glutes'], ca: ['икры', 'calves'], ad: ['приводящие', 'adductors'], abd: ['отводящие', 'abductors'], ne: ['шея', 'neck'] };
function exMuscles(ex) { return musclesOf(ex)[0].map(m => (MM_NAME[m] || [m, m])[isEn() ? 1 : 0]).join(', '); }
// thumb = true — одна фигура (для строк списка)
function exImg(ex, thumb) { const [p, s] = musclesOf(ex); return mmUri(p, s, thumb); }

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
    `<button class="row exdb-row" data-action="exdb-add" data-db="${x.i}" data-mode="${mode}"><img class="thumb" src="${mmUri(x.p || [], x.s || [], true)}" alt=""><div class="grow"><div class="title">${esc(exdbName(x))}</div><div class="sub">${esc(exdbSub(x))}</div></div><span class="add-ic">${ICON.plus}</span></button>`).join('')}</div>`;
}
function exdbRefresh() {
  const pq = document.getElementById('pick-q'), lq = document.getElementById('lib-q');
  if (pq && document.getElementById('pick-list')) document.getElementById('pick-list').innerHTML = pickList(pq.value);
  if (lq && document.getElementById('lib-list')) document.getElementById('lib-list').innerHTML = libList(lq.value);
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
