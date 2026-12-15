// Item L10q9: what a Canvas's onPaint drew in the worker (pluginRuntime.ts's canvasContext keeps each call and each
// property set), drawn again on a canvas: the window's (qmlWindow.ts), and, item L10q10, the worker's own copy that
// getImageData reads. Qt's own calls are drawn as the browser's: ellipse(x, y, w, h), roundedRect, reset(); and as
// Qt 6 draws them (qtdeclarative 6.10.2, src/quick/items/context2d/qquickcontext2d.cpp):
// - text(text, x, y) adds the text to the path (QPainterPath::addText, at x on the baseline, in the font of that
//   moment), so the next fill() fills it and the next stroke() strokes it, until beginPath();
// - drawImage(image, …) draws a picture (a file, by its address or an Image's source; another Canvas; a
//   CanvasImageData), with the three forms of the browser's;
// - putImageData(data, dx, dy, dirtyX, dirtyY, dirtyWidth, dirtyHeight) draws the dirty rectangle of the data as a
//   picture (the transform, globalAlpha and the composition apply, as Qt's painter draws it), and only with the seven
//   arguments; the data are sent as `{ __data: [width, height, base64 of the RGBA bytes] }`.

/** A CanvasImageData as it goes between the worker and the page: its width, height and RGBA bytes in base64 */
export type Pixels = [number, number, string];
export interface PixelData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export function encodePixels(image: PixelData): Pixels {
  const bytes = image.data;
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return [image.width, image.height, btoa(text)];
}

export function decodePixels(pixels: Pixels): PixelData {
  const [width, height, b64] = pixels;
  const text = atob(b64);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length && i < text.length; i++) data[i] = text.charCodeAt(i);
  return { width, height, data };
}

export const isPixels = (value: unknown): value is { __data: Pixels } =>
  typeof value === 'object' && value !== null && Array.isArray((value as { __data?: unknown }).__data);

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
/** A picture to draw: its source, its size in the canvas's units, and its pixels per unit */
export interface Picture {
  image: CanvasImageSource;
  width: number;
  height: number;
  scale: number;
}
/** What a replay keeps between its calls, for one canvas */
export interface Replay {
  gradients: Map<number, CanvasGradient>;
  /** The screen's pixels per CSS pixel of the canvas */
  ratio: number;
  /** The texts in the path (Qt's text()), drawn by the next fill() or stroke() */
  texts: { text: string; x: number; y: number; font: string }[];
  /** A drawImage's picture (`{ __url }` or `{ __item }`); null when it is not there yet */
  picture: (source: unknown) => Picture | null;
  /** An empty canvas of this size, for a CanvasImageData drawn */
  scratch: (width: number, height: number) => { canvas: CanvasImageSource; context: Context } | null;
}

const RESET: Record<string, unknown> = {
  fillStyle: '#000000', strokeStyle: '#000000', lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', miterLimit: 10, font: '10px sans-serif',
  textAlign: 'start', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over', shadowBlur: 0,
  shadowColor: 'rgba(0, 0, 0, 0)', shadowOffsetX: 0, shadowOffsetY: 0, lineDashOffset: 0,
};
export const CANVAS_DEFAULTS: Readonly<Record<string, unknown>> = RESET;

/** A CanvasImageData as a picture (on a canvas of its size) */
function dataPicture(pixels: Pixels, r: Replay): { canvas: CanvasImageSource; context: Context; width: number; height: number } | null {
  const image = decodePixels(pixels);
  if (!image.width || !image.height) return null;
  const made = r.scratch(image.width, image.height);
  if (!made) return null;
  const data = made.context.createImageData(image.width, image.height);
  data.data.set(image.data);
  made.context.putImageData(data, 0, 0);
  return { ...made, width: image.width, height: image.height };
}

/** Draws `drawing` on `context` */
export function replay(context: Context, drawing: unknown[][], r: Replay): void {
  const ctx = context as unknown as Record<string, unknown>;
  const { gradients, ratio } = r;
  const value = (v: unknown): unknown => (typeof v === 'object' && v !== null && '__g' in v ? (gradients.get(Number((v as { __g: unknown }).__g)) ?? 'transparent') : v);
  /** The texts of the path, filled or stroked as they were added */
  const texts = (how: 'fillText' | 'strokeText'): void => {
    for (const t of r.texts) {
      context.save();
      context.font = t.font;
      context.textAlign = 'left';
      context.textBaseline = 'alphabetic';
      context[how](t.text, t.x, t.y);
      context.restore();
    }
  };
  for (const [name, ...args] of drawing) {
    try {
      const n = args.map(Number);
      switch (name) {
        case '=':
          if (typeof args[0] === 'string' && args[0] in RESET) ctx[args[0]] = value(args[1]);
          break;
        case '__gradient': {
          const [id, kind] = args as [number, string];
          const a = n.slice(2);
          const g =
            kind === 'createLinearGradient'
              ? context.createLinearGradient(a[0], a[1], a[2], a[3])
              : kind === 'createRadialGradient'
                ? context.createRadialGradient(a[0], a[1], a[2], a[3], a[4], a[5])
                : // (Qt's createConicalGradient(x, y, angle), the browser's createConicGradient(angle, x, y))
                  kind === 'createConicalGradient'
                  ? context.createConicGradient(a[2], a[0], a[1])
                  : context.createConicGradient(a[0], a[1], a[2]);
          gradients.set(id, g);
          break;
        }
        case '__stop':
          gradients.get(n[0])?.addColorStop(n[1], String(args[2]));
          break;
        case 'setTransform':
          context.setTransform(n[0] * ratio, n[1] * ratio, n[2] * ratio, n[3] * ratio, n[4] * ratio, n[5] * ratio);
          break;
        case 'resetTransform':
          context.setTransform(ratio, 0, 0, ratio, 0, 0);
          break;
        case 'reset':
          context.setTransform(ratio, 0, 0, ratio, 0, 0);
          context.setLineDash([]);
          context.beginPath();
          r.texts.length = 0;
          for (const [k, v] of Object.entries(RESET)) ctx[k] = v;
          break;
        case 'beginPath':
          context.beginPath();
          r.texts.length = 0;
          break;
        case 'text':
          if (String(args[0] ?? '') && Number.isFinite(n[1]) && Number.isFinite(n[2])) r.texts.push({ text: String(args[0]), x: n[1], y: n[2], font: context.font });
          break;
        case 'fill':
          context.fill(...(args as [CanvasFillRule?]));
          texts('fillText');
          break;
        case 'stroke':
          context.stroke();
          texts('strokeText');
          break;
        case 'ellipse':
          if (args.length === 4) context.ellipse(n[0] + n[2] / 2, n[1] + n[3] / 2, Math.abs(n[2] / 2), Math.abs(n[3] / 2), 0, 0, Math.PI * 2);
          else context.ellipse(n[0], n[1], n[2], n[3], n[4], n[5], n[6], !!args[7]);
          break;
        case 'roundedRect':
          context.roundRect(n[0], n[1], n[2], n[3], [{ x: n[4], y: n[5] }]);
          break;
        case 'drawImage': {
          const data = isPixels(args[0]) ? dataPicture(args[0].__data, r) : null;
          const pic: Picture | null = data ? { image: data.canvas, width: data.width, height: data.height, scale: 1 } : isPixels(args[0]) ? null : r.picture(args[0]);
          if (!pic) break;
          const k = pic.scale;
          const [a, b, c, d, e, f, g, h] = n.slice(1);
          if (args.length >= 9) context.drawImage(pic.image, a * k, b * k, c * k, d * k, e, f, g, h);
          else if (args.length >= 5) context.drawImage(pic.image, 0, 0, pic.width * k, pic.height * k, a, b, c, d);
          else if (args.length >= 3) context.drawImage(pic.image, 0, 0, pic.width * k, pic.height * k, a, b, pic.width, pic.height);
          break;
        }
        case 'putImageData': {
          // (Qt: only with the dirty rectangle; the data's dirty part, copied, drawn at (dx, dy) as from (dirtyX, dirtyY)
          // of that copy)
          if (!isPixels(args[0]) || args.length < 7) break;
          const [w, h] = args[0].__data;
          let [dx, dy, x, y, dw, dh] = n.slice(1);
          if (dw < 0) [x, dw] = [x + dw, -dw];
          if (dh < 0) [y, dh] = [y + dh, -dh];
          if (x < 0) [dw, x] = [dw + x, 0];
          if (y < 0) [dh, y] = [dh + y, 0];
          if (x + dw > w) dw = w - x;
          if (y + dh > h) dh = h - y;
          if (!(dw > 0 && dh > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) break;
          const whole = dataPicture(args[0].__data, r);
          const copy = whole && r.scratch(Math.round(dw), Math.round(dh));
          if (!whole || !copy) break;
          copy.context.drawImage(whole.canvas, -x, -y);
          context.drawImage(copy.canvas, x, y, dw, dh, dx, dy, dw, dh);
          break;
        }
        default: {
          const fn = typeof name === 'string' ? ctx[name] : undefined;
          if (typeof fn === 'function') (fn as (...a: unknown[]) => unknown).apply(context, args.map(value));
        }
      }
    } catch {
      // (a call the browser refuses: left out, as Qt leaves out a bad one)
    }
  }
}
