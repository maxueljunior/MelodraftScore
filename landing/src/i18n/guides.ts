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

export interface Guides {
  heading: string;
  intro: string;
  pages: Record<Guide, GuideText>;
}
