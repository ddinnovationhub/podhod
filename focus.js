'use strict';
/* =========================================================
   Фокус-режим тренировки.
   Текущее упражнение — на весь экран, сверху неоновая карта рабочих мышц.
   Потянуть вниз: короткий потяг и отпустить — карточка возвращается;
   дальше порога — сворачивается в список (обзор), где можно спокойно листать.
   Тап по строке списка — раскрыть это упражнение.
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
  const nextI = a.items.findIndex((x, k) => k > i && !fDone(x)), nextAny = nextI >= 0 ? nextI : a.items.findIndex(x => !fDone(x));
  const allDone = a.items.every(fDone), thisDone = fDone(it);
  const next = nextAny >= 0 && nextAny !== i ? a.items[nextAny] : null;
  root.innerHTML = `<div class="focus" id="focus" role="region" aria-label="${esc(nameOf(ex))}">
    <div class="f-bg"></div>
    <div class="f-scroll" id="f-scroll">
      <div class="f-grab" aria-hidden="true"><i></i></div>
      <div class="f-top"><span>${tr('Упражнение', 'Exercise')} ${i + 1} ${tr('из', 'of')} ${a.items.length}</span><span class="f-clock" id="f-clock">${fmtClock(Date.now() - a.start)}</span></div>
      <div class="f-hero">${ext('mmHero', ex, 'f:' + it.exId, { topBias: .34 })}
        <button class="f-x" data-action="focus-close" aria-label="${tr('Показать список упражнений', 'Show exercise list')}">${ICON.x}</button>
        <div class="f-title"><h2>${esc(nameOf(ex))}</h2>${(m => m ? `<span>${esc(m)}</span>` : '')(ext('exMuscles', ex))}</div>
      </div>
      <div class="f-card">${exCard(it, i).replace(`data-action="remove-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.x}`, `data-action="remove-ex" data-i="${i}" aria-label="${tr('Убрать упражнение', 'Remove exercise')}">${ICON.trash}`)}</div>
      <div class="f-next">${allDone ? `<button class="btn primary block xl" data-action="finish">${tr('Все подходы выполнены — завершить', 'All sets done — finish')}</button>`
        : next ? `<button class="btn ${thisDone ? 'primary xl' : 'glass'} block" data-action="focus-open" data-i="${nextAny}">${tr('Дальше:', 'Next:')} ${esc(exName(next.exId))} →</button>` : ''}</div>
    </div>
  </div>`;
  const sc = document.getElementById('f-scroll'); if (sc) sc.scrollTop = prevScroll;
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

/* ---------- Жест: потянуть вниз ---------- */
(() => {
  let y0 = null, x0 = 0, dy = 0, drag = false, moved = false, startTop = 0;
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
    y0 = y; x0 = x; dy = 0; drag = false; moved = false; startTop = document.getElementById('f-scroll')?.scrollTop || 0;
  };
  const move = (x, y, e) => {
    if (y0 == null) return;
    const d = y - y0, dxa = Math.abs(x - x0);
    if (!drag) {
      if (Math.abs(d) > 8 || dxa > 8) moved = true;
      if (d > 10 && d > dxa && startTop <= 0) drag = true; else return;
    }
    if (e.cancelable) e.preventDefault();
    dy = d - 10; set(dy, false);
  };
  const end = () => {
    if (y0 == null) return; y0 = null;
    if (!drag) return;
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
  document.addEventListener('click', e => { if (moved && e.target.closest('#focus')) { moved = false; if (drag) { e.stopPropagation(); e.preventDefault(); } } }, true);
})();

document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]'); if (!el) return;
  const a = el.dataset.action;
  if (a === 'focus-open') { focusOpen(+el.dataset.i); document.getElementById('f-scroll')?.scrollTo(0, 0); }
  else if (a === 'focus-close') focusCollapse();
  else if (a === 'set-focus') { data.settings.focus = el.dataset.v === 'true'; ui.fOpen = true; save(); render(); }
});
