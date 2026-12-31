// The app's own events in Google Analytics (item L22 of docs/LEVE.md): what is used, never what a score is. They go
// only while the answer to the cookie question is yes (consent.ts says so here); before it, after Decline, and anywhere
// without the question, nothing is kept and nothing goes. A parameter is never a file's name, a title or what a score
// holds: only a format or a built-in plugin, from the fixed lists below.
import type { SupportFrom } from './support';
import type { VitrineFrom } from './vitrine';

/** The events and what each one carries. */
export interface AppEvents {
  score_new: undefined;
  /** a file opened, or a score made from a template ("modelo") */
  score_open: { formato: string };
  export: { formato: string };
  /** once for each score opened */
  play: undefined;
  /** a built-in plugin by its name; one the person installed is only "usuario" */
  plugin_run: { plugin: string };
  /** item L28b: a conversion begun, by its kind ("pdf", "imagem", "audio"...) and where ("servico", "navegador") */
  convert_start: { tipo: string; onde: ConvertPlace };
  /** item L23c: a file converted to a score; `onde` is where it ended (it may have begun in the other) */
  score_convert: { tipo: string; onde: ConvertPlace };
  /** item L28b: a conversion that gave no score, and why */
  convert_fail: { tipo: string; onde: ConvertPlace; motivo: ConvertFailure };
  /** item L23c: the answer to "How does your score look?" ("boa", "ruim"), with the kind converted */
  convert_rating: { nota: string; tipo: string };
  /** item L39: the support page opened, and from where; the Pix code copied, or (item L39b) the
   *  link to Ko-fi opened. Whether anyone paid, the app does not know */
  support_open: { onde: SupportFrom };
  support_copy: undefined;
  support_kofi: undefined;
  /** docs/VITRINE.md: the invitation to the Vitrine shown after an export; the Vitrine opened, in another tab, and from where */
  vitrine_offer: undefined;
  vitrine_open: { onde: VitrineFrom };
}
export type AppEvent = keyof AppEvents;
export type ConvertPlace = 'servico' | 'navegador';
/** Why a conversion gave no score: the service full, a limit of use, no connection, an upload too slow, one that did
 *  not come whole, also when sent again (item L43d), a file the device did not hand over, a file refused, no music found, too long a time, the conversion gone from the service, given up by the person, or anything else. */
export type ConvertFailure = 'cheio' | 'limite' | 'sem_conexao' | 'lento' | 'envio' | 'leitura' | 'arquivo' | 'sem_notas' | 'demorou' | 'perdida' | 'cancelada' | 'erro';

/** A refusal of the service (files.mjs's and queue.mjs's codes, as convertFile.ts's serviceWarning) as a reason. */
const REFUSALS: Record<string, ConvertFailure> = {
  busy: 'cheio',
  queue_full: 'cheio',
  low_disk: 'cheio',
  daily_limit: 'limite',
  one_at_a_time: 'limite',
  too_slow: 'lento',
  bad_request: 'envio',
  no_file: 'envio',
  unsupported_format: 'arquivo',
  mixed_file_types: 'arquivo',
  multiple_pdf_files: 'arquivo',
  too_many_audio_files: 'arquivo',
  too_many_images: 'arquivo',
  file_too_large: 'arquivo',
  audio_file_too_large: 'arquivo',
  body_too_large: 'arquivo',
  combined_image_too_large: 'arquivo',
  too_many_pages: 'arquivo',
  too_long: 'arquivo',
  image_too_large: 'arquivo',
  invalid_file: 'arquivo',
};
export const refusalReason = (error: unknown): ConvertFailure => (typeof error === 'string' && Object.hasOwn(REFUSALS, error) ? REFUSALS[error] : 'erro');
type Params = Record<string, string>;
export type EventSink = (name: AppEvent, params: Params) => void;

let allowed = false;
let sink: EventSink | null = null;
/** Events from before Google's script was asked for (a yes given before waits for the page to be idle): sent then. */
const waiting: [AppEvent, Params][] = [];
const MOST_WAITING = 20;

/** consent.ts: yes or no. A no forgets what was waiting. */
export function allowEvents(on: boolean): void {
  allowed = on;
  if (on) return;
  sink = null;
  waiting.length = 0;
}

/** Whether an event would be kept now (the yes to the cookies). */
export const eventsAllowed = (): boolean => allowed;

/** consent.ts: where the events go now that Google's script is there (gtag's 'event'). */
export function sendEventsTo(to: EventSink): void {
  if (!allowed) return;
  sink = to;
  for (const [name, params] of waiting.splice(0)) to(name, params);
}

/** Says that something was used; nothing at all without the yes. */
export function appEvent<E extends AppEvent>(name: E, ...[params]: AppEvents[E] extends undefined ? [] : [AppEvents[E]]): void {
  if (!allowed) return;
  const sent: Params = { ...(params ?? {}) };
  if (sink) sink(name, sent);
  else if (waiting.length < MOST_WAITING) waiting.push([name, sent]);
}

/** A file's suffix as the format's name: one for each format, whatever suffix it came with (the suffixes the engine
 *  opens, protocol.ts's OPEN_SUFFIXES, and the ones File > Export writes). Another one: "outro". */
const FORMATS: Record<string, string> = {
  mscz: 'mscz',
  'mscz~': 'mscz',
  mscx: 'mscx',
  mscs: 'mscs',
  musicxml: 'musicxml',
  xml: 'musicxml',
  mxl: 'musicxml',
  gp: 'guitarpro',
  gpx: 'guitarpro',
  gp3: 'guitarpro',
  gp4: 'guitarpro',
  gp5: 'guitarpro',
  gtp: 'guitarpro',
  ptb: 'powertab',
  mei: 'mei',
  tef: 'tabledit',
  mid: 'midi',
  midi: 'midi',
  kar: 'midi',
  mgu: 'bandinabox',
  sgu: 'bandinabox',
  md: 'musedata',
  bmw: 'bagpipe',
  bww: 'bagpipe',
  cap: 'capella',
  capx: 'capella',
  ove: 'overture',
  scw: 'overture',
  mnx: 'mnx',
  json: 'mnx',
  pdf: 'pdf',
  png: 'png',
  svg: 'svg',
  mp3: 'mp3',
  wav: 'wav',
  ogg: 'ogg',
  flac: 'flac',
  aac: 'aac',
  mp4: 'mp4',
  brf: 'braille',
  lrc: 'lrc',
};
export const formatOf = (suffix: string): string => (Object.hasOwn(FORMATS, suffix.toLowerCase()) ? FORMATS[suffix.toLowerCase()] : 'outro');

/** A plugin's name for plugin_run: the last part of a built-in one's address ("colornotes", "notenames"); a plugin the
 *  person installed may carry their own name, and is only "usuario". */
export function pluginName(uri: string, builtIn: boolean): string {
  if (!builtIn) return 'usuario';
  const parts = uri.replace(/\.qml$/, '').split('/');
  return parts[parts.length - 1] || 'usuario';
}
