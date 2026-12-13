// The tangerine sticker is drawn toward the pointer as it comes near, and the light catches its paper where the pointer
// is, like a sticker about to be peeled off. After the 21st.dev component "Magnetic" (ibelick, Motion Primitives),
// rebuilt without React. Only the translate property and two custom properties change: the link, its place in the
// page and its Tab order stay as they are, and a move made by translate is never a layout shift.
import { approach, pointerEffects, finePointer, reducedMotion } from './motion';

const stickers = [...document.querySelectorAll<HTMLElement>('[data-magnetic]')];

if (stickers.length) {
  const state = stickers.map(() => ({ x: 0, y: 0, tx: 0, ty: 0, sheen: 0, target: 0 }));
  let pointer: { x: number; y: number } | null = null;
  let raf = 0;
  let last = 0;

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    const rects = stickers.map((sticker) => sticker.getBoundingClientRect());
    let moving = false;
    for (const [i, sticker] of stickers.entries()) {
      const s = state[i];
      const r = rects[i];
      // The resting centre: the current box less the pull already applied.
      const cx = r.left + r.width / 2 - s.x;
      const cy = r.top + r.height / 2 - s.y;
      const reach = r.width * 0.95;
      s.tx = 0;
      s.ty = 0;
      s.target = 0;
      if (pointer && r.width > 0) {
        const dx = pointer.x - cx;
        const dy = pointer.y - cy;
        const d = Math.hypot(dx, dy);
        if (d < reach) {
          const k = 1 - d / reach;
          s.tx = dx * 0.28 * (0.4 + 0.6 * k);
          s.ty = dy * 0.28 * (0.4 + 0.6 * k);
          s.target = 0.42 * k + 0.12;
          sticker.style.setProperty('--mx', `${((pointer.x - (r.left)) / r.width) * 100}%`);
          sticker.style.setProperty('--my', `${((pointer.y - (r.top)) / r.height) * 100}%`);
        }
      }
      s.x = approach(s.x, s.tx, 12, dt);
      s.y = approach(s.y, s.ty, 12, dt);
      s.sheen = approach(s.sheen, s.target, 10, dt);
      if (Math.abs(s.x - s.tx) > 0.05 || Math.abs(s.y - s.ty) > 0.05 || Math.abs(s.sheen - s.target) > 0.002) moving = true;
      sticker.style.translate = `${s.x.toFixed(2)}px ${s.y.toFixed(2)}px`;
      sticker.style.setProperty('--sheen', s.sheen.toFixed(3));
    }
    if (moving) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  window.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType !== 'mouse' || !pointerEffects()) return;
      pointer = { x: event.clientX, y: event.clientY };
      kick();
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    pointer = null;
    kick();
  });
  const reset = () => {
    if (pointerEffects()) return;
    pointer = null;
    for (const [i, sticker] of stickers.entries()) {
      Object.assign(state[i], { x: 0, y: 0, sheen: 0 });
      sticker.style.translate = '';
      sticker.style.removeProperty('--sheen');
    }
  };
  finePointer.addEventListener('change', reset);
  reducedMotion.addEventListener('change', reset);
}
