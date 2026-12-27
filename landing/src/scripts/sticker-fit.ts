// The sticker and its stamps keep their words inside the disc. Their type is drawn to the disc's size, but a reader's
// own text spacing (WCAG 1.4.12: letters 0.12em, line height 1.5) or the small line's floor in px on a small disc can
// make a line wider or the stack taller than the circle holds. Then the whole face's type comes down (--fit, from 1 in
// steps of 4%) until every line is inside the circle; where everything fits, nothing is written and nothing changes.
// The disc keeps its size, so the layout around it never moves.

const STEP = 0.04;
// The least the type comes down with the small line's phrases kept whole, and the least of all.
const KEEP = 0.72;
const LEAST = 0.5;

// The disc's rotation and scale, from its own transform and the individual properties (the front sticker turns by
// its transform, the stamps by `rotate`, and a hovered stamp grows by `scale`).
function turn(el: HTMLElement) {
  const style = getComputedStyle(el);
  let m = new DOMMatrix();
  const rotate = parseFloat(style.rotate);
  if (Number.isFinite(rotate)) m = m.rotate(rotate);
  if (style.scale && style.scale !== 'none') {
    const [sx, sy = sx] = style.scale.split(' ').map(Number);
    m = m.scale(sx, sy);
  }
  if (style.transform && style.transform !== 'none') m = m.multiply(new DOMMatrix(style.transform));
  const scale = Math.hypot(m.a, m.b) || 1;
  return { cos: m.a / scale, sin: m.b / scale, scale };
}

// Every glyph box of the face inside the circle, measured unrotated. A line's client rect is the box around the turned
// line, so its own width and height come back from the angle; its centre turns back around the disc's centre.
function fits(el: HTMLElement): boolean {
  const disc = el.getBoundingClientRect();
  const cx = disc.left + disc.width / 2;
  const cy = disc.top + disc.height / 2;
  // (One pixel of grace, as the page's own check allows: a drawn face whose verb touches the rim at 100%, such as the
  // German ÖFFNEN or the French OUVRIR on the smallest stamp, stays at its drawn size.)
  const radius = el.offsetWidth / 2 + 1;
  const { cos, sin, scale } = turn(el);
  const c = Math.abs(cos);
  const s = Math.abs(sin);
  const den = c * c - s * s;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) {
      if (r.width <= 1 || r.height <= 1) continue;
      const w = Math.max(0, (r.width * c - r.height * s) / den) / scale;
      const h = Math.max(0, (r.height * c - r.width * s) / den) / scale;
      const dx = r.left + r.width / 2 - cx;
      const dy = r.top + r.height / 2 - cy;
      const ux = (cos * dx + sin * dy) / scale;
      const uy = (-sin * dx + cos * dy) / scale;
      for (const [x, y] of [
        [ux - w / 2, uy - h / 2],
        [ux + w / 2, uy - h / 2],
        [ux - w / 2, uy + h / 2],
        [ux + w / 2, uy + h / 2],
      ]) {
        if (Math.hypot(x, y) > radius) return false;
      }
    }
  }
  return true;
}

// From the drawn size down: a face that fits again (a wider screen, spacing taken off) goes back to 1. Where the result
// is the size it already had, its lines measure as before and the observer below has nothing new to report.
function shrink(el: HTMLElement, least: number) {
  el.style.removeProperty('--fit');
  let f = 1;
  while (!fits(el) && f - STEP >= least) {
    f = Math.round((f - STEP) * 100) / 100;
    el.style.setProperty('--fit', String(f));
  }
  return f;
}

// The small line keeps a floor in px and breaks only at its dot, so on a small disc it can stay too wide however small
// the rest gets. Then, and only then, its phrases may break at their spaces too ("ohne / Anmeldung"), and the face
// shrinks again from its drawn size.
function fit(el: HTMLElement) {
  if (!el.offsetWidth) return;
  delete el.dataset.loose;
  shrink(el, KEEP);
  if (fits(el)) return;
  el.dataset.loose = '';
  shrink(el, LEAST);
  // Where it was the verb that asked for that size (the German UMWANDELN on the smallest stamp), the phrases now have the
  // room to stay whole.
  delete el.dataset.loose;
  if (!fits(el)) el.dataset.loose = '';
}

const faces = [...document.querySelectorAll<HTMLElement>('.sticker, .stamp')];
if (faces.length) {
  // A face's lines change size when its disc does (the screen) or when the reader's text spacing changes; the fit is
  // written on the next frame, outside the observer's callback, so its own changes never loop within one frame.
  const pending = new Set<HTMLElement>();
  let frame = 0;
  const observer = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const face = (entry.target as HTMLElement).closest<HTMLElement>('.sticker, .stamp');
      if (face) pending.add(face);
    }
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const face of pending) fit(face);
        pending.clear();
      });
  });
  for (const face of faces) for (const line of face.children) observer.observe(line);
}
