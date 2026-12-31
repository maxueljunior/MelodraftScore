// The photo of a profile: the person moves it and brings it closer inside a square, and what is in the square is what goes
// on air. It is drawn again here, in two sizes, so what the camera wrote in the file, the place included, stays behind.

/** The large size, for the profile, and the small one, for the wall: in points and in bytes (src/check.ts asks the same). */
const LARGE = { side: 1280, bytes: 470_000 };
const SMALL = { side: 640, bytes: 145_000 };
/** What is kept of the file while it is being framed: enough to come closer, and little enough for a phone. */
const KEPT = { short: 2560, long: 5120 };
const CLOSEST = 4;
/** A cut-out logo lies on the light blue of the page: on white it would have no edge. */
const GROUND = '#d2dbf4';

/** Without the notes that some browsers write in a JPEG (APP1, APP13, a comment), which the server does not take. */
export function bare(bytes: Uint8Array<ArrayBuffer>): Uint8Array<ArrayBuffer> {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const kept: Uint8Array<ArrayBuffer>[] = [bytes.subarray(0, 2)];
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 0xff && bytes[at + 1] !== 0xda) {
    const end = at + 2 + ((bytes[at + 2]! << 8) | bytes[at + 3]!);
    if (![0xe1, 0xed, 0xfe].includes(bytes[at + 1]!)) kept.push(bytes.subarray(at, end));
    at = end;
  }
  kept.push(bytes.subarray(at));
  const out = new Uint8Array(kept.reduce((sum, part) => sum + part.length, 0));
  let place = 0;
  for (const part of kept) out.set(part, place), (place += part.length);
  return out;
}

const sheet = (width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] => {
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(width)), height: Math.max(1, Math.round(height)) });
  const pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  return [canvas, pen];
};

/** Smaller by halves: in one step some browsers skip points, and the picture comes out grainy. */
function reduce(source: HTMLCanvasElement | ImageBitmap, width: number, height: number): HTMLCanvasElement {
  let from = source;
  for (;;) {
    const last = from.width / 2 <= width;
    const [canvas, pen] = sheet(last ? width : from.width / 2, last ? height : from.height / 2);
    pen.drawImage(from, 0, 0, canvas.width, canvas.height);
    if (last) return canvas;
    from = canvas;
  }
}

const write = (canvas: HTMLCanvasElement, type: string, quality: number) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));

/** The best that fits: first less quality, and only then fewer points. */
async function pack(canvas: HTMLCanvasElement, most: number): Promise<Blob> {
  for (const part of [1, 0.75, 0.5]) {
    const sized = part === 1 ? canvas : reduce(canvas, canvas.width * part, canvas.height * part);
    for (const type of ['image/webp', 'image/jpeg'])
      for (const quality of [0.9, 0.84, 0.76, 0.66]) {
        const blob = await write(sized, type, quality);
        // A browser that cannot write WebP gives a PNG without a word.
        if (blob?.type !== type) break;
        const clean = type === 'image/jpeg' ? new Blob([bare(new Uint8Array(await blob.arrayBuffer()))], { type }) : blob;
        if (clean.size <= most) return clean;
      }
  }
  throw new Error('photo');
}

/** The ground of a picture that is smaller than the square: its own, when its four corners agree (a logo on white). */
function groundOf(canvas: HTMLCanvasElement): string {
  const [tiny, pen] = sheet(24, 24);
  pen.drawImage(canvas, 0, 0, tiny.width, tiny.height);
  const corners = [0, 23].flatMap((x) => [0, 23].map((y) => [...pen.getImageData(x, y, 1, 1).data]));
  const one = corners[0]!;
  return corners.every((c) => c[3]! > 250 && c.every((value, i) => Math.abs(value - one[i]!) < 14)) ? `rgb(${one.slice(0, 3).join(' ')})` : GROUND;
}

export interface Framed {
  large: Blob;
  small: Blob;
}

/** The square on the page: [data-frame] with a canvas and a range. `changed` is called when the picture in it changes. */
export function framer(root: HTMLElement, changed: () => void) {
  const canvas = root.querySelector('canvas')!;
  const pen = canvas.getContext('2d')!;
  const range = root.querySelector('input')!;
  const few = root.querySelector<HTMLElement>('[data-frame-few]')!;
  let base: HTMLCanvasElement | null = null;
  let ground = GROUND;
  // The square, in points of the kept picture: its middle and its side.
  let [x, y, side] = [0, 0, 1];
  let [least, most] = [1, 1];

  const paint = (points: number): HTMLCanvasElement => {
    // Drawn large first and then made smaller by halves, never larger than what there is.
    let first = points;
    while (first * 2 <= side) first *= 2;
    const [square, ink] = sheet(first, first);
    ink.fillStyle = ground;
    ink.fillRect(0, 0, first, first);
    const scale = first / side;
    ink.drawImage(base!, first / 2 - x * scale, first / 2 - y * scale, base!.width * scale, base!.height * scale);
    return first === points ? square : reduce(square, points, points);
  };
  let waiting = 0;
  const draw = () => {
    if (!base) return;
    const inside = (at: number, length: number) => (side >= length ? length / 2 : Math.min(length - side / 2, Math.max(side / 2, at)));
    x = inside(x, base.width);
    y = inside(y, base.height);
    // Few points: it will look soft on a large screen, and only the person can have a better file.
    few.hidden = side >= 600;
    waiting ||= requestAnimationFrame(() => {
      waiting = 0;
      const scale = canvas.width / side;
      pen.fillStyle = ground;
      pen.fillRect(0, 0, canvas.width, canvas.height);
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(base!, canvas.width / 2 - x * scale, canvas.height / 2 - y * scale, base!.width * scale, base!.height * scale);
    });
    changed();
  };
  // The range goes from the whole picture (0) to the closest (100), in equal steps for the eye.
  const spot = () => (Math.log(most / side) / Math.log(most / least)) * 100;
  const zoom = (to: number, at?: { x: number; y: number }) => {
    const next = Math.min(most, Math.max(least, to));
    // What is under the finger stays under it.
    if (at) {
      x += at.x * (side - next);
      y += at.y * (side - next);
    }
    side = next;
    range.value = String(spot());
    draw();
  };

  range.addEventListener('input', () => {
    side = most * (least / most) ** (Number(range.value) / 100);
    draw();
  });
  const fingers = new Map<number, { x: number; y: number }>();
  const where = (event: MouseEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: (event.clientX - box.left) / box.width - 0.5, y: (event.clientY - box.top) / box.height - 0.5 };
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    canvas.setPointerCapture(event.pointerId);
    fingers.set(event.pointerId, where(event));
  });
  canvas.addEventListener('pointermove', (event) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const now = where(event);
    const other = [...fingers].find(([id]) => id !== event.pointerId)?.[1];
    fingers.set(event.pointerId, now);
    const part = other ? 0.5 : 1;
    x -= (now.x - before.x) * side * part;
    y -= (now.y - before.y) * side * part;
    if (!other) return draw();
    const apart = (a: { x: number; y: number }) => Math.max(0.02, Math.hypot(a.x - other.x, a.y - other.y));
    zoom((side * apart(before)) / apart(now), { x: (now.x + other.x) / 2, y: (now.y + other.y) / 2 });
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) canvas.addEventListener(end, (event) => fingers.delete(event.pointerId));
  canvas.addEventListener(
    'wheel',
    (event) => {
      event.preventDefault();
      zoom(side * 1.0015 ** Math.max(-200, Math.min(200, event.deltaY * (event.deltaMode ? 20 : 1))), where(event));
    },
    { passive: false },
  );
  canvas.addEventListener('keydown', (event) => {
    const step = side * (event.shiftKey ? 0.1 : 0.02);
    const [dx, dy] = ({ ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] } as Record<string, [number, number]>)[event.key] ?? [0, 0];
    const closer = ({ '+': 0.92, '=': 0.92, '-': 1 / 0.92 } as Record<string, number>)[event.key];
    if (event.ctrlKey || event.metaKey || event.altKey || (!dx && !dy && !closer)) return;
    event.preventDefault();
    x += dx;
    y += dy;
    if (closer) zoom(side * closer);
    else draw();
  });

  return {
    /** Takes a file, in the middle and filling the square. */
    async open(file: File): Promise<void> {
      const whole = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const scale = Math.min(1, KEPT.short / Math.min(whole.width, whole.height), KEPT.long / Math.max(whole.width, whole.height));
      base = reduce(whole, whole.width * scale, whole.height * scale);
      whole.close();
      ground = groundOf(base);
      const short = Math.min(base.width, base.height);
      [x, y, side, least, most] = [base.width / 2, base.height / 2, short, short / CLOSEST, Math.max(base.width, base.height)];
      range.value = String(spot());
      root.hidden = false;
      draw();
    },
    close(): void {
      base = null;
      root.hidden = true;
    },
    /** What is in the square now, for the picture beside it. */
    look: async (): Promise<Blob | null> => base && write(paint(SMALL.side), 'image/jpeg', 0.85),
    async take(): Promise<Framed> {
      const large = paint(Math.round(Math.min(LARGE.side, Math.max(320, side))));
      const small = large.width > SMALL.side ? reduce(large, SMALL.side, SMALL.side) : large;
      return { large: await pack(large, LARGE.bytes), small: await pack(small, SMALL.bytes) };
    },
  };
}
