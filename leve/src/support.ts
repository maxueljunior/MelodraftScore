// The support (items L39 and L39b of docs/LEVE.md, mockups approved on 2026-12-24): "Support us" at the end of Home's rail,
// the strip over the recent scores and what the browser keeps of the two asks. In Portuguese (Brazil) it is a Pix, which
// needs a bank account in Brazil; in the other languages, Ko-fi: never the two together. The page itself comes when it is
// opened (supportPage.ts); the ask after "Good" is in supportAsk.ts, with the converter. The words here are i18n.ts's, so
// each language downloads its own; the page's are the site's (landing/src/support.ts).
//
// The privacy and cookie pages (landing/src/i18n/) say what is kept, and it is only this: that the strip was closed, and
// the day of a "Not now". The app does not see a payment, and no text of it may say that it knows of one.
import { t } from './i18n';

/** From where the page was opened, for the event support_open: the rail, the strip, the ask after "Good". */
export type SupportFrom = 'barra' | 'faixa' | 'boa';

/** A text of the support as HTML, its "Ko-fi" and "US-Dollar" never broken at the hyphen, as on the site. */
export const whole = (text: string): string => text.replace(/Ko-fi|US-Dollar/g, '<span class="nw">$&</span>');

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

/** Puts "Support us" in the rail and makes the page's place, which opens empty but for its name. The strip is given back, for
 *  its place over the recent scores; its cross takes the keyboard to `next`. */
export function startSupport(open: (from: SupportFrom) => void, next: HTMLElement): HTMLElement {
  const rail = document.querySelector('nav.rail.home-only')!;
  const link = document.createElement('button');
  link.type = 'button';
  link.className = 'b rb';
  link.dataset.homePage = 'support';
  link.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-heart" /></svg><span>${t('supportLink')}</span>`;
  link.addEventListener('click', () => open('barra'));
  rail.append(link);

  const page = document.createElement('div');
  page.className = 'home-in';
  page.dataset.home = 'support';
  page.hidden = true;
  page.innerHTML = `<div class="hd"><h1 class="disp" tabindex="-1">${t('supportTitle')}</h1></div>`;
  document.getElementById('home')!.append(page);

  const strip = document.createElement('section');
  strip.className = 'g-strip bare';
  strip.id = 'support-strip';
  strip.hidden = true;
  strip.setAttribute('aria-labelledby', 'support-strip-h');
  strip.innerHTML = `<div><h2 id="support-strip-h">${t('supportStrip')}</h2><p>${whole(t('supportStripText'))}</p></div>
    <button class="btn" type="button">${t('supportStripGo')}</button>
    <button class="b ic" type="button" aria-label="${t('supportStripHide')}" title="${t('supportStripHide')}"><svg class="i" aria-hidden="true"><use href="#i-close" /></svg></button>`;
  const [go, hide] = strip.querySelectorAll('button');
  go.addEventListener('click', () => open('faixa'));
  hide.addEventListener('click', () => {
    closeStrip();
    strip.hidden = true;
    next.focus();
  });
  return strip;
}
