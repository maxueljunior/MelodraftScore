import type { Art, Kind, Reason, Sleeve } from '../env';
import de from './de';
import en from './en';
import es from './es';
import fr from './fr';
import ja from './ja';
import ptBr from './pt-br';
import zhCn from './zh-cn';

// The same seven, with the same addresses, as landing/src/i18n/locales.ts.
export const LOCALES = ['en', 'pt-br', 'es', 'fr', 'de', 'ja', 'zh-cn'] as const;
export type Locale = (typeof LOCALES)[number];
export const TAGS: Record<Locale, string> = { en: 'en', 'pt-br': 'pt-BR', es: 'es', fr: 'fr', de: 'de', ja: 'ja', 'zh-cn': 'zh-CN' };
export const NAMES: Record<Locale, string> = {
  en: 'English',
  'pt-br': 'Português (Brasil)',
  es: 'Español',
  fr: 'Français',
  de: 'Deutsch',
  ja: '日本語',
  'zh-cn': '简体中文',
};

export interface Dict {
  title: string;
  description: string;
  nav: { skip: string; editor: string; signIn: string; mine: string; language: string };
  home: {
    publish: string;
    blank: string;
    wall: string;
    search: string;
    go: string;
    everyone: string;
    anyLanguage: string;
    language: string;
    more: string;
    back: string;
    empty: string;
    emptyLead: string;
    nothing: string;
    clear: string;
  };
  kinds: Record<Kind, [one: string, many: string]>;
  profile: { online: string; star: string; starred: string; stars: string; share: string; copied: string; report: string; edit: string; home: string };
  enter: {
    title: string;
    lead: string;
    create: string;
    /** Above the ways in, for whoever came by an invitation with the whole profile. */
    ready: string;
    have: string;
    note: string;
    with: string;
    or: string;
    email: string;
    send: string;
    code: string;
    go: string;
    checking: string;
    old: string;
    mailSubject: string;
    mailText: string;
  };
  form: {
    first: string;
    again: string;
    photo: string;
    pick: string;
    remove: string;
    photoHint: string;
    frame: {
      label: string;
      hint: string;
      zoom: string;
      few: string;
    };
    name: string;
    kind: string;
    city: string;
    online: string;
    phrase: string;
    phraseHint: string;
    lang: string;
    art: string;
    arts: Record<Art, string>;
    sleeve: string;
    sleeves: Record<Sleeve, string>;
    links: string;
    linksHint: string;
    agree: string;
    publish: string;
    save: string;
    preview: string;
    live: string;
    saved: string;
    see: string;
    story: string;
    storyMake: string;
    storyLinked: string;
    /** What the picture for a story says: of one person, and of a band, a school, a studio or a brand. */
    storyOne: string;
    storyMany: string;
    storySave: string;
    seen: { title: string; views: string; clicks: string; note: string; few: string };
    blocked: string;
    hidden: string;
    account: string;
    hide: string;
    show: string;
    addPasskey: string;
    passkeyAdded: string;
    signOut: string;
    erase: string;
    eraseAsk: string;
    eraseYes: string;
    cancel: string;
  };
  report: { title: string; lead: string; reasons: Record<Reason, string>; detail: string; send: string; thanks: string; close: string };
  errors: Record<string, string>;
  missing: { title: string; lead: string };
  footer: { note: string; rules: string; privacy: string; legal: string };
  rules: Text;
  /** The question about Google Analytics; "settings" opens it again. */
  consent: { settings: string; title: string; text: string; policy: string; accept: string; decline: string };
  privacy: Text;
}

export interface Text {
  title: string;
  lead: string;
  parts: [heading: string, body: string][];
}

const ALL: Record<Locale, Dict> = { en, 'pt-br': ptBr, es, fr, de, ja, 'zh-cn': zhCn };
export const words = (locale: Locale): Dict => ALL[locale];
export const isLocale = (text: string): text is Locale => (LOCALES as readonly string[]).includes(text);
export const path = (locale: Locale, to = ''): string => (locale === 'en' ? `/${to}` : `/${locale}/${to}`);

/** The first of the browser's languages that we have. */
export function preferred(header: string | null): Locale {
  const asked = (header ?? '')
    .split(',')
    .map((part) => {
      const [tag = '', q] = part.trim().toLowerCase().split(/;\s*q=/);
      return { tag, q: q === undefined ? 1 : Number(q) || 0 };
    })
    .sort((a, b) => b.q - a.q);
  for (const { tag } of asked) {
    const base = tag.split('-')[0];
    if (base === 'pt') return 'pt-br';
    if (base === 'zh') return 'zh-cn';
    if (base && isLocale(base)) return base;
  }
  return 'en';
}
