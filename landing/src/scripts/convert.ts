// The line on the Convert file plate (components/Convert.astro, task L63). Left of it is what goes in, right of it the
// score. The visitor holds it with a mouse, a finger or a pen, or moves it from the keyboard (the handle is a slider:
// arrows, Page Up and Down, Home, End); a click or a tap on the plate sends it there. It moves like a card on paper: a
// critically damped spring, quick to start and settling with no bounce. A finger that moves up or down scrolls the page
// (touch-action: pan-y): only a sideways move takes the line. The first time the plate comes into view the line passes
// once by itself (under 4 seconds), and again, briefly, when D1 to D5 change what goes in; never once the visitor has
// taken it, and never with reduced motion, where it simply stands in the middle and goes where it is sent.
import { reducedMotion } from './motion';

const root = document.querySelector<HTMLElement>('[data-convert]');
const plate = root?.querySelector<HTMLElement>('[data-plate]');
const grip = root?.querySelector<HTMLElement>('[data-grip]');

if (root && plate && grip) {
  const buttons = [...root.querySelectorAll<HTMLButtonElement>('[data-source]')];
  const captions = [...root.querySelectorAll<HTMLElement>('[data-caption]')];
  const sheets = [...plate.querySelectorAll<HTMLElement>('[data-sheet]')];
  const outs = [...plate.querySelectorAll<HTMLElement>('[data-out]')];
  const template = root.dataset.value ?? '{a}%';
  const OUT = ['piano', 'piano', 'piano', 'melody', 'piano'];
  const REST = 50;

  let x = REST; // where the line is, in percent of the plate's width
  let v = 0; // its speed, percent a second
  let target = REST;
  let stiffness = 170;
  let source = 0;
  let taken = false; // the visitor has moved the line: no pass by itself after that
  let pass: { from: number; keys: [number, number][]; t0: number } | null = null;
  let raf = 0;
  let last = 0;
  let shown = -1;

  const still = () => reducedMotion.matches;
  const clamp = (n: number) => Math.min(100, Math.max(0, n));

  const write = () => {
    plate.style.setProperty('--xn', (x / 100).toFixed(4));
    const a = Math.round(x);
    if (a === shown) return;
    shown = a;
    grip.setAttribute('aria-valuenow', String(a));
    grip.setAttribute(
      'aria-valuetext',
      template
        .replace('{in}', buttons[source]?.dataset.tag ?? '')
        .replace('{a}', String(a))
        .replace('{b}', String(100 - a)),
    );
  };

  // The pass: the line follows a few stops, eased in and out between them (smootherstep), with no spring.
  const ease = (t: number) => t * t * t * (t * (6 * t - 15) + 10);
  const passAt = (now: number) => {
    if (!pass) return null;
    let t = (now - pass.t0) / 1000;
    let from = pass.from;
    for (const [duration, to] of pass.keys) {
      if (t < duration) return from + (to - from) * ease(t / duration);
      t -= duration;
      from = to;
    }
    return null;
  };

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min(1 / 30, (now - last) / 1000) : 1 / 60;
    last = now;
    if (pass) {
      const at = passAt(now);
      if (at === null) {
        x = target = pass.keys.at(-1)![1];
        pass = null;
        v = 0;
      } else {
        v = (at - x) / dt;
        x = at;
      }
    } else {
      // Critically damped: no overshoot, whatever the stiffness.
      const damping = 2 * Math.sqrt(stiffness);
      v += (stiffness * (target - x) - damping * v) * dt;
      x += v * dt;
      if (Math.abs(target - x) < 0.02 && Math.abs(v) < 0.05) {
        x = target;
        v = 0;
      }
    }
    write();
    if (pass || x !== target || v !== 0) raf = requestAnimationFrame(frame);
    else last = 0;
  };
  const kick = () => {
    if (!raf) raf = requestAnimationFrame(frame);
  };

  /** Sends the line to `to`: at once with reduced motion, else on the spring (stiffer while a hand holds it). */
  const moveTo = (to: number, stiff = 170) => {
    pass = null;
    target = clamp(to);
    stiffness = stiff;
    if (still()) {
      x = target;
      v = 0;
      write();
      return;
    }
    kick();
  };

  const runPass = (keys: [number, number][]) => {
    if (still()) return;
    pass = { from: x, keys, t0: performance.now() };
    target = keys.at(-1)![1];
    kick();
  };

  const take = () => {
    taken = true;
    pass = null;
  };

  // The handle stays inside the plate: half its width, measured (the word in it changes with the language). By the
  // observer only, which reports it before the plate is first drawn: reading it here would lay out the whole page
  // before the first paint.
  grip.hidden = false;
  new ResizeObserver(([entry]) => {
    plate.style.setProperty('--gh', `${entry.borderBoxSize[0].inlineSize / 2 + 6}px`);
  }).observe(grip);
  write();

  // ---------- Pointer: mouse and pen take the line at once; a finger, once it moves sideways ----------
  const percentAt = (clientX: number) => {
    const rect = plate.getBoundingClientRect();
    return ((clientX - rect.left) / rect.width) * 100;
  };
  let hold: { id: number; x: number; y: number; dragging: boolean; onGrip: boolean } | null = null;

  const startDrag = (event: PointerEvent) => {
    if (!hold) return;
    hold.dragging = true;
    take();
    plate.dataset.dragging = '';
    try {
      plate.setPointerCapture(event.pointerId);
    } catch {
      // the pointer is already gone
    }
  };

  plate.addEventListener('pointerdown', (event) => {
    // A second finger is left alone; a new first one starts over, even if the last one's end never came.
    if (event.button !== 0 || (hold && !event.isPrimary)) return;
    hold = { id: event.pointerId, x: event.clientX, y: event.clientY, dragging: false, onGrip: event.target === grip || grip.contains(event.target as Node) };
    if (event.pointerType !== 'touch') {
      // (No text selection while dragging; the handle still takes the focus, so the arrows go on from there.)
      event.preventDefault();
      if (hold.onGrip) grip.focus({ preventScroll: true });
      startDrag(event);
      moveTo(percentAt(event.clientX), hold.onGrip ? 900 : 260);
    }
  });

  plate.addEventListener('pointermove', (event) => {
    if (!hold || event.pointerId !== hold.id) return;
    if (!hold.dragging) {
      const dx = Math.abs(event.clientX - hold.x);
      const dy = Math.abs(event.clientY - hold.y);
      // Sideways, more than up or down: the line. (Up or down, the browser scrolls and cancels this pointer.)
      if (dx > (hold.onGrip ? 3 : 7) && dx > dy * 1.2) startDrag(event);
      else return;
    }
    moveTo(percentAt(event.clientX), 900);
  });

  const release = (event: PointerEvent) => {
    if (!hold || event.pointerId !== hold.id) return;
    // A tap (a finger that did not move): the line goes there.
    if (event.type === 'pointerup' && !hold.dragging && event.pointerType === 'touch') {
      take();
      moveTo(percentAt(event.clientX), 260);
    }
    hold = null;
    delete plate.dataset.dragging;
  };
  // On the window: a pointer let go outside the plate (its capture lost) still lets go of the line. (Not on
  // lostpointercapture: a finger's capture is implicit, and taking it again fires that event in the middle of a drag.)
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);

  // ---------- Keyboard: the handle is a slider ----------
  grip.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 10 : 2;
    const keys: Record<string, number> = {
      ArrowLeft: target - step,
      ArrowDown: target - step,
      ArrowRight: target + step,
      ArrowUp: target + step,
      PageDown: target - 10,
      PageUp: target + 10,
      Home: 0,
      End: 100,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    take();
    moveTo(keys[event.key], 260);
  });

  // ---------- D1 to D5: what goes in ----------
  const choose = (i: number) => {
    if (i === source) return;
    source = i;
    for (const [j, button] of buttons.entries()) button.setAttribute('aria-pressed', String(j === i));
    for (const [j, sheet] of sheets.entries()) sheet.classList.toggle('is-on', j === i);
    for (const out of outs) out.classList.toggle('is-on', out.dataset.out === OUT[i]);
    for (const [j, caption] of captions.entries()) caption.hidden = j !== i;
    plate.dataset.kind = sheets[i]?.className.match(/cv-sheet--(\w+)/)?.[1] ?? '';
    shown = -1;
    write();
    // The new thing to read slides in under the line, and the line writes it out again: a short pass, back to where the
    // visitor left it.
    const back = target;
    runPass([
      [0.5, Math.max(back, 90)],
      [0.85, back],
    ]);
  };
  for (const [i, button] of buttons.entries()) button.addEventListener('click', () => choose(i));

  // ---------- The first pass, when the plate comes into view ----------
  const seen = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      seen.disconnect();
      if (taken) return;
      runPass([
        [0.95, 92],
        [1.35, 9],
        [1.1, REST],
      ]);
    },
    { threshold: 0.6 },
  );
  seen.observe(plate);

  // Reduced motion switched on midway: whatever is moving stops where it is going.
  reducedMotion.addEventListener('change', () => {
    if (!still()) return;
    pass = null;
    x = target;
    v = 0;
    write();
  });
}
