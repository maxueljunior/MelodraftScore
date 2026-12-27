import type { Guide } from './locales';

/** A guide page: a header with its facts, a picture of the app, ruled entries, and one question with its answer. */
export interface GuideText {
  title: string;
  description: string;
  heading: string;
  lead: string;
  /** Its name in the lists of guides (the home page, the footer, llms.txt). */
  link: string;
  facts: { term: string; value: string }[];
  figure: { alt: string; caption: string };
  entries: { heading: string; steps?: string[]; body?: string[] }[];
  /** The question is a heading on the page, and the pair is the page's FAQPage data. */
  question: { q: string; a: string };
}

/** The live plate of the photo and PDF guide (task L69): the photo and the score, bar by bar. */
export interface ScanPlateText {
  label: string;
  photo: string;
  score: string;
  again: string;
  previous: string;
  next: string;
  /** "Bar {n} of {total}" */
  bar: string;
  captionLead: string;
  caption: string;
}

/** The live plate of the audio guide: the recording and the score that is written as it plays. */
export interface AudioPlateText {
  label: string;
  play: string;
  pause: string;
  position: string;
  /** "{now} of {total}", both as 0:06, for a screen reader. */
  clock: string;
  captionLead: string;
  caption: string;
}

/** The live plate of the "write online" guide: a staff and a piano to write the first notes. */
export interface PenPlateText {
  label: string;
  hear: string;
  stop: string;
  again: string;
  keys: string;
  /** "{note}: note {n} of {total}" */
  written: string;
  /** What each white key is called, C to B, where that is not its letter on the computer's keyboard. */
  names?: readonly string[];
  captionLead: string;
  caption: string;
}

export interface Guides {
  heading: string;
  intro: string;
  plates: { scan: ScanPlateText; audio: AudioPlateText; online: PenPlateText };
  pages: Record<Guide, GuideText>;
}
