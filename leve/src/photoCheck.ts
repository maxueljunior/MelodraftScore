/** Item L23m: what a photo of a page says before it is converted, to tell the person how to take it again: no light,
 *  or the music cut at the edge of the photo. It looks only at the photo, in a small gray copy (at most CHECK_SIDE
 *  pixels long), here on the device; nothing is sent. Each rule and its numbers were measured on real photos of
 *  printed music and on the same photos darkened and cut (docs/LEVE-REGISTRO.md, L23m): a rule only speaks when it is
 *  sure, and a good photo says nothing. A page far away is not one of them: homr reads a page a third of the size of
 *  those photos (480 pixels wide) as well, and a phone's photo only gets smaller than that with the page under a
 *  tenth of its width, where these rules can't measure it any more. */

export type PhotoAdvice = 'dark' | 'cut';

/** A gray picture: one byte per pixel, row after row. */
export interface Gray {
  width: number;
  height: number;
  data: Uint8Array | Uint8ClampedArray;
}

/** The longer side of the gray copy the rules look at. */
export const CHECK_SIDE = 800;

/** The paper (the brightest tenth of the photo) darker than this: "no light" (good photos: 173 to 231; the same
 *  photos with a third of the light, 57 to 76, which homr read at 1% to 49% by measure instead of 97% to 100%). */
export const DARK_PAPER = 105;
/** A staff line is a run of ink at least this part of the photo's width long. */
const LINE_RUN = 0.05;
/** The music cut: this many rows of staff lines run into the left or right edge of the photo (good photos: up to 17,
 *  a page beside the one photographed; the same photos with a side cut off: 25 to 67). */
export const CUT_ROWS = 20;
/** The music cut: three staff lines this close to the top or bottom edge (part of the photo's height). */
const CUT_BAND = 0.025;
/** The gray of RGBA pixels (as a canvas gives them). */
export function grayFromRgba(width: number, height: number, rgba: Uint8ClampedArray): Gray {
  const data = new Uint8Array(width * height);
  for (let i = 0, j = 0; i < data.length; i++, j += 4) {
    data[i] = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
  }
  return { width, height, data };
}

/** The ink: darker than the mean around it (a box of 15 pixels) by 20 or more, so that shadows and uneven light
 *  are not ink. */
export function inkOf(img: Gray): Uint8Array {
  const { width: w, height: h, data } = img;
  const sum = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++) {
    let row = 0;
    for (let x = 0; x < w; x++) {
      row += data[y * w + x];
      sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + row;
    }
  }
  const r = 7;
  const ink = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r);
    const y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r);
      const x1 = Math.min(w, x + r + 1);
      const total = sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0];
      const mean = total / ((y1 - y0) * (x1 - x0));
      if (data[y * w + x] < mean - 20) ink[y * w + x] = 1;
    }
  }
  return ink;
}

export interface PhotoFacts {
  /** The brightness of the paper (0 to 255). */
  paper: number;
  /** Rows whose staff lines run into the left or right edge. */
  edgeRows: number;
  /** A staff line right at the top or bottom edge. */
  edgeTopBottom: boolean;
}

/** What the rules measure (exported for the tests and the measurement script). */
export function photoFacts(img: Gray): PhotoFacts {
  const { width: w, height: h, data } = img;
  const histogram = new Uint32Array(256);
  for (const v of data) histogram[v]++;
  let seen = 0;
  let paper = 255;
  for (let v = 255; v >= 0; v--) {
    seen += histogram[v];
    if (seen >= data.length * 0.1) {
      paper = v;
      break;
    }
  }
  const ink = inkOf(img);
  const minRun = Math.max(8, Math.round(w * LINE_RUN));
  const lineCount = new Uint32Array(h);
  let edgeRows = 0;
  for (let y = 0; y < h; y++) {
    let x = 0;
    let edge = false;
    while (x < w) {
      if (!ink[y * w + x]) {
        x++;
        continue;
      }
      // a run of ink, with gaps of up to 2 pixels
      const start = x;
      let end = x;
      let gap = 0;
      while (x < w && gap <= 2) {
        if (ink[y * w + x]) {
          end = x;
          gap = 0;
        } else gap++;
        x++;
      }
      if (end - start + 1 >= minRun) {
        lineCount[y] += end - start + 1;
        if (start <= 2 || end >= w - 3) edge = true;
      }
    }
    if (edge) edgeRows++;
  }
  // The staff lines: rows where long runs cover a tenth of the width or more, joined when next to each other; a
  // staff cut by the top or bottom edge leaves three or more of them right at it
  const band = h * CUT_BAND;
  let top = 0;
  let bottom = 0;
  let from = -1;
  for (let y = 0; y <= h; y++) {
    const line = y < h && lineCount[y] >= w * 0.1;
    if (line && from < 0) from = y;
    if (!line && from >= 0) {
      const centre = (from + y - 1) / 2;
      if (centre < band) top++;
      if (centre > h - band) bottom++;
      from = -1;
    }
  }
  const edgeTopBottom = Math.max(top, bottom) >= 3;
  return { paper, edgeRows, edgeTopBottom };
}

/** The advice for a photo, from its gray copy; none for a good photo. */
export function photoAdvice(img: Gray): PhotoAdvice[] {
  const facts = photoFacts(img);
  const out: PhotoAdvice[] = [];
  if (facts.paper < DARK_PAPER) out.push('dark');
  if (facts.edgeRows >= CUT_ROWS || facts.edgeTopBottom) out.push('cut');
  return out;
}
