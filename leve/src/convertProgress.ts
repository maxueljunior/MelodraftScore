// The progress page of File > Convert file… (convertFile.ts, item L27 of docs/LEVE.md): the person's own photo, the page
// of the PDF or the sound, with what the converter does drawn over it as it does it (each staff found, the one being read,
// the ones read; the audio heard so far), beside the steps of the conversion, the one going on with what is counted of it
// and the time left. It shows only what is told (convertRules.ts's stepsOf, staffOf and shareOf): with nothing told, a
// line that goes down the page says that it works, and no more. The staffs are where homr found them, so on a photo sent on its
// side the picture turns to how it was read.
import './convertProgress.css';
import { staffOf, type Category, type StepKey, type StepState } from './convertRules';
import { ct } from './convertTexts';
import { pagePicture, turnedPicture } from './convertPhotos';
import type { PdfAnswer, PdfRequest } from './pdfPages.worker';
import type { Told } from '../../tools/leve/conversao/servico/progress.mjs';

/** What the page shows now. */
export interface ProgressNow {
  steps: { key: StepKey; state: StepState; text: string; note?: string }[];
  /** the step going on, in words, read aloud only when it changes; and what is counted of it, with the time left */
  doing: string;
  detail: string[];
  /** the share of this step that was counted, for its bar */
  share: number | null;
  /** the share of the files sent, while they are being sent */
  sent: number | null;
  /** the converter works, with nothing to show of where */
  working: boolean;
  told?: Told;
  /** Item L43c: of a long PDF, converted a few pages at a time, the page it is on and how many there are in all */
  place?: { page: number; pages: number };
}

export interface ProgressView {
  el: HTMLElement;
  show(now: ProgressNow): void;
  /** the pictures and what draws them, let go */
  drop(): void;
}

const SVG = 'http://www.w3.org/2000/svg';
/** The longer side of the picture, in pixels: sharp at the size it shows, and small in a phone's memory. */
const SIDE = 1200;
const WAVE_BARS = 96;

/** The picture of page `index` of the PDF, by a worker that ends with it (PDFium keeps tens of megabytes). */
function pdfPicture(file: File, index: number, own: (worker: Worker | null) => void): Promise<HTMLCanvasElement | null> {
  return new Promise((resolve) => {
    void file.arrayBuffer().then((bytes) => {
      const worker = new Worker(new URL('./pdfPages.worker.ts', import.meta.url), { type: 'module', name: 'pdf-page' });
      const end = (canvas: HTMLCanvasElement | null) => {
        worker.terminate();
        own(null);
        resolve(canvas);
      };
      own(worker);
      worker.onerror = () => end(null);
      worker.onmessage = ({ data }: MessageEvent<PdfAnswer>) => {
        if (data.type === 'pages') {
          const size = data.sizes[index];
          if (!size) return end(null);
          const width = Math.round(SIDE * Math.min(1, size[0] / size[1]));
          worker.postMessage({ type: 'draw', id: 1, page: index, width } satisfies PdfRequest);
        } else if (data.type === 'drawn') {
          const canvas = document.createElement('canvas');
          [canvas.width, canvas.height] = [data.width, data.height];
          canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(data.rgba), data.width, data.height), 0, 0);
          end(canvas);
        } else end(null);
      };
      worker.postMessage({ type: 'open', bytes } satisfies PdfRequest, [bytes]);
    }, () => resolve(null));
  });
}

/** The loudness of the audio along its length, 0 to 1 in each bar. Decoded at 8 kHz: ten minutes are then under 40 MB for a
 *  moment, which a phone has. Null when the browser cannot. */
async function peaksOf(file: File): Promise<number[] | null> {
  try {
    const audio = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await file.arrayBuffer());
    const samples = audio.getChannelData(0);
    const size = samples.length / WAVE_BARS;
    const bars = Array.from({ length: WAVE_BARS }, (_, i) => {
      let sum = 0;
      const [from, to] = [Math.floor(i * size), Math.floor((i + 1) * size)];
      for (let k = from; k < to; k += 1) sum += samples[k] * samples[k];
      return Math.sqrt(sum / Math.max(1, to - from));
    });
    const top = Math.max(...bars);
    return top > 0 ? bars.map((b) => b / top) : null;
  } catch {
    return null;
  }
}

/** A staff's outline (x, y, x, y… in parts of the page) as the points of a polygon. */
const pointsOf = (outline: number[]): string => {
  const points: string[] = [];
  for (let i = 0; i + 1 < outline.length; i += 2) points.push(`${(outline[i] * 1000).toFixed(1)},${(outline[i + 1] * 1000).toFixed(1)}`);
  return points.join(' ');
};

/** `seen` is told of the picture each time it changes (null: none), for the slip (convertTray.ts). `numbers`: the pages
 *  these are in the PDF they were chosen from, from 0 (item L43). */
export function progressView(files: File[], category: Category, name: string, icon: string, seen: (picture: HTMLCanvasElement | SVGSVGElement | null) => void, numbers?: number[]): ProgressView {
  const el = document.createElement('div');
  el.className = 'cvp';
  el.dataset.kind = category;

  // The picture (what it says is said in words beside it)
  const figure = document.createElement('div');
  figure.className = 'cvp-figure';
  const desk = document.createElement('div');
  desk.className = 'cvp-desk';
  desk.setAttribute('aria-hidden', 'true');
  const sheet = document.createElement('div');
  sheet.className = 'cvp-sheet';
  sheet.innerHTML = `<span class="cvp-blank">${icon}</span><div class="cvp-pic"></div><svg class="cvp-marks" viewBox="0 0 1000 1000" preserveAspectRatio="none"></svg><div class="cvp-veil"></div><div class="cvp-scan"></div>`;
  desk.append(sheet);
  const pic = sheet.querySelector<HTMLElement>('.cvp-pic')!;
  const marks = sheet.querySelector<SVGSVGElement>('.cvp-marks')!;
  const veil = sheet.querySelector<HTMLElement>('.cvp-veil')!;
  const caption = document.createElement('p');
  caption.className = 'cvp-caption';
  const title = document.createElement('span');
  title.className = 'cvp-name';
  title.textContent = title.title = name;
  const pageText = document.createElement('span');
  pageText.className = 'cvp-page';
  caption.append(title, pageText);
  figure.append(desk, caption);

  // The steps
  const side = document.createElement('div');
  side.className = 'cvp-side';
  const said = document.createElement('p');
  said.className = 'vh';
  said.setAttribute('role', 'status');
  const list = document.createElement('ol');
  list.className = 'cvp-steps';
  list.setAttribute('aria-label', ct('steps'));
  // (the parts of the step going on, moved from row to row and never made again: a bar that starts over would jump)
  const detail = document.createElement('p');
  detail.className = 'cvp-detail';
  const bar = document.createElement('div');
  bar.className = 'cvp-bar';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  const fill = document.createElement('span');
  bar.append(fill);
  side.append(said, list);
  el.append(figure, side);

  let dropped = false;
  let worker: Worker | null = null;
  /** the page whose picture shows, how it is turned, and its picture as sent */
  let shown = { page: -1, turn: 0 };
  let upright: HTMLCanvasElement | null = null;
  let staffs: SVGPolygonElement[] = [];
  let outlines = '';
  let rows = '';

  const put = (canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    sheet.style.setProperty('--ratio', String(canvas.width / canvas.height));
    sheet.dataset.seen = '';
    pic.replaceChildren(canvas);
    seen(canvas);
  };
  const picture = async (page: number, turn: number) => {
    if (category === 'audio' || (page === shown.page && turn === shown.turn)) return;
    const turned = page === shown.page;
    shown = { page, turn };
    if (turned) {
      if (upright) put(turnedPicture(upright, turn));
      return;
    }
    upright = null;
    const canvas = category === 'pdf' ? files[0] && (await pdfPicture(files[0], page, (w) => (worker = w))) : files[page] ? await pagePicture(files[page], SIDE, 0) : null;
    if (dropped || shown.page !== page) return;
    upright = canvas;
    // (a page without a picture shows its blank sheet, not the page before)
    if (canvas) put(turnedPicture(canvas, shown.turn));
    else {
      pic.replaceChildren();
      delete sheet.dataset.seen;
      seen(null);
    }
  };

  if (category === 'audio') {
    void peaksOf(files[0]).then((peaks) => {
      if (dropped || !peaks) return;
      const wave = document.createElementNS(SVG, 'svg');
      wave.setAttribute('viewBox', `0 0 ${WAVE_BARS * 3} 100`);
      wave.setAttribute('preserveAspectRatio', 'none');
      const path = document.createElementNS(SVG, 'path');
      path.setAttribute('d', peaks.map((p, i) => { const h = 2 + p * 46; return `M${i * 3 + 1.5} ${50 - h}V${50 + h}`; }).join(''));
      wave.append(path);
      pic.replaceChildren(wave);
      seen(wave);
      sheet.dataset.seen = '';
    });
  } else void picture(0, 0);

  const drawStaffs = (told: Told | undefined) => {
    const at = told?.at ?? [];
    const key = `${told?.page}:${JSON.stringify(at)}`;
    if (key !== outlines) {
      outlines = key;
      marks.replaceChildren();
      staffs = at.map((outline, i) => {
        const staff = document.createElementNS(SVG, 'polygon');
        staff.setAttribute('points', pointsOf(outline));
        // (they come one after the other, from the top)
        staff.style.setProperty('--i', String(Math.min(i, 12)));
        return staff;
      });
      const sweep = document.createElementNS(SVG, 'rect');
      sweep.setAttribute('class', 'cvp-sweep');
      const clip = document.createElementNS(SVG, 'clipPath');
      clip.id = 'cvp-clip';
      clip.append(document.createElementNS(SVG, 'polygon'));
      const held = document.createElementNS(SVG, 'g');
      held.setAttribute('clip-path', 'url(#cvp-clip)');
      held.append(sweep);
      if (staffs.length) marks.append(...staffs, clip, held);
    }
    if (!staffs.length) return;
    const now = told?.step === 'read' ? told.staff : undefined;
    const read = new Set(told?.step === 'write' ? staffs.keys() : told?.read);
    let order = 0;
    staffs.forEach((staff, i) => {
      const state = read.has(i) ? 'read' : i === now ? 'now' : 'found';
      if (staff.dataset.state === state) return;
      // (several read since the last answer: one after the other, as they were)
      staff.style.setProperty('--after', `${state === 'read' ? order++ * 140 : 0}ms`);
      staff.dataset.state = state;
      if (state !== 'now') return;
      const outline = told!.at![i];
      const xs = outline.filter((_, k) => k % 2 === 0).map((v) => v * 1000);
      const ys = outline.filter((_, k) => k % 2 === 1).map((v) => v * 1000);
      marks.querySelector('clipPath polygon')!.setAttribute('points', pointsOf(outline));
      const sweep = marks.querySelector<SVGRectElement>('.cvp-sweep')!;
      const width = Math.max(...xs) - Math.min(...xs);
      for (const [name, value] of [['x', Math.min(...xs)], ['y', Math.min(...ys)], ['width', width * 0.22], ['height', Math.max(...ys) - Math.min(...ys)]] as const) sweep.setAttribute(name, value.toFixed(1));
    });
    marks.toggleAttribute('data-reading', now !== undefined);
  };

  return {
    el,
    show(now) {
      if (said.textContent !== now.doing) said.textContent = now.doing;
      const { told } = now;

      const key = JSON.stringify(now.steps);
      if (key !== rows) {
        rows = key;
        list.replaceChildren(
          ...now.steps.map((step) => {
            const li = document.createElement('li');
            li.dataset.state = step.state;
            const mark = document.createElement('span');
            mark.className = 'cvp-mark';
            mark.innerHTML = step.state === 'done' ? '<svg class="i" aria-hidden="true"><use href="#i-check"/></svg>' : '';
            const words = document.createElement('div');
            words.className = 'cvp-words';
            const text = document.createElement('p');
            text.className = 'cvp-step';
            text.textContent = step.text;
            words.append(text);
            if (step.state === 'now') {
              li.setAttribute('aria-current', 'step');
              words.append(detail, bar);
            } else if (step.note) {
              const note = document.createElement('span');
              note.className = 'cvp-note';
              note.textContent = step.note;
              text.append(' ', note);
            }
            if (step.state === 'done') {
              const done = document.createElement('span');
              done.className = 'vh';
              done.textContent = `, ${ct('stepDone')}`;
              text.append(done);
            }
            li.append(mark, words);
            return li;
          }),
        );
      }
      if (detail.childElementCount !== now.detail.length || now.detail.some((text, i) => detail.children[i].textContent !== text)) {
        detail.replaceChildren(
          ...now.detail.flatMap((text, i) => {
            const part = document.createElement('span');
            part.textContent = text;
            return i ? [' ', part] : [part];
          }),
        );
      }
      bar.dataset.on = String(now.share !== null);
      bar.setAttribute('aria-hidden', String(now.share === null));
      bar.setAttribute('aria-label', now.doing);
      if (now.share !== null) {
        bar.setAttribute('aria-valuenow', String(Math.round(now.share * 100)));
        fill.style.transform = `scaleX(${now.share})`;
      } else bar.removeAttribute('aria-valuenow');

      // The picture: the page the converter is on, turned as it read it, its staffs; the audio heard
      const { page: place, pages } = now.place ?? { page: told?.page, pages: told?.pages ?? 1 };
      const own = told?.page && numbers?.[told.page - 1];
      // (the whole PDF: its pages are already their places)
      const number = own === (place ?? 0) - 1 ? undefined : own;
      pageText.textContent = category === 'audio' || !told?.page ? '' : number !== undefined ? `${ct('page', Number(number) + 1)}${pages > 1 ? ` (${place}/${pages})` : ''}` : pages > 1 ? ct('pageOf', place!, pages) : numbers ? ct('page', place!) : '';
      void picture((told?.page ?? 1) - 1, told?.turn ?? (shown.page === (told?.page ?? 1) - 1 ? shown.turn : 0));
      drawStaffs(told);
      const heard = category === 'audio' && told?.step === 'listen' && (told.total ?? 0) > 1 ? (told.done ?? 0) / told.total! : null;
      const share = now.sent ?? heard ?? 1;
      veil.style.transform = `translate${category === 'audio' ? 'X' : 'Y'}(${(share * 100).toFixed(1)}%)`;
      sheet.toggleAttribute('data-working', now.working && heard === null && !staffOf(told));
    },
    drop() {
      dropped = true;
      worker?.terminate();
      worker = null;
      upright = null;
      pic.replaceChildren();
    },
  };
}
