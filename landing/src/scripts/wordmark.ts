// "Melo / draft" on the jacket breathes under the pointer: each letter widens on the font's width axis (Archivo, 62 to
// 84) by how near the pointer is, and settles back as it leaves. After the 21st.dev component "Variable Font Hover By
// Letter" (danielpetho), rebuilt without React and driven by distance instead of a hover.
// No reflow: each letter's box is locked at its resting width (in em, so it scales with the jacket), and the letters
// after a wider one are pushed along by a translate (--dx), so the word grows as a variable font does while the boxes
// never move: nothing counts as a layout shift.
import { approach, pointerEffects, finePointer, reducedMotion } from './motion';

const wordmark = document.querySelector<HTMLElement>('[data-wordmark]');
const cover = document.querySelector<HTMLElement>('[data-cover]');

if (wordmark && cover) {
  const letters = [...wordmark.querySelectorAll<HTMLElement>('.cover__letter')];
  const glyphs = letters.map((letter) => letter.firstElementChild as HTMLElement);
  // Which line each letter is on: the push runs along a line and starts again at the next.
  const lineOf = letters.map((letter) => letter.parentElement);
  const grow = letters.map(() => 0);
  const t = letters.map(() => 0);
  const target = letters.map(() => 0);
  let locked = false;
  let pointer: { x: number; y: number } | null = null;
  let raf = 0;
  let last = 0;

  // Measure each letter at rest and fully widened, once the font is in: the box keeps the resting width, --grow is
  // how much wider the glyph gets (in em).
  const lock = () => {
    const size = parseFloat(getComputedStyle(wordmark).fontSize) || 1;
    for (const [i, letter] of letters.entries()) {
      const glyph = glyphs[i];
      letter.style.width = '';
      glyph.style.setProperty('--t', '0');
      const rest = letter.getBoundingClientRect().width;
      glyph.style.setProperty('--t', '1');
      const wide = glyph.getBoundingClientRect().width;
      glyph.style.setProperty('--t', String(t[i]));
      letter.style.width = `${rest / size}em`;
      grow[i] = Math.max(0, wide - rest) / size;
    }
    locked = true;
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    // Read every position first, then write: one layout per frame.
    if (pointer) {
      const size = parseFloat(getComputedStyle(wordmark).fontSize) || 1;
      const reach = size * 0.95;
      for (const [i, letter] of letters.entries()) {
        const r = letter.getBoundingClientRect();
        const d = Math.hypot(pointer.x - (r.left + r.width / 2), pointer.y - (r.top + r.height / 2));
        const k = Math.max(0, 1 - d / reach);
        target[i] = k * k * (3 - 2 * k);
      }
    } else target.fill(0);
    let moving = false;
    let push = 0;
    for (const [i, glyph] of glyphs.entries()) {
      const next = approach(t[i], target[i], 9, dt);
      if (Math.abs(next - t[i]) > 0.0005 || Math.abs(next - target[i]) > 0.002) moving = true;
      t[i] = Math.abs(next - target[i]) < 0.002 ? target[i] : next;
      if (i > 0 && lineOf[i] !== lineOf[i - 1]) push = 0;
      glyph.style.setProperty('--t', t[i].toFixed(4));
      glyph.style.setProperty('--dx', push.toFixed(4));
      push += grow[i] * t[i];
    }
    if (moving) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  const onMove = (event: PointerEvent) => {
    if (!locked || event.pointerType !== 'mouse') return;
    const r = cover.getBoundingClientRect();
    const inside = event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom;
    pointer = inside ? { x: event.clientX, y: event.clientY } : null;
    kick();
  };

  const onLeave = () => {
    pointer = null;
    kick();
  };

  const start = () => {
    if (!pointerEffects()) {
      pointer = null;
      for (const glyph of glyphs) {
        glyph.style.setProperty('--t', '0');
        glyph.style.setProperty('--dx', '0');
      }
      t.fill(0);
      return;
    }
    lock();
  };

  document.fonts.ready.then(() => {
    start();
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);
    window.addEventListener('resize', () => locked && lock());
    finePointer.addEventListener('change', start);
    reducedMotion.addEventListener('change', start);
  });
}
