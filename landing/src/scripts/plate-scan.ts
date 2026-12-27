// The photo and the score of the photo and PDF guide (components/plates/PlateScan.astro, task L69). The score is whole from
// the start. The first time most of it is in view, the reader goes through the page: each bar lights up in the photo, and its notes are printed in the
// score, one after another (about 5 seconds, once; "Read it again" repeats it). Then a bar chosen on either side, with a
// pointer, a finger or the two arrows, lights up on both, as in the app. With reduced motion the score is there from the
// start and nothing moves by itself.
import { reducedMotion } from './motion';

const root = document.querySelector<HTMLElement>('[data-plate-scan]');
const sheet = root?.querySelector<HTMLElement>('[data-sheet]');
const again = root?.querySelector<HTMLButtonElement>('[data-again]');
const step = root?.querySelector<HTMLElement>('[data-step]');
const count = root?.querySelector<HTMLElement>('[data-count]');
const said = count?.querySelector<HTMLElement>('[data-count-said]');
const seenCount = count?.querySelector<HTMLElement>('[data-count-shown]');

if (root && sheet && again && step && count && said && seenCount) {
  const BAR_MS = 540;
  const template = root.dataset.barText ?? '{n}';
  const scores = [...root.querySelectorAll<SVGSVGElement>('[data-score]')];
  /** The engraving on show: the phone's has the first two systems only, and so has the photo there. */
  const shown = () => scores.find((svg) => svg.getBoundingClientRect().width > 0) ?? scores[0];
  const total = () => shown().querySelectorAll('[data-bar]').length;

  let lit = 0;
  const light = (n: number) => {
    if (n === lit) return;
    lit = n;
    for (const bar of root.querySelectorAll<SVGElement>('[data-bar]')) bar.classList.toggle('is-lit', Number(bar.dataset.bar) === n);
  };
  // The bar the arrows and a press keep; a pointer passing over another one lights that one for the moment.
  let kept = 0;
  // In words for a screen reader and where there is room, "3 / 9" on a phone, where the sticker takes the deck's end.
  const small = matchMedia('(max-width: 760px)');
  const write = (n: number, of: number) => {
    const words = n ? template.replace('{n}', String(n)).replace('{total}', String(of)) : '';
    said.textContent = words;
    seenCount.textContent = n && small.matches ? `${n}\u00a0/\u00a0${of}` : words;
  };
  const say = () => {
    write(kept, total());
    step.dataset.empty = kept ? '' : 'true';
  };
  const keep = (n: number) => {
    kept = n;
    light(n);
    say();
  };

  // ---------- The reading ----------
  let raf = 0;
  let marks: { el: SVGElement; bar: number; at: number }[] = [];
  const settle = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    delete root.dataset.reading;
    for (const { el } of marks) el.classList.remove('is-in');
    marks = [];
  };
  const read = () => {
    settle();
    if (reducedMotion.matches) {
      delete root.dataset.waiting;
      return;
    }
    const bars = [...shown().querySelectorAll<SVGElement>('[data-bar]')];
    marks = bars.flatMap((bar, b) => {
      const moments = [...bar.querySelectorAll<SVGElement>('[data-at]')];
      return moments.map((el, i) => ({ el, bar: b + 1, at: (b + 0.12 + (0.74 * i) / moments.length) * BAR_MS }));
    });
    root.dataset.reading = '';
    delete root.dataset.waiting;
    kept = 0;
    let done = 0;
    const began = performance.now();
    const frame = (now: number) => {
      const t = now - began;
      const bar = Math.min(bars.length, Math.floor(t / BAR_MS) + 1);
      light(bar);
      write(bar, bars.length);
      while (done < marks.length && marks[done].at <= t) marks[done++].el.classList.add('is-in');
      if (t < bars.length * BAR_MS) raf = requestAnimationFrame(frame);
      else {
        settle();
        keep(bars.length);
      }
    };
    // (The count is not read out bar after bar while the page is being read.)
    count.setAttribute('aria-live', 'off');
    raf = requestAnimationFrame(frame);
  };

  // ---------- Choosing a bar ----------
  const barOf = (target: EventTarget | null) => Number((target as Element | null)?.closest<SVGElement>('[data-bar]')?.dataset.bar ?? 0);
  const choose = (n: number) => {
    settle();
    delete root.dataset.waiting;
    count.setAttribute('aria-live', 'polite');
    keep(n);
  };
  root.addEventListener('pointerover', (event) => {
    if (event.pointerType !== 'mouse' || root.dataset.reading !== undefined) return;
    light(barOf(event.target) || kept);
  });
  root.addEventListener('pointerleave', () => {
    if (root.dataset.reading === undefined) light(kept);
  });
  root.addEventListener('click', (event) => {
    const n = barOf(event.target);
    if (n && n <= total()) choose(n);
  });
  const move = (by: number) => choose(((kept || (by > 0 ? 0 : 1)) - 1 + by + total()) % total() + 1);
  step.querySelector('[data-previous]')!.addEventListener('click', () => move(-1));
  step.querySelector('[data-next]')!.addEventListener('click', () => move(1));
  again.addEventListener('click', read);

  again.hidden = reducedMotion.matches;
  step.hidden = false;
  say();
  root.dataset.ready = '';
  if (!reducedMotion.matches) {
    root.dataset.waiting = '';
    const seen = new IntersectionObserver(
      (entries) => {
        // Most of the score, or, on a screen too low for that, most of the screen.
        const enough = ({ intersectionRatio, intersectionRect }: IntersectionObserverEntry) =>
          intersectionRatio >= 0.7 || intersectionRect.height >= innerHeight * 0.6;
        if (!entries.some(enough)) return;
        seen.disconnect();
        // Once the photo is there to be read (or has failed to come, or takes more than 4 seconds).
        const photo = root.querySelector('img');
        const come = photo ? photo.decode().catch(() => {}) : Promise.resolve();
        void Promise.race([come, new Promise((done) => setTimeout(done, 4000))]).then(() =>
          setTimeout(() => root.dataset.waiting !== undefined && read(), 350),
        );
      },
      { threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
    );
    seen.observe(sheet);
  }
  reducedMotion.addEventListener('change', () => {
    again.hidden = reducedMotion.matches;
    if (reducedMotion.matches) choose(kept || 1);
  });
}
