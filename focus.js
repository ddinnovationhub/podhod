'use strict';
/* =========================================================
   Фокус-режим тренировки.
   Текущее упражнение — на весь экран, сверху неоновая карта рабочих мышц.
   Потянуть вниз: короткий потяг и отпустить — карточка возвращается;
   дальше порога — сворачивается в список (обзор), где можно спокойно листать.
   Тап по строке списка — раскрыть это упражнение.
   Свайп влево/вправо (или стрелки на карте, точки сверху) — соседнее упражнение.
   ========================================================= */
const focusOn = () => {
  const v = data.settings.focus;
  return v === undefined ? !navigator.webdriver : v !== false; // автотесты по умолчанию — классический список
};
const fDone = it => it.sets.length && it.sets.every(s => s.done);
function fIndex() {
  const a = data.active; if (!a?.items.length) return -1;
  if (!(ui.fIdx >= 0 && ui.fIdx < a.items.length)) { const k = a.items.findIndex(it => !fDone(it)); ui.fIdx = k < 0 ? 0 : k; }
  return ui.fIdx;
}
const fShown = () => focusOn() && data.active && ui.tab === 'today' && data.active.items.length && ui.fOpen !== false && !ui.modals.length;

/* ---------- Список-обзор (вместо полных карточек, когда включён фокус) ---------- */
function focusList() {
  const a = data.active, cur = fIndex();
  return `<div class="fx-list">${a.items.map((it, i) => {
    const ex = exById(it.exId), done = it.sets.filter(s => s.done).length, rec = getRec(it.exId, it.plan);
    return `<button class="fx-row${fDone(it) ? ' done' : ''}${i === cur ? ' cur' : ''}" id="fxr-${i}" data-action="focus-open" data-i="${i}">
      <img class="thumb" src="${ext('exImg', ex, true)}" alt="">
      <div class="grow"><b>${esc(nameOf(ex))}</b><span>${[it.plan ? planLabel(it.plan) : '', rec ? `${tr('цель', 'target')} ${wLabel(it.exId, rec.w)} × ${rec.r ?? '—'}` : ''].filter(Boolean).join(' · ')}</span></div>
      <span class="fx-dots" aria-label="${done}/${it.sets.length}">${it.sets.map(s => `<i class="${s.done ? 'on' : ''}"></i>`).join('')}</span>
    </button>`;
  }).join('')}</div>`;
}

/* ---------- Экран упражнения ---------- */
function renderFocus() {
  const root = document.getElementById('focus-root'); if (!root) return;
  document.body.classList.toggle('focus-mode', !!(focusOn() && data.active && ui.tab === 'today'));
  if (!fShown()) { root.innerHTML = ''; return; }
  const a = data.active, i = fIndex(), it = a.items[i], ex = exById(it.exId);
  const prevScroll = document.getElementById('f-scroll')?.scrollTop || 0;
  const n = a.items.length, allDone = a.items.every(fDone), thisDone = fDone(it);
  const prev = i > 0 ? a.items[i - 1] : null, next = i < n - 1 ? a.items[i + 1] : null;
  // Подсказка про свайп: когда упражнение выполнено — к следующему невыполненному
  const todo = a.items.findIndex((x, k) => k !== i && !fDone(x));
  const hint = thisDone && !allDone && todo >= 0
    ? `<div class="f-hint" role="status">${todo > i ? `← ${tr('Смахните влево — дальше:', 'Swipe left — next:')}` : `→ ${tr('Смахните вправо — осталось:', 'Swipe right — left to do:')}`} <b>${esc(exName(a.items[todo].exId))}</b></div>` : '';
  root.innerHTML = `<div class="focus" id="focus" role="region" aria-label="${esc(nameOf(ex))}">
    <div class="f-bg"></div>
    ${prev ? `<div class="f-peek prev" aria-hidden="true"><span>‹</span><b>${esc(exName(prev.exId))}</b></div>` : ''}
    ${next ? `<div class="f-peek next" aria-hidden="true"><b>${esc(exName(next.exId))}</b><span>›</span></div>` : ''}
    <div class="f-scroll" id="f-scroll">
      <div class="f-grab" aria-hidden="true"><i></i></div>
      <div class="f-top"><span>${tr('Упражнение', 'Exercise')} ${i + 1} ${tr('из', 'of')} ${n}</span><span class="f-clock" id="f-clock">${fmtClock(Date.now() - a.start)}</span></div>
      <div class="f-dots" role="tablist">${a.items.map((x, k) => `<button class="${k === i ? 'cur' : ''}${fDone(x) ? ' done' : ''}" data-action="focus-open" data-i="${k}" role="tab" aria-selected="${k === i}" aria-label="${esc(exName(x.exId))}"><i></i></button>`).join('')}</div>
      <div class="f-hero">${ext('mmHero', ex, 'f:' + it.exId, { topBias: .34 })}
        <button class="f-x" data-action="focus-close" aria-label="${tr('Показать список упражнений', 'Show exercise list')}">${ICON.x}</button>
        ${prev ? `<button class="f-nav prev" data-action="focus-go" data-d="-1" aria-label="${tr('Предыдущее упражнение', 'Previous exercise')}">‹</button>` : ''}
        ${next ? `<button class="f-nav next" data-action="focus-go" data-d="1" aria-label="${tr('Следующее упражнение', 'Next exercise')}">›</button>` : ''}
        <div class="f-title"><h2>${esc(nameOf(ex))}</h2>${(m => m ? `<span>${esc(m)}</span>` : '')(ext('exMuscles', ex))}</div>
      </div>
      <div class="f-card">${exCard(it, i).replace(`data-action="remove-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.x}`, `data-action="remove-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.trash}`)}</div>
      ${hint}
      ${allDone ? `<div class="f-next"><button class="btn primary block xl" data-action="finish">${tr('Все подходы выполнены — завершить', 'All sets done — finish')}</button></div>` : ''}
    </div>
  </div>`;
  const sc = document.getElementById('f-scroll'); if (sc) sc.scrollTop = prevScroll;
  fNudgeMaybe(i, thisDone, !!next || todo >= 0, todo > i ? 1 : -1);
  if (ui.fAnim) { const from = ui.fAnim; ui.fAnim = null; fAnimateFrom(from); }
}
setInterval(() => { const c = document.getElementById('f-clock'); if (c && data.active) c.textContent = fmtClock(Date.now() - data.active.start); }, 1000);

/* ---------- Анимации «экран ↔ строка списка» ---------- */
const fReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function fRectTransform(el, r) { // трансформация экрана в прямоугольник строки
  const b = el.getBoundingClientRect();
  return `translate(${r.left - b.left}px, ${r.top - b.top}px) scale(${r.width / b.width}, ${r.height / b.height})`;
}
function fAnimateFrom(r) {
  const el = document.getElementById('focus'); if (!el || fReduced() || !r) return;
  el.style.transition = 'none'; el.style.transformOrigin = '0 0'; el.style.transform = fRectTransform(el, r); el.style.borderRadius = '40px'; el.style.opacity = '.6';
  void el.offsetWidth;
  el.style.transition = 'transform .38s cubic-bezier(.2,.9,.25,1), border-radius .38s, opacity .25s';
  el.style.transform = ''; el.style.borderRadius = ''; el.style.opacity = '';
  setTimeout(() => { el.style.transition = ''; el.style.transformOrigin = ''; }, 420);
}
function focusCollapse() {
  const el = document.getElementById('focus'), i = fIndex();
  const row = document.getElementById('fxr-' + i);
  const done = () => { ui.fOpen = false; renderFocus(); ext('haptic', 'light'); };
  if (!el || fReduced() || !row) return done();
  row.scrollIntoView({ block: 'center' });
  const r = row.getBoundingClientRect();
  el.style.transformOrigin = '0 0';
  el.style.transition = 'transform .34s cubic-bezier(.3,.8,.3,1), border-radius .34s, opacity .34s';
  el.style.transform = fRectTransform(el, r); el.style.borderRadius = '60px'; el.style.opacity = '0';
  setTimeout(done, 330);
}
function focusOpen(i) {
  const fromList = !document.getElementById('focus'), row = document.getElementById('fxr-' + i);
  ui.fIdx = i; ui.fOpen = true; ui.fAnim = fromList && row ? row.getBoundingClientRect() : null;
  renderFocus();
  if (!fromList) { const c = document.querySelector('#focus .f-card'); c?.classList.add('swap'); }
}

/* ---------- Свайп влево/вправо: соседнее упражнение ---------- */
function focusGo(d) {
  const a = data.active, i = fIndex(), j = i + d;
  if (!a || j < 0 || j >= a.items.length) return false;
  const sc = document.getElementById('f-scroll');
  const swap = () => {
    ui.fIdx = j; renderFocus();
    const s2 = document.getElementById('f-scroll'); if (!s2) return;
    s2.scrollTop = 0;
    if (fReduced()) return;
    s2.style.transition = 'none'; s2.style.transform = `translateX(${d * 100}%)`; void s2.offsetWidth;
    s2.style.transition = 'transform .32s cubic-bezier(.2,.9,.25,1)'; s2.style.transform = '';
    setTimeout(() => { s2.style.transition = ''; }, 340);
  };
  ext('haptic', 'light');
  if (!sc || fReduced()) { swap(); return true; }
  sc.style.transition = 'transform .2s cubic-bezier(.4,0,1,1), opacity .2s'; sc.style.transform = `translateX(${-d * 100}%)`; sc.style.opacity = '.4';
  setTimeout(swap, 190);
  return true;
}
// Подсказать жест «подталкиванием» карточки: при первом знакомстве и когда упражнение выполнено
const fNudged = new Set();
function fNudgeMaybe(i, done, canGo, dir) {
  if (!canGo || fReduced()) return;
  let first = 0; try { first = +localStorage.getItem('podhod.swipeHint') || 0; } catch (e) {}
  const key = data.active.start + ':' + i + (done ? ':d' : '');
  if (fNudged.has(key) || (!done && first >= 2)) return;
  fNudged.add(key);
  if (!done) { try { localStorage.setItem('podhod.swipeHint', first + 1); } catch (e) {} }
  setTimeout(() => {
    const sc = document.getElementById('f-scroll'); if (!sc || document.body.classList.contains('f-pulling')) return;
    sc.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 34}px)` }, { transform: 'translateX(0)' }, { transform: `translateX(${-dir * 16}px)` }, { transform: 'translateX(0)' }],
      { duration: 1100, easing: 'cubic-bezier(.3,.7,.3,1)' });
    const pk = document.querySelector(`.f-peek.${dir > 0 ? 'next' : 'prev'}`);
    pk?.animate([{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 1100 });
  }, done ? 350 : 1700);
}

/* ---------- Жест: потянуть вниз ---------- */
(() => {
  let y0 = null, x0 = 0, dy = 0, dx = 0, drag = false, hdrag = false, moved = false, suppress = false, startTop = 0;
  const W = () => window.innerWidth, HTH = () => Math.min(110, W() * .26); // порог свайпа
  const nb = d => { const a = data.active, j = fIndex() + d; return a && j >= 0 && j < a.items.length; };
  const hset = (x, anim) => {
    const sc = document.getElementById('f-scroll'); if (!sc) return;
    const d = x < 0 ? 1 : -1, ok = nb(d), k = ok ? x : x / 4; // без соседа — тугая «резинка»
    sc.style.transition = anim ? 'transform .3s cubic-bezier(.2,.9,.25,1)' : 'none';
    sc.style.transform = k ? `translateX(${k}px)` : '';
    const pk = document.querySelector(`.f-peek.${d > 0 ? 'next' : 'prev'}`), other = document.querySelector(`.f-peek.${d > 0 ? 'prev' : 'next'}`);
    if (other) other.style.opacity = 0;
    if (pk) { pk.style.transition = anim ? 'opacity .3s' : 'none'; pk.style.opacity = ok ? Math.min(1, Math.abs(x) / HTH()) : 0; pk.classList.toggle('armed', ok && Math.abs(x) > HTH()); }
  };
  const TH = () => Math.min(260, window.innerHeight * 0.25); // порог «защёлкивания» списка
  const set = (d, anim) => {
    const el = document.getElementById('focus'); if (!el) return;
    const k = Math.max(0, d);
    el.style.transition = anim ? 'transform .3s cubic-bezier(.2,.9,.25,1), border-radius .3s' : 'none';
    el.style.transformOrigin = '50% 0';
    el.style.transform = k ? `translateY(${k * .85}px) scale(${Math.max(.82, 1 - k / 1600)})` : '';
    el.style.borderRadius = k ? Math.min(34, k / 4) + 'px' : '';
    document.body.classList.toggle('f-pulling', k > 0);
    document.body.classList.toggle('f-armed', k > TH());
  };
  const start = (x, y, t) => {
    if (!t.closest('#focus') || t.closest('input, textarea, select')) return;
    y0 = y; x0 = x; dy = 0; dx = 0; drag = false; hdrag = false; moved = false; startTop = document.getElementById('f-scroll')?.scrollTop || 0;
  };
  const move = (x, y, e) => {
    if (y0 == null) return;
    const d = y - y0, dxa = Math.abs(x - x0);
    if (!drag && !hdrag) {
      if (Math.abs(d) > 8 || dxa > 8) moved = true;
      if (dxa > 12 && dxa > Math.abs(d) * 1.3) hdrag = true;
      else if (d > 10 && d > dxa && startTop <= 0) drag = true; else return;
    }
    if (e.cancelable) e.preventDefault();
    if (hdrag) { dx = x - x0; hset(dx, false); return; }
    dy = d - 10; set(dy, false);
  };
  const end = () => {
    if (y0 == null) return; y0 = null;
    if (hdrag) {
      hdrag = false; suppress = true; setTimeout(() => { suppress = false; }, 350);
      const d = dx < 0 ? 1 : -1;
      if (Math.abs(dx) > HTH() && nb(d)) { document.querySelectorAll('.f-peek').forEach(p => { p.style.opacity = 0; }); focusGo(d); }
      else hset(0, true);
      return;
    }
    if (!drag) return;
    suppress = true; setTimeout(() => { suppress = false; }, 350);
    document.body.classList.remove('f-armed');
    if (dy > TH()) { document.body.classList.remove('f-pulling'); focusCollapse(); }
    else { set(0, true); setTimeout(() => document.body.classList.remove('f-pulling'), 300); }
    drag = false;
  };
  document.addEventListener('touchstart', e => start(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true });
  document.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  // мышь (компьютер)
  document.addEventListener('mousedown', e => { if (e.button === 0) start(e.clientX, e.clientY, e.target); });
  document.addEventListener('mousemove', e => { if (y0 != null) move(e.clientX, e.clientY, e); });
  document.addEventListener('mouseup', end);
  // после перетаскивания не считать отпускание «кликом»
  document.addEventListener('click', e => { if (suppress && e.target.closest('#focus')) { suppress = false; e.stopPropagation(); e.preventDefault(); } }, true);
})();

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  if (a === 'focus-open') { focusOpen(+el.dataset.i); document.getElementById('f-scroll')?.scrollTo(0, 0); }
  else if (a === 'focus-close') focusCollapse();
  else if (a === 'focus-go') focusGo(+el.dataset.d);
  else if (a === 'set-focus') { data.settings.focus = el.dataset.v === 'true'; ui.fOpen = true; save(); render(); }
});
