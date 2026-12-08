// L11a: lays a mockup's balloon over the real capture of the app. The screen is chosen by the window's width (the three
// sizes the mockups are drawn at), the capture is fundo/<tela>-<data-bg>.png, and the target's box comes from
// fundo/alvos.js (written by capturar.mjs). This is how L11 would place it: below the target, or above where there is no
// room; on a phone, a sheet on the edge away from the target.
(function () {
  const w = window.innerWidth;
  const tela = w >= 1200 ? 'pc' : w >= 600 ? 'tablet' : 'celular';
  const touch = tela !== 'pc';
  document.documentElement.dataset.tela = tela;
  const body = document.body;
  const bg = document.querySelector('.bg');
  bg.src = `fundo/${tela}-${body.dataset.bg}.png`;

  // Texts that change with touch (the keyboard's words on a computer, the finger's on a tablet or phone)
  for (const el of document.querySelectorAll('[data-touch]')) if (touch) el.textContent = el.dataset.touch;

  const tip = document.querySelector('.g-tip');
  if (!tip) return;
  const alvos = (window.ALVOS || {})[tela] || {};
  const key = (touch && body.dataset.alvoTouch) || body.dataset.alvo;
  const r = key && alvos[key];
  const pad = 4;

  if (r) {
    const spot = document.createElement('div');
    spot.className = 'g-spot';
    // The ring stays whole on the screen (5px of it lies outside the box): a target at the edge pulls it in
    const x0 = Math.max(r.x - pad, 6);
    const y0 = Math.max(r.y - pad, 6);
    const x1 = Math.min(r.x + r.w + pad, window.innerWidth - 6);
    const y1 = Math.min(r.y + r.h + pad, window.innerHeight - 6);
    Object.assign(spot.style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
    document.body.append(spot);
  }

  if (tela === 'celular') {
    tip.classList.add('sheet');
    tip.dataset.edge = r && r.y + r.h / 2 > window.innerHeight / 2 ? 'top' : 'bottom';
    return;
  }
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  if (!r) {
    // No target (the welcome): the corner of the work area, clear of the buttons it talks about
    tip.style.right = '24px';
    tip.style.bottom = '24px';
    return;
  }
  const gap = 14;
  const cx = r.x + r.w / 2;
  let top = r.y + r.h + pad + gap;
  let side = 'below';
  if (top + th > window.innerHeight - 8) {
    top = r.y - pad - gap - th;
    side = 'above';
  }
  const left = Math.min(Math.max(cx - 48, 12), window.innerWidth - tw - 12);
  tip.dataset.side = side;
  tip.style.left = `${left}px`;
  tip.style.top = `${Math.max(8, top)}px`;
  tip.style.setProperty('--g-arrow', `${Math.min(Math.max(cx - left, 20), tw - 20)}px`);
})();
