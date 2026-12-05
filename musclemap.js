'use strict';
/* =========================================================
   Карта мышц: анатомический силуэт (body.js) + подсветка рабочих мышц.
   Детализация сверх исходных зон: грудь — верх/середина/низ, дельты —
   передняя/средняя/задняя, спина — широчайшие/середина.
   Основные мышцы светятся, вспомогательные приглушены.
   В фокус-режиме и в карточке упражнения карта приближается к рабочей зоне.
   ========================================================= */

// Коды мышц: детальные + обобщающие (ch = вся грудь, sh = все дельты)
const MM_ALIAS = { ch: ['chu', 'chm', 'chl'], sh: ['dfa', 'dsi', 'dre'], ob: ['ab'] };
const mmExpand = a => [...new Set(a.flatMap(k => MM_ALIAS[k] || [k]))];
const MM_NAME = {
  chu: ['верх груди', 'upper chest'], chm: ['середина груди', 'mid chest'], chl: ['низ груди', 'lower chest'], ch: ['грудь', 'chest'],
  dfa: ['передняя дельта', 'front delts'], dsi: ['средняя дельта', 'side delts'], dre: ['задняя дельта', 'rear delts'], sh: ['плечи', 'shoulders'],
  bi: ['бицепс', 'biceps'], tr: ['трицепс', 'triceps'], fa: ['предплечья', 'forearms'], ab: ['пресс', 'abs'], la: ['широчайшие', 'lats'],
  mb: ['середина спины', 'mid back'], lb: ['поясница', 'lower back'], tp: ['трапеции', 'traps'], qu: ['квадрицепсы', 'quads'],
  hm: ['бицепс бедра', 'hamstrings'], gl: ['ягодицы', 'glutes'], ca: ['икры', 'calves'], ad: ['приводящие', 'adductors'], abd: ['отводящие', 'abductors'], ne: ['шея', 'neck'],
};

/* ---------- Уточнение мышц по названию упражнения ----------
   В исходной базе грудь и плечи — по одной мышце; здесь акцент по типу движения. */
function mmRefine(name, p, s) {
  const n = ' ' + String(name || '').toLowerCase().replace(/ё/g, 'е') + ' ';
  const has = re => re.test(n);
  p = [...p]; s = [...s];
  const swap = (arr, from, to) => { const i = arr.indexOf(from); if (i >= 0) arr.splice(i, 1, ...to.filter(x => !arr.includes(x))); };
  const addS = a => a.forEach(x => { if (!p.includes(x) && !s.includes(x)) s.push(x); });
  // --- Грудь ---
  const pushup = has(/push.?up|отжиман(?!.*брус)/);
  const upper = pushup ? has(/decline|ноги на|ногами на/) : has(/incline|наклонн|под углом|low.?cable|low.?pulley|нижн[а-яa-z]* блок|снизу вверх|landmine|svend|reverse.?grip bench|обратн[а-яa-z]* хват/);
  const lower = pushup ? has(/incline|руки на/) : has(/decline|вниз головой|негатив[а-яa-z]* наклон|dip|брус|high.?cable|high.?pulley|верхн[а-яa-z]* блок|сверху вниз/);
  const fly = has(/fly|flye|crossover|кроссовер|разведен|сведен|pec.?deck|butterfly|бабочк/);
  const chestP = upper ? ['chu'] : lower ? ['chl'] : ['chm'];
  const chestS = upper ? ['chm'] : lower ? ['chm'] : fly ? ['chu', 'chl'] : ['chu', 'chl'];
  if (p.includes('ch')) { swap(p, 'ch', chestP); addS(chestS); }
  if (s.includes('ch')) swap(s, 'ch', upper ? ['chu'] : lower ? ['chl'] : ['chm']);
  // --- Дельты ---
  const rear = has(/rear|reverse.?fly|reverse.?flye|face.?pull|тяга к лицу|задн[а-яa-z]* дельт|bent.?over.?(lateral|raise|dumbbell.?raise)|разведени[а-яa-z]* в наклоне|махи в наклоне|posterior/);
  const side = !rear && has(/lateral|side.?raise|side.?lateral|upright.?row|в стороны|протяжк|тяга к подбородку|средн[а-яa-z]* дельт/);
  const front = !rear && !side && has(/front.?(raise|plate|dumbbell|cable|barbell)|перед собой|передн[а-яa-z]* дельт/);
  if (p.includes('sh')) {
    swap(p, 'sh', rear ? ['dre'] : side ? ['dsi'] : front ? ['dfa'] : ['dfa', 'dsi']);
    if (rear) addS(['mb', 'tp']); else if (side) addS(['tp']);
  }
  if (s.includes('sh')) {
    const backWork = p.some(x => ['la', 'mb', 'tp'].includes(x));
    swap(s, 'sh', backWork ? ['dre'] : ['dfa']);
  }
  return [mmExpand(p), mmExpand(s).filter(x => !mmExpand(p).includes(x))];
}

// Своё упражнение вне базы — по группе мышц (+ уточнение по названию)
const G_MUS = { 'Грудь': [['ch'], ['sh', 'tr']], 'Спина': [['la', 'mb'], ['bi', 'lb']], 'Ноги': [['qu', 'gl', 'hm'], ['ca']], 'Плечи': [['sh'], ['tp', 'tr']], 'Руки': [['bi', 'tr'], ['fa']], 'Пресс': [['ab'], []], 'Другое': [[], []] };
const mmMusCache = new Map();
function musclesOf(ex) {
  const x = ex?.db && typeof EXDB_BY !== 'undefined' && EXDB_BY[ex.db];
  const key = x ? 'db:' + x.i : 'g:' + (ex?.group || '') + ':' + (ex?.name || '') + ':' + (ex?.en || '');
  if (mmMusCache.has(key)) return mmMusCache.get(key);
  const r = x?.p?.length ? mmRefine(x.e + ' ' + x.r, x.p, x.s || []) : mmRefine((ex?.name || '') + ' ' + (ex?.en || ''), ...(G_MUS[ex?.group] || G_MUS['Другое']));
  mmMusCache.set(key, r);
  return r;
}
function exMuscles(ex, which = 0) { return musclesOf(ex)[which].map(m => (MM_NAME[m] || [m, m])[isEn() ? 1 : 0]).join(', '); }

/* ---------- Куски силуэта с привязкой к кодам мышц ----------
   Делятся по рамке исходной зоны (её считаем один раз через getBBox). */
const MM_SLUG = { trapezius: 'tp', biceps: 'bi', triceps: 'tr', forearm: 'fa', abs: 'ab', obliques: 'ab', 'lower-back': 'lb', quadriceps: 'qu', hamstring: 'hm', gluteal: 'gl', adductors: 'ad', calves: 'ca', neck: 'ne' };
let MM_PIECES = null;
function mmPieces() {
  if (MM_PIECES) return MM_PIECES;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;visibility:hidden;pointer-events:none');
  document.body.appendChild(svg);
  const bb = d => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); const b = p.getBBox(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
  const out = [];
  for (const view of ['front', 'back']) {
    const cx = view === 'front' ? 362 : 1086;
    for (const e of BODY[view]) {
      const paths = [...(e.l || []), ...(e.r || []), ...(e.c || [])];
      if (e.slug === 'upper-back') {
        // самый высокий кусок с каждой стороны — широчайшие, остальные — середина спины
        for (const side of [e.l || [], e.r || []]) {
          const bs = side.map(bb), tall = bs.reduce((m, b, i) => b.h > bs[m].h ? i : m, 0);
          side.forEach((d, i) => out.push({ view, d, codes: [i === tall ? 'la' : 'mb'], b: bs[i] }));
        }
      } else if (e.slug === 'chest') {
        for (const d of paths) {
          const b = bb(d);
          [['chu', 0, .4], ['chm', .4, .72], ['chl', .72, 1.02]].forEach(([code, a, z]) =>
            out.push({ view, d, codes: [code], b: { x: b.x, y: b.y + b.h * a, w: b.w, h: b.h * (z - a) }, clip: [b.x - 5, b.y + b.h * a, b.w + 10, b.h * (z - a)] }));
        }
      } else if (e.slug === 'deltoids') {
        for (const d of paths) {
          const b = bb(d), k = view === 'front' ? .55 : .62, codes = view === 'front' ? ['dfa', 'dsi'] : ['dre', 'dsi'];
          const wIn = b.w * k, rightOfCenter = b.x + b.w / 2 > cx; // внутренняя часть — ближе к центру тела
          const innerX = rightOfCenter ? b.x : b.x + b.w - wIn, outerX = rightOfCenter ? b.x + wIn : b.x;
          out.push({ view, d, codes: [codes[0]], b: { x: innerX, y: b.y, w: wIn, h: b.h }, clip: [innerX, b.y - 5, wIn, b.h + 10] });
          out.push({ view, d, codes: [codes[1]], b: { x: outerX, y: b.y, w: b.w - wIn, h: b.h }, clip: [outerX, b.y - 5, b.w - wIn, b.h + 10] });
        }
      } else {
        const code = MM_SLUG[e.slug] || null;
        // трапеция со спины — это и средняя часть спины (вместе с ромбовидными)
        const codes = code ? (view === 'back' && code === 'tp' ? ['tp', 'mb'] : [code]) : null;
        for (const d of paths) out.push({ view, d, codes, b: code ? bb(d) : null });
      }
    }
  }
  svg.remove();
  return MM_PIECES = out;
}

/* ---------- SVG ---------- */
const MM_PAL = {
  dark: { bg0: '#18202b', bg1: '#07090c', o: '#141a22', oS: '#2c3744', d: '#1e2734', line: '#0b0f15', s: '#D4FF3A', sO: '.38', p0: '#F0FF8A', p1: '#B8F000', glow: 12 },
  light: { bg0: '#FFFFFF', bg1: '#E7EAE2', o: '#ECEFE8', oS: '#C9CFC2', d: '#DDE2D7', line: '#F7F8F4', s: '#8CBE00', sO: '.42', p0: '#C6F21A', p1: '#7FB000', glow: 6 },
};
const mmDark = () => { const t = data.settings.theme; return t === 'dark' || (t !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches); };
const MM_FULL = [-264, 40, 1976, 1400]; // весь рост, спереди и сзади; пропорции карточки 480:340
function mmSvg(pri, sec, vb, th) {
  const C = MM_PAL[th], P = new Set(pri), S = new Set(sec);
  let defs = '', dim = '', sP = '', pP = '', k = 0;
  for (const pc of mmPieces()) {
    const lvl = pc.codes?.some(c => P.has(c)) ? 'p' : pc.codes?.some(c => S.has(c)) ? 's' : 'd';
    let cp = '';
    if (pc.clip) { k++; defs += `<clipPath id="k${k}"><rect x="${pc.clip[0]}" y="${pc.clip[1]}" width="${pc.clip[2]}" height="${pc.clip[3]}"/></clipPath>`; cp = ` clip-path="url(#k${k})"`; }
    const el = `<path d="${pc.d}"${cp}/>`;
    if (lvl === 'p') pP += el; else if (lvl === 's') sP += el; else dim += el;
  }
  const [x, y, w, h] = vb;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" preserveAspectRatio="xMidYMid slice"><defs>`
    + `<radialGradient id="bg" cx="50%" cy="42%" r="75%"><stop offset="0" stop-color="${C.bg0}"/><stop offset="1" stop-color="${C.bg1}"/></radialGradient>`
    + `<linearGradient id="hp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${C.p0}"/><stop offset="1" stop-color="${C.p1}"/></linearGradient>`
    + `<filter id="gl" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${C.glow}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>${defs}</defs>`
    + `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#bg)"/>`
    + `<g fill="${C.o}" stroke="${C.oS}" stroke-width="4">${BODY.outline.map(d => `<path d="${d}"/>`).join('')}</g>`
    + `<g fill="${C.d}" stroke="${C.line}" stroke-width="3" stroke-linejoin="round">${dim}</g>`
    + `<g fill="${C.s}" fill-opacity="${C.sO}" stroke="${C.line}" stroke-width="3">${sP}</g>`
    + `<g fill="url(#hp)" stroke="${C.line}" stroke-width="3" filter="url(#gl)">${pP}</g></svg>`;
}

// Рамка рабочей зоны: вид с большей площадью основных мышц; null — нет основных
function mmZone(pri) {
  const pcs = mmPieces().filter(pc => pc.b && pc.codes?.some(c => pri.includes(c)));
  if (!pcs.length) return null;
  const area = v => pcs.filter(pc => pc.view === v).reduce((a, pc) => a + pc.b.w * pc.b.h, 0);
  const view = area('back') > area('front') ? 'back' : 'front';
  const vs = pcs.filter(pc => pc.view === view);
  const x0 = Math.min(...vs.map(p => p.b.x)), y0 = Math.min(...vs.map(p => p.b.y));
  const x1 = Math.max(...vs.map(p => p.b.x + p.b.w)), y1 = Math.max(...vs.map(p => p.b.y + p.b.h));
  return { view, x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

const mmCache = new Map();
function mmUri(pri, sec, thumb) {
  const th = mmDark() ? 'dark' : 'light', key = pri.join() + '|' + sec.join() + '|' + (thumb ? 't' : 'f') + th;
  if (mmCache.has(key)) return mmCache.get(key);
  let vb = MM_FULL;
  if (thumb) { // квадрат вокруг рабочей зоны
    const z = mmZone(pri) || { x: 230, y: 190, w: 264, h: 300 };
    const side = Math.max(380, Math.max(z.w, z.h) * 1.35), cx = z.x + z.w / 2, cy = z.y + z.h / 2;
    vb = [Math.round(cx - side / 2), Math.round(cy - side / 2), Math.round(side), Math.round(side)];
  }
  const uri = 'data:image/svg+xml,' + encodeURIComponent(mmSvg(pri, sec, vb, th));
  mmCache.set(key, uri);
  return uri;
}
// thumb = true — крупный план рабочей зоны (миниатюры в списках)
function exImg(ex, thumb) { const [p, s] = musclesOf(ex); return mmUri(p, s, thumb); }

/* ---------- Большая карта с приближением к рабочей зоне ----------
   Сначала весь рост, затем плавный «наезд» на зону. Кнопка — весь рост / крупно. */
const mmView = {}; // ключ карты → 'full' | 'zoom' (что показано сейчас)
function mmZoomVars(ex, topBias = .5) {
  const z = mmZone(musclesOf(ex)[0]); if (!z) return null;
  const [X, Y, W, H] = MM_FULL;
  const pad = 1.7, s = Math.min(3, Math.max(1.4, Math.min(W / (z.w * pad), H / (z.h * pad))));
  const cx = (z.x + z.w / 2 - X) / W, cy = (z.y + z.h / 2 - Y) / H;
  return { cx, cy, s, ty: topBias };
}
/* Чёткость: картинка сразу свёрстана в размере крупного плана (SVG растрируется в полном разрешении),
   а «весь рост» — это её уменьшение трансформацией. Растягивать растр не приходится — нет зерна. */
function mmGeom(z) {
  const f = v => (v * 100).toFixed(3) + '%';
  return `left:${f(.5 - z.cx * z.s)};top:${f(z.ty - z.cy * z.s)};width:${f(z.s)};height:${f(z.s)};--zf:translate(${f(z.cx - .5 / z.s)},${f(z.cy - z.ty / z.s)}) scale(${(1 / z.s).toFixed(4)})`;
}
function mmHero(ex, key, { topBias = .5, cls = '' } = {}) {
  const z = mmZoomVars(ex, topBias), st = mmView[key];
  return `<div class="mm-hero ${cls}${z && st === 'zoom' ? ' zoom now' : ''}" data-mmk="${esc(key)}" data-z="${z ? 1 : ''}">
    <img class="mm-img" src="${exImg(ex)}" alt="${esc(exMuscles(ex))}" style="${z ? mmGeom(z) : ''}">
    ${z ? `<button class="mm-toggle" data-action="mm-toggle" aria-label="${tr('Весь рост или крупный план', 'Full body or close-up')}">${st === 'zoom' ? tr('Всё тело', 'Full body') : tr('Крупно', 'Close-up')}</button>` : ''}
  </div>`;
}
// Новые карты: показать весь рост и через мгновение приблизить зону
function mmArm(root = document) {
  root.querySelectorAll('.mm-hero[data-z="1"]:not([data-armed])').forEach(el => {
    el.dataset.armed = '1';
    const k = el.dataset.mmk;
    if (mmView[k] === 'full' || mmView[k] === 'zoom') return; // уже видели — состояние восстановлено разметкой
    mmView[k] = 'zoom';
    const go = () => { el.classList.add('zoom'); const b = el.querySelector('.mm-toggle'); if (b) b.textContent = tr('Всё тело', 'Full body'); };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.classList.add('now'); go(); } else setTimeout(go, 450);
  });
}
new MutationObserver(() => mmArm()).observe(document.documentElement, { childList: true, subtree: true });
document.addEventListener('click', e => {
  const b = e.target.closest('[data-action="mm-toggle"]'); if (!b) return;
  e.stopPropagation();
  const el = b.closest('.mm-hero'), k = el.dataset.mmk, z = !el.classList.contains('zoom');
  el.classList.remove('now'); el.classList.toggle('zoom', z); mmView[k] = z ? 'zoom' : 'full';
  b.textContent = z ? tr('Всё тело', 'Full body') : tr('Крупно', 'Close-up');
}, true);
