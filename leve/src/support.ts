// The support by Pix (item L39 of docs/LEVE.md, mockups approved on 2026-12-24): "Apoiar" at the end of Home's rail, the
// strip over the recent scores and what the browser keeps of the two asks. Only with the app in Portuguese (Brazil), as a Pix
// needs a bank account in Brazil: in the other languages nothing here puts anything in the page. The page itself, with the
// code and the QR, comes when it is opened (supportPage.ts); the ask after "Good" is in supportAsk.ts, with the converter.
//
// The privacy and cookie pages (landing/src/i18n/pt-br.ts) say what is kept, and it is only this: that the strip was
// closed, and the day of a "Not now". The app does not see a payment, and no text of it may say that it knows of one.
import { lang } from './i18n';

export const supportHere = lang === 'pt';
/** From where the page was opened, for the event support_open: the rail, the strip, the ask after "Good". */
export type SupportFrom = 'barra' | 'faixa' | 'boa';

/** The texts there before the page comes. Its own are the site's (landing/src/support.ts). */
export const SUPPORT_HOME = {
  link: 'Apoiar',
  title: 'Apoie o Melodraft',
  strip: 'Ajude a manter o Melodraft grátis',
  stripText: 'Uma pessoa só faz o app e paga o servidor do conversor. Um Pix de qualquer valor ajuda.',
  stripGo: 'Como apoiar',
  stripHide: 'Fechar este aviso',
};

const STORE = 'leve.support';
interface Kept {
  /** the strip was closed: it does not come back */
  strip?: 1;
  /** the day of the last "Not now", "2026-12-24" */
  notNow?: string;
}
/** What was answered in this visit, for a browser that keeps nothing. */
let answered: Kept = {};
function kept(): Kept {
  try {
    return { ...(JSON.parse(localStorage.getItem(STORE) ?? '{}') as Kept), ...answered };
  } catch {
    return answered;
  }
}
function keep(change: Kept): void {
  const all = { ...kept(), ...change };
  answered = { ...answered, ...change };
  try {
    localStorage.setItem(STORE, JSON.stringify(all));
  } catch {
    // (nothing is kept here: for this visit)
  }
}

export const stripClosed = (): boolean => !!kept().strip;
export const closeStrip = (): void => keep({ strip: 1 });

/** For how many days a "Not now" holds. */
export const QUIET_DAYS = 90;
const dayOf = (date: Date): string => [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
/** Whether the ask after "Good" was put off 90 days ago or less (whole days, as only the day is kept). */
export function putOff(now = new Date()): boolean {
  const { notNow } = kept();
  return !!notNow && (Date.parse(dayOf(now)) - Date.parse(notNow)) / 86_400_000 <= QUIET_DAYS;
}
export const notNow = (now = new Date()): void => keep({ notNow: dayOf(now) });

/** Puts "Apoiar" in the rail and makes the page's place, which opens empty but for its name. The strip is given back, for
 *  its place over the recent scores; its cross takes the keyboard to `next`. */
export function startSupport(open: (from: SupportFrom) => void, next: HTMLElement): HTMLElement {
  const rail = document.querySelector('nav.rail.home-only')!;
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'b rb';
  link.dataset.homePage = 'support';
  link.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-heart" /></svg><span>${SUPPORT_HOME.link}</span>`;
  link.addEventListener('click', () => open('barra'));
  rail.append(link);

  const page = document.createElement('div');
  page.className = 'home-in';
  page.dataset.home = 'support';
  page.hidden = true;
  page.innerHTML = `<div class="hd"><h1 class="disp" tabindex="-1">${SUPPORT_HOME.title}</h1></div>`;
  document.getElementById('home')!.append(page);

  const strip = document.createElement('section');
  strip.className = 'g-strip bare';
  strip.id = 'support-strip';
  strip.hidden = true;
  strip.setAttribute('aria-labelledby', 'support-strip-h');
  strip.innerHTML = `<div><h2 id="support-strip-h">${SUPPORT_HOME.strip}</h2><p>${SUPPORT_HOME.stripText}</p></div>
    <button class="btn" type="button">${SUPPORT_HOME.stripGo}</button>
    <button class="b ic" type="button" aria-label="${SUPPORT_HOME.stripHide}" title="${SUPPORT_HOME.stripHide}"><svg class="i" aria-hidden="true"><use href="#i-close" /></svg></button>`;
  const [go, hide] = strip.querySelectorAll('button');
  go.addEventListener('click', () => open('faixa'));
  hide.addEventListener('click', () => {
    closeStrip();
    strip.hidden = true;
    next.focus();
  });
  return strip;
}
