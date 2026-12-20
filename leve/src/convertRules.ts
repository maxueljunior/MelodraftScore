// File > Convert file… (item L23c of docs/LEVE.md): the rules of what can be sent to the conversion service, as the
// desktop's ConvertFileToScoreService::validateFiles checks them before anything leaves (one kind of file at a time, one
// PDF, one audio file, a number of images and their sizes), with the limits the service gives (GET /limits; the code of
// the service is tools/leve/conversao/servico/). Plain logic with no page, so tests/unit/leveConvert.test.ts drives it.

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
  perDay: { jobs: 10, units: 30 },
};

const positive = (value: unknown, fallback: number): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback);

/** The limits from the service's answer to GET /limits; what is missing or wrong stays the default. PDF goes by homr, the
 *  program the app asks for (the service's default). */
export function limitsFrom(body: unknown): Limits {
  const b = (typeof body === 'object' && body ? body : {}) as Record<string, Record<string, unknown> | undefined>;
  const d = DEFAULT_LIMITS;
  const pages = (b.pdf?.max_pages ?? {}) as Record<string, unknown>;
  return {
    pdf: { maxFiles: positive(b.pdf?.max_files, d.pdf.maxFiles), maxBytes: positive(b.pdf?.max_bytes, d.pdf.maxBytes), maxPages: positive(pages.homr, d.pdf.maxPages) },
    images: {
      maxFiles: positive(b.images?.max_files, d.images.maxFiles),
      maxBytes: positive(b.images?.max_bytes, d.images.maxBytes),
      maxPixels: positive(b.images?.max_pixels, d.images.maxPixels),
    },
    audio: { maxFiles: positive(b.audio?.max_files, d.audio.maxFiles), maxBytes: positive(b.audio?.max_bytes, d.audio.maxBytes), maxSeconds: positive(b.audio?.max_seconds, d.audio.maxSeconds) },
    perDay: { jobs: positive(b.per_address?.jobs_per_day, d.perDay.jobs), units: positive(b.per_address?.units_per_day, d.perDay.units) },
  };
}

/** The suffixes of each kind (the desktop's allowedExtensions, and the formats the service reads). */
export const SUFFIXES: Record<Category, string[]> = { pdf: ['pdf'], image: ['png', 'jpg', 'jpeg'], audio: ['mp3', 'wav', 'flac'] };
export const ALL_SUFFIXES = Object.values(SUFFIXES).flat();

/** A file's kind by its name, as the desktop's resolveFileCategory; null for any other. */
export function categoryOf(name: string): Category | null {
  const suffix = /\.([^.]+)$/.exec(name)?.[1]?.toLowerCase() ?? '';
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
    if (category === 'audio' && file.size > limits.audio.maxBytes) return { refused: 'tooLarge', limit: limits.audio.maxBytes };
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

/** The name the score gets by default: the first file's, without its suffix (ConvertFileToScoreModel::defaultSaveAsName). */
export const baseName = (name: string): string => name.replace(/^.*[\\/]/, '').replace(/\.[^.]*$/, '');

/** A job as the service tells it (GET /jobs/<id>; queue.mjs's status). */
export interface Job {
  id: string;
  state: 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
  kind?: Category;
  estimate_s?: number;
  ahead?: number;
  wait_s?: number;
  elapsed_s?: number;
  result?: { name: string; bytes: number; deleted: boolean };
  error?: { code: string; message?: string };
  reason?: string;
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
