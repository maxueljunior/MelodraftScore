// The staff and the piano of the "write online" guide (components/plates/PlatePen.astro, task L69). A key pressed, with a
// mouse, a finger or a pen, or the letters A to G once a key has been pressed, sounds and prints the next note; a letter
// takes the octave nearest to the note before, as in the app. The first time it is in view, the first bar of the pale
// tune is written by itself, in silence (2 seconds, once), unless the visitor has begun; never with reduced motion.
import { reducedMotion } from './motion';
import { HIGHEST, LOWEST, PLACES, TUNE, letterOf, isSharp, nameOf, noteMarks, placeAt, type StaffKind } from './pen-staff';

const root = document.querySelector<HTMLElement>('[data-plate-pen]');
const board = root?.querySelector<HTMLElement>('[data-keys]');
const hear = root?.querySelector<HTMLButtonElement>('[data-hear]');
const again = root?.querySelector<HTMLButtonElement>('[data-again]');
const said = root?.querySelector<HTMLElement>('[data-said]');

if (root && board && hear && again && said) {
  const keys = [...board.querySelectorAll<HTMLButtonElement>('[data-midi]')];
  const keyOf = new Map(keys.map((key) => [Number(key.dataset.midi), key]));
  const staves = [...root.querySelectorAll<SVGSVGElement>('[data-score]')];
  const names = root.dataset.names?.split('|');
  const label = hear.querySelector<HTMLElement>('[data-label]')!;
  /** The highest key on show: a phone has the first octave only. */
  const highest = () => (keyOf.get(HIGHEST)!.offsetWidth ? HIGHEST : LOWEST + 12);

  const written: number[] = [];

  // ---------- The staff ----------
  const show = () => {
    for (const staff of staves) {
      const kind = staff.dataset.score as StaffKind;
      staff.querySelectorAll<SVGGElement>('[data-place]').forEach((place, i) => {
        const on = i < written.length;
        const was = place.dataset.midi ?? String(TUNE[i]);
        const midi = on ? written[i] : TUNE[i];
        if (was !== String(midi)) place.innerHTML = noteMarks(midi, i);
        place.dataset.midi = String(midi);
        place.classList.toggle('is-in', on);
        place.classList.toggle('is-next', i === written.length);
      });
      const cursor = staff.querySelector<SVGRectElement>('[data-cursor]')!;
      const next = Math.min(written.length, PLACES - 1);
      const { x, y } = placeAt(kind, next);
      cursor.setAttribute('x', String(x - 45));
      cursor.setAttribute('y', String(Math.round(y - 0.9 * 82.677)));
      cursor.classList.toggle('is-off', written.length >= PLACES);
    }
    for (const key of keys) key.classList.toggle('is-next', written.length < PLACES && Number(key.dataset.midi) === TUNE[written.length]);
    hear.disabled = again.disabled = written.length === 0;
  };

  // ---------- The sound: the app's piano, every other semitone two seconds apart (scripts/proof/plates.mjs) ----------
  let bytes: Promise<ArrayBuffer> | null = null;
  const bring = () => (bytes ??= fetch(root.dataset.src!).then((response) => response.arrayBuffer()));
  let context: AudioContext | null = null;
  let piano: Promise<AudioBuffer | null> | null = null;
  let ready: AudioBuffer | null = null;
  const wake = () => {
    context ??= new AudioContext();
    if (context.state === 'suspended') void context.resume();
    piano ??= bring()
      .then((data) => context!.decodeAudioData(data.slice(0)))
      .then((buffer) => (ready = buffer))
      .catch(() => null);
    return piano;
  };
  const sounding = new Set<AudioBufferSourceNode>();
  const sound = (midi: number, delay = 0, hold = 1.7) => {
    if (!context || !ready) return;
    const place = Math.floor((midi - LOWEST) / 2);
    const source = context.createBufferSource();
    source.buffer = ready;
    source.playbackRate.value = 2 ** ((midi - LOWEST - place * 2) / 12);
    const gain = context.createGain();
    const at = context.currentTime + delay;
    gain.gain.setValueAtTime(1, at);
    gain.gain.setValueAtTime(1, at + hold * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.001, at + hold);
    source.connect(gain).connect(context.destination);
    source.start(at, place * 2 + 0.045, 1.85);
    source.stop(at + hold + 0.02);
    sounding.add(source);
    source.addEventListener('ended', () => sounding.delete(source));
  };

  // ---------- Writing ----------
  let begun = false;
  let demo = 0;
  const dip = (midi: number, ms = 180) => {
    const key = keyOf.get(midi);
    if (!key) return;
    key.classList.add('is-down');
    setTimeout(() => key.classList.remove('is-down'), ms);
  };
  const begin = () => {
    if (begun) return;
    begun = true;
    clearTimeout(demo);
  };
  const press = (midi: number) => {
    begin();
    stop();
    dip(midi);
    if (ready) sound(midi);
    // The very first note waits for the piano, if it is not there yet, but no longer than it still belongs to the press.
    else {
      const asked = performance.now();
      void wake().then(() => performance.now() - asked < 700 && sound(midi));
    }
    if (written.length < PLACES) {
      written.push(midi);
      show();
      said.textContent = (root.dataset.written ?? '')
        .replace('{note}', nameOf(midi, names))
        .replace('{n}', String(written.length))
        .replace('{total}', String(PLACES));
    }
  };

  // ---------- Hearing it ----------
  let playing: number[] = [];
  const face = (on: boolean) => {
    root.toggleAttribute('data-playing', on);
    label.textContent = (on ? hear.dataset.labelPause : hear.dataset.labelPlay) ?? '';
    hear.setAttribute('aria-label', label.textContent);
  };
  function stop() {
    if (!playing.length) return;
    playing.forEach(clearTimeout);
    playing = [];
    for (const source of sounding) source.stop();
    face(false);
    root!.querySelectorAll('.is-now').forEach((el) => el.classList.remove('is-now'));
  }
  const BEAT = 0.5;
  hear.addEventListener('click', async () => {
    if (playing.length) return stop();
    begin();
    const tune = [...written];
    playing = [window.setTimeout(() => {}, 0)];
    face(true);
    await wake();
    if (!playing.length) return;
    tune.forEach((midi, i) => {
      const last = i === PLACES - 1;
      sound(midi, 0.06 + i * BEAT, last ? 1.7 : 1);
      playing.push(
        window.setTimeout(() => {
          root.querySelectorAll('.is-now').forEach((el) => el.classList.remove('is-now'));
          root.querySelectorAll(`[data-place="${i}"]`).forEach((el) => el.classList.add('is-now'));
          dip(midi, last ? 800 : 380);
        }, (0.06 + i * BEAT) * 1000),
      );
    });
    playing.push(window.setTimeout(stop, (0.06 + tune.length * BEAT + (tune.length === PLACES ? 1 : 0.4)) * 1000));
  });
  again.addEventListener('click', () => {
    begin();
    stop();
    written.length = 0;
    said.textContent = '';
    show();
    const first = keyOf.get(TUNE[0])!;
    rove(first);
    first.focus({ preventScroll: true });
  });

  // ---------- The keys: a press, a glide over them, the arrows, the letters ----------
  const rove = (key: HTMLButtonElement) => {
    for (const other of keys) other.tabIndex = other === key ? 0 : -1;
  };
  let gliding: { id: number; midi: number } | null = null;
  const under = (event: PointerEvent) => {
    const key = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-midi]');
    return key && board.contains(key) ? Number(key.dataset.midi) : 0;
  };
  board.addEventListener('pointerdown', (event) => {
    const midi = under(event);
    if (!midi || event.button !== 0) return;
    void wake();
    // A finger that goes on to scroll the page is not a note: it writes on its way up (the click). A mouse or a pen, at once.
    if (event.pointerType === 'touch') return;
    gliding = { id: event.pointerId, midi };
    press(midi);
  });
  board.addEventListener('pointermove', (event) => {
    if (!gliding || event.pointerId !== gliding.id || !event.buttons) return;
    const midi = under(event);
    if (midi && midi !== gliding.midi) {
      gliding.midi = midi;
      press(midi);
    }
  });
  window.addEventListener('pointerup', () => setTimeout(() => (gliding = null)));
  window.addEventListener('pointercancel', () => (gliding = null));
  board.addEventListener('click', (event) => {
    const key = (event.target as Element).closest<HTMLButtonElement>('[data-midi]');
    if (!key) return;
    rove(key);
    key.focus({ preventScroll: true });
    // (A mouse has already played it on its way down.)
    if (gliding) return;
    void wake();
    press(Number(key.dataset.midi));
  });

  root.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const letter = event.key.toUpperCase();
    if (/^[A-G]$/.test(letter)) {
      event.preventDefault();
      if (event.repeat) return;
      const near = written.at(-1) ?? 64;
      const top = highest();
      const choices = [...keyOf.keys()].filter((midi) => midi <= top && !isSharp(midi) && letterOf(midi) === letter);
      void wake();
      press(choices.reduce((a, b) => (Math.abs(b - near) < Math.abs(a - near) ? b : a)));
      return;
    }
    if (event.key === 'Backspace' && written.length) {
      event.preventDefault();
      begin();
      stop();
      written.pop();
      show();
      return;
    }
    const focused = Number((event.target as HTMLElement).dataset.midi ?? 0);
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (focused && by) {
      event.preventDefault();
      const next = keyOf.get(Math.min(highest(), Math.max(LOWEST, focused + by)))!;
      rove(next);
      next.focus();
    }
  });

  // ---------- Ready ----------
  for (const key of keys) key.disabled = false;
  hear.hidden = again.hidden = false;
  show();
  const near = new IntersectionObserver((entries) => {
    if (!entries.some((entry) => entry.isIntersecting)) return;
    near.disconnect();
    if (document.readyState === 'complete') void bring();
    else window.addEventListener('load', () => void bring(), { once: true });
  });
  near.observe(root);
  if (!reducedMotion.matches) {
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        const next = () => {
          if (begun || written.length >= 4) return;
          dip(TUNE[written.length], 260);
          written.push(TUNE[written.length]);
          show();
          demo = window.setTimeout(next, 480);
        };
        demo = window.setTimeout(next, 900);
      },
      { threshold: 0.5 },
    );
    seen.observe(board);
  }
}
