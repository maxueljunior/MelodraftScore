// File > Convert file… (item L23c of docs/LEVE.md): the desktop's Convert file to score dialog (ConvertFileToScoreDialog.qml
// and its pages: SelectFilePage, SelectedFilesPage with SingleFilePanel or MultipleFilesPanel, FileRequirements and
// SaveAsField; the questions of ConvertFileToScoreModel), with its rules (convertRules.ts). The desktop sends the files to
// its maker's site, which needs an account, and the score comes back to its online scores; here they go to Melodraft's
// own conversion service (tools/leve/conversao/servico/, item L23b), with no account, and the score it gives back
// (MusicXML or MIDI) opens in a new tab through the importers the engine has. For audio the dialog asks what plays in it:
// piano goes to Transkun, anything else to MT3, with a staff for each instrument (item L23h2; from L23e to L23h2 it was
// converted on the device, by Basic Pitch: audioToScore.ts, now unused), and it says how long it should take. In place of
// the desktop's link from YouTube or Audio.com (ConvertFromLinkPanel and LinkEntryPage), which this app does not download,
// a computer's Chrome or Edge records the sound of a tab that plays (tabRecorder.ts, item L23f), and the recording goes on
// as an audio file chosen; elsewhere the first page says where it can be done, or, on a phone, says nothing. While it
// converts, the dialog shows the person's page or sound with what the converter does on it, the steps, the place in the
// line and the time left (convertProgress.ts, item L27); it can be closed and the conversion goes on, as the desktop's
// "Your score is being processed", with a slip that says the step, that the score is ready or what went wrong (convertTray.ts, item L27b). Once open, the desktop's "How does your score
// look?" (ReviewScoreQualityPanel) asks for a rating, which goes only as an anonymous event (appEvents.ts), so only with
// the yes to the cookies; after Bad, what went wrong can be written and sent to the service (item L23g), and with it, only
// if the box is ticked, the file and the score that came out (item L30). Who got no score can say what happened too, from the
// message that says why (item L43b). On a phone or tablet
// the pages are also photographed one after the other with the camera (item L23r: Safari gives one photo at a time), each
// with its small picture, to enlarge, take again, move or remove before Convert. A PDF with more pages than one conversion takes
// goes in several, one after the other, and their scores become one (convertJoin.ts, item L43c); the person can choose only
// some of its pages (convertPages.ts, item L43). Downloaded the first time it is used, with its texts (convertTexts.ts).
import './convertFile.css';
import { CONVERTER_ADDRESS } from './addresses';
import { cleanPhoto } from './cleanPhoto';
import { deviceOfDay } from './deviceId';
import { setAccept } from './fileAccept';
import { appEvent, refusalReason, type ConvertFailure, type ConvertPlace } from './appEvents';
import {
  ALL_SUFFIXES, HERE_SUFFIXES, VIDEO_SUFFIXES, MOST_VIDEO, DEFAULT_BYTES_PER_SECOND, DEFAULT_LIMITS, HERE_TIMES, SUFFIXES, baseName, cameBroken, categoryOf, checkFiles, countsRefusals, feedbackFilesOf, goesOnFrom, instrumentsOf, isHeic, isTakenHere, isVideo, refusedOf, unsupported, limitsFrom, pagesEmpty, pagesLeftOut, pagesMisread, pagesText, partsAfter, pdfPagesGuess, photoName, progressOf, shareOf, staffOf, stepsOf, tellsProgress, todayFrom, whereToConvert,
  type Category, type Going, type Job, type Limits, type Refusal, type Refused, type StepKey,
} from './convertRules';
import { FULL, KEPT_MS, againIn, noAnswer, unknownThere } from './convertAgain';
import { tooFull } from './convertCrowded';
import { instrumentsPicker, type Instrument } from './convertInstruments';
import { joinPieces, timesAfter, type Piece } from './convertJoin';
import { stavesOn } from './convertLook';
import { pagesPicker, takePages, type PagesPicker } from './convertPages';
import { NotHanded, readToSend, stillThere } from './convertRead';
import { withSlursPaired } from './convertSlurs';
import { progressView, type ProgressNow, type ProgressView } from './convertProgress';
import { cn, ct, sentences } from './convertTexts';
import { nt } from './numberTexts';
import { makeTray, type Tray, type TrayNow } from './convertTray';
import { ask, button, makeDialog } from './dialog';
import { HereError, canConvertHere, convertHereWithHomr, homrMissing, type HereRun } from './homrHere';
import type { PhotoAdvice } from './photoCheck';
import { forget, look, readable, showPhoto } from './convertPhotos';
import { clock, recordRate, recordTab, type RecordEnd, type RecordRefusal, type TabRecorder } from './tabRecorder';
import { askSupport } from './supportAsk';
import { tabRecording } from './tabRecording';
import { lang, langTag, t } from './i18n';
import { NoSound, wavOfSound } from './videoSound';
import { allowedName } from './workspaces';
import { Progress, type Told } from '../../tools/leve/conversao/servico/progress.mjs';

/** What the app gives the dialog. */
export interface ConvertHost {
  /** Opens the converted file in a new tab, next to what it came from when that has pages (item L23n); true when the tab
   *  is there. `pages`: which pages of a longer PDF those are, from 0 (item L43). `numbered`: whether all its measures are
   *  to be numbered, asked once it is open (item L49). `empty`: the pages, by their place in the file, that gave it no
   *  music, said over them there (item L80). */
  open(file: File, from: { files: File[]; kind: 'pdf' | 'image'; pages?: number[]; empty?: number[] } | undefined, numbered: () => boolean): Promise<boolean>;
  /** Goes to a page of the original beside the score open, by its place in the file (item L80). */
  seePage(at: number): void;
  /** A short message in the app's toast. */
  tell(text: string): void;
  /** The keyboard goes back to the score. */
  leave(): void;
  /** Opens the support page (item L39). */
  support(): void;
}

/** What plays in an audio file: piano goes to the service's Transkun, a solo voice to its GAME (item L40b; still asked for
 *  as Basic Pitch, item L23k2, which does it when GAME cannot), anything else to its MT3 (item L23h2),
 *  with YourMT3+ beside it (item L41; still asked for as MT3, which does it alone when YourMT3+ cannot). */
type Source = 'piano' | 'voice' | 'other';
const ENGINE: Record<Source, string> = { piano: 'transkun', voice: 'basicpitch', other: 'mt3' };

/** Item L43: the pages chosen of a PDF with more than one conversion takes, from 0, and the PDF made of them, which is what
 *  is converted, drawn and sent, when one conversion takes them (item L43c); the whole one is for choosing again and for the
 *  others. */
interface FromPages {
  whole: File;
  total: number;
  pages: number[];
  taken?: File;
}

/** Item L43c: the pages of a long PDF converted a few at a time, one conversion after the other, and joined at the end. It
 *  goes from the Conversion of one piece to the next, and outlives one cut short, to go on with. */
interface Long {
  done: Piece[];
  /** how many of the pages chosen the pieces done had */
  at: number;
  /** the meter each part was in at the end of the last piece with music */
  times?: string;
  /** the pages, by their place in the PDF, read badly, and the ones with no music in the score (item L80) */
  bad: number[];
  empty: number[];
  /** Item L59: the pages of the parts of the instruments, left out, and what the converter goes on from to know them: '' when
   *  it says nothing of them, or the person wants them all */
  parts: number[];
  score: string;
  /** the most pages of a piece, when less than usual is left today */
  most?: number;
  /** why the next piece waits to be sent again, and since when; and whether it was converted once more already */
  waiting?: 'offline' | 'busy';
  since?: number;
  again?: boolean;
  /** how many pages the score had that was opened last */
  given?: number;
  /** it ended before the last page: why, or null when the person stopped it */
  cut?: Warning | null;
}
/** What is left of a long PDF, to go on with. */
type LongLeft = Pick<Conversion, 'name' | 'numbered' | 'together'> & { from: FromPages; long: Long };

/** One conversion, from the files chosen to the score given back. */
interface Conversion {
  files: File[];
  from?: FromPages;
  long?: Long;
  /** the meter this piece goes on in, and whether its converter was told */
  times?: string;
  toldTimes?: boolean;
  /** Item L59: the parts of the instruments after the score of a PDF are converted too, as the person asked */
  together?: boolean;
  /** the pages of the PDF, once counted here */
  pages?: number;
  category: Category;
  source?: Source;
  /** the instruments the person said play in it (item L41b), kept to choose again, and whether they went with the file */
  instruments?: Instrument[];
  toldInstruments?: boolean;
  /** the sound of a tab recorded here (item L23f), and not a file chosen */
  recorded?: boolean;
  /** the name of the video, M4A or AAC this sound was taken from (items L74 and L77) */
  video?: string;
  /** all the measures numbered in the score, chosen while it is converted (item L49) */
  numbered?: boolean;
  /** where it goes, once chosen: for the events of item L28b, one when it begins and one when it ends */
  where?: ConvertPlace;
  /** choosing between this computer and the service (a PDF or images, item L23a4) */
  choosing?: boolean;
  /** a PDF or images converted on this computer by homr (item L23a4): the first download, then each page */
  here?: HereProgress;
  /** the score's name (Save as) */
  name: string;
  xhr?: XMLHttpRequest;
  /** the converter of this browser broke with these files: only the service is left (item L28) */
  brokeHere?: boolean;
  /** the share of the upload sent, 0 to 1 */
  sent: number;
  /** item L43d: sent once more, after one that came broken or whose end is not known: the service then looks for the first */
  again?: boolean;
  /** it came broken the first time, and goes again by itself: said */
  resent?: boolean;
  /** item L63: when the service was found to have restarted and lost it: its files go again by themselves, once; and why
   *  that sending waits to be tried again (`misses` counts how often) */
  restarted?: number;
  waiting?: 'offline' | 'busy';
  job?: Job;
  /** it was in the line for a while (its step stays in the list, item L27) */
  waited?: boolean;
  /** what was said last of how far it was: a finished job says no more, and the page read stays marked */
  told?: Told;
  /** the score given back, once downloaded */
  result?: File;
  timer?: number;
  /** polls that failed in a row, and when the service last answered (Date.now) */
  misses: number;
  answered: number;
  /** downloads of the score that failed */
  lostDownloads: number;
  /** the score is being opened; or its slip was put away, and it waits in File > Convert file… (item L27b) */
  opening?: boolean;
  dismissed?: boolean;
}

/** What can be done about a conversion that gave no score: see the files chosen, which stay; send them again as they are;
 *  or choose another. */
type WayOut = 'see' | 'retry' | 'another';

type Page = 'select' | 'record' | 'sound' | 'chosen' | 'progress' | 'ready';

/** How a conversion on this computer goes: the bytes of the first download, then what homr says (item L27). */
interface HereProgress {
  run?: HereRun;
  step: 'download' | 'start' | 'convert';
  downloaded: boolean;
  done: number;
  total: number;
  progress: Progress;
}

/** The sound of a tab being recorded (the record page): idle, the browser asking for the tab, or recording (from the
 *  sharing on; the seconds count from the first sound). */
interface Recording {
  state: 'idle' | 'asking' | 'on';
  recorder?: TabRecorder;
  seconds: number;
  started: boolean;
  /** when the sharing began, to say after a while that no sound came */
  since: number;
  peak: number;
}

let host: ConvertHost;
let limits: Limits = DEFAULT_LIMITS;
let limitsAsked: Promise<void> | null = null;
/** what the service has left today for this address, and its seconds a page (GET /limits), for where to convert */
let today: { jobs: number; units: number } | null = null;
let servicePageS = 20;
/** whether the service says how far a conversion is (item L27), and the pages a PDF seems to have */
let serviceTells = false;
/** whether the service takes the file with what is written after "Bad", and for how long it keeps it (item L30) */
let feedbackFiles: ReturnType<typeof feedbackFilesOf> = null;
/** Item L43b: whether it takes the file also when there is no score to go with it */
let feedbackAlone = false;
/** Item L41b: the instruments the service takes a choice of */
let serviceInstruments: ReturnType<typeof instrumentsOf> = null;
/** Item L43c: whether the service can be told the meter a conversion goes on in */
let serviceGoesOn = false;
/** Item L38c: whether the service counts what is refused here */
let serviceCounts = false;
/** the service's seconds to start a conversion, and its seconds for each second of audio, by what plays (GET /limits) */
let serviceStartS = 15;
const audioFactor: Record<Source, number> = { piano: 2, voice: 0.15, other: 2 };
let dialog: ReturnType<typeof makeDialog> | null = null;
/** the files chosen, before Convert */
let chosen: { files: File[]; category: Category; name: string; source?: Source; instruments?: Instrument[]; recorded?: boolean; video?: string; seconds?: number | null; from?: FromPages; numbered?: boolean; together?: boolean } | null = null;
/** Item L43: the PDF chosen, open to count its pages and to choose among them; Convert pressed while it opens; and, of each
 *  PDF with too many pages, the ones converted since the app was opened, with the last such PDF, to go on with. */
let picker: PagesPicker | null = null;
let readying: Promise<unknown> | null = null;
const converted = new Map<string, Set<number>>();
const pdfKey = (file: File): string => `${file.name}\u0000${file.size}`;
let rest: { file: File; pages: number[]; left?: LongLeft } | null = null;
let recording: Recording | null = null;
let conversion: Conversion | null = null;
/** Items L74 and L77: the video, M4A or AAC whose sound is being taken, and what stops it */
let taking: { video: File; stop: AbortController } | null = null;
/** Item L77: the size of the M4A or AAC a WAV was made of, shown in the place of the WAV's, some ten times it */
const sizeBefore = new WeakMap<File, number>();
/** Item L43d: the last sending ended with no answer, and may have come: Retry says so to the service */
let unsure = false;
/** the progress page's picture and steps, and the slip shown while the window is closed (items L27 and L27b) */
let view: ProgressView | null = null;
let tray: Tray | null = null;
/** what went wrong with the window closed, for the slip */
let notice: (Warning & { way: WayOut; name: string; about: Converted }) | null = null;
let page: Page = 'select';
let saveAsField: HTMLInputElement | null = null;
/** Item L23r: the camera's own file input, kept in the dialog (never drawn again while the camera is up), and the photo
 *  the next one taken replaces */
let camera: HTMLInputElement;
let retaking: File | null = null;
/** A phone or tablet, where a file input can open the camera */
const hasCamera = () => matchMedia('(hover: none) and (pointer: coarse)').matches;
const ADVICE_TEXT = { dark: 'adviceDark', cut: 'adviceCut' } as const;

const svg = (body: string, size = 20) => `<svg class="i" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true">${body}</svg>`;
const ICONS: Record<Category, string> = {
  pdf: svg('<path d="M5 2.8h6.6L15.2 6.4V17.2H5Z"/><path d="M11.4 2.8v3.8h3.8"/><path d="M7.6 10.4h4.8M7.6 13.4h4.8"/>'),
  image: svg('<rect x="2.8" y="4" width="14.4" height="12" rx="0"/><path d="m2.8 14 4.4-4.6 3.4 3.4 2-2 4.6 4.6"/><circle cx="13" cy="7.6" r="1.2"/>'),
  audio: svg('<path d="M7.6 15.2V4.4l8-1.6v10.6"/><ellipse cx="5.6" cy="15.2" rx="2" ry="1.6"/><ellipse cx="13.6" cy="13.4" rx="2" ry="1.6"/>'),
};
const TAB_ICON = svg('<rect x="2.8" y="3.6" width="14.4" height="12.8"/><path d="M2.8 7h14.4"/><path d="M7.2 10v4M10 9.2v5.6M12.8 10.8v2.4"/>');
const RECORD_ICON = svg('<circle cx="10" cy="10" r="5" fill="currentColor" stroke="none"/>');
const STOP_ICON = svg('<rect x="5.6" y="5.6" width="8.8" height="8.8" fill="currentColor" stroke="none"/>');
const ADD_ICON = svg('<path d="M10 13.2V3.4M6 7.2l4-4 4 4"/><path d="M3.4 11.6v4.8h13.2v-4.8"/>', 40);
// Item L23m: a camera (how to take the photo, and L23r's buttons) and a warning (what to take again)
const CAMERA_ICON = svg('<path d="M2.8 6.4h3.4l1.4-2h4.8l1.4 2h3.4v9.6H2.8Z"/><circle cx="10" cy="11" r="2.8"/>', 18);
const ADVICE_ICON = svg('<path d="M10 3.2 17.6 16.4H2.4Z"/><path d="M10 8.2v3.8M10 13.8v.2"/>', 18);
const useIcon = (name: string) => `<svg class="i" aria-hidden="true"><use href="#${name}"/></svg>`;

/** A size as the desktop's DataFormatter::formatFileSize: KB under a megabyte, MB with one decimal at most;
 *  and GB, for a video. */
function sizeText(bytes: number): string {
  const number = (n: number, digits: number) => new Intl.NumberFormat(langTag, { maximumFractionDigits: digits }).format(n);
  if (bytes >= 1024 ** 3) return ct('gb', number(bytes / 1024 ** 3, 1));
  return bytes >= 1024 * 1024 ? ct('mb', number(bytes / (1024 * 1024), 1)) : ct('kb', number(Math.max(1, Math.round(bytes / 1024)), 0));
}
/** A wait or what is left, in whole minutes, or "less than a minute". */
const minutesText = (seconds: number): string => cn('minutes', Math.round(seconds / 60));

function iconButton(icon: string, label: string, run: () => void): HTMLButtonElement {
  const b = button('', 'b ic');
  b.setAttribute('aria-label', label);
  b.title = label;
  b.innerHTML = useIcon(icon);
  b.addEventListener('click', run);
  return b;
}

/** The limits the service gives now, asked once a session (the defaults when it cannot be reached). */
function askLimits(): Promise<void> {
  if (limitsAsked) return limitsAsked;
  limitsAsked = fetch(`${CONVERTER_ADDRESS}/limits`, { credentials: 'omit' })
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((body: unknown) => {
      limits = limitsFrom(body);
      readToday(body);
      if (picker) picker.refresh();
      else if (dialog && (page === 'select' || page === 'chosen')) render();
    })
    .catch(() => {
      limitsAsked = null;
    });
  return limitsAsked;
}

function readToday(body: unknown): void {
  today = todayFrom(body);
  serviceTells = tellsProgress(body);
  serviceCounts = countsRefusals(body);
  serviceGoesOn = goesOnFrom(body);
  serviceInstruments = instrumentsOf(body);
  feedbackFiles = feedbackFilesOf(body);
  feedbackAlone = (body as { feedback?: { files?: { no_score?: unknown } } } | null)?.feedback?.files?.no_score === true;
  const seconds = (body as { seconds?: Record<string, unknown> } | null)?.seconds ?? {};
  const read = (key: string, fallback: number) => (typeof seconds[key] === 'number' && (seconds[key] as number) > 0 ? (seconds[key] as number) : fallback);
  servicePageS = read('homr_page', servicePageS);
  serviceStartS = read('start', serviceStartS);
  audioFactor.piano = read('transkun_per_audio_second', audioFactor.piano);
  audioFactor.voice = read('basicpitch_per_audio_second', audioFactor.voice);
  audioFactor.other = read('mt3_per_audio_second', audioFactor.other);
}

// --- The texts of the desktop's warnings (ConvertFileToScoreScenario::showValidationError) and of the service's errors

interface Warning {
  title: string;
  text: string;
  /** Item L43b: why, as the service names it (feedback.mjs's FAILURES), when the person can say what happened. Not of a
   *  choice to be made again (kinds mixed, too many files), nor of a service that is not there to be told. */
  code?: string;
}
function refusalWarning(refusal: Refusal): Warning {
  switch (refusal.refused) {
    case 'unsupported':
      return { title: ct('unsupportedT'), text: ct('unsupported'), code: 'unsupported_format' };
    case 'mixed':
      return { title: ct('mixedT'), text: ct('mixed') };
    case 'multiplePdf':
      return { title: ct('multiplePdfT'), text: ct('multiplePdf') };
    case 'tooManyAudio':
      return { title: ct('tooManyAudioT'), text: cn('tooManyAudio', refusal.limit) };
    case 'tooManyImages':
      return { title: ct('tooManyImagesT'), text: cn('tooManyImages', refusal.limit) };
    case 'tooLarge':
      return { title: ct('tooLargeT'), text: ct('tooLarge', sizeText(refusal.limit)), code: 'file_too_large' };
    case 'videoTooLarge':
      return { title: ct('tooLargeT'), text: ct('videoLarge', sizeText(refusal.limit)), code: 'file_too_large' };
    case 'combinedTooLarge':
      return { title: ct('combinedT'), text: ct('combined', sizeText(refusal.limit)), code: 'combined_image_too_large' };
  }
}

/** The service's answer to a refused file (files.mjs's and queue.mjs's codes) as a warning in the app's language. */
export function serviceWarning(body: Record<string, unknown>): Warning {
  const { code = String(body.error ?? 'internal'), ...said } = serviceWords(body);
  return CHOSEN_WRONG.has(code) ? said : { ...said, code };
}
/** The refusals of what was chosen, or of a second conversion: there is nothing to tell of them. */
const CHOSEN_WRONG = new Set(['mixed_file_types', 'multiple_pdf_files', 'too_many_audio_files', 'too_many_images', 'one_at_a_time']);
function serviceWords(body: Record<string, unknown>): Warning {
  const num = (key: string) => (typeof body[key] === 'number' ? (body[key] as number) : 0);
  switch (body.error) {
    case 'unsupported_format':
      return refusalWarning({ refused: 'unsupported' });
    case 'mixed_file_types':
      return refusalWarning({ refused: 'mixed' });
    case 'multiple_pdf_files':
      return refusalWarning({ refused: 'multiplePdf' });
    case 'too_many_audio_files':
      return refusalWarning({ refused: 'tooManyAudio', limit: limits.audio.maxFiles });
    case 'too_many_images':
      return refusalWarning({ refused: 'tooManyImages', limit: num('max_files') || limits.images.maxFiles });
    case 'file_too_large':
    case 'audio_file_too_large':
    case 'body_too_large':
      return refusalWarning({ refused: 'tooLarge', limit: num('max_bytes') || limits.pdf.maxBytes });
    case 'combined_image_too_large':
      return refusalWarning({ refused: 'combinedTooLarge', limit: num('max_bytes') || limits.images.maxBytes });
    case 'too_many_pages':
      return { title: ct('tooManyPagesT'), text: ct('tooManyPages', num('pages'), num('max_pages')) };
    case 'too_long':
      return { title: ct('tooLongT'), text: ct('tooLong', cn('minutes', Math.ceil(num('seconds') / 60)), cn('minutes', Math.floor(num('max_seconds') / 60))) };
    case 'image_too_large':
      return { title: ct('imageTooLargeT'), text: ct('imageTooLarge', Math.floor(num('max_pixels') / 1e6)) };
    case 'bad_request':
    case 'no_file':
      return { title: ct('brokenT'), text: ct('broken') };
    case 'invalid_file':
      return { title: ct('unreadableT'), text: ct('unreadable') };
    case 'one_at_a_time':
      return { title: ct('oneAtATimeT'), text: ct('oneAtATime') };
    case 'daily_limit': {
      const at = typeof body.resets_at === 'string' ? new Date(body.resets_at) : null;
      const when = at && !Number.isNaN(at.getTime()) ? new Intl.DateTimeFormat(langTag, { dateStyle: 'medium', timeStyle: 'short' }).format(at) : '';
      // (something is left today, but less than this file takes: item L23u)
      if (num('units') && num('units_left') && num('jobs_left')) return { title: ct('unitsT'), text: ct('units', num('units'), num('units_left'), when) };
      // (many people behind one address, item L28: it is not this person who sent too much)
      if (body.scope === 'address') return { title: ct('addressT'), text: ct('address', when) };
      return { title: ct('dailyT'), text: ct('daily', limits.perDay.jobs, limits.perDay.units, when) };
    }
    case 'queue_full':
    case 'busy':
    case 'low_disk':
      return { title: ct('busyT'), text: ct('busy') };
    case 'too_slow':
      return { title: ct('slowT'), text: ct('slow') };
    default:
      return { title: ct('wrongT'), text: ct('wrong') };
  }
}

/** Item L38c: a file refused here, before anything was sent, goes into the service's sums of the day: the code and, of a
 *  format not taken, the ending of the name. Not waited for and never said: the warning is shown all the same, and a
 *  service that does not count them (an older one, or none reached) is told nothing. */
function countRefused(refused: Refused): void {
  void askLimits()
    .then(() => (serviceCounts ? fetch(`${CONVERTER_ADDRESS}/refused`, { method: 'POST', body: JSON.stringify(refused), credentials: 'omit', keepalive: true }) : null))
    .catch(() => {});
}

/** Item L43d: a file the device does not hand over, which is not one that the converter cannot read. */
const notHanded = (): Warning => ({ title: ct('notHandedT'), text: ct('notHanded'), code: 'not_handed' });
/** Nobody answered: the internet of this device is off, or it is there and the service is not (item L43b). */
const noService = (): Warning => (navigator.onLine ? { title: ct('awayT'), text: ct('away') } : { title: ct('offlineT'), text: ct('offline') });

const okButton = () => [{ label: ct('ok'), value: 'ok' as const, primary: true }];
/** A file refused here, before anything was sent: said, with the way to tell what happened (item L43b). */
function warn(warning: Warning, files: File[] = []): Promise<'ok' | null> {
  const category = files.length ? categoryOf(files[0].name) : null;
  return ask(warning.title, warning.text, okButton(), undefined, tellLine({ kind: category ? eventKind({ category }) : 'outro', converter: 'outro', files: [], photo: false, code: warning.code }));
}

// --- The dialog

/** Opens File > Convert file…; `files` are ones already chosen (dropped on the app, or opened with File > Open, which
 *  asks first: offerConversion). While a conversion runs, the dialog shows it. */
export function showConvert(given: ConvertHost, files: File[] = []): void {
  host = given;
  notice = null;
  void askLimits();
  if (!dialog) build();
  if (conversion?.result) page = 'ready';
  else if (conversion) page = 'progress';
  else if (files.length) {
    page = 'select';
    chosen = null;
  } else if (page !== 'chosen') page = 'select';
  render();
  if (!dialog!.el.open) dialog!.el.showModal();
  showProgress();
  focusPage();
  // (the files given go in as if dropped on the first page: a refusal says why over it)
  if (!conversion && files.length) void add(files);
}

/** A PDF, an image or an audio file opened as a score (File > Open, a drop on the app): the desktop's question
 *  (ConvertFileToScoreScenario::confirmConvert), and the dialog with the files when the answer is Proceed. */
export async function offerConversion(given: ConvertHost, files: File[]): Promise<void> {
  host = given;
  // (one at a time, as on the service: said, and not the files left without a word; item L23u)
  if (conversion && !conversion.result) {
    await warn({ title: ct('oneAtATimeT'), text: ct('oneAtATime') });
    showConvert(given);
    return;
  }
  const answer = await ask(ct('askT'), ct('ask'), [
    { label: ct('cancel'), value: 'cancel' },
    { label: ct('proceed'), value: 'proceed', primary: true },
  ]);
  if (answer === 'proceed') showConvert(given, conversion ? [] : files);
}

function build(): void {
  const d = makeDialog('convert-dlg', ct('titleAny'));
  d.el.classList.add('cv');
  // Item L26: "Beta" beside the title of every page; the pages before a conversion say what that means
  const badge = document.createElement('span');
  badge.className = 'm-badge cv-badge';
  badge.textContent = t('cvbBeta');
  d.el.querySelector('.dlg-head h2')!.after(badge);
  d.el.setAttribute('aria-describedby', 'cv-testing');
  // The close cross and Esc ask first while files are chosen (the desktop's onAboutToClose); during a conversion they
  // only close the window, and the conversion goes on.
  const cross = d.el.querySelector<HTMLButtonElement>('.dlg-head .b.ic')!;
  const own = cross.cloneNode(true) as HTMLButtonElement;
  cross.replaceWith(own);
  own.addEventListener('click', () => void requestClose());
  d.el.addEventListener('cancel', (event) => {
    event.preventDefault();
    void requestClose();
  });
  // Files dropped anywhere on the dialog (and never on the app behind it, which would open them)
  d.el.addEventListener('dragover', (event) => {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.stopPropagation();
    const accepts = page === 'select' || (page === 'chosen' && chosen?.category === 'image');
    event.dataTransfer.dropEffect = accepts ? 'copy' : 'none';
    d.el.classList.toggle('cv-over', accepts);
  });
  d.el.addEventListener('dragleave', (event) => {
    if (!event.relatedTarget || !d.el.contains(event.relatedTarget as Node)) d.el.classList.remove('cv-over');
  });
  d.el.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    d.el.classList.remove('cv-over');
    document.body.classList.remove('dropping');
    const files = [...(event.dataTransfer?.files ?? [])];
    if (files.length && (page === 'select' || (page === 'chosen' && chosen?.category === 'image'))) void add(files);
  });
  camera = document.createElement('input');
  camera.type = 'file';
  camera.hidden = true;
  camera.className = 'cv-camera';
  camera.accept = 'image/*';
  camera.setAttribute('capture', 'environment');
  camera.addEventListener('change', () => {
    const files = [...(camera.files ?? [])];
    camera.value = '';
    const old = retaking;
    retaking = null;
    if (files.length) void add(files, old);
  });
  d.el.append(camera);
  d.el.addEventListener('close', () => {
    showProgress();
    if (page !== 'progress') {
      view?.drop();
      view = null;
    }
    if (page === 'record') {
      dropRecording();
      page = 'select';
    }
    if (page === 'sound') {
      dropSound();
      page = 'select';
    }
    if (page === 'chosen' && !conversion) {
      chosen = null;
      page = 'select';
    }
    dropPicker();
  });
  document.body.append(d.el);
  dialog = d;
  tray = makeTray();
}

async function requestClose(): Promise<void> {
  if (page === 'record' && recording && recording.state !== 'idle') {
    const answer = await ask(ct('sureCancel'), ct('recordingLost'), [
      { label: ct('stay'), value: 'stay', primary: true },
      { label: ct('yesCancel'), value: 'cancel' },
    ]);
    if (answer !== 'cancel' || page !== 'record') return;
  }
  // (Convert just pressed, the PDF being read: the conversion is about to begin, and goes on with the window closed)
  await readying?.catch(() => {});
  if (page === 'chosen') {
    const answer = await ask(ct('sureCancel'), ct('selectionLost'), [
      { label: ct('stay'), value: 'stay', primary: true },
      { label: ct('yesCancel'), value: 'cancel' },
    ]);
    if (answer !== 'cancel') return;
    chosen = null;
    page = 'select';
  }
  dialog?.el.close();
}

const pageTitle = (): string => {
  const category = conversion?.category ?? chosen?.category;
  if (page === 'record' || page === 'sound') return ct('titleAudio');
  return category === 'pdf' ? ct('titlePdf') : category === 'image' ? ct('titleImages') : category === 'audio' ? ct('titleAudio') : ct('titleAny');
};

function render(): void {
  const d = dialog!;
  d.el.querySelector('.dlg-head h2')!.textContent = pageTitle();
  d.el.dataset.page = page;
  view?.drop();
  view = null;
  d.body.replaceChildren();
  d.foot.replaceChildren();
  saveAsField = null;
  if (page !== 'chosen' || picker?.file !== chosen?.files[0]) dropPicker();
  if (page === 'select' || page === 'chosen') {
    const testing = document.createElement('p');
    testing.id = testing.className = 'cv-testing';
    testing.textContent = ct('testing');
    d.body.append(testing);
  }
  if (page === 'select') renderSelect();
  else if (page === 'record') renderRecord();
  else if (page === 'sound') renderSound();
  else if (page === 'chosen') renderChosen();
  else if (page === 'progress') renderProgress();
  else renderReady();
}

function focusPage(): void {
  const d = dialog!;
  // (on a phone, the next page's photo, what plays in the audio or Convert, and not the name, whose keyboard would cover them)
  const target =
    page === 'chosen'
      ? (d.body.querySelector<HTMLElement>('.cv-shoot:not(:disabled)') ??
        (hasCamera() ? (d.body.querySelector<HTMLElement>('input[name="cv-source"]') ?? d.foot.querySelector<HTMLElement>('.btn.primary')) : saveAsField))
      : page === 'select'
        ? d.body.querySelector<HTMLElement>('.cv-shoot, .cv-select')
        : page === 'record'
          ? d.body.querySelector<HTMLElement>('.cv-rec-go')
          : d.foot.querySelector<HTMLElement>('.btn.primary, .btn:last-child');
  target?.focus();
}

/** The hidden file input the Select buttons open (the browser's own dialog, also on a phone). */
function filePicker(multiple: boolean, suffixes: string[]): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'file';
  input.hidden = true;
  input.multiple = multiple;
  // (a picker only of pictures keeps its filter everywhere: Android shows its photos)
  if (suffixes === SUFFIXES.image) input.accept = suffixes.map((s) => `.${s}`).join(',');
  else setAccept(input, suffixes, true);
  input.addEventListener('change', () => {
    const files = [...(input.files ?? [])];
    input.value = '';
    if (files.length) void add(files);
  });
  return input;
}

/** Opens the camera: for a new page, or in place of a photo. */
function takePhoto(replacing: File | null = null): void {
  retaking = replacing;
  camera.click();
}

function cameraButton(label: string, className: string): HTMLButtonElement {
  const b = button('', className);
  b.innerHTML = CAMERA_ICON;
  b.append(label);
  b.addEventListener('click', () => takePhoto());
  return b;
}

/** "File requirements" (FileRequirements.qml): a link that shows and hides the limits of each kind, or of the kind
 *  chosen. */
function requirements(category: Category | null): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'cv-req';
  const toggle = button('', 'cv-req-toggle');
  toggle.innerHTML = `<span>${ct('requirements')}</span>${svg('<circle cx="10" cy="10" r="7.2"/><path d="M10 9.2v4.4M10 6.6v.2"/>')}`;
  const list = document.createElement('div');
  list.className = 'cv-req-list';
  list.id = `cv-req-${category ?? 'all'}`;
  list.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', list.id);
  toggle.addEventListener('click', () => {
    list.hidden = !list.hidden;
    toggle.setAttribute('aria-expanded', String(!list.hidden));
  });
  const sections: [string, string[]][] = [];
  if (!category || category === 'pdf') {
    sections.push([ct('reqPdf'), [ct('maxSize', sizeText(limits.pdf.maxBytes)), cn('maxPages', limits.perDay.units), cn('perConversion', limits.pdf.maxFiles)]]);
  }
  if (!category || category === 'image') {
    sections.push([ct('reqImages'), ['PNG, JPG', ct('maxCombined', sizeText(limits.images.maxBytes)), cn('maxImages', limits.images.maxFiles)]]);
  }
  if (!category || category === 'audio') {
    const formats = [...SUFFIXES.audio, ...HERE_SUFFIXES].map((s) => s.toUpperCase()).join(', ');
    sections.push([
      ct('reqAudio'),
      [ct('format', formats), ct('maxSize', sizeText(limits.audio.maxBytes)), cn('maxMinutes', Math.floor(limits.audio.maxSeconds / 60)), cn('perConversion', limits.audio.maxFiles), ct('soloOnly')],
    ]);
    // (of a file of sound alone, nothing about a picture: item L77)
    if (!category || isVideo(chosen?.video ?? '')) sections.push([ct('reqVideo'), [ct('format', VIDEO_SUFFIXES.map((s) => s.toUpperCase()).join(', ')), ct('maxSize', sizeText(MOST_VIDEO)), ct('videoNote')]]);
  }
  for (const [title, items] of sections) {
    const section = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = title;
    const ul = document.createElement('ul');
    for (const item of items) {
      const li = document.createElement('li');
      li.textContent = item;
      ul.append(li);
    }
    section.append(h, ul);
    list.append(section);
  }
  // Item L23x: that a photo of a computer's screen comes out worse (on a phone the drop area's tip says it, not this too)
  if (category !== 'pdf' && category !== 'audio') {
    const screen = document.createElement('p');
    screen.className = 'cv-req-screen';
    screen.textContent = ct('screenTip');
    list.append(screen);
  }
  wrap.append(toggle, list);
  return wrap;
}

/** SelectFilePage: the drop area, what can be sent, Select; and Cancel. */
function renderSelect(): void {
  const d = dialog!;
  const zone = document.createElement('div');
  zone.className = 'cv-zone';
  const icon = document.createElement('div');
  icon.className = 'cv-zone-icon';
  icon.innerHTML = ADD_ICON;
  const title = document.createElement('p');
  title.className = 'cv-zone-title';
  title.textContent = ct('drag');
  const use = document.createElement('p');
  use.className = 'cv-zone-use';
  use.textContent = ct('use');
  // Item L23m: on a phone or tablet, Select also takes a photo: how to take a good one, before it is taken
  const tip = document.createElement('p');
  tip.className = 'cv-zone-tip';
  tip.innerHTML = CAMERA_ICON;
  // (item L23x: and that a photo of a computer's screen comes out worse; in a script without spaces, none between the two)
  tip.append(sentences(ct('photoTip'), ct('screenTip')));
  const input = filePicker(true, ALL_SUFFIXES);
  // Item L23r: on a phone or tablet the camera first, then Select for what is already there
  const shoot = hasCamera() ? cameraButton(ct('takePhoto'), 'btn primary cv-shoot') : null;
  const select = button(ct('select'), shoot ? 'btn cv-select' : 'btn primary cv-select');
  select.addEventListener('click', () => input.click());
  const buttons = document.createElement('div');
  buttons.className = 'cv-zone-buttons';
  buttons.append(...(shoot ? [shoot] : []), select);
  zone.append(icon, title, use, requirements(null), tip, buttons, input);
  d.body.append(zone);
  const can = tabRecording();
  // Item L23j: how to convert from YouTube, said on every device (no link; a file, or the sound of a tab)
  const youtube = document.createElement('p');
  youtube.className = 'cv-yt';
  youtube.textContent = ct(can === 'no' ? 'ytNotePhone' : 'ytNote');
  d.body.append(youtube);
  if (can !== 'no') d.body.append(recordPanel(can));
  if (rest) d.body.prepend(restPanel(rest));

  const note = document.createElement('p');
  note.className = 'dlg-where';
  note.textContent = ct(canConvertHere() ? 'privacyHere' : 'privacy');
  const cancel = button(ct('cancel'), 'btn');
  cancel.addEventListener('click', () => d.el.close());
  d.foot.append(note, cancel);
}

/** Item L43: the pages still to convert of the PDF converted in part, to go on without looking for the file again; what was
 *  converted of a long one that was cut goes in the same score (item L43c). */
function restPanel({ file, pages, left }: NonNullable<typeof rest>): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'cv-tab';
  const icon = document.createElement('span');
  icon.className = 'cv-kind';
  icon.innerHTML = ICONS.pdf;
  const text = document.createElement('p');
  text.textContent = ct('pagesRest', file.name, pagesText(pages));
  const go = button(ct('pagesGo'), 'btn cv-tab-go');
  go.addEventListener('click', () => (left ? goOn(left) : void add([file])));
  panel.append(icon, text, go);
  return panel;
}

// --- The pages of a PDF (item L43: convertPages.ts)

function dropPicker(): void {
  picker?.drop();
  picker = null;
}

/** The PDF chosen, opened to count its pages; the same one while it stays chosen, however often the page is drawn. */
function pickerFor(now: NonNullable<typeof chosen>): PagesPicker {
  if (picker) return picker;
  const [file] = now.files;
  const mine = pagesPicker(file, {
    atOnce: () => limits.pdf.maxPages,
    time(pages) {
      const seconds = Math.ceil(pages / limits.pdf.maxPages) * serviceStartS + pages * servicePageS;
      return seconds < 60 ? ct('audioTimeShort') : ct('audioTime', minutesText(seconds));
    },
    day: () => limits.perDay.units,
    scroller: dialog!.body,
    done: converted.get(pdfKey(file)) ?? new Set(),
    chosen: now.from?.pages,
  });
  void mine.ready.then(async (state) => {
    if (picker !== mine || chosen !== now || state !== 'locked') return;
    countRefused({ code: 'invalid_file' });
    chosen = null;
    page = 'select';
    render();
    await warn({ title: ct('lockedT'), text: ct('locked'), code: 'locked' }, [file]);
    if (page === 'select') focusPage();
  });
  picker = mine;
  return mine;
}

/** What goes of the PDF chosen when Convert is pressed: all of it, or a PDF of the pages chosen; null when it does not go
 *  yet (its pages are to be chosen, or it cannot be read, which was said). */
async function pdfToSend(now: NonNullable<typeof chosen>, mine: PagesPicker): Promise<Pick<Conversion, 'files' | 'from' | 'pages' | 'long'> | null> {
  const { from } = now;
  const same = (pages: number[]) => pages.length === from?.pages.length && pages.every((p, i) => p === from.pages[i]);
  // (the same pages once more, as Retry sends them: they are there already)
  if (from?.taken && (!mine.state || same(mine.pages))) return { files: [from.taken], from, pages: from.pages.length };
  const seen = mine.state === 'choose';
  const state = await mine.ready;
  if (picker !== mine || chosen !== now || state === 'locked') return null;
  if (state !== 'choose') return { files: now.files, pages: mine.total || undefined };
  // (Convert pressed before the pages were there: all of them go, unless it is not all: item L43c)
  if (!seen && mine.pages.length < mine.total) {
    mine.focus();
    return null;
  }
  const pages = mine.check();
  if (!pages) return null;
  // (more than one conversion takes: the first piece of them; the others follow, item L43c)
  const first = pages.slice(0, limits.pdf.maxPages);
  const taken = await mine.take(first);
  if (picker !== mine || chosen !== now) return null;
  if (!taken) {
    if (!(await stillThere(now.files))) {
      await warn(notHanded(), now.files);
      return null;
    }
    countRefused({ code: 'invalid_file' });
    await warn(serviceWarning({ error: 'invalid_file' }), now.files);
    return null;
  }
  const chose = { whole: now.files[0], total: mine.total, pages };
  if (first.length === pages.length) return { files: [taken], from: { ...chose, taken }, pages: pages.length };
  return { files: [taken], from: chose, pages: first.length, long: { done: [], at: 0, bad: [], empty: [], parts: [], score: now.together ? '' : '0' } };
}

// --- The sound of a tab (item L23f), in place of the desktop's link (ConvertFromLinkPanel and LinkEntryPage)

/** Under the drop area, as the desktop's "Or paste a link from YouTube (beta)" with Convert from link: here "Or record
 *  the sound of a tab", with Record a tab; where the browser cannot, where it can be done. */
function recordPanel(can: 'yes' | 'browser'): HTMLElement {
  const panel = document.createElement('div');
  panel.className = 'cv-tab';
  const icon = document.createElement('span');
  icon.className = 'cv-kind';
  icon.innerHTML = TAB_ICON;
  const text = document.createElement('p');
  text.textContent = ct(can === 'yes' ? 'recordOr' : 'recordElsewhere');
  panel.append(icon, text);
  if (can === 'yes') {
    const go = button(ct('recordTab'), 'btn cv-tab-go');
    go.addEventListener('click', () => {
      recording = { state: 'idle', seconds: 0, started: false, since: 0, peak: 0 };
      page = 'record';
      render();
      focusPage();
    });
    panel.append(go);
  }
  return panel;
}

/** The record page (the desktop's LinkEntryPage): what to do, in three steps; the time recorded of the longest that
 *  can be converted, the sound's level and where the recording is; Record, then Stop; and Cancel and Back. */
function renderRecord(): void {
  const d = dialog!;
  const box = document.createElement('div');
  box.className = 'cv-rec';
  const steps = document.createElement('ol');
  steps.className = 'cv-steps';
  for (const key of ['recordStep1', 'recordStep2', 'recordStep3'] as const) {
    const li = document.createElement('li');
    li.textContent = ct(key);
    steps.append(li);
  }
  const now = document.createElement('div');
  now.className = 'cv-rec-now';
  const time = document.createElement('p');
  time.className = 'cv-time';
  const at = document.createElement('span');
  at.className = 'cv-time-at';
  const max = document.createElement('span');
  max.className = 'cv-time-max';
  time.append(at, max);
  const meter = document.createElement('div');
  meter.className = 'cv-meter';
  meter.setAttribute('aria-hidden', 'true');
  meter.append(document.createElement('span'));
  const status = document.createElement('p');
  status.className = 'cv-status';
  status.setAttribute('role', 'status');
  const go = button('', 'btn primary cv-rec-go');
  go.addEventListener('click', () => {
    if (recording?.state === 'on') void stopRecording();
    else if (recording?.state === 'idle') startRecording();
  });
  now.append(time, meter, status, go);
  box.append(steps, now);
  const notes = document.createElement('div');
  notes.className = 'cv-rec-notes';
  for (const key of ['soloOnly', 'recordRights'] as const) {
    const p = document.createElement('p');
    p.className = 'cv-note';
    p.textContent = ct(key);
    notes.append(p);
  }
  d.body.append(box, notes);
  const cancel = button(ct('cancel'), 'btn dlg-left');
  cancel.addEventListener('click', () => void requestClose());
  const back = button(ct('back'), 'btn');
  back.addEventListener('click', () => void leaveRecord());
  d.foot.append(cancel, back);
  showRecording();
}

/** The record page's time, level, status and button for where the recording is now. */
function showRecording(): void {
  const d = dialog;
  const r = recording;
  if (!d || !r || page !== 'record') return;
  d.body.querySelector('.cv-time-at')!.textContent = clock(r.seconds);
  d.body.querySelector('.cv-time-max')!.textContent = ` / ${clock(limits.audio.maxSeconds)}`;
  // (the peak of the last block, from -60 dB to 0 dB)
  const level = r.state === 'on' && r.peak > 0 ? Math.max(0, Math.min(1, 1 + Math.log10(r.peak) / 3)) : 0;
  d.body.querySelector<HTMLElement>('.cv-meter > span')!.style.transform = `scaleX(${level})`;
  const text =
    r.state === 'idle'
      ? ct('recordReady')
      : r.state === 'asking'
        ? ct('recordAsking')
        : r.started
          ? ct('recording')
          : performance.now() - r.since > 8000
            ? ct('recordQuiet')
            : ct('recordWaiting');
  const status = d.body.querySelector<HTMLElement>('.cv-status')!;
  // (a status read aloud only when it changes, not at each block)
  if (status.textContent !== text) status.textContent = text;
  const on = r.state === 'on';
  d.el.toggleAttribute('data-recording', on && r.started);
  const go = d.body.querySelector<HTMLButtonElement>('.cv-rec-go')!;
  const label = ct(on ? 'stop' : 'record');
  if (go.textContent !== label) go.innerHTML = `${on ? STOP_ICON : RECORD_ICON}<span>${label}</span>`;
  go.disabled = r.state === 'asking';
}

/** Record: the browser's window to choose the tab (asked right in the click, as the browser wants), then the sound. */
function startRecording(): void {
  const r = recording!;
  Object.assign(r, { state: 'asking', seconds: 0, started: false, peak: 0 });
  showRecording();
  recordTab(recordRate(limits.audio.maxBytes, limits.audio.maxSeconds), limits.audio.maxSeconds, {
    block(peak, seconds, started) {
      if (recording !== r) return;
      Object.assign(r, { peak, seconds, started });
      showRecording();
    },
    ended(why) {
      if (recording === r) void stopRecording(why);
    },
  }).then(
    (recorder) => {
      // (the page left while the browser asked)
      if (recording !== r) {
        recorder.stop();
        return;
      }
      Object.assign(r, { recorder, state: 'on', since: performance.now() });
      showRecording();
    },
    async (why: RecordRefusal) => {
      if (recording !== r) return;
      r.state = 'idle';
      showRecording();
      if (why === 'noAudio') await warn({ title: ct('noAudioT'), text: ct('noAudio') });
      else if (why === 'failed') await warn({ title: ct('recordFailedT'), text: ct('recordFailed') });
      if (recording === r) focusPage();
    },
  );
}

/** Stop (or the longest audio reached, or the tab's sharing ended): the recording becomes a WAV file, chosen as an
 *  audio file is; a silent one is said, and the page stays. */
async function stopRecording(why?: RecordEnd): Promise<void> {
  const r = recording;
  if (!r?.recorder) return;
  const taken = r.recorder.stop();
  Object.assign(r, { recorder: undefined, state: 'idle', peak: 0 });
  if (!taken) {
    Object.assign(r, { seconds: 0, started: false });
    showRecording();
    await warn({ title: ct('silentT'), text: ct('silent') });
    if (recording === r) focusPage();
    return;
  }
  const name = ct('recordingName');
  const file = new File([taken.wav], `${name}.wav`, { type: 'audio/wav' });
  const checked = checkFiles([file], limits);
  if ('refused' in checked) {
    countRefused(refusedOf(checked, [file]));
    showRecording();
    await warn(refusalWarning(checked), [file]);
    return;
  }
  recording = null;
  chosen = { files: [file], category: 'audio', name, recorded: true };
  page = 'chosen';
  if (dialog?.el.open) {
    render();
    focusPage();
  }
  if (why === 'limit') await warn({ title: ct('limitT'), text: ct('limit', clock(taken.seconds)) });
}

/** Back from the record page: asks first while recording. */
async function leaveRecord(): Promise<void> {
  if (recording && recording.state !== 'idle') {
    const answer = await ask(ct('sureBack'), ct('recordingLost'), [
      { label: ct('stay'), value: 'stay', primary: true },
      { label: ct('yesBack'), value: 'back' },
    ]);
    if (answer !== 'back' || page !== 'record') return;
  }
  dropRecording();
  page = 'select';
  render();
  focusPage();
}

/** The recording, if any, stopped and left. */
function dropRecording(): void {
  recording?.recorder?.stop();
  recording = null;
}

/** Adds files to the ones chosen (the desktop's validateAndAddFiles), or puts one in the place of a photo taken again:
 *  all of them are checked together, and a refusal says why and changes nothing. */
async function add(given: File[], replacing: File | null = null): Promise<void> {
  const files = await readable(given);
  // (an iPhone's photos take a moment to read: Convert was pressed meanwhile, or the window closed; item L23u)
  if (conversion || !dialog?.el.open) return;
  if (!files) {
    countRefused(unsupported(given.find(isHeic)?.name ?? ''));
    await warn({ title: ct('heicT'), text: ct('heic'), code: 'heic' });
    return;
  }
  const before = chosen?.files ?? [];
  const at = replacing ? before.indexOf(replacing) : -1;
  const all = at < 0 ? [...before, ...files] : before.flatMap((f, i) => (i === at ? files : [f]));
  const checked = checkFiles(all, limits);
  if ('refused' in checked) {
    countRefused(refusedOf(checked, all));
    await warn(refusalWarning(checked), all);
    return;
  }
  if (isTakenHere(all[0].name)) {
    await takeSound(all[0]);
    return;
  }
  const name = chosen?.name ?? (saveAsField ? saveAsField.value : photoName(all[0].name));
  chosen = { files: all, category: checked.category, name: name || ct('untitled'), source: chosen?.source, recorded: chosen?.recorded };
  page = 'chosen';
  if (dialog) {
    render();
    if (at < 0) focusPage();
    else dialog.body.querySelectorAll<HTMLElement>('.cv-thumb')[at]?.focus();
  }
}

// --- The sound of a video, an M4A or an AAC (items L74 and L77: videoSound.ts), taken here before the page of the files chosen

/** The page while it is taken: of which file, how far, and Cancel. */
function renderSound(): void {
  const d = dialog!;
  if (!taking) return;
  const row = document.createElement('div');
  row.className = 'cv-file';
  const kind = document.createElement('span');
  kind.className = 'cv-kind';
  kind.innerHTML = ICONS.audio;
  const name = document.createElement('span');
  name.className = 'cv-name';
  name.title = name.textContent = taking.video.name;
  const size = document.createElement('span');
  size.className = 'cv-size';
  size.textContent = sizeText(taking.video.size);
  row.append(kind, name, size);
  const box = document.createElement('div');
  box.className = 'cv-list cv-sound';
  box.append(row);
  const status = document.createElement('p');
  status.className = 'cv-status';
  status.setAttribute('role', 'status');
  const film = isVideo(taking.video.name);
  status.textContent = ct(film ? 'videoTaking' : 'audioTaking');
  const bar = document.createElement('div');
  bar.className = 'dlg-progress';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-label', status.textContent);
  bar.dataset.busy = '';
  bar.append(document.createElement('span'));
  const note = document.createElement('p');
  note.className = 'cv-note';
  note.textContent = ct('videoNote');
  d.body.append(box, status, bar, ...(film ? [note] : []));
  const cancel = button(ct('cancel'), 'btn');
  cancel.addEventListener('click', () => {
    dropSound();
    page = 'select';
    render();
    focusPage();
  });
  d.foot.append(cancel);
}

/** How much of the sound was read; then, while it is decoded, only that it goes on. */
function showSound(share: number): void {
  const bar = dialog?.body.querySelector<HTMLElement>('.cv-sound ~ .dlg-progress');
  if (!bar) return;
  bar.toggleAttribute('data-busy', share >= 1);
  if (share < 1) bar.setAttribute('aria-valuenow', String(Math.round(share * 100)));
  else bar.removeAttribute('aria-valuenow');
  bar.querySelector<HTMLElement>('span')!.style.transform = share < 1 ? `scaleX(${share})` : '';
}

/** The video, if any, let go. */
function dropSound(): void {
  taking?.stop.abort();
  taking = null;
}

/** A video, an M4A or an AAC chosen: its sound becomes a WAV file, chosen as an audio file is. When it has none, or it cannot be read, that is
 *  said, and nothing was sent. */
async function takeSound(video: File): Promise<void> {
  dropSound();
  const mine = { video, stop: new AbortController() };
  taking = mine;
  page = 'sound';
  render();
  focusPage();
  try {
    const wav = await wavOfSound(video, limits.audio, {
      signal: mine.stop.signal,
      read: (share) => {
        if (taking === mine) showSound(share);
      },
    });
    if (taking !== mine) return;
    const name = photoName(video.name) || ct('untitled');
    const file = new File([wav], `${baseName(video.name)}.wav`, { type: 'audio/wav' });
    if (!isVideo(video.name)) sizeBefore.set(file, video.size);
    chosen = { files: [file], category: 'audio', name, video: video.name };
    taking = null;
    page = 'chosen';
    render();
    focusPage();
  } catch (error) {
    if (taking !== mine) return;
    taking = null;
    page = 'select';
    render();
    await warn(soundWarning(error, video.name), [video]);
    if (page === 'select') focusPage();
  }
}
function soundWarning(error: unknown, name: string): Warning {
  if (error instanceof NotHanded) return notHanded();
  const why = error instanceof NoSound ? error.why : 'unreadable';
  const film = isVideo(name);
  if (why === 'silent') return film ? { title: ct('videoSilentT'), text: ct('videoSilent') } : { title: ct('audioSilentT'), text: ct('audioSilent') };
  if (why === 'long') return { title: ct(film ? 'videoLongT' : 'tooLongT'), text: ct(film ? 'videoLong' : 'tooLong', cn('minutes', Math.ceil((error as NoSound).seconds / 60)), cn('minutes', Math.floor(limits.audio.maxSeconds / 60))), code: 'too_long' };
  if (why === 'protected') {
    countRefused(unsupported(name));
    return { title: ct('protectedT'), text: ct('protected') };
  }
  countRefused({ code: 'invalid_file' });
  if (why === 'lossless') return { title: ct('losslessT'), text: ct('lossless'), code: 'invalid_file' };
  return { title: ct('unreadableT'), text: ct(film ? 'videoUnreadable' : 'audioUnreadable'), code: 'invalid_file' };
}

/** Item L23r: a photo's row begins with its small picture, which shows it large. */
function thumbButton(now: NonNullable<typeof chosen>, file: File, index: number): HTMLButtonElement {
  const b = button('', 'cv-thumb');
  b.setAttribute('aria-label', `${ct('enlarge')}: ${ct('page', index + 1)}`);
  b.title = ct('enlarge');
  b.innerHTML = ICONS.image;
  b.addEventListener('click', () => showPhoto(file, index, now.files.length, hasCamera() ? () => takePhoto(file) : undefined));
  return b;
}

/** Item L23m: under a photo, what to do to take it again, and on a phone or tablet the button that does (L23r). */
function adviceLine(said: PhotoAdvice[], file: File, index: number): HTMLElement {
  const line = document.createElement('div');
  line.className = 'cv-advice';
  line.innerHTML = ADVICE_ICON;
  const words = document.createElement('div');
  const text = document.createElement('p');
  text.setAttribute('role', 'status');
  text.textContent = said.map((a) => ct(ADVICE_TEXT[a])).join(' ');
  words.append(text);
  if (hasCamera()) {
    const again = button(ct('retake'), 'btn cv-retake');
    again.setAttribute('aria-label', `${ct('retake')}: ${ct('page', index + 1)}`);
    again.addEventListener('click', () => takePhoto(file));
    words.append(again);
  }
  line.append(words);
  return line;
}

/** The question before going back or removing the only file (ConvertFileToScoreModel::confirmGoingBack). */
async function goBack(): Promise<void> {
  const answer = await ask(ct('sureBack'), ct('selectionLost'), [
    { label: ct('stay'), value: 'stay', primary: true },
    { label: ct('yesBack'), value: 'back' },
  ]);
  if (answer !== 'back') return;
  chosen = null;
  page = 'select';
  render();
  focusPage();
}

/** SelectedFilesPage: the file, or the images in their order (to move up and down, remove and add more), the
 *  requirements of their kind, Save as, and Cancel, Back and Convert. */
function renderChosen(): void {
  const d = dialog!;
  const now = chosen!;
  const many = now.category === 'image';
  const box = document.createElement('div');
  box.className = 'cv-files';
  const list = document.createElement('ul');
  list.className = 'cv-list';
  list.setAttribute('aria-label', ct('selectedFiles'));
  forget(many ? now.files : []);
  now.files.forEach((file, index) => {
    const li = document.createElement('li');
    li.className = many ? 'cv-file cv-photo' : 'cv-file';
    let kind: HTMLElement;
    const name = document.createElement('span');
    name.className = 'cv-name';
    name.title = now.video ?? file.name;
    // (an image is a page of the score: its number, and its file's name under it; every camera photo of an iPhone has
    // the same name)
    const what = many ? ct('page', index + 1) : (now.video ?? file.name);
    if (many) {
      kind = thumbButton(now, file, index);
      const of = document.createElement('span');
      of.className = 'cv-of';
      of.textContent = file.name;
      name.append(what, of);
    } else {
      kind = document.createElement('span');
      kind.className = 'cv-kind';
      kind.innerHTML = ICONS[now.category];
      name.textContent = what;
    }
    const size = document.createElement('span');
    size.className = 'cv-size';
    size.textContent = sizeText(sizeBefore.get(file) ?? file.size);
    li.append(kind, name, size);
    const move = (by: number) => {
      const files = [...now.files];
      const [moved] = files.splice(index, 1);
      files.splice(index + by, 0, moved);
      now.files = files;
      render();
      // (the focus stays on the file moved: on the same button, or the other one at the end of the list)
      const row = d.body.querySelectorAll('.cv-file')[index + by];
      (row?.querySelector<HTMLButtonElement>(`[data-move="${by}"]:not(:disabled)`) ?? row?.querySelector<HTMLButtonElement>('[data-move]:not(:disabled)'))?.focus();
    };
    if (many && now.files.length > 1) {
      const up = iconButton('i-up', `${ct('moveUp')}: ${what}`, () => move(-1));
      up.dataset.move = '-1';
      up.disabled = index === 0;
      const down = iconButton('i-down', `${ct('moveDown')}: ${what}`, () => move(1));
      down.dataset.move = '1';
      down.disabled = index === now.files.length - 1;
      li.append(up, down);
    }
    const remove = iconButton('i-trash', `${ct('remove')}: ${what}`, () => {
      if (now.files.length === 1) {
        void goBack();
        return;
      }
      now.files = now.files.filter((_, i) => i !== index);
      render();
      d.body.querySelectorAll<HTMLElement>('[data-remove]')[Math.min(index, now.files.length - 1)]?.focus();
    });
    remove.dataset.remove = '';
    li.append(remove);
    list.append(li);
    if (many) {
      void look(file).then(({ thumb, advice }) => {
        // (the row drawn again while the photo was read has its own)
        if (!list.contains(li)) return;
        if (thumb) kind.replaceChildren(thumb);
        if (advice.length) li.append(adviceLine(advice, file, index));
      });
    }
  });
  box.append(list);
  if (now.video && isVideo(now.video)) {
    const note = document.createElement('p');
    note.className = 'cv-note';
    note.textContent = ct('videoNote');
    box.append(note);
  }

  const under = document.createElement('div');
  under.className = 'cv-under';
  const counts = document.createElement('div');
  counts.className = 'cv-counts';
  if (many) {
    // Item L23r: the next page's photo, and more from the device
    const full = now.files.length >= limits.images.maxFiles;
    const input = filePicker(true, SUFFIXES.image);
    const more = button(ct('selectMore'), 'btn');
    more.disabled = full;
    more.addEventListener('click', () => input.click());
    const bar = document.createElement('div');
    bar.className = 'cv-add';
    if (hasCamera()) {
      const shoot = cameraButton(ct('takeNext'), 'btn cv-shoot');
      shoot.disabled = full;
      bar.append(shoot);
    }
    bar.append(more, input);
    box.append(bar);
    if (full) {
      const note = document.createElement('p');
      note.className = 'cv-note';
      note.textContent = ct('full');
      box.append(note);
    }
    if (now.files.length > 1) {
      const note = document.createElement('p');
      note.className = 'cv-note';
      note.textContent = ct('combinedNote');
      box.append(note);
      const count = document.createElement('p');
      count.textContent = cn('filesMax', limits.images.maxFiles, now.files.length);
      counts.append(count);
    }
    const total = now.files.reduce((sum, f) => sum + f.size, 0);
    // (FileListModel::updateUsedSizeLabel: shown once three quarters of the limit are used)
    if (total >= limits.images.maxBytes * 0.75) {
      const used = document.createElement('p');
      used.textContent = ct('used', sizeText(total), sizeText(limits.images.maxBytes));
      counts.append(used);
    }
  }
  under.append(counts);
  const right = document.createElement('div');
  right.className = 'cv-right';
  right.append(requirements(now.category));
  under.append(right);
  box.append(under);

  const field = document.createElement('div');
  field.className = 'cv-saveas';
  const label = document.createElement('label');
  label.htmlFor = 'cv-name';
  label.textContent = ct('saveAs');
  const input = document.createElement('input');
  input.id = 'cv-name';
  input.type = 'text';
  input.maxLength = 255;
  input.autocomplete = 'off';
  input.spellcheck = false;
  input.value = now.name;
  input.setAttribute('aria-describedby', 'cv-name-error');
  const error = document.createElement('p');
  error.id = 'cv-name-error';
  error.className = 'cv-error';
  error.setAttribute('role', 'status');
  field.append(label, input, error);
  saveAsField = input;

  const cancel = button(ct('cancel'), 'btn dlg-left');
  cancel.addEventListener('click', () => void requestClose());
  const back = button(ct('back'), 'btn');
  back.addEventListener('click', () => void goBack());
  const convert = button(ct('convert'), 'btn primary');
  const check = () => {
    const name = input.value.trim();
    now.name = input.value;
    const bad = !!name && !allowedName(name);
    error.textContent = bad ? ct('badName', name) : '';
    input.setAttribute('aria-invalid', String(bad));
    convert.disabled = !name || bad;
  };
  input.addEventListener('input', check);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (!convert.disabled) convert.click();
  });
  check();
  convert.addEventListener('click', () => void start());
  convert.toggleAttribute('data-convert', true);
  d.body.append(box);
  if (now.category === 'audio') d.body.append(sourceChoice(now));
  d.body.append(field);
  if (now.category === 'pdf') d.body.append(pickerFor(now).el);
  d.foot.append(cancel, back, convert);
}

/** What plays in the audio: two options, none chosen at first (the choice decides where the file goes, so it is
 *  asked and not guessed); Convert without one says so under them. */
function sourceChoice(now: NonNullable<typeof chosen>): HTMLElement {
  const set = document.createElement('fieldset');
  set.className = 'cv-source';
  set.setAttribute('aria-describedby', 'cv-source-error');
  const legend = document.createElement('legend');
  legend.textContent = ct('source');
  const list = document.createElement('div');
  list.className = 'cv-options';
  const error = document.createElement('p');
  error.id = 'cv-source-error';
  error.className = 'cv-error';
  error.setAttribute('role', 'status');
  // Where the audio goes and, once it is chosen what plays, how long it should take there (item L23h2)
  const where = document.createElement('p');
  where.className = 'cv-where';
  const tell = () => {
    const seconds = now.seconds;
    let text = ct('audioService');
    if (now.source && typeof seconds === 'number') {
      const take = serviceStartS + seconds * audioFactor[now.source];
      text = sentences(text, take < 60 ? ct('audioTimeShort') : ct('audioTime', minutesText(take)));
    }
    where.textContent = text;
  };
  tell();
  if (now.seconds === undefined) {
    now.seconds = null;
    void audioSeconds(now.files[0]).then((seconds) => {
      now.seconds = seconds;
      tell();
    });
  }
  for (const [value, title, note] of [
    ['piano', ct('sourcePiano'), ct('sourcePianoNote')],
    ['voice', ct('sourceVoice'), ct('sourceVoiceNote')],
    ['other', ct('sourceOther'), ct('sourceOtherNote')],
  ] as const) {
    const label = document.createElement('label');
    label.className = 'cv-option';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'cv-source';
    input.value = value;
    input.checked = now.source === value;
    input.addEventListener('change', () => {
      now.source = value;
      error.textContent = '';
      delete set.dataset.invalid;
      tell();
      offer();
    });
    const text = document.createElement('span');
    const strong = document.createElement('strong');
    strong.textContent = title;
    const small = document.createElement('span');
    small.className = 'cv-option-note';
    small.textContent = note;
    // (item L75: in the ink of the titles, so it is seen before the choice, with no step and no line more)
    if (value === 'other') {
      const band = document.createElement('span');
      band.className = 'cv-option-warn';
      band.textContent = ct('sourceBand');
      small.append(lang === 'ja' || lang === 'zh' ? '' : ' ', band);
    }
    text.append(strong, small);
    label.append(input, text);
    list.append(label);
  }
  // (item L41b: only for the program that can use it, and closed, out of the way of who just wants to convert)
  const which = serviceInstruments && instrumentsPicker(now, serviceInstruments);
  const offer = () => {
    if (which) which.hidden = now.source !== 'other';
  };
  offer();
  set.append(legend, list, error, ...(which ? [which] : []), where);
  return set;
}

/** How long an audio file lasts, by the browser's own reading of its header (no decoding); null when it cannot say. */
function audioSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    const url = URL.createObjectURL(file);
    const done = (seconds: number | null) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      audio.removeAttribute('src');
      resolve(seconds);
    };
    const timer = window.setTimeout(() => done(null), 5000);
    audio.preload = 'metadata';
    audio.addEventListener('loadedmetadata', () => done(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : null));
    audio.addEventListener('error', () => done(null));
    audio.src = url;
  });
}

// --- The conversion

function viewOf(c: Conversion): ProgressView {
  const made = progressView(c.files, c.category, c.name, ICONS[c.category], (picture) => tray?.picture(picture, ICONS[c.category]), c.from?.pages.slice(c.long?.at ?? 0));
  const note = document.createElement('p');
  note.className = 'cv-note';
  note.textContent = c.long ? ct('longKeep', limits.pdf.maxPages) : ct('background');
  // Item L49: what is chosen here holds until the score opens, also with the window closed and for all the pieces
  const number = document.createElement('label');
  number.className = 'dlg-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = !!c.numbered;
  box.addEventListener('change', () => {
    c.numbered = box.checked;
  });
  const words = document.createElement('span');
  words.textContent = nt('number');
  number.append(box, words);
  made.el.lastElementChild!.append(number, note);
  return made;
}

/** The progress page: the page or the sound with what the converter does on it and the steps (convertProgress.ts), and
 *  that the window can be closed; Cancel conversion and Close. */
function renderProgress(): void {
  const d = dialog!;
  const c = conversion!;
  view = viewOf(c);
  d.body.append(view.el);
  const cancel = button(ct('cancelConversion'), 'btn dlg-left');
  cancel.addEventListener('click', () => void cancelConversion());
  const close = button(ct('close'), 'btn primary');
  close.addEventListener('click', () => d.el.close());
  d.foot.append(cancel, close);
  showProgress();
}

/** Seconds left in words: tens of seconds when they were measured in this conversion, whole minutes otherwise. */
function leftText(seconds: number, measured: boolean): string {
  if (seconds >= 60) return ct('left', minutesText(seconds));
  return measured && seconds <= 50 ? ct('leftSeconds', Math.max(10, Math.ceil(seconds / 10) * 10)) : ct('leftShort');
}

const STEP_TEXT = {
  send: 'stepSend', wait: 'stepWait', get: 'stepGet', start: 'stepStart', staffs: 'stepStaffs', read: 'stepRead', listen: 'stepListen', beat: 'stepBeat',
  write: 'stepWrite', convert: 'stepConvert', open: 'openScore', prepare: 'preparing',
} as const satisfies Record<Exclude<StepKey, 'pages'>, string>;
const TOLD_TEXT = { start: 'converting', staffs: 'findingStaffs', read: 'reading', listen: 'listening', beat: 'findingBeat', write: 'writing' } as const satisfies Record<Told['step'], string>;

/** Where a conversion is, in the progress page's words: only what the service or homr here said. */
function progressNow(c: Conversion): ProgressNow {
  const job = c.job ? progressOf(c.job) : null;
  const last = c.here ? (c.here.step === 'convert' ? c.here.progress.tell() : undefined) : c.job?.progress;
  if (last) c.told = last;
  const told: Told | undefined = c.result && c.told ? { ...c.told, step: 'write', staff: undefined, left_s: undefined } : last;
  // Item L43c: the pages of the pieces before; from the second piece on, the step is always the pages
  const [before, all] = c.long && c.from ? [c.long.at, c.from.pages.length] : [0, 0];
  const later = before > 0 && !c.result;
  const at: Going['at'] = c.result
    ? 'open'
    : c.choosing
      ? 'prepare'
      : c.here
        ? c.here.step === 'download' ? 'get' : c.here.step
        : !job
          ? 'send'
          : job.step === 'waiting' ? 'wait' : 'convert';
  if (at === 'wait') c.waited = true;
  const whole: Told | undefined = !all || (!told && !later) ? told : { ...(told ?? { step: 'staffs' }), page: c.result ? all : before + (told?.page ?? 1), pages: all };
  const going: Going = {
    at: later ? 'convert' : at,
    category: c.category,
    pages: all || (c.job?.pages ?? (c.category === 'image' ? c.files.length : (c.pages ?? 1))),
    here: !!c.here,
    waited: !!c.waited,
    downloaded: !!c.here?.downloaded,
    tells: !!c.here || !!told || (at !== 'convert' && serviceTells),
    told: whole,
    beat: c.source !== 'piano',
  };
  const staff = staffOf(told);
  const pages = whole?.pages ?? going.pages;
  const steps = stepsOf(going).map(({ key, state }) => ({
    key,
    state,
    text: key === 'pages' ? cn('stepPages', pages) : ct(STEP_TEXT[key]),
    note: state !== 'done' ? undefined : key === 'staffs' && staff ? cn('staffsFound', staff.staffs) : key === 'send' && c.restarted ? ct('sentAgain') : undefined,
  }));
  const now: ProgressNow = { steps, doing: '', detail: [], share: null, sent: null, working: false, told, place: all && whole?.page ? { page: whole.page, pages: all } : undefined };
  // (what the pages after this piece still take, at the pace of a page)
  const after = all ? Math.max(0, all - before - (c.pages ?? 0)) : 0;
  const more = after && Math.ceil(after / limits.pdf.maxPages) * (c.here ? 0 : serviceStartS) + after * (c.here ? HERE_TIMES.pageS : servicePageS);
  const details: string[] = [];
  const waiting = c.long?.waiting ?? c.waiting;
  if (at === 'open') now.doing = ct('opening');
  else if (waiting) {
    now.doing = ct(waiting === 'offline' ? 'reconnecting' : 'longBusy');
  } else if (later && (at === 'prepare' || at === 'send')) {
    now.doing = ct('longSending', pagesText(c.from!.pages.slice(before, before + (c.pages ?? 0))));
    now.sent = c.sent;
  } else if (at === 'prepare') now.doing = ct('preparing');
  else if (at === 'send') {
    now.doing = ct(c.resent ? 'sendingAgain' : c.restarted ? 'sendingLost' : 'sending');
    now.sent = now.share = c.sent;
    details.push(ct('percent', Math.round(c.sent * 100)));
  } else if (at === 'get') {
    now.doing = ct('downloadingHere');
    now.share = c.here!.total ? c.here!.done / c.here!.total : 0;
    details.push(ct('percent', Math.floor(now.share * 100)), ct('downloadOnce', sizeText(c.here!.total * HERE_TIMES.compressed)));
  } else if (at === 'start') now.doing = ct('startingHere');
  else if (at === 'wait' && job?.step === 'waiting') {
    now.doing = job.ahead > 0 ? cn('waiting', job.ahead) : ct('waitingFirst');
    if (job.startsIn > 0) details.push(job.startsIn < 60 ? ct('startsSoon') : ct('startsIn', minutesText(job.startsIn)));
  } else {
    // (opening its models, it is already at the first step there is)
    const step = !told ? 'start' : told.step === 'start' ? (c.category === 'audio' ? 'listen' : 'staffs') : told.step;
    now.doing = ct(TOLD_TEXT[step]);
    now.working = step !== 'write';
    now.share = shareOf(whole);
    if (told?.step === 'read' && staff) details.push(ct('staffOf', staff.staff, staff.staffs));
    if (told?.step === 'listen' && now.share !== null && c.job?.seconds) details.push(ct('heardOf', clock(c.job.seconds * now.share), clock(c.job.seconds)));
    if (typeof told?.left_s === 'number') details.push(leftText(told.left_s + more, told.step === 'read' || told.step === 'listen'));
    else if (job?.step === 'converting' && told?.step !== 'write') details.push(job.share === null ? ct('longer') : leftText(job.left + more, false));
  }
  // (between two pieces of a long PDF, its bar stays where it was)
  if (later) now.share ??= before / all;
  // (the internet gone: said in place of the step, and nothing moves)
  if (at !== 'open' && c.job && c.misses > 1) Object.assign(now, { doing: ct('reconnecting'), working: false, share: null });
  now.detail = c.misses > 1 && c.job ? [] : details;
  const row = steps.find((s) => s.state === 'now');
  if (row) row.text = now.doing;
  return now;
}

/** The screen kept on while the progress page shows (item L27): a phone that locks stops asking the service, which gives up
 *  a place in the line after three minutes without a question. Asked again after the tab was hidden, which ends it. */
let awake: Promise<WakeLockSentinel | null> | null = null;
function keepAwake(): void {
  const wanted = page === 'progress' && !!conversion && !!dialog?.el.open && document.visibilityState === 'visible';
  if (!wanted && awake) {
    void awake.then((lock) => lock?.release().catch(() => {}));
    awake = null;
  } else if (wanted && !awake && 'wakeLock' in navigator) {
    // (refused on a low battery, for one: the conversion goes on all the same)
    awake = navigator.wakeLock.request('screen').catch(() => null);
  }
}
document.addEventListener('visibilitychange', keepAwake);

/** The progress page, or the slip while the window is closed, for where the conversion is now. */
function showProgress(): void {
  keepAwake();
  const open = !!dialog?.el.open;
  if (page !== 'progress' && !open) {
    view?.drop();
    view = null;
  }
  const now = conversion && page === 'progress' ? progressNow(conversion) : null;
  if (now) view?.show(now);
  tray?.show(open ? null : trayNow(now));
}

/** What the slip says: how the conversion goes, that the score is ready, or what went wrong; one conversion at a time, as
 *  everywhere here. */
function trayNow(now: ProgressNow | null): TrayNow | null {
  const still = { share: null, ahead: 0, working: false };
  const dismiss = { key: 'dismiss', label: ct('dismiss'), run: () => putAway() };
  if (notice) {
    const { title, text, name, way, about } = notice;
    const now = notice;
    const said = (words: string): void => {
      host.tell(words);
      now.code = undefined;
      showProgress();
    };
    const tell = { key: 'tell', label: ct('tell'), run: () => openTell(about, said) };
    const label = ct(way === 'retry' ? 'retry' : way === 'another' ? 'tryAnother' : 'showIt');
    return { ...still, state: 'failed', name, title, text, said: `${title}. ${text}`, acts: [{ key: way, label, primary: true, run: () => takeWay(way) }, ...(notice.code ? [tell] : []), dismiss] };
  }
  const c = conversion;
  if (!c || c.dismissed) return null;
  if (c.opening) return { ...still, state: 'going', name: c.name, title: ct('opening'), text: c.name, said: ct('opening'), working: true, acts: [] };
  if (c.result) {
    const open = { key: 'open', label: ct('openIt'), primary: true, run: () => void openResult(c) };
    return { ...still, state: 'ready', name: c.name, title: ct(c.long && c.long.cut !== undefined ? 'longCutT' : 'readyShort'), text: c.name, said: ct('ready', c.name), acts: [open, dismiss] };
  }
  if (!now) return null;
  const job = c.job && c.misses <= 1 ? progressOf(c.job) : null;
  const ahead = job?.step === 'waiting' ? job.ahead : 0;
  return {
    state: 'going',
    name: c.name,
    title: ahead > 0 ? cn('inLine', ahead) : now.doing,
    text: now.detail.at(-1) ?? '',
    share: now.share,
    ahead,
    working: now.working && now.share === null,
    // (each place of the line is seen, not read aloud: a long line goes down every few seconds)
    said: ahead > 0 ? ct('stepWait') : now.doing,
    acts: [{ key: 'show', label: ct('showIt'), run: () => showConvert(host) }],
  };
}

/** The slip put away: a score ready waits in File > Convert file…, and the files of one that failed stay chosen there. */
function putAway(): void {
  notice = null;
  if (conversion?.result) conversion.dismissed = true;
  showProgress();
  document.getElementById('score')?.focus({ preventScroll: true });
}

function takeWay(way: WayOut): void {
  notice = null;
  if (way === 'retry') retry();
  else {
    if (way === 'another' && !conversion) {
      chosen = null;
      page = 'select';
    }
    showConvert(host);
  }
}

/** A conversion that gave no score, said: in a question over the window when it is open, and in the slip when it is
 *  closed, so that nothing comes over what the person does. */
async function endWithout(c: Conversion, why: Warning, way: WayOut = 'see'): Promise<void> {
  const about: Converted = {
    kind: eventKind(c), converter: c.where === 'navegador' ? 'homr_navegador' : converterOf(c), files: FILE_HELPS.has(why.code ?? '') ? c.files : [], photo: c.category === 'image', code: why.code,
  };
  if (!dialog?.el.open) {
    notice = { ...why, way, name: c.name, about };
    showProgress();
    return;
  }
  const answer = await ask(why.title, why.text, [
    ...(way === 'another' ? [{ label: ct('tryAnother'), value: 'another' as const }] : []),
    { label: ct('ok'), value: 'ok' as const, primary: way !== 'retry' },
    ...(way === 'retry' ? [{ label: ct('retry'), value: 'retry' as const, primary: true }] : []),
  ], undefined, tellLine(about));
  if (answer === 'retry' || (answer === 'another' && !conversion)) takeWay(answer);
}

const begun = () => ({ sent: 0, misses: 0, answered: Date.now(), lostDownloads: 0 });

/** Convert: the files go to the service, and the dialog shows how the conversion goes. */
async function start(again = false): Promise<void> {
  const now = chosen!;
  unsure = false;
  if (now.category === 'audio' && !now.source) {
    const set = dialog!.body.querySelector<HTMLElement>('.cv-source')!;
    set.dataset.invalid = '';
    set.querySelector('.cv-error')!.textContent = ct('sourceMissing');
    set.querySelector<HTMLInputElement>('input')!.focus();
    return;
  }
  if (readying) return;
  let going: Pick<Conversion, 'files' | 'from' | 'pages' | 'long'> | null = { files: now.files };
  if (now.category === 'pdf' && picker) {
    const press = dialog!.foot.querySelector('[data-convert]');
    press?.setAttribute('aria-busy', 'true');
    const pages = pdfToSend(now, picker).finally(() => {
      readying = null;
      press?.removeAttribute('aria-busy');
    });
    readying = pages;
    going = await pages;
    if (!going || chosen !== now || conversion) return;
  }
  const name = now.name.trim() || ct('untitled');
  const c: Conversion = { ...going, category: now.category, source: now.source, instruments: now.instruments, recorded: now.recorded, video: now.video, numbered: now.numbered, together: now.together, name, again, choosing: now.category !== 'audio', ...begun() };
  conversion = c;
  chosen = null;
  notice = null;
  page = 'progress';
  tray?.unfold();
  tray?.picture(null, ICONS[c.category]);
  // (the rating of the score before gives its place to the slip; words being written stay)
  document.querySelector('#cv-rate:not(.cv-feedback)')?.remove();
  render();
  focusPage();
  await convert(c);
}

/** The files of a conversion, or of a piece of a long one, to where they are converted. */
async function convert(c: Conversion): Promise<void> {
  const there = await stillThere(c.files);
  if (conversion !== c) return;
  if (!there) {
    if (await pieceWithout(c, 'stop', notHanded())) return;
    backToChosen(c);
    await endWithout(c, notHanded(), 'retry');
    return;
  }
  const where = c.category === 'audio' ? 'service' : await whereFor(c);
  // (cancelled while it was choosing: nothing goes to the service, nor starts here; item L23u)
  if (conversion !== c) return;
  // (a long PDF is one conversion to who counts them, as to the person)
  const first = !c.where;
  c.where = where === 'here' ? 'navegador' : 'servico';
  if (first) appEvent('convert_start', { tipo: eventKind(c), onde: c.where });
  if (where === 'here') await convertHereByHomr(c);
  else await send(c);
}

/** Item L28b: a conversion begun that gave no score (one given up while it was still choosing where to go never began). */
function countFailed(c: Conversion, motivo: ConvertFailure): void {
  if (c.where) appEvent('convert_fail', { tipo: eventKind(c), onde: c.where, motivo });
}

/** The files chosen again (backToChosen) converted once more, as they are. */
function retry(): void {
  if (!chosen || conversion) return;
  if (!dialog?.el.open) showConvert(host);
  void start(unsure);
}

/** Item L59: what tells the converter of a PDF to leave out the parts of the instruments that come after their score: "0" at
 *  its beginning, and then what it said itself of the pages before, with a "+" when more pages follow. An older service takes
 *  no notice. */
function scoreBefore(c: Conversion): string {
  if (c.category !== 'pdf' || c.together) return '';
  if (!c.long) return '0';
  return c.long.score && c.long.score + (c.long.at + c.pages! < c.from!.pages.length ? '+' : '');
}

/** What passes in a few minutes: the same files again. */
const FULL_NOW = new Set(['busy', 'queue_full', 'low_disk']);
/** The refusals of what the file is: only another one helps. The photos stay (one of several may be the one refused, and the
 *  ones of the camera are nowhere else). */
const OF_THE_FILE = new Set(['unsupported_format', 'file_too_large', 'audio_file_too_large', 'body_too_large', 'too_many_pages', 'too_long', 'invalid_file']);
const wayFor = (c: Conversion, why: Warning): WayOut => (c.category !== 'image' && OF_THE_FILE.has(why.code ?? '') ? 'another' : 'see');

/** The service's refusals that say nothing of the file. */
const NO_ROOM = new Set(['busy', 'queue_full', 'low_disk', 'daily_limit', 'one_at_a_time']);
/** One sending of the files, read to their end first (convertRead.ts); null when the device does not hand one over. */
async function sendOnce(c: Conversion): Promise<FormAnswer | null> {
  const files = await readToSend(c.files).catch(() => null);
  if (!files) return null;
  if (conversion !== c) return { status: -1, body: null, slow: false };
  const form = new FormData();
  if (c.category === 'audio' && c.source) form.append('engine', ENGINE[c.source]);
  const chose = c.source === 'other' ? c.instruments?.filter((i) => serviceInstruments?.names.includes(i)) : undefined;
  c.toldInstruments = !!chose?.length;
  if (c.toldInstruments) form.append('instruments', chose!.join(','));
  c.toldTimes = !!c.times && serviceGoesOn;
  if (c.toldTimes) form.append('times', c.times!);
  const score = scoreBefore(c);
  if (score) form.append('score', score);
  form.append('device', deviceOfDay());
  // (the service then knows one that came cut in a form that is whole)
  form.append('bytes', files.map((file) => file.size).join());
  for (const file of files) form.append('file', file, file.name);
  const upload = postForm(c.again ? '/jobs?again=1' : '/jobs', form, (share) => {
    c.sent = share;
    showProgress();
  });
  c.xhr = upload.xhr;
  const answer = await upload.answer;
  c.xhr = undefined;
  return answer;
}

/** The files to the service, and then its line and the conversion (poll). */
async function send(c: Conversion): Promise<void> {
  c.where = 'servico';
  c.choosing = false;
  showProgress();
  let answer = await sendOnce(c);
  // Item L43d: what came broken goes again by itself, once. Not what was refused for what it is, nor a connection that broke:
  // that one has its Retry
  if (conversion === c && answer && cameBroken(answer.status, answer.body?.error)) {
    c.again = c.resent = true;
    c.sent = 0;
    showProgress();
    answer = await sendOnce(c);
  }
  if (conversion !== c) {
    // (cancelled while the service was answering: nobody would ask about its job)
    if (answer?.status === 202 && typeof answer.body?.id === 'string') dropJob(answer.body.id);
    return;
  }
  if (!answer) {
    if (await pieceWithout(c, 'stop', notHanded())) return;
    backToChosen(c);
    countFailed(c, 'leitura');
    await endWithout(c, notHanded(), 'retry');
    return;
  }
  if (answer.status === -1) return;
  const broke = cameBroken(answer.status, answer.body?.error);
  if (answer.status === 202 && answer.body && typeof answer.body.id === 'string') {
    c.job = answer.body as unknown as Job;
    c.answered = Date.now();
    showProgress();
    schedulePoll(c, 1500);
    return;
  }
  // (no room on the service now, or nothing left there today, or twice broken on the way: here, when this browser can; item L28)
  if (!c.brokeHere && c.category !== 'audio' && (broke || NO_ROOM.has(String(answer.body?.error))) && canConvertHere() && (await homrMissing()) !== null) {
    if (conversion === c) await convertHereByHomr(c);
    return;
  }
  if (conversion !== c) return;
  const { slow } = answer;
  // (the service is not there: the connection broke, or what is in front of it answered in its place, item L63)
  const silent = !slow && noAnswer(answer.status, answer.body?.error);
  const lost = silent || slow;
  if (c.restarted && (silent || FULL.has(String(answer.body?.error))) && Date.now() - c.restarted < GIVE_UP_MS) {
    // (it may have come all the same: the service then gives the job it has, and does not make another)
    if (silent) c.again = true;
    c.resent = false;
    c.sent = 0;
    c.misses += 1;
    c.waiting = silent ? 'offline' : 'busy';
    c.timer = window.setTimeout(() => {
      c.waiting = undefined;
      if (conversion === c) void send(c);
    }, againIn(c.misses));
    showProgress();
    return;
  }
  const why: Warning = silent ? noService() : slow ? serviceWarning({ error: 'too_slow' }) : serviceWarning(broke ? { error: 'bad_request' } : (answer.body ?? {}));
  if (c.long?.at) {
    // (less left today than a piece: as many pages as there are)
    const { error, units_left: left, jobs_left: jobs } = answer.body ?? {};
    if (error === 'daily_limit' && Number(left) > 0 && Number(jobs) > 0 && Number(left) < c.pages!) {
      c.long.most = Number(left);
      await nextPiece(c);
      return;
    }
    const wait = lost ? 'offline' : NO_ROOM.has(String(error)) && error !== 'daily_limit' ? 'busy' : null;
    if (await pieceWithout(c, wait ?? (broke ? 'again' : 'stop'), why)) return;
  }
  // Refused or not sent: back to the files chosen, with the reason
  backToChosen(c);
  unsure = lost;
  countFailed(c, slow ? 'lento' : silent ? 'sem_conexao' : broke ? 'envio' : refusalReason(answer.body?.error));
  await endWithout(c, why, lost || broke || FULL_NOW.has(why.code ?? '') ? 'retry' : wayFor(c, why));
}

/** The answer to a form sent: status 0 when the connection broke, -1 when it was stopped here; `slow`, when the service cut
 *  it for coming too slowly. */
interface FormAnswer {
  status: number;
  body: Record<string, unknown> | null;
  slow: boolean;
}
/** A form with files to the service, telling the share sent. */
function postForm(path: string, form: FormData, sent: (share: number) => void): { xhr: XMLHttpRequest; answer: Promise<FormAnswer> } {
  const xhr = new XMLHttpRequest();
  const answer = new Promise<FormAnswer>((resolve) => {
    let share = 0;
    // (the service cuts an upload that is too slow, and most browsers then see only a connection that broke: half sent,
    // after this long, with the internet there, it is that; item L23u)
    const began = Date.now();
    const broken = () => resolve({ status: 0, body: null, slow: navigator.onLine && share > 0 && Date.now() - began >= SLOW_CUT_MS });
    // Nothing more goes out: some browsers never say that the service cut a slow upload, and the screen stayed at a
    // percentage for good (item L23p). Seconds counted, not the clock: a phone asleep does not count.
    let still = 0;
    const watch = window.setInterval(() => {
      still += 1;
      if (share >= 1 || still < STALLED_S) return;
      broken();
      xhr.abort();
    }, 1000);
    xhr.addEventListener('loadend', () => clearInterval(watch));
    xhr.open('POST', `${CONVERTER_ADDRESS}${path}`);
    xhr.responseType = 'json';
    xhr.upload.addEventListener('progress', (event) => {
      if (!event.lengthComputable) return;
      still = 0;
      share = event.loaded / event.total;
      sent(share);
    });
    xhr.addEventListener('load', () => {
      const body = (xhr.response as Record<string, unknown> | null) ?? null;
      resolve({ status: xhr.status, body, slow: body?.error === 'too_slow' });
    });
    xhr.addEventListener('error', broken);
    xhr.addEventListener('abort', () => resolve({ status: -1, body: null, slow: false }));
    xhr.send(form);
  });
  return { xhr, answer };
}

/** Where a PDF or images go (convertRules.ts's whereToConvert): here when this browser can and the service would take
 *  longer (its line now, GET /health), has nothing left today, or does not answer; the service otherwise. */
async function whereFor(c: Conversion): Promise<'here' | 'service'> {
  if (!canConvertHere()) return 'service';
  const query = (path: string) => fetch(`${CONVERTER_ADDRESS}${path}`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then((r) => (r.ok ? (r.json() as Promise<unknown>) : null))
    .catch(() => null);
  const [missing, health, limitsNow, pages] = await Promise.all([
    homrMissing(),
    query('/health'),
    query('/limits'),
    c.pages ? Promise.resolve(c.pages) : c.category === 'pdf' ? c.files[0].arrayBuffer().then((b) => pdfPagesGuess(new Uint8Array(b)), () => 1) : Promise.resolve(c.files.length),
  ]);
  if (limitsNow) readToday(limitsNow);
  // (since L23h2 the service says the wait of its score lane, which an audio file does not hold up; before, its line)
  const h = health as { queued?: unknown; running?: unknown; score?: { wait_s?: unknown } } | null;
  const line = h && typeof h.queued === 'number' && typeof h.running === 'number' ? h.queued + h.running : null;
  const waitS = typeof h?.score?.wait_s === 'number' ? h.score.wait_s : undefined;
  const downlink = (navigator as Navigator & { connection?: { downlink?: number } }).connection?.downlink;
  return whereToConvert({
    here: missing !== null,
    pages,
    missingBytes: missing ?? 0,
    bytesPerSecond: downlink ? (downlink * 1e6) / 8 : DEFAULT_BYTES_PER_SECOND,
    line,
    waitS,
    left: today,
    servicePageS,
  });
}

/** A PDF or images converted on this computer (homrHere.ts): the first download, then page after page, and the
 *  MusicXML. A refusal (pages, a file it cannot read) is the service's; when the converter breaks here (memory, a
 *  browser that stopped it), the files go to the service instead. */
async function convertHereByHomr(c: Conversion): Promise<void> {
  const at: HereProgress = { step: 'start', downloaded: false, done: 0, total: 0, progress: new Progress({ pageS: HERE_TIMES.pageS }) };
  c.where = 'navegador';
  c.choosing = false;
  c.here = at;
  showProgress();
  // (what is left goes down between one thing homr says and the next)
  c.timer = window.setInterval(showProgress, 1000);
  const maxPages = c.category === 'pdf' ? limits.pdf.maxPages : limits.images.maxFiles;
  at.run = convertHereWithHomr(c.files, c.category === 'pdf' ? 'pdf' : 'image', maxPages, (step) => {
    if (step.type === 'download') {
      at.step = 'download';
      at.downloaded = true;
      at.done = step.done;
      at.total = step.total;
    } else if (step.type === 'start') {
      at.step = 'start';
    } else if (step.type === 'progress') {
      at.step = 'convert';
      at.progress.line(step.line);
    }
    showProgress();
  }, c.times, scoreBefore(c));
  c.toldTimes = !!c.times;
  let xml: string;
  try {
    xml = await at.run.done;
  } catch (error) {
    clearInterval(c.timer);
    if (conversion !== c) return;
    const e = error instanceof HereError ? error : new HereError('broke', String(error));
    c.here = undefined;
    if (e.code === 'invalid_file' && (await pieceWithout(c, 'stop', serviceWarning({ error: 'invalid_file' })))) return;
    if (e.code === 'too_many_pages' || e.code === 'invalid_file') {
      countFailed(c, 'arquivo');
      countRefused({ code: e.code });
    }
    if (e.code === 'too_many_pages') {
      backToChosen(c);
      const why = serviceWarning({ error: 'too_many_pages', pages: e.pages, max_pages: maxPages });
      await endWithout(c, why, wayFor(c, why));
    } else if (e.code === 'invalid_file') {
      backToChosen(c);
      const why = serviceWarning({ error: 'invalid_file' });
      await endWithout(c, why, wayFor(c, why));
    } else if (e.code === 'dont_recognize_notes') {
      await failed(c, 'failed');
    } else {
      c.brokeHere = true;
      showProgress();
      await send(c);
    }
    return;
  }
  clearInterval(c.timer);
  if (conversion !== c) return;
  await finish(c, new File([xml], `${c.name}.musicxml`, { type: 'application/vnd.recordare.musicxml+xml' }));
}

/** A conversion that did not start: the files chosen again, as they were. */
function backToChosen(c: Conversion): void {
  conversion = null;
  chosen = { files: c.from ? [c.from.whole] : c.files, category: c.category, name: c.name, source: c.source, instruments: c.instruments, recorded: c.recorded, video: c.video, from: c.from, numbered: c.numbered, together: c.together };
  page = 'chosen';
  showProgress();
  if (dialog?.el.open) render();
}

/** The kind of a conversion in the events of item L22 (the kind alone, never the name): pdf, imagem, audio (piano),
 *  audio_voz, audio_outro, and for the sound of a tab, gravacao (piano), gravacao_voz and gravacao_outro. */
const KIND_SUFFIX: Record<Source, string> = { piano: '', voice: '_voz', other: '_outro' };
const eventKind = (c: Pick<Conversion, 'category' | 'source' | 'recorded'>): string =>
  c.category === 'image' ? 'imagem' : c.category === 'audio' ? `${c.recorded ? 'gravacao' : 'audio'}${KIND_SUFFIX[c.source ?? 'piano']}` : c.category;

const POLL_MS = 3000;
/** While it converts and says how far it is: a staff is read in about two seconds (item L27) */
const POLL_TOLD_MS = 1500;
/** The soonest the service cuts an upload: 30 s with nothing coming (config.mjs's UPLOAD_IDLE_S). */
const SLOW_CUT_MS = 28_000;
/** An upload with nothing more sent for this long is given up: the service has cut it by then (UPLOAD_IDLE_S). */
const STALLED_S = 35;
/** The longest a poll may take: a network that is there but gives nothing must not hold the conversion. */
const POLL_TIMEOUT_MS = 20_000;
const RESULT_TIMEOUT_MS = 60_000;
/** Without an answer for this long the conversion is given up (item L23u). Before, it was a minute and a half; but the
 *  service goes on with what it converts, and keeps the score for 29 minutes. */
const GIVE_UP_MS = 10 * 60_000;
function schedulePoll(c: Conversion, after = POLL_MS): void {
  clearTimeout(c.timer);
  c.timer = window.setTimeout(() => void poll(c), after);
}

/** Asks the service how the job goes (the service drops a waiting job nobody asks about for 3 minutes). */
async function poll(c: Conversion): Promise<void> {
  if (conversion !== c || !c.job) return;
  let job: Job | null;
  try {
    const r = await fetch(`${CONVERTER_ADDRESS}/jobs/${c.job.id}`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(POLL_TIMEOUT_MS) });
    if (await unknownThere(r)) job = null;
    else if (r.ok) job = (await r.json()) as Job;
    else throw new Error(String(r.status));
  } catch {
    if (conversion !== c) return;
    c.misses += 1;
    // (the number too: a phone that slept for an hour asks again before giving up)
    if (c.misses >= 10 && Date.now() - c.answered > GIVE_UP_MS) {
      await failed(c, 'offline');
      return;
    }
    showProgress();
    schedulePoll(c, againIn(c.misses));
    return;
  }
  if (conversion !== c) return;
  if (!job) {
    await lostThere(c);
    return;
  }
  c.misses = 0;
  c.answered = Date.now();
  c.job = job;
  if (job.state === 'done') {
    await fetchResult(c);
    return;
  }
  if (job.state === 'failed') {
    const code = job.error?.code;
    await failed(c, code === 'timeout' ? 'timeout' : code === 'dont_recognize_notes' ? 'failed' : 'broke');
    return;
  }
  if (job.state === 'cancelled') {
    await failed(c, 'lost');
    return;
  }
  showProgress();
  schedulePoll(c, job.progress ? POLL_TOLD_MS : POLL_MS);
}

/** Item L63: the service does not know a conversion that had not ended, or whose score was still there, when it was last asked:
 *  it restarted, and its line, its files and its counts of the day are only in its memory. The same files go again by
 *  themselves, with the same choices, once. Not when it may have ended and been forgotten since (a device that slept for an
 *  hour); and a piece of a long PDF after the first has its own way to go again (pieceWithout). */
async function lostThere(c: Conversion): Promise<void> {
  if (c.restarted || c.long?.at || Date.now() - c.answered >= KEPT_MS) {
    await failed(c, 'lost');
    return;
  }
  clearTimeout(c.timer);
  Object.assign(c, begun(), { restarted: Date.now(), job: undefined, told: undefined, waited: false, again: false, resent: false });
  await send(c);
}

/** The score: downloaded (the service deletes it then). */
async function fetchResult(c: Conversion): Promise<void> {
  let blob: Blob;
  let gone = false;
  let unknown = false;
  try {
    const r = await fetch(`${CONVERTER_ADDRESS}/jobs/${c.job!.id}/result`, { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(RESULT_TIMEOUT_MS) });
    // (given once and deleted, though the connection broke before it all came; or kept too long: item L23u)
    gone = r.status === 410;
    unknown = await unknownThere(r);
    // (a page of what is in front of the service is no score)
    if (!r.ok || r.headers.get('content-type')?.startsWith('text/html')) throw new Error(String(r.status));
    blob = await r.blob();
  } catch {
    if (conversion !== c) return;
    if (unknown) {
      await lostThere(c);
      return;
    }
    c.lostDownloads += 1;
    if (gone || c.lostDownloads >= 5) await failed(c, gone ? 'lost' : 'broke');
    else schedulePoll(c);
    return;
  }
  if (conversion !== c) return;
  const ext = /\.(musicxml|mxl|mid)$/i.exec(c.job!.result?.name ?? '')?.[1]?.toLowerCase() ?? (c.category === 'audio' ? 'mid' : 'musicxml');
  await finish(c, new File([blob], `${c.name}.${ext}`, { type: blob.type }));
}

/** The score is here: opened at once when the dialog is open; otherwise the slip says it is ready, with Open, and stays
 *  until the person acts (item L27b; the desktop's "Your score is ready!" is a question over the score). */
async function finish(c: Conversion, file: File): Promise<void> {
  if (c.long && !c.result && c.long.at < c.from!.pages.length && c.long.cut === undefined) {
    await pieceDone(c, await file.text());
    return;
  }
  await give(c, file);
}

async function give(c: Conversion, file: File): Promise<void> {
  const score = await withSlursPaired(file);
  if (conversion !== c) return;
  c.result = score;
  appEvent('score_convert', { tipo: eventKind(c), onde: c.where! });
  if (dialog?.el.open) {
    showProgress();
    await openResult(c);
    return;
  }
  page = 'ready';
  showProgress();
}

/** Opens the score in a new tab, closes the dialog, and asks how it looks. */
async function openResult(c: Conversion): Promise<void> {
  // (Open pressed twice)
  if (c.opening) return;
  const file = c.result!;
  c.opening = true;
  showProgress();
  // (before the score is there: a question that came seconds after it would find the person at work)
  const empty = c.category === 'pdf' ? await emptyPages(c, file) : [];
  const opened = await host.open(file, c.category === 'audio' || !c.files.length ? undefined : { files: c.files, kind: c.category, pages: pagesOf(c)?.length === c.from?.total ? undefined : pagesOf(c), empty: empty.map((e) => e.at) }, () => !!c.numbered).catch(() => false);
  c.opening = false;
  // (not opened, and the service no longer has it: kept, to try again; item L23u)
  if (!opened && conversion === c) {
    page = 'ready';
    if (dialog?.el.open) render();
    showProgress();
    return;
  }
  if (conversion === c) conversion = null;
  page = 'select';
  if (dialog?.el.open) dialog.el.close();
  showProgress();
  if (opened) {
    if (c.from) keepRest(c, c.from);
    rate({ kind: eventKind(c), converter: converterOf(c), files: c.files, score: file, photo: c.category === 'image' });
    if (c.long && (await tellLong(c.long, c.from!))) return;
    if (c.category === 'pdf' && (await tellParts(c, c.long?.parts ?? partsAfter(await file.text()).pages.map((i) => c.from?.pages[i] ?? i)))) return;
    if (c.category === 'audio') {
      if (!(await tellChoice(c)) && c.source === 'other' && tooFull(await file.arrayBuffer())) await ask(ct('misreadT'), ct('tooFull'), [{ label: ct('ok'), value: 'ok', primary: true }]);
      return;
    }
    const see = await tellEmpty(c, empty);
    const xml = await file.text();
    if (c.category === 'image' && c.files.length > 1 && (await tellLeftOut(c, xml))) return;
    await tellMisread(c, xml);
    if (see !== null) host.seePage(see);
  }
}

/** The pages the score has, by their place in the PDF they were chosen from. */
const pagesOf = (c: Conversion): number[] | undefined => c.from?.pages.slice(0, c.long?.at);

/** Item L43: the pages converted, and the ones of that PDF still to convert: of a conversion that was cut (item L43c), or of
 *  a PDF with more pages than go in a day. Not the ones the person left out. */
function keepRest(c: Conversion, from: FromPages): void {
  const { whole, pages, total } = from;
  const key = pdfKey(whole);
  const done = new Set([...(converted.get(key) ?? []), ...pagesOf(c)!]);
  converted.set(key, done);
  if (c.long && c.long.at < pages.length) {
    rest = { file: whole, pages: pages.slice(c.long.at), left: { name: c.name, numbered: c.numbered, together: c.together, from, long: c.long } };
    return;
  }
  const left = Array.from({ length: total }, (_, i) => i).filter((i) => !done.has(i));
  rest = left.length && total > limits.perDay.units ? { file: whole, pages: left } : null;
}

// --- A long PDF, a few pages at a time (item L43c)

/** How long a piece waits to be sent again when the service had no room for it, or the internet is gone. */
const PIECE_WAIT_MS = 20_000;

/** The next piece, or the same one again: a Conversion of its own, so that nothing left of the one before reaches it. Each
 *  piece is a job of its own on the service, behind whoever waits there (one long PDF does not hold the line). */
async function nextPiece(before: Pick<Conversion, 'name' | 'numbered' | 'together' | 'where' | 'waited' | 'brokeHere' | 'files'> & { from?: FromPages; long?: Long }, again = false): Promise<void> {
  const [long, from] = [before.long!, before.from!];
  long.waiting = undefined;
  const pages = from.pages.slice(long.at, long.at + Math.min(limits.pdf.maxPages, long.most ?? Infinity));
  const { name, numbered, together, where, waited, brokeHere, files } = before;
  const c: Conversion = { name, numbered, together, where, waited, brokeHere, files, category: 'pdf', from, long, pages: pages.length, times: long.times, again, choosing: true, ...begun() };
  conversion = c;
  showProgress();
  const file = await takePages(from.whole, pages);
  if (conversion !== c) return;
  if (!file) {
    const why = (await stillThere([from.whole])) ? serviceWarning({ error: 'invalid_file' }) : notHanded();
    if (conversion !== c || (await pieceWithout(c, 'stop', why))) return;
    backToChosen(c);
    await endWithout(c, why);
    return;
  }
  c.files = [file];
  if (view) {
    const old = view;
    const held = old.el.querySelector('.dlg-check input') === document.activeElement;
    view = viewOf(c);
    old.el.replaceWith(view.el);
    if (held) view.el.querySelector<HTMLElement>('.dlg-check input')!.focus();
    old.drop();
  }
  showProgress();
  await convert(c);
}

/** A piece converted, or one where no music was found (null): the next one, or the whole score. */
async function pieceDone(c: Conversion, xml: string | null): Promise<void> {
  clearTimeout(c.timer);
  const [long, from] = [c.long!, c.from!];
  const pages = from.pages.slice(long.at, long.at + c.pages!);
  const parts = xml === null ? null : partsAfter(xml);
  long.done.push({ xml: parts?.music ? xml : null, pages: pages.length, told: !!c.toldTimes });
  long.at += pages.length;
  long.since = long.again = undefined;
  if (parts) {
    long.parts.push(...parts.pages.map((i) => pages[i]));
    long.score = parts.score ?? '';
  }
  long.empty.push(...pagesEmpty(xml, pages.length).map((i) => pages[i]));
  if (xml !== null && parts!.music) {
    long.bad.push(...pagesMisread(xml).map((i) => pages[i]));
    long.times = timesAfter(xml, c.toldTimes ? c.times : undefined);
  }
  if (long.at < from.pages.length) await nextPiece(c);
  else if (long.done.some((piece) => piece.xml !== null)) await giveLong(c);
  else await failed(c, 'failed');
}

/** The score of the pieces converted, whole or up to where it went, beside the pages it came from. */
async function giveLong(c: Conversion): Promise<void> {
  const [long, from] = [c.long!, c.from!];
  const score = new File([joinPieces(long.done)!], `${c.name}.musicxml`, { type: 'application/vnd.recordare.musicxml+xml' });
  const pages = pagesOf(c)!;
  const original = pages.length === from.total ? from.whole : await takePages(from.whole, pages);
  if (conversion !== c) return;
  c.files = original ? [original] : [];
  long.given = long.at;
  await give(c, score);
}

/** A piece after the first gave no score. It waits and goes again, for as long as an answer is waited for; or goes again
 *  once; or it ends there, and the person has the score up to it, with what is missing to go on with. False when nothing was
 *  converted before it: then it is as any conversion that failed. */
async function pieceWithout(c: Conversion, how: 'offline' | 'busy' | 'again' | 'stop', why: Warning): Promise<boolean> {
  const { long } = c;
  if (!long?.at) return false;
  clearTimeout(c.timer);
  if (how === 'offline' || how === 'busy') {
    long.since ??= Date.now();
    if (Date.now() - long.since < GIVE_UP_MS) {
      long.waiting = how;
      // (its end is not known: the service then looks for the first)
      c.timer = window.setTimeout(() => void nextPiece(c, how === 'offline'), PIECE_WAIT_MS);
      showProgress();
      return true;
    }
  }
  if (how === 'again' && !long.again) {
    long.again = true;
    await nextPiece(c);
    return true;
  }
  if (!long.done.some((piece) => piece.xml !== null)) return false;
  await stopLong(c, why);
  return true;
}

/** A long PDF ends before its last page: the score up to there, if there is more of it than was opened before. `why`: null
 *  when the person stopped it. */
async function stopLong(c: Conversion, why: Warning | null): Promise<void> {
  const [long, from] = [c.long!, c.from!];
  long.since = long.again = long.waiting = undefined;
  if (long.given === long.at) {
    conversion = null;
    page = 'select';
    keepRest(c, from);
    showProgress();
    if (dialog?.el.open) {
      render();
      focusPage();
    }
    if (why) await endWithout(c, why);
    return;
  }
  long.cut = why;
  showProgress();
  await giveLong(c);
}

/** Goes on with a long PDF that was cut: the pages missing, and a score of all of them. */
function goOn({ name, numbered, together, from, long }: LongLeft): void {
  if (conversion) return;
  long.cut = long.most = undefined;
  rest = null;
  notice = null;
  chosen = null;
  void nextPiece({ name, numbered, together, from, long, files: [] });
  tray?.unfold();
  document.querySelector('#cv-rate:not(.cv-feedback)')?.remove();
  showConvert(host);
}

/** What the score of a long PDF does not have, said over it; true when the person goes on with the conversion. */
async function tellLong(long: Long, from: FromPages): Promise<boolean> {
  const { cut } = long;
  if (cut !== undefined && rest?.left) {
    const { left } = rest;
    const text = sentences(ct('longCut', pagesText(from.pages.slice(0, long.at)), pagesText(from.pages.slice(long.at))), ...(cut ? [cut.text] : []), ct('longGoOn'));
    const answer = await ask(ct('longCutT'), text, [
      { label: ct('ok'), value: 'ok', primary: true },
      { label: ct('pagesGo'), value: 'go' },
    ]);
    if (answer === 'go') {
      goOn(left);
      return true;
    }
  }
  return false;
}

/** Item L59: the parts of the instruments that come after their score in a PDF are not in the score: which pages they are, and
 *  that the score makes them by itself; or everything is converted again, one page after the other. True when it is. */
async function tellParts(c: Conversion, pages: number[]): Promise<boolean> {
  if (!pages.length) return false;
  const answer = await ask(ct('partsOutT'), ct('partsOut', pagesText(pages)), [
    { label: ct('partsToo'), value: 'too' },
    { label: ct('ok'), value: 'ok', primary: true },
  ]);
  if (answer !== 'too' || conversion) return false;
  chosen = { files: c.from ? [c.from.whole] : c.files, category: c.category, name: c.name, from: c.from, numbered: c.numbered, together: true };
  page = 'chosen';
  retry();
  return true;
}

/** Item L80: a page of the PDF that gave the score no music: its place in the file beside the score, its number in the PDF,
 *  and whether it has staves (undefined when it could not be looked at). */
interface EmptyPage {
  at: number;
  page: number;
  staves?: boolean;
}
async function emptyPages(c: Conversion, file: File): Promise<EmptyPage[]> {
  // (only what homr gives says which page each measure is of)
  const marked = c.long ? c.long.empty : /\.musicxml$/i.test(file.name) ? pagesEmpty(await file.text(), c.pages ?? c.job?.pages ?? 0).map((i) => c.from?.pages[i] ?? i) : [];
  if (!marked.length) return [];
  const staves = await stavesOn(c.from?.whole ?? c.files[0], marked);
  return marked.map((page) => ({ at: c.from ? c.from.pages.indexOf(page) : page, page, staves: staves.get(page) }));
}
/** Says which pages have music that is not in the score; softly when they could not be looked at, and nothing of a cover, a
 *  page of words or a blank one. Gives the page to go to in the original, when the person wants to see it. */
async function tellEmpty(c: Conversion, empty: EmptyPage[]): Promise<number | null> {
  const said = empty.filter(({ staves }) => staves !== false);
  if (!said.length) return null;
  const sure = said.every(({ staves }) => staves);
  const pages = pagesText(said.map(({ page }) => page));
  const answer = await ask(cn(sure ? 'pdfOutT' : 'pdfOutMaybeT', said.length), cn(sure ? 'pdfOut' : 'pdfOutMaybe', said.length, pages), [
    { label: ct('ok'), value: 'ok', primary: !c.files.length },
    ...(c.files.length ? [{ label: ct('seePage', said[0].page + 1), value: 'see', primary: true }] : []),
  ]);
  return answer === 'see' ? said[0].at : null;
}

/** Item L23r: a photo where the converter found no staff is not in the score, and it says nothing: the app does, with
 *  the photos chosen again to take that one anew. */
async function tellLeftOut(c: Conversion, xml: string): Promise<boolean> {
  const out = pagesLeftOut(xml, c.files.length);
  if (!out.length) return false;
  const pages = pageList(out);
  const answer = await ask(ct('leftOutT'), ct('leftOut', pages), [
    { label: ct('ok'), value: 'ok' },
    { label: ct('redo'), value: 'again', primary: true },
  ]);
  if (answer !== 'again') return false;
  takeAgain(c);
  return true;
}
/** Item L41b: a choice of instruments the score could not follow, or that left notes with no place in it, is said, with the
 *  audio chosen again to change it. Whether something was said: one message is enough. */
async function tellChoice(c: Conversion): Promise<boolean> {
  if (!c.toldInstruments) return false;
  const { used, left_out: out = 0 } = c.job?.instruments ?? {};
  if (used && !out) return false;
  const text = !used ? ct('insAside') : cn(c.instruments!.includes('drums') ? 'insOutOthers' : 'insOutDrums', out);
  const answer = await ask(ct(used ? 'insOutT' : 'insAsideT'), text, [
    { label: ct('insAgain'), value: 'again' },
    { label: ct('ok'), value: 'ok', primary: true },
  ]);
  if (answer === 'again') takeAgain(c);
  return true;
}
const pageList = (pages: number[]): string =>
  new Intl.ListFormat(langTag, { style: 'narrow', type: 'conjunction' }).format(pages.map((i) => ct('page', i + 1)));

/** The photos chosen again, to take one of them anew; or the audio, to choose its instruments. */
function takeAgain(c: Conversion): void {
  if (conversion) return;
  chosen = { files: c.files, category: c.category, name: c.name, source: c.source, instruments: c.instruments, recorded: c.recorded, video: c.video };
  page = 'chosen';
  render();
  dialog!.el.showModal();
  focusPage();
}

/** Item L23w: a page read so badly that its staves don't have the same measures is not given as if it were good. The
 *  score stays open; a photo can be taken again. */
async function tellMisread(c: Conversion, xml: string): Promise<void> {
  // (joined, its parts are as long as each other: item L43c)
  const bad = c.long ? c.long.bad : pagesMisread(xml).map((i) => c.from?.pages[i] ?? i);
  if (!bad.length) return;
  const image = c.category === 'image';
  // (of a long PDF, by the numbers its pages have there: item L43)
  const several = !!c.from || (xml.match(/<!--\s*imgpage: (?!0 )/) ?? []).length > 0;
  const text = ct(image ? 'misread' : 'misreadPdf');
  const answer = await ask(ct('misreadT'), several ? `${pageList(bad)}: ${text}` : text, [
    { label: ct('ok'), value: 'ok', primary: !image },
    ...(image ? [{ label: ct('redoOne'), value: 'again', primary: true }] : []),
  ]);
  if (answer !== 'again') return;
  if (c.files.length > 1) takeAgain(c);
  else if (!conversion) {
    chosen = null;
    page = 'select';
    showConvert(host);
  }
}

const FAILED_REASON = { failed: 'sem_notas', timeout: 'demorou', broke: 'erro', lost: 'perdida', offline: 'sem_conexao' } as const satisfies Record<string, ConvertFailure>;
/** The conversion ended without a score: the desktop's "Error processing score", with Try another file; or with Retry,
 *  when it was not the file. The files stay chosen (item L23u): a photo taken with the camera from here, or a tab
 *  recorded, is nowhere else. */
async function failed(c: Conversion, why: keyof typeof FAILED_REASON): Promise<void> {
  clearTimeout(c.timer);
  if (conversion !== c) return;
  if (why === 'offline' && c.job) dropJob(c.job.id);
  if (why === 'failed' && c.long && c.long.at < c.from!.pages.length) {
    await pieceDone(c, null);
    return;
  }
  const said: Warning =
    why === 'offline' ? noService()
      : why === 'failed' ? { title: ct('noMusicT'), text: ct(c.category === 'audio' ? 'noMusicAudio' : 'noMusicPage', c.name), code: 'dont_recognize_notes' }
        : { title: ct('failedT'), text: ct(why, c.name), code: why };
  if (await pieceWithout(c, why === 'lost' || why === 'broke' ? 'again' : 'stop', said)) return;
  countFailed(c, FAILED_REASON[why]);
  backToChosen(c);
  await endWithout(c, said, why === 'failed' || why === 'timeout' ? 'another' : 'retry');
}

/** Cancels a job on the service and deletes its files; tried again for a while when the internet is gone. */
function dropJob(id: string, tries = 10): void {
  fetch(`${CONVERTER_ADDRESS}/jobs/${id}`, { method: 'DELETE', credentials: 'omit', keepalive: true }).catch(() => {
    if (tries > 1) window.setTimeout(() => dropJob(id, tries - 1), POLL_MS * 2);
  });
}

/** Cancel conversion: the desktop's question, then the upload stopped or the job cancelled on the service, and the
 *  first page again. */
async function cancelConversion(): Promise<void> {
  const c = conversion;
  if (!c) return;
  // Item L43c: a long PDF is stopped, not thrown away
  const { long } = c;
  const some = () => !!long?.done.some((piece) => piece.xml !== null);
  const stops = some();
  const answer = await ask(ct(stops ? 'longStopT' : 'sureCancelConversion'), stops ? ct('longStop', pagesText(pagesOf(c)!)) : ct(c.job ? 'cancelConversionText' : 'cancelLocalText'), [
    { label: ct('keepConverting'), value: 'keep', primary: true },
    { label: ct(stops ? 'longStopYes' : 'yesCancel'), value: 'cancel' },
  ]);
  // (a long PDF may have gone to its next piece while the question was there)
  const now = conversion;
  if (answer !== 'cancel' || !now || now.result || (now !== c && (!long || now.long !== long))) return;
  clearTimeout(now.timer);
  clearInterval(now.timer);
  conversion = null;
  // (all sent, its job may be there already: send drops it when the answer comes)
  if (now.sent < 1) now.xhr?.abort();
  now.here?.run?.cancel();
  if (now.job) dropJob(now.job.id);
  if (some()) {
    conversion = { ...now, job: undefined, here: undefined, xhr: undefined };
    await stopLong(conversion, null);
    return;
  }
  countFailed(now, 'cancelada');
  page = 'select';
  if (dialog) {
    render();
    focusPage();
  }
}

// Item L43c: the pages of a long PDF converted so far are only here until it ends: the browser asks before leaving
addEventListener('beforeunload', (event) => {
  if (conversion?.long?.at) event.preventDefault();
});
// A page closed or reloaded in the middle frees its place in the line at once (the service would wait 3 minutes).
addEventListener('pagehide', () => {
  const job = conversion?.job;
  if (job && (job.state === 'queued' || job.state === 'running')) dropJob(job.id, 1);
});

/** The score given back and not opened yet (Dismiss): Open score, or Convert more, which leaves it. */
function renderReady(): void {
  const d = dialog!;
  const c = conversion!;
  const row = document.createElement('div');
  row.className = 'cv-file cv-going';
  const kind = document.createElement('span');
  kind.className = 'cv-kind';
  kind.innerHTML = ICONS[c.category];
  const name = document.createElement('span');
  name.className = 'cv-name';
  name.textContent = c.name;
  row.append(kind, name);
  const text = document.createElement('p');
  text.className = 'cv-status';
  text.textContent = ct('ready', c.name);
  d.body.append(row, text);
  const more = button(ct('convertMore'), 'btn dlg-left');
  more.addEventListener('click', () => {
    conversion = null;
    page = 'select';
    render();
    focusPage();
  });
  const open = button(ct('openScore'), 'btn primary');
  open.addEventListener('click', () => {
    open.disabled = true;
    void openResult(c);
  });
  d.foot.append(more, open);
}

// --- How does your score look? (ReviewScoreQualityPanel: over the score, at the bottom)

/** What converted it, for the feedback (feedback.mjs's CONVERTERS). */
const converterOf = (c: Conversion): string =>
  c.here ? 'homr_navegador' : (c.job?.engine ?? (c.category === 'audio' && c.source ? ENGINE[c.source] : c.category === 'audio' ? 'transkun' : 'homr'));

/** What was converted and what came out, for who chooses to send them after Bad (item L30): held by the slip only, and
 *  gone with it. Without a score, why there is none (item L43b); its files are empty when they would tell nothing. */
interface Converted {
  kind: string;
  converter: string;
  files: File[];
  score?: File;
  photo: boolean;
  code?: string;
  /** the words not sent, there again when it is opened again */
  draft?: string;
}

/** Item L43b: the ends of a conversion whose cause is in the file, which may then go with the words. The others are the
 *  service's, or are known without it (the size, the pages, the kind). */
const FILE_HELPS = new Set(['dont_recognize_notes', 'timeout', 'broke', 'invalid_file']);

/** Item L43b: under the message that says why there is no score, the way to tell what happened. The message stays under it,
 *  with its buttons, so what the person was going to do is still one touch away. */
function tellLine(about: Converted): HTMLElement | undefined {
  if (!about.code) return undefined;
  const line = document.createElement('p');
  line.className = 'cv-tell';
  line.setAttribute('role', 'status');
  const go = button(ct('tell'), 'cv-tell-go');
  go.addEventListener('click', () => openTell(about, (words) => line.replaceChildren(words)));
  line.append(go);
  return line;
}

/** The form of askFeedback in a window of its own, over the message or the slip it was opened from; `said` takes what became
 *  of the words, once they are there. */
function openTell(about: Converted, said: (words: string) => void): void {
  const over = [...document.querySelectorAll<HTMLElement>('#ask-dlg')].at(-1);
  const el = document.createElement('dialog');
  el.id = 'cv-tell-dlg';
  el.className = 'cv-rate';
  el.setAttribute('aria-labelledby', 'cv-tell-title');
  // (Esc closes it, but not over words being written)
  el.addEventListener('cancel', (event) => {
    if (about.draft?.trim()) event.preventDefault();
  });
  el.addEventListener('close', () => {
    el.remove();
    // (the link it was opened from is gone once the words are sent)
    if (over?.isConnected && !over.contains(document.activeElement)) over.querySelector<HTMLElement>('.dlg-foot .primary')?.focus();
  });
  document.body.append(el);
  el.showModal();
  askFeedback(el, about, { close: () => el.close(), said });
}

/** The desktop's rating, then, after Bad, its ScoreQualityFeedbackPanel. Good and Bad go as anonymous events, only with
 *  the yes to the cookies; the words after Bad go to the conversion service only when Submit feedback is pressed, with
 *  the kind of file, the converter and the app's language (item L23g), and the file and the score only when the box under
 *  them is ticked (item L30). After Good, the ask for support, when there is one (item L39). */
function rate(converted: Converted): void {
  document.getElementById('cv-rate')?.remove();
  const panel = document.createElement('section');
  panel.id = 'cv-rate';
  panel.className = 'cv-rate';
  panel.setAttribute('aria-labelledby', 'cv-rate-title');
  const head = document.createElement('div');
  head.className = 'cv-rate-head';
  const h = document.createElement('h2');
  h.id = 'cv-rate-title';
  h.textContent = ct('rateT');
  const close = (): void => {
    const held = panel.contains(document.activeElement);
    panel.remove();
    if (held) host.leave();
  };
  head.append(h, iconButton('i-close', ct('close'), close));
  const p = document.createElement('p');
  p.textContent = ct('rate');
  const row = document.createElement('div');
  row.className = 'cv-rate-row';
  for (const [key, value] of [
    ['good', 'boa'],
    ['bad', 'ruim'],
  ] as const) {
    const b = button(ct(key), 'btn');
    b.addEventListener('click', () => {
      appEvent('convert_rating', { nota: value, tipo: converted.kind });
      if (value === 'ruim') askFeedback(panel, converted, { close: () => panel.remove(), said: (words) => host.tell(words) });
      else if (askSupport(panel, close, host.support)) host.leave();
      else close();
    });
    row.append(b);
  }
  panel.append(head, p, row);
  // (Esc is its cross, but not over words being written)
  panel.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !panel.matches('.cv-feedback')) panel.querySelector<HTMLElement>('.cv-rate-head .b')!.click();
  });
  // (the app's messages show clear of it while it is at the bottom: style.css's --rate)
  new ResizeObserver(() => {
    const { height, bottom } = panel.getBoundingClientRect();
    document.documentElement.style.setProperty('--rate', `${height && bottom > innerHeight / 2 ? height + 8 : 0}px`);
  }).observe(panel);
  // (in the app, where on a phone it takes its turn with the bands under the score: bandTurns.ts)
  document.querySelector('.app')!.append(panel);
}

/** After Bad: what went wrong, in words (the desktop's 3000 characters, the count shown in the last 100), and the box that
 *  sends the file and the score too (item L30), unticked, only when the service says it takes them and they can still be read.
 *  The same when there was no score (item L43b), with its reason and its own texts. */
function askFeedback(panel: HTMLElement, converted: Converted, { close, said: tell }: { close(): void; said(words: string): void }): void {
  const { kind, converter, code: why } = converted;
  const id = why ? 'cv-tell' : 'cv-feedback';
  panel.replaceChildren();
  panel.classList.add('cv-feedback');
  /** the files going out, for the cross */
  let upload: XMLHttpRequest | null = null;
  const head = document.createElement('div');
  head.className = 'cv-rate-head';
  const h = document.createElement('h2');
  h.id = why ? 'cv-tell-title' : 'cv-rate-title';
  h.tabIndex = -1;
  h.textContent = ct(why ? 'tell' : 'feedbackT');
  head.append(
    h,
    iconButton('i-close', ct('close'), () => {
      close();
      upload?.abort();
    }),
  );
  const area = document.createElement('textarea');
  area.id = `${id}-text`;
  area.className = 'cv-feedback-text';
  area.placeholder = ct(why ? 'tellHint' : 'feedbackHint');
  area.setAttribute('aria-label', ct('feedbackLabel'));
  area.maxLength = FEEDBACK_MAX;
  area.rows = 4;
  const note = document.createElement('p');
  note.id = `${id}-note`;
  note.className = 'cv-feedback-note';
  note.textContent = ct(why ? 'tellPrivacy' : 'feedbackPrivacy');
  area.setAttribute('aria-describedby', note.id);
  const row = document.createElement('div');
  row.className = 'cv-feedback-row';
  const count = document.createElement('span');
  count.className = 'cv-feedback-count';
  count.setAttribute('aria-live', 'polite');
  const error = document.createElement('p');
  error.className = 'cv-feedback-error';
  error.setAttribute('role', 'alert');
  const send = button(ct('submitFeedback'), 'btn primary');
  send.disabled = true;
  const update = (): void => {
    const used = [...area.value].length;
    count.textContent = FEEDBACK_MAX - used <= 100 ? ct('chars', used, FEEDBACK_MAX) : '';
    send.disabled = !area.value.trim();
    converted.draft = area.value;
  };
  area.addEventListener('input', () => {
    error.textContent = '';
    update();
  });
  let box: HTMLInputElement | null = null;
  void askLimits().then(async () => {
    const files = converted.score || feedbackAlone ? feedbackFiles : null;
    if (!files || !converted.files.length || !(await stillThere([...converted.files, ...(converted.score ? [converted.score] : [])])) || !area.isConnected || area.readOnly) return;
    const choice = fileChoice(files.days, converted.photo, !!why);
    box = choice.box;
    note.textContent = ct(why ? 'tellPrivacyBox' : 'feedbackPrivacyBox');
    note.after(choice.el);
  });

  /** What became of it, in place of the form; in the app's toast when the slip is no longer there, or the person went on. */
  const end = (title: string, ...rest: HTMLElement[]): void => {
    const at = document.activeElement;
    const here = panel.isConnected && (!at || at === document.body || panel.contains(at));
    h.textContent = title;
    panel.replaceChildren(head, ...rest);
    if (here) h.focus();
    else tell(title);
  };
  const text = (words: string): HTMLElement => {
    const p = document.createElement('p');
    p.className = 'cv-feedback-end';
    p.textContent = words;
    return p;
  };
  const sendFiles = async (code: string): Promise<void> => {
    const status = document.createElement('p');
    status.className = 'cv-feedback-sending';
    const said = document.createElement('span');
    said.setAttribute('role', 'status');
    const share = document.createElement('span');
    share.setAttribute('aria-hidden', 'true');
    status.append(said, share);
    row.replaceChildren(status);
    panel.append(row);
    said.textContent = ct('sending');
    const form = await filesForm(converted);
    const failed = (why: string, again = false): void => {
      const retry = button(ct('retry'), 'btn primary');
      retry.addEventListener('click', () => {
        retry.disabled = true;
        void sendFiles(code);
      });
      const buttons = document.createElement('div');
      buttons.className = 'cv-feedback-row cv-feedback-acts';
      buttons.append(retry);
      end(ct('fileNotSentT'), text(why), ...(again ? [buttons] : []));
    };
    if (!panel.isConnected) return tell(ct('fileNotSentT'));
    if (!form) return failed(ct('fileNotSentGone'));
    if (feedbackFiles && form.bytes > feedbackFiles.maxBytes) return failed(ct('fileNotSentFull'));
    const going = postForm(`/feedback/files/${code}`, form.data, (part) => {
      share.textContent = ct('percent', Math.round(part * 100));
    });
    upload = going.xhr;
    const answer = await going.answer;
    upload = null;
    if (answer.status === 201) {
      const until = typeof answer.body?.apagado_em === 'string' ? new Date(answer.body.apagado_em) : null;
      const day = until && !Number.isNaN(until.getTime()) ? new Intl.DateTimeFormat(langTag, { dateStyle: 'long', timeZone: 'UTC' }).format(until) : '';
      const mark = document.createElement('p');
      mark.className = 'cv-feedback-code';
      const strong = document.createElement('strong');
      strong.textContent = code;
      const link = document.createElement('a');
      link.href = `https://melodraft.com/${PRIVACY_PAGE[lang]}`;
      link.target = '_blank';
      link.rel = 'noopener';
      link.textContent = ct('whereToWrite');
      mark.append(strong, link);
      end(ct(why ? 'tellSentT' : 'fileSentT'), text(ct(why ? 'tellSent' : 'fileSent', day)), mark);
    } else if (answer.status === -1) tell(ct('fileNotSentT'));
    else if (answer.slow) failed(ct('slow'), true);
    else if (answer.status === 0 || answer.body?.error === 'busy' || cameBroken(answer.status, answer.body?.error)) failed(ct('fileNotSent'), true);
    else failed(ct('fileNotSentFull'));
  };

  send.addEventListener('click', async () => {
    const texto = area.value.trim();
    if (!texto) return;
    const withFiles = !!box?.checked;
    send.disabled = true;
    area.readOnly = true;
    if (box) box.disabled = true;
    send.setAttribute('aria-busy', 'true');
    const answer = await sendFeedback({ texto, tipo: kind, motor: converter, lingua: lang, ...(why ? { falha: why } : {}), ...(withFiles ? { arquivo: true as const } : {}) });
    send.removeAttribute('aria-busy');
    if (answer.sent) {
      converted.draft = '';
      if (why) tell(ct('feedbackThanks'));
    }
    if (answer.sent && withFiles) {
      // (closed meanwhile: the words are there, and the file stays here)
      if (!panel.isConnected) tell(ct('fileNotSentT'));
      else if (answer.code) await sendFiles(answer.code);
      else end(ct('fileNotSentT'), text(ct('fileNotSentFull')));
      return;
    }
    if (answer.sent) {
      close();
      if (!why) tell(ct('feedbackThanks'));
      return;
    }
    area.readOnly = false;
    if (box) box.disabled = false;
    update();
    error.textContent = ct(answer.limit ? 'feedbackLimit' : 'feedbackFailed');
  });
  row.append(count, send);
  panel.append(head, area, note, error, row);
  if (converted.draft) {
    area.value = converted.draft;
    update();
  }
  area.focus();
}

/** Where the privacy page is, in the app's language: it says who to write to. */
const PRIVACY_PAGE: Record<typeof lang, string> = { en: 'privacy/', pt: 'pt-br/privacy/', es: 'es/privacy/', fr: 'fr/privacy/', de: 'de/privacy/', ja: 'ja/privacy/', zh: 'zh-cn/privacy/' };

/** "Also send the file": never ticked by itself, with what goes, for what and for how long under it. */
function fileChoice(days: number, photo: boolean, alone: boolean): { el: HTMLElement; box: HTMLInputElement } {
  const el = document.createElement('div');
  el.className = 'cv-feedback-file';
  const label = document.createElement('label');
  label.className = 'dlg-check';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = alone ? 'cv-tell-files' : 'cv-feedback-files';
  const name = document.createElement('span');
  name.textContent = ct('sendFileToo');
  label.append(box, name);
  const hint = document.createElement('p');
  hint.id = `${box.id}-hint`;
  hint.textContent = ct(alone ? (photo ? 'tellFileHintPhoto' : 'tellFileHint') : photo ? 'sendFileHintPhoto' : 'sendFileHint', days);
  box.setAttribute('aria-describedby', hint.id);
  el.append(label, hint);
  return { el, box };
}

/** The form with the files converted and the score that came out, if one did, none with its name, and the images without what the
 *  camera wrote in them (cleanPhoto.ts); null when one can no longer be read. */
async function filesForm({ files, score, photo }: Converted): Promise<{ data: FormData; bytes: number } | null> {
  const data = new FormData();
  let bytes = 0;
  const add = (field: string, blob: Blob): void => {
    data.append(field, blob, field);
    bytes += blob.size;
  };
  try {
    for (const file of files) {
      if (!photo) {
        await file.slice(0, 1).arrayBuffer();
        add('file', file.slice());
        continue;
      }
      const clean = cleanPhoto(new Uint8Array(await file.arrayBuffer()));
      if (!clean) return null;
      add('file', new Blob(clean as BlobPart[]));
    }
    if (score) add('score', score.slice());
  } catch {
    return null;
  }
  return { data, bytes };
}

const FEEDBACK_MAX = 3000;

/** The words to the service; `code`, when the files were asked for and it takes them (a service before item L30 gives none). */
async function sendFeedback(body: { texto: string; tipo: string; motor: string; lingua: string; falha?: string; arquivo?: true }): Promise<{ sent: boolean; limit?: boolean; code?: string }> {
  try {
    const r = await fetch(`${CONVERTER_ADDRESS}/feedback`, {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!r.ok) return { sent: false, limit: r.status === 429 };
    const code = body.arquivo && r.status === 200 ? ((await r.json().catch(() => null)) as { envio?: unknown } | null)?.envio : undefined;
    return { sent: true, code: typeof code === 'string' && /^[A-Z0-9-]+$/.test(code) ? code : undefined };
  } catch {
    return { sent: false };
  }
}
