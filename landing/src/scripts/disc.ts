// The record on the back of the jacket: black vinyl with fine grooves, and a holographic ring that catches the light
// where the pointer is (two mirrored spots of colour, the way light runs across a pressing). It leans toward the
// pointer. After the 21st.dev components "Holo Vinyl" (fransederr; its ring of strokes lit by a moving light, here
// lit by the pointer instead of a voice) and "Tilt" (ibelick). The canvas is drawn only while the record is on screen
// and something moves; with reduced motion, or without a fine pointer, it is drawn once, with the light resting.
import { approach, pointerEffects, finePointer, reducedMotion } from './motion';

const disc = document.querySelector<HTMLElement>('[data-disc]');
const canvas = document.querySelector<HTMLCanvasElement>('[data-disc-canvas]');
const ctx = canvas?.getContext('2d');

if (disc && canvas && ctx) {
  const body = disc.querySelector<HTMLElement>('.disc__body')!;
  const TAU = Math.PI * 2;
  const N = 180;
  const R = 160; // drawn in a 320-unit box
  const R0 = R * 0.38;
  const R1 = R * 0.96;
  const REST = -Math.PI * 0.28; // where the light rests: upper right, as from a window
  let size = 0;
  let px = 1;
  let grooves: HTMLCanvasElement | null = null;
  let onScreen = false;
  let raf = 0;
  let last = 0;
  let pointer: { x: number; y: number } | null = null;
  // The light's angle and strength, and the tilt, each easing toward its target.
  let angle = REST;
  let glow = 0.55;
  let rx = 0;
  let ry = 0;

  const bakeGrooves = () => {
    const g = document.createElement('canvas');
    g.width = g.height = Math.round(320 * px);
    const c = g.getContext('2d')!;
    c.setTransform(px, 0, 0, px, g.width / 2, g.height / 2);
    // The run-out and the lead-in: a smooth band near the label and one at the rim.
    for (let j = 0; j < 46; j++) {
      const r = R * (0.36 + j * 0.0131);
      c.beginPath();
      c.arc(0, 0, r, 0, TAU);
      c.lineWidth = j % 9 === 0 ? 0.9 : 0.35;
      c.strokeStyle = j % 9 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.045)';
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 0, R * 0.985, 0, TAU);
    c.lineWidth = 1.4;
    c.strokeStyle = 'rgba(255,255,255,0.16)';
    c.stroke();
    grooves = g;
  };

  const resize = () => {
    const w = disc.getBoundingClientRect().width;
    if (!w) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === size && px === (w / 320) * dpr) return;
    size = w;
    px = (w / 320) * dpr;
    canvas.width = canvas.height = Math.round(w * dpr);
    bakeGrooves();
    draw();
  };

  const lit = (a: number) => {
    const spot = (d: number) => Math.exp(-(d * d) / 0.09);
    const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
    return Math.max(spot(wrap(a - angle)), spot(wrap(a - angle - Math.PI)) * 0.8) * glow;
  };

  const draw = () => {
    if (!grooves) return;
    ctx.setTransform(px, 0, 0, px, 0, 0);
    ctx.clearRect(0, 0, 320, 320);
    ctx.drawImage(grooves, 0, 0, 320, 320);
    // The ring of strokes: quiet ones in one batch, lit ones one by one, their colour running round the rainbow.
    ctx.lineCap = 'round';
    ctx.beginPath();
    const m = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      m[i] = lit(a);
      if (m[i] >= 0.03) continue;
      ctx.moveTo(160 + R0 * Math.cos(a), 160 + R0 * Math.sin(a));
      ctx.lineTo(160 + R1 * Math.cos(a), 160 + R1 * Math.sin(a));
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
    for (let i = 0; i < N; i++) {
      const k = m[i];
      if (k < 0.03) continue;
      const a = (i / N) * TAU;
      const hue = ((i / N) * 720 + angle * 57) % 360;
      ctx.beginPath();
      ctx.moveTo(160 + R0 * Math.cos(a), 160 + R0 * Math.sin(a));
      ctx.lineTo(160 + R1 * Math.cos(a), 160 + R1 * Math.sin(a));
      ctx.strokeStyle = `hsla(${hue | 0}, ${(40 + 50 * k) | 0}%, ${(40 + 26 * k) | 0}%, ${(0.12 + 0.6 * k).toFixed(3)})`;
      ctx.lineWidth = 0.7 + 1.9 * k;
      ctx.stroke();
    }
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    let targetAngle = REST;
    let targetGlow = 0.55;
    let trx = 0;
    let try_ = 0;
    if (pointer) {
      const r = disc.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const dx = pointer.x - cx;
      const dy = pointer.y - cy;
      const d = Math.hypot(dx, dy);
      const near = Math.max(0, 1 - d / (r.width * 1.6));
      targetAngle = Math.atan2(dy, dx);
      targetGlow = 0.55 + 0.45 * near;
      trx = (-dy / r.width) * 14 * near;
      try_ = (dx / r.width) * 14 * near;
    }
    // The angle takes the short way round.
    const diff = Math.atan2(Math.sin(targetAngle - angle), Math.cos(targetAngle - angle));
    angle = approach(angle, angle + diff, 7, dt);
    glow = approach(glow, targetGlow, 6, dt);
    rx = approach(rx, trx, 8, dt);
    ry = approach(ry, try_, 8, dt);
    body.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
    body.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
    draw();
    const settled =
      Math.abs(diff) < 0.002 && Math.abs(glow - targetGlow) < 0.002 && Math.abs(rx - trx) < 0.02 && Math.abs(ry - try_) < 0.02;
    if (!settled && onScreen && !document.hidden) raf = requestAnimationFrame(frame);
    else last = 0;
  };

  const kick = () => {
    if (!raf && onScreen && pointerEffects()) raf = requestAnimationFrame(frame);
  };

  new ResizeObserver(resize).observe(disc);
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    if (onScreen) kick();
  }).observe(disc);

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
    if (pointerEffects()) return kick();
    pointer = null;
    angle = REST;
    glow = 0.55;
    rx = ry = 0;
    body.style.removeProperty('--rx');
    body.style.removeProperty('--ry');
    draw();
  };
  finePointer.addEventListener('change', reset);
  reducedMotion.addEventListener('change', reset);
}
