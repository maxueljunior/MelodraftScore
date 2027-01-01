// File > Convert file… (item L23c of docs/LEVE.md): the rules of what can be sent to the conversion service, as the
// desktop's ConvertFileToScoreService::validateFiles checks them before anything leaves (one kind of file at a time, one
// PDF, one audio file, a number of images and their sizes), with the limits the service gives (GET /limits; the code of
// the service is tools/leve/conversao/servico/). Plain logic with no page, so tests/unit/leveConvert.test.ts drives it.
import type { Told } from '../../tools/leve/conversao/servico/progress.mjs';
import { formatOf } from '../../tools/leve/conversao/servico/refusals.mjs';
import { badlyRead } from './badlyRead';

export type Category = 'pdf' | 'image' | 'audio';

/** The service's limits, as the app uses them. */
export interface Limits {
  pdf: { maxFiles: number; maxBytes: number; maxPages: number };
  images: { maxFiles: number; maxBytes: number; maxPixels: number };
  audio: { maxFiles: number; maxBytes: number; maxSeconds: number };
  perDay: { jobs: number; units: number };
}

const MiB = 1024 * 1024;
/** The service's own defaults (config.mjs, L23b), used while /limits has not answered or when it cannot be reached. */
export const DEFAULT_LIMITS: Limits = {
  pdf: { maxFiles: 1, maxBytes: 75 * MiB, maxPages: 10 },
  images: { maxFiles: 10, maxBytes: 75 * MiB, maxPixels: 60_000_000 },
  audio: { maxFiles: 1, maxBytes: 50 * MiB, maxSeconds: 600 },
  perDay: { jobs: 50, units: 150 },
};

const positive = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback);

/** The limits from the service's answer to GET /limits; what is missing or wrong stays the default. PDF goes by homr, the
 *  program the app asks for (the service's default). */
export function limitsFrom(body: unknown): Limits {
  const b = (typeof body === 'object' && body ? body : {}) as Record<string, Record<string, unknown> | undefined>;
  const d = DEFAULT_LIMITS;
  const pages = (b.pdf?.max_pages ?? {}) as Record<string, unknown>;
  const perDay = b.per_device ?? b.per_address;
  return {
    pdf: { maxFiles: positive(b.pdf?.max_files, d.pdf.maxFiles), maxBytes: positive(b.pdf?.max_bytes, d.pdf.maxBytes), maxPages: positive(pages.homr, d.pdf.maxPages) },
    images: {
      maxFiles: positive(b.images?.max_files, d.images.maxFiles),
      maxBytes: positive(b.images?.max_bytes, d.images.maxBytes),
      maxPixels: positive(b.images?.max_pixels, d.images.maxPixels),
    },
    audio: { maxFiles: positive(b.audio?.max_files, d.audio.maxFiles), maxBytes: positive(b.audio?.max_bytes, d.audio.maxBytes), maxSeconds: positive(b.audio?.max_seconds, d.audio.maxSeconds) },
    // (by device since L28; before, by address)
    perDay: { jobs: positive(perDay?.jobs_per_day, d.perDay.jobs), units: positive(perDay?.units_per_day, d.perDay.units) },
  };
}

/** The suffixes of each kind (the desktop's allowedExtensions, and the formats the service reads). */
export const SUFFIXES: Record<Category, string[]> = { pdf: ['pdf'], image: ['png', 'jpg', 'jpeg'], audio: ['mp3', 'wav', 'flac'] };
/** Item L74: the videos whose sound is taken here (videoSound.ts) and goes on as an audio file, and the largest of them:
 *  ten minutes from a phone in its best quality. Only the pieces with the sound are read, whatever the size (measured up to
 *  it; docs/LEVE-REGISTRO.md, L74). */
export const VIDEO_SUFFIXES = ['mp4', 'mov', 'm4v', 'webm'];
export const MOST_VIDEO = 4 * 1024 * MiB;
/** Item L77: the audio files the service does not take, whose sound is taken here too: a phone's voice recorder writes M4A. */
export const HERE_SUFFIXES = ['m4a', 'aac'];
export const ALL_SUFFIXES = [...Object.values(SUFFIXES).flat(), ...HERE_SUFFIXES, ...VIDEO_SUFFIXES];

const suffixOf = (name: string): string => /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
export const isVideo = (name: string): boolean => VIDEO_SUFFIXES.includes(suffixOf(name));
/** Whether the sound is taken here before it is sent. An M4P, what a store locks, goes that way to be told why it cannot be. */
export const isTakenHere = (name: string): boolean => isVideo(name) || [...HERE_SUFFIXES, 'm4p'].includes(suffixOf(name));

/** A file's kind by its name, as the desktop's resolveFileCategory; null for any other. A video is its sound. */
export function categoryOf(name: string): Category | null {
  const suffix = suffixOf(name);
  if (isTakenHere(name)) return 'audio';
  for (const [category, suffixes] of Object.entries(SUFFIXES) as [Category, string[]][]) if (suffixes.includes(suffix)) return category;
  return null;
}

/** Why a set of files cannot be sent, as the desktop's errors (Err::Convert…): the limit broken, where it has one. */
export type Refusal =
  | { refused: 'unsupported' }
  | { refused: 'mixed' }
  | { refused: 'multiplePdf' }
  | { refused: 'tooManyAudio'; limit: number }
  | { refused: 'tooManyImages'; limit: number }
  | { refused: 'tooLarge'; limit: number }
  | { refused: 'videoTooLarge'; limit: number }
  | { refused: 'combinedTooLarge'; limit: number };

/** ConvertFileToScoreService::validateFiles, in its order: the kind of each file, one kind for all, an audio file's size,
 *  the number of files of that kind, and then the size of the PDF or of the images together. */
export function checkFiles(files: readonly { name: string; size: number }[], limits: Limits): { category: Category } | Refusal {
  if (files.length === 0) return { refused: 'unsupported' };
  let first: Category | null = null;
  let total = 0;
  for (const file of files) {
    const category = categoryOf(file.name);
    if (!category) return { refused: 'unsupported' };
    if (!first) first = category;
    else if (category !== first) return { refused: 'mixed' };
    if (isVideo(file.name)) {
      if (file.size > MOST_VIDEO) return { refused: 'videoTooLarge', limit: MOST_VIDEO };
    } else if (category === 'audio' && file.size > limits.audio.maxBytes) return { refused: 'tooLarge', limit: limits.audio.maxBytes };
    total += file.size;
  }
  const category = first!;
  if (category === 'pdf' && files.length > limits.pdf.maxFiles) return { refused: 'multiplePdf' };
  if (category === 'audio') return files.length > limits.audio.maxFiles ? { refused: 'tooManyAudio', limit: limits.audio.maxFiles } : { category };
  if (category === 'image' && files.length > limits.images.maxFiles) return { refused: 'tooManyImages', limit: limits.images.maxFiles };
  const max = category === 'image' ? limits.images.maxBytes : limits.pdf.maxBytes;
  if (total > max) return category === 'image' ? { refused: 'combinedTooLarge', limit: max } : { refused: 'tooLarge', limit: max };
  return { category };
}

/** Item L38c: what the app says to the service of a file it refused alone, for the day's sums: one of the service's codes
 *  and, of a format not taken, only the ending of the name, when it is one of the service's list ("outra" otherwise). Never
 *  the name. */
export interface Refused {
  code: string;
  format?: string;
}
export function unsupported(name: string): Refused {
  return { code: 'unsupported_format', format: formatOf(name) };
}
export function refusedOf(refusal: Refusal, files: readonly { name: string }[]): Refused {
  switch (refusal.refused) {
    case 'unsupported':
      return unsupported(files.find((f) => !categoryOf(f.name))?.name ?? '');
    case 'mixed':
      return { code: 'mixed_file_types' };
    case 'multiplePdf':
      return { code: 'multiple_pdf_files' };
    case 'tooManyAudio':
      return { code: 'too_many_audio_files' };
    case 'tooManyImages':
      return { code: 'too_many_images' };
    case 'tooLarge':
      return { code: categoryOf(files[0]?.name ?? '') === 'audio' ? 'audio_file_too_large' : 'file_too_large' };
    case 'videoTooLarge':
      return { code: 'file_too_large' };
    case 'combinedTooLarge':
      return { code: 'combined_image_too_large' };
  }
}

/** Item L43d: whether the service had an answer for a form that did not come whole (empty, cut, with no file, or a file with
 *  another size than it has here), and not for what the file is: it made no conversion of it, and it is worth sending again. */
export const cameBroken = (status: number, error: unknown): boolean =>
  status === 400 && (error === undefined || error === null || error === 'bad_request' || error === 'no_file');

/** Whether the service counts those (GET /limits, since item L38c): an older one is told nothing. */
export const countsRefusals = (body: unknown): boolean => (body as { refusals?: unknown } | null)?.refusals === true;
/** Item L43c: whether a conversion can be told the meter it goes on in, of the one before it. */
export const goesOnFrom = (body: unknown): boolean => (body as { continues?: unknown } | null)?.continues === true;

/** The name the score gets by default: the first file's, without its suffix (ConvertFileToScoreModel::defaultSaveAsName). */
export const baseName = (name: string): string => name.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');

/** Item L23r: the name a score of photos gets by default: none for a photo from the camera, which Safari names
 *  "image.jpg" every time (the app's "Untitled score" then). */
export const photoName = (name: string): string => (/^image$/i.test(baseName(name)) ? '' : baseName(name));

/** Item L23r: an iPhone photo still in HEIC, by its name or type (the app makes a JPG of it where it can). */
export const isHeic = (file: { name: string; type?: string }): boolean => /\.hei[cf]$/i.test(file.name) || /^image\/hei[cf]/i.test(file.type ?? '');

/** Item L23r: the images, by their place from 0, that gave the converted score no measure: homr skips a page with no
 *  staff without a word. By the converter's <!-- imgpage: page ... --> marks (L23n); none without any mark. */
export function pagesLeftOut(xml: string, images: number): number[] {
  const marked = new Set([...xml.matchAll(/<!--\s*imgpage:\s*(\d+) /g)].map((m) => Number(m[1])));
  return marked.size ? Array.from({ length: images }, (_, i) => i).filter((i) => !marked.has(i)) : [];
}

/** Item L59: what the converter says of a PDF with a score and, after it, the part of each instrument (homr_patch.py): the
 *  pages of the parts, by their place from 0, which it left out; what the next pages of the PDF go on from (undefined from a
 *  converter that does not know of it); and whether there is music left. */
export function partsAfter(xml: string): { pages: number[]; score?: string; music: boolean } {
  const pages = /<!--\s*parts:([\d\s]+)-->/.exec(xml)?.[1].trim().split(/\s+/).map(Number) ?? [];
  return { pages, score: /<!--\s*score:\s*(\d+(?::\d+){0,2})\s*-->/.exec(xml)?.[1], music: /<part\s/.test(xml) };
}

/** Item L80: of a conversion of `pages` pages of a PDF, the ones, by their place from 0, that gave the score no measure: all
 *  of them when it found no music (null), and none when the converter does not mark its pages. Not the parts of the
 *  instruments, left out on purpose and said apart. */
export function pagesEmpty(xml: string | null, pages: number): number[] {
  if (xml === null) return Array.from({ length: pages }, (_, i) => i);
  const { pages: parts, music } = partsAfter(xml);
  return (music ? pagesLeftOut(xml, pages) : pagesEmpty(null, pages)).filter((i) => !parts.includes(i));
}

/** Item L23w: the pages, by their place from 0, read too badly to be of use: the parts on a page came out with numbers of
 *  measures a fifth apart or more. Of 719 readings with several parts it spoke on 19: 18 with a tenth of the notes wrong
 *  or many more, and one with empty measures too many (docs/LEVE-REGISTRO.md, L23w). A page of one part never shows it,
 *  nor do most of the readings half wrong. Item L23o3: or homr was little sure of the page as a whole (badlyRead.ts).
 *  Item L23w2: or it threw away a staff that may have been a good one (<!-- staffsgone: how many -->). */
export function pagesMisread(xml: string): number[] {
  const pages = new Map<number, number[]>();
  const sures = new Map<number, number[]>();
  const gone = new Set<number>();
  for (const part of xml.split(/<part\s/).slice(1)) {
    const counts = new Map<number, number>();
    let page = 0;
    for (const [, mark, sure, lost] of part.matchAll(/<!--\s*imgpage:\s*(\d+) |<!--\s*sure:\s*(\d+)|<!--\s*(staffsgone):|<\/measure>/g)) {
      if (mark !== undefined) page = Number(mark);
      else if (lost) gone.add(page);
      else if (sure !== undefined) {
        if (!sures.has(page)) sures.set(page, []);
        sures.get(page)!.push(Number(sure));
      }
      else counts.set(page, (counts.get(page) ?? 0) + 1);
    }
    for (const [of, count] of counts) pages.set(of, [...(pages.get(of) ?? []), count]);
  }
  return [...pages].filter(([of, counts]) => gone.has(of) || Math.min(...counts) <= 0.8 * Math.max(...counts) || badlyRead(sures.get(of) ?? [])).map(([page]) => page).sort((a, b) => a - b);
}

/** A job as the service tells it (GET /jobs/<id>; queue.mjs's status). */
export interface Job {
  id: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  kind?: Category;
  /** what converts it on the service: homr, audiveris, transkun or mt3 */
  engine?: string;
  estimate_s?: number;
  ahead?: number;
  wait_s?: number;
  elapsed_s?: number;
  /** of a PDF or images, and of an audio */
  pages?: number;
  seconds?: number;
  /** how far it is (item L27); a service older than that does not say */
  progress?: Told;
  result?: { name: string; bytes: number; deleted: boolean };
  error?: { code: string; message?: string };
  reason?: string;
  /** what came of the instruments chosen, once done (item L41b): used, with the notes that had no place in them, or not */
  instruments?: { used?: boolean; left_out?: number };
}

/** What the progress shows for a job: waiting (with how many go first and the seconds until it starts), converting (the
 *  share done, by the time it should take; null once that time is past) or another state. */
export function progressOf(job: Job): { step: 'waiting'; ahead: number; startsIn: number } | { step: 'converting'; share: number | null; left: number } | { step: Job['state'] } {
  if (job.state === 'queued') return { step: 'waiting', ahead: Math.max(0, job.ahead ?? 0), startsIn: Math.max(0, job.wait_s ?? 0) };
  if (job.state === 'running') {
    const estimate = Math.max(1, job.estimate_s ?? 1);
    const elapsed = Math.max(0, job.elapsed_s ?? 0);
    return elapsed >= estimate ? { step: 'converting', share: null, left: 0 } : { step: 'converting', share: elapsed / estimate, left: estimate - elapsed };
  }
  return { step: job.state };
}

// --- The steps of a conversion, as the progress page lists them (item L27): only steps that there are, and only what is
// known to be done marked so. A service that does not say how far it is (before L27) has one step for all it does.

export type StepKey = 'prepare' | 'send' | 'wait' | 'get' | 'start' | 'staffs' | 'read' | 'pages' | 'listen' | 'beat' | 'write' | 'convert' | 'open';
export type StepState = 'done' | 'now' | 'next';

export interface Going {
  /** where it is: choosing where to convert, sending, in the line, the first download and the opening of the converter
   *  of this computer, converting, and opening the score */
  at: 'prepare' | 'send' | 'wait' | 'get' | 'start' | 'convert' | 'open';
  category: Category;
  pages: number;
  /** converted on this computer */
  here: boolean;
  /** it was in the line; the converter had to be downloaded */
  waited: boolean;
  downloaded: boolean;
  /** whether what converts it says how far it is, and what it said last */
  tells: boolean;
  told?: Told;
  /** an audio whose beat is looked for (MT3 and Basic Pitch) */
  beat: boolean;
}

export function stepsOf(g: Going): { key: StepKey; state: StepState }[] {
  const pages = g.told?.pages ?? g.pages;
  const many = g.category !== 'audio' && pages > 1;
  const work: StepKey[] = !g.tells ? ['convert'] : g.category === 'audio' ? ['listen', ...(g.beat ? ['beat' as const] : []), 'write'] : many ? ['pages', 'write'] : ['staffs', 'read', 'write'];
  const before: StepKey[] = g.at === 'prepare' ? ['prepare'] : g.here ? [...(g.downloaded ? ['get' as const] : []), 'start'] : ['send', ...(g.waited ? ['wait' as const] : [])];
  const keys: StepKey[] = [...before, ...work, 'open'];
  let now: StepKey = work[0];
  if (g.at !== 'convert') now = g.at;
  else if (g.tells && g.told && g.told.step !== 'start') {
    const step = g.told.step;
    now = many && (step !== 'write' || (g.told.page ?? 1) < pages) ? 'pages' : step;
  }
  const at = Math.max(0, keys.indexOf(now));
  return keys.map((key, i) => ({ key, state: i < at ? 'done' : i === at ? 'now' : 'next' }));
}

/** Which staff of the page is being read, counted from 1, of how many (a grand staff read at once is two): null before
 *  the staffs are found. */
export function staffOf(told: Told | undefined): { staff: number; staffs: number } | null {
  if (!told?.count?.length) return null;
  const count = told.count;
  const staffs = count.reduce((a, b) => a + b, 0);
  const read = (told.read ?? []).reduce((n, i) => n + (count[i] ?? 0), 0);
  return { staff: Math.min(staffs, read + 1), staffs };
}

/** The share done that was really counted, 0 to 1: staffs read (of all pages, each page the same) or audio heard; null
 *  when there is nothing counted. */
export function shareOf(told: Told | undefined): number | null {
  if (!told) return null;
  if (told.step === 'listen') return told.total && told.total > 1 ? (told.done ?? 0) / told.total : null;
  if (!told.page || !told.pages) return null;
  const at = staffOf(told);
  if (!at && told.pages === 1 && (told.part ?? 1) < 2) return null;
  const page = at ? (told.step === 'write' ? 1 : (at.staff - 1) / at.staffs) : 0;
  // (item L60: of the two pages on a sheet)
  return (told.page - 1 + ((told.part ?? 1) - 1 + page) / (told.parts ?? 1)) / told.pages;
}

/** Whether the service says how far a conversion is (GET /limits, since item L27). */
export const tellsProgress = (body: unknown): boolean => (body as { progress?: unknown } | null)?.progress === true;

/** Item L41b: the instruments the service takes a choice of, and how many at a time (GET /limits); null from one older than that. */
export function instrumentsOf(body: unknown): { names: string[]; max: number } | null {
  const i = (body as { instruments?: { names?: unknown; max?: unknown } } | null)?.instruments;
  if (!i || !Array.isArray(i.names) || typeof i.max !== 'number' || !(i.max > 0)) return null;
  const names = i.names.filter((n): n is string => typeof n === 'string');
  return names.length ? { names, max: i.max } : null;
}

/** Whether the service takes the file and the score with what is written after "Bad" (GET /limits, since item L30), for how
 *  many days and up to how many bytes; null from a service that does not, or has no room now: it is then not offered. */
export function feedbackFilesOf(body: unknown): { days: number; maxBytes: number } | null {
  const files = (body as { feedback?: { files?: Record<string, unknown> } } | null)?.feedback?.files;
  const days = files?.keep_days;
  const maxBytes = files?.max_bytes;
  return typeof days === 'number' && days > 0 && typeof maxBytes === 'number' && maxBytes > 0 ? { days, maxBytes } : null;
}

// --- Where a PDF or images are converted (item L23a4): on this computer, by homr in the browser (homrHere.ts), or on
// the service. The service is faster when it has no line (about 20 s a page there, 65 to 82 s here, item L23a3), so
// the browser is for when the service's line would take longer, when the service has nothing left for today, or when
// it does not answer; and only where the browser can (homrHere's canConvertHere: JSPI, a computer, enough memory).

/** What the choice goes by. */
export interface WhereFacts {
  /** this browser can convert here, and the site has homr/ */
  here: boolean;
  pages: number;
  /** what is still to download the first time, in bytes as stored (0 once kept) */
  missingBytes: number;
  /** the speed the browser says it downloads at, in bytes a second */
  bytesPerSecond: number;
  /** conversions waiting or running on the service (GET /health); null when it does not answer */
  line: number | null;
  /** the seconds before a page would start on the service's score lane (GET /health since L23h2: an audio file no longer
   *  holds up a PDF or images); when the service says it, it stands for the line */
  waitS?: number;
  /** what is left today for this address (GET /limits); null when not known */
  left: { jobs: number; units: number } | null;
  /** the service's seconds a page for homr (GET /limits) */
  servicePageS: number;
}

/** The times measured (L23a3, L23b): here, 3 to 4 s to open Python and 4 to prepare the models, and 65 to 82 s a page with
 *  4 threads; the title, 2 to 4 s once (L23m2). homr/ is about 0.72 of its size on Cloudflare Pages, as sent with Brotli
 *  (L23a5: 92.6 MB of 129.8, and with the title's models about 99.7 of 138.9; the models go as text/plain in
 *  leve/public/_headers, or Cloudflare would not compress them). On the service, about 15 s to start and, for
 *  each conversion ahead in its line, about 90 s (two pages of homr take about 51 s; audio takes longer). */
export const HERE_TIMES = { startS: 11, pageS: 75, compressed: 0.72 };
export const SERVICE_TIMES = { startS: 15, jobS: 90 };
/** The speed when the browser does not say (navigator.connection.downlink, which Chrome rounds and caps at 10 Mbit/s). */
export const DEFAULT_BYTES_PER_SECOND = 10e6 / 8;

export const hereSeconds = (f: Pick<WhereFacts, 'pages' | 'missingBytes' | 'bytesPerSecond'>): number =>
  (f.missingBytes * HERE_TIMES.compressed) / Math.max(1, f.bytesPerSecond) + HERE_TIMES.startS + f.pages * HERE_TIMES.pageS;

export const serviceSeconds = (f: Pick<WhereFacts, 'pages' | 'line' | 'waitS' | 'servicePageS'>): number =>
  f.line === null ? Infinity : SERVICE_TIMES.startS + f.pages * f.servicePageS + (f.waitS ?? f.line * SERVICE_TIMES.jobS);

export function whereToConvert(f: WhereFacts): 'here' | 'service' {
  if (!f.here) return 'service';
  if (f.left && (f.left.jobs < 1 || f.left.units < f.pages)) return 'here';
  return serviceSeconds(f) <= hereSeconds(f) ? 'service' : 'here';
}

/** What is left today, from GET /limits (its "today"). */
export function todayFrom(body: unknown): { jobs: number; units: number } | null {
  const today = (typeof body === 'object' && body ? (body as Record<string, unknown>).today : null) as Record<string, unknown> | null;
  if (!today || typeof today.jobs_left !== 'number' || typeof today.units_left !== 'number') return null;
  return { jobs: today.jobs_left, units: today.units_left };
}

/** How many pages a PDF seems to have, for the choice only (homr counts them for real): its page objects, when they are
 *  not packed in compressed streams; 1 otherwise. */
export function pdfPagesGuess(bytes: Uint8Array): number {
  const text = new TextDecoder('latin1').decode(bytes);
  return Math.max(1, (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length);
}

// --- The pages of a long PDF (item L43): which of them to convert, chosen by their pictures or written, as in a print
// dialog. Pages count from 0 here and from 1 in what the person reads and writes.

/** The pages as they are written: "1-5, 8". */
export function pagesText(pages: readonly number[]): string {
  const runs: [number, number][] = [];
  for (const page of [...pages].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && page === last[1] + 1) last[1] = page;
    else if (!last || page > last[1]) runs.push([page, page]);
  }
  return runs.map(([from, to]) => (from === to ? `${from + 1}` : `${from + 1}-${to + 1}`)).join(', ');
}

/** The pages written, in the order of the PDF and each once; or what is wrong: nothing written, not page numbers, or a
 *  page the PDF does not have. Any dash and any comma, also the wide ones of a Japanese or Chinese keyboard. */
export function readPages(text: string, total: number): { pages: number[] } | { wrong: 'none' | 'text' | 'missing' } {
  const written = text.normalize('NFKC').replace(/[\u2010-\u2015\u2212\u301c~]/g, '-').replace(/[;\u3001]/g, ',').replace(/\s*-\s*/g, '-');
  const pages = new Set<number>();
  for (const part of written.split(/[,\s]+/).filter(Boolean)) {
    const run = /^(\d{1,6})(?:-(\d{1,6}))?$/.exec(part);
    if (!run) return { wrong: 'text' };
    const ends = [Number(run[1]), Number(run[2] ?? run[1])];
    const [from, to] = [Math.min(...ends), Math.max(...ends)];
    if (from < 1 || to > total) return { wrong: 'missing' };
    for (let page = from; page <= to; page += 1) pages.add(page - 1);
  }
  return pages.size ? { pages: [...pages].sort((a, b) => a - b) } : { wrong: 'none' };
}

/** The pages chosen at first: the first ones not converted yet, as many as go at a time. */
export function firstPages(total: number, most: number, done: ReadonlySet<number>): number[] {
  const all = Array.from({ length: total }, (_, i) => i);
  const left = all.filter((page) => !done.has(page));
  return (left.length ? left : all).slice(0, most);
}
