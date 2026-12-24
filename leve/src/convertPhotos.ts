// The photos of File > Convert file… (convertFile.ts, items L23m and L23r of docs/LEVE.md): what the dialog needs of each
// image chosen, made here on the device. Its small picture for the list and what to take again (photoCheck.ts), from one
// decoding of the photo, one photo at a time (ten decoded at once are more memory than a phone gives a page); a JPG of an
// iPhone's HEIC photo, where the browser reads it (Safari); and a photo seen large, to tell whether it came out well.
import { isHeic } from './convertRules';
import { ct } from './convertTexts';
import { button, makeDialog } from './dialog';
import { CHECK_SIDE, grayFromRgba, photoAdvice, type PhotoAdvice } from './photoCheck';

export interface Photo {
  /** absent when the browser cannot read the image (the service says so then) */
  thumb?: HTMLCanvasElement;
  advice: PhotoAdvice[];
}

/** The longer side of a list's small picture, in pixels (shown at half of it). */
const THUMB_SIDE = 128;
/** The most pixels of the JPG made of a HEIC photo (the largest canvas of an iPhone). */
const JPG_PIXELS = 16_000_000;

const seen = new Map<File, Promise<Photo>>();
let last: Promise<unknown> = Promise.resolve();

function draw(bitmap: ImageBitmap, scale: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  // (item L38b: a see-through PNG is ink on paper, not ink on black)
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas;
}

async function read(file: File): Promise<Photo> {
  try {
    const bitmap = await createImageBitmap(file);
    const longer = Math.max(bitmap.width, bitmap.height);
    const gray = draw(bitmap, Math.min(1, CHECK_SIDE / longer));
    const thumb = draw(bitmap, Math.min(1, THUMB_SIDE / longer));
    bitmap.close();
    const { width, height } = gray;
    return { thumb, advice: photoAdvice(grayFromRgba(width, height, gray.getContext('2d')!.getImageData(0, 0, width, height).data)) };
  } catch {
    return { advice: [] };
  }
}

/** A photo's small picture and advice, read once. */
export function look(file: File): Promise<Photo> {
  let photo = seen.get(file);
  if (!photo) {
    photo = last.then(() => read(file));
    last = photo;
    seen.set(file, photo);
  }
  return photo;
}

/** The photos no longer chosen are let go (their small pictures). */
export function forget(kept: readonly File[]): void {
  for (const file of seen.keys()) if (!kept.includes(file)) seen.delete(file);
}

/** The files as they can be sent: an iPhone's HEIC photo as a JPG. Null when this browser cannot read one. */
export async function readable(files: File[]): Promise<File[] | null> {
  const out: File[] = [];
  for (const file of files) {
    if (!isHeic(file)) {
      out.push(file);
      continue;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = draw(bitmap, Math.min(1, Math.sqrt(JPG_PIXELS / (bitmap.width * bitmap.height))));
      bitmap.close();
      const jpg = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
      if (!jpg) return null;
      out.push(new File([jpg], file.name.replace(/(\.hei[cf])?$/i, '.jpg'), { type: 'image/jpeg' }));
    } catch {
      return null;
    }
  }
  return out;
}

/** A photo large, over the dialog; on a phone or tablet, Take again. */
export function showPhoto(file: File, index: number, count: number, retake?: () => void): void {
  const d = makeDialog('cv-photo-dlg', ct('pageOf', index + 1, count));
  const image = document.createElement('img');
  const url = URL.createObjectURL(file);
  image.src = url;
  image.alt = ct('pageOf', index + 1, count);
  d.body.append(image);
  if (retake) {
    const again = button(ct('retake'), 'btn');
    again.addEventListener('click', () => {
      // (the camera opens from this press: iOS gives it only to one)
      retake();
      d.el.close();
    });
    d.foot.append(again);
  }
  const close = button(ct('close'), 'btn primary');
  close.addEventListener('click', () => d.el.close());
  d.foot.append(close);
  d.el.addEventListener('close', () => {
    URL.revokeObjectURL(url);
    d.el.remove();
  });
  document.body.append(d.el);
  d.el.showModal();
  close.focus();
}

/** A photo at `side` pixels, for the progress page (item L27), turned by quarters counterclockwise as it was read; in the
 *  same line as the others, so two are never decoded at once. Null when the browser cannot read it. */
export function pagePicture(file: File, side: number, turn: number): Promise<HTMLCanvasElement | null> {
  const picture = last.then(async () => {
    const bitmap = await createImageBitmap(file).catch(() => null);
    if (!bitmap) return null;
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const small = draw(bitmap, scale);
    bitmap.close();
    return turnedPicture(small, turn);
  });
  last = picture;
  return picture;
}

export function turnedPicture(from: HTMLCanvasElement, turn: number): HTMLCanvasElement {
  if (!(turn % 4)) return from;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = turn % 2 ? [from.height, from.width] : [from.width, from.height];
  const ctx = canvas.getContext('2d')!;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-turn * Math.PI) / 2);
  ctx.drawImage(from, -from.width / 2, -from.height / 2);
  return canvas;
}
