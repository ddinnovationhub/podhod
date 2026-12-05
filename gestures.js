'use strict';
/* =========================================================
   Жесты окон и списков:
   • карточка (sheet) закрывается смахиванием вниз — за полоску/шапку
     или за содержимое, когда оно прокручено к самому верху;
   • строка «моего» упражнения в библиотеке смахивается влево:
     короткий жест открывает «Удалить», длинный — сразу удаляет.
   ========================================================= */
const G_REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const SWR_OPEN = 116; // ширина открытой кнопки «Удалить»

function swrSet(row, x, anim) {
  const r = row.querySelector('.row'); if (!r) return;
  r.style.transition = anim && !G_REDUCED() ? 'transform .32s cubic-bezier(.2,.9,.25,1)' : 'none';
  r.style.transform = x ? `translateX(${x}px)` : '';
  row.classList.toggle('open', x < 0);
}
function swrClose(row) { swrSet(row, 0, true); row.classList.remove('armed'); }
const swrCloseAll = except => document.querySelectorAll('.swr.open').forEach(r => { if (r !== except) swrClose(r); });

(() => {
  let g = null, suppress = false;
  const sup = () => { suppress = true; setTimeout(() => { suppress = false; }, 350); };

  const start = (x, y, t) => {
    g = null;
    const sheet = t.closest('#modal-root .sheet'); if (!sheet) return;
    if (t.closest('input, textarea, select, .mm-toggle')) return;
    const body = sheet.querySelector('.sheet-body'), row = t.closest('.swr');
    if (!row || !row.classList.contains('open')) swrCloseAll(row);
    g = { x0: x, y0: y, sheet, body, row, mode: null, head: !!t.closest('.sheet-grip, .sheet-head'),
      top: body ? body.scrollTop : 0, base: row?.classList.contains('open') ? -SWR_OPEN : 0, d: 0, v: 0, ly: y, lx: x, lt: performance.now() };
  };
  const move = (x, y, e) => {
    if (!g) return;
    const dx = x - g.x0, dy = y - g.y0;
    if (!g.mode) {
      if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
      if (g.row && Math.abs(dx) > Math.abs(dy) * 1.2) g.mode = 'row';
      else if (dy > 0 && dy > Math.abs(dx) * 1.2 && (g.head || g.top <= 0)) g.mode = 'sheet';
      else { g = null; return; } // обычная прокрутка
    }
    if (e.cancelable) e.preventDefault();
    const now = performance.now();
    if (g.mode === 'row') {
      if (now > g.lt) { g.v = g.v * .6 + (x - g.lx) / (now - g.lt) * .4; g.lx = x; g.lt = now; }
      const w = g.row.offsetWidth, raw = g.base + dx;
      const k = raw > 0 ? raw / 5 : raw; // вправо — только «резинка»
      g.d = k; swrSet(g.row, k, false);
      const armed = -k > w * .55;
      if (armed !== g.row.classList.contains('armed')) { g.row.classList.toggle('armed', armed); if (armed) ext('haptic', 'light'); }
      return;
    }
    if (now > g.lt) { g.v = g.v * .6 + (y - g.ly) / (now - g.lt) * .4; g.ly = y; g.lt = now; }
    g.d = dy;
    const k = dy - 9;
    g.sheet.style.transition = 'none';
    g.sheet.style.transform = `translate(-50%, ${Math.max(0, k)}px)`;
    const bd = document.querySelector('#modal-root .backdrop');
    if (bd) { bd.style.transition = 'none'; bd.style.opacity = Math.max(.15, 1 - k / (g.sheet.offsetHeight * .9)); }
  };
  const end = () => {
    if (!g || !g.mode) { g = null; return; }
    const s = g; g = null; sup();
    if (performance.now() - s.lt > 90) s.v = 0; // палец остановился — не взмах
    if (s.mode === 'row') {
      const row = s.row, w = row.offsetWidth;
      if (-s.d > w * .55 || (s.v < -1.1 && -s.d > SWR_OPEN)) {
        // длинное смахивание — удалить (подтверждение только если упражнение есть в тренировках)
        swrSet(row, -w, true);
        setTimeout(() => { suppress = false; row.querySelector('.swr-del')?.click(); }, G_REDUCED() ? 0 : 180);
      } else if (-s.d > SWR_OPEN * .45 || (s.v < -.4 && s.d < 0)) { row.classList.remove('armed'); swrSet(row, -SWR_OPEN, true); }
      else swrClose(row);
      return;
    }
    const sh = s.sheet, H = sh.offsetHeight, bd = document.querySelector('#modal-root .backdrop');
    if (s.d > Math.min(160, H * .25) || (s.v > .55 && s.d > 40)) {
      ext('haptic', 'light');
      if (G_REDUCED()) { closeModal(); return; }
      sh.style.transition = 'transform .24s cubic-bezier(.4,0,1,1)'; sh.style.transform = 'translate(-50%, 105%)';
      if (bd) { bd.style.transition = 'opacity .24s'; bd.style.opacity = 0; }
      setTimeout(() => { if (sh.isConnected) closeModal(); }, 230);
    } else {
      sh.style.transition = G_REDUCED() ? 'none' : 'transform .36s cubic-bezier(.2,.9,.25,1)'; sh.style.transform = '';
      if (bd) { bd.style.transition = 'opacity .36s'; bd.style.opacity = ''; }
    }
  };
  document.addEventListener('touchstart', e => start(e.touches[0].clientX, e.touches[0].clientY, e.target), { passive: true });
  document.addEventListener('touchmove', e => move(e.touches[0].clientX, e.touches[0].clientY, e), { passive: false });
  document.addEventListener('touchend', end, { passive: true });
  document.addEventListener('touchcancel', end, { passive: true });
  // мышь (компьютер)
  let mdown = false;
  document.addEventListener('mousedown', e => { if (e.button === 0) { mdown = true; start(e.clientX, e.clientY, e.target); } });
  document.addEventListener('mousemove', e => { if (mdown) move(e.clientX, e.clientY, e); });
  document.addEventListener('mouseup', () => { if (mdown) { mdown = false; end(); } });
  // после жеста отпускание — не «клик»; тап по открытой строке — закрыть её
  document.addEventListener('click', e => {
    if (suppress && e.target.closest('#modal-root')) { suppress = false; e.stopPropagation(); e.preventDefault(); return; }
    const row = e.target.closest('.swr.open');
    if (row && !e.target.closest('.swr-del')) { e.stopPropagation(); e.preventDefault(); swrClose(row); }
  }, true);
})();
