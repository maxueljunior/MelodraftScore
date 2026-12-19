// Google Analytics in the app (item L17 of docs/LEVE.md), only at app.melodraft.com and only after Accept. One answer
// serves the site and the app: the cookie the site writes (landing/src/scripts/consent.ts), on the whole domain, with
// the same names, values and duration. Anywhere else (notavia.pages.dev, where that cookie does not reach, a test or a
// computer's own server) there is no question and nothing of Google.
//
// The question is a strip of Home, never over anything, and a link at the foot of Home opens it again. Nothing about a
// score goes to Google: gtag.js would read the window's title, which has the score's name, so the title, the address and
// the referrer it sends are set here. The app's own events (item L22: a score made, opened, exported, played, a plugin
// run, the guide) go through appEvents.ts, only while the answer is yes, with a format or a built-in plugin's name and
// nothing of the score.
import { allowEvents, sendEventsTo } from './appEvents';
import { CONSENT_COOKIE, CONSENT_SECONDS } from './consentCookie';
import { NEW_ADDRESS } from './addresses';
import { button } from './dialog';
import { languageCode, t } from './i18n';

/** The site's own property, public in its pages. */
const GA_ID = 'G-M07SJB12B6';
const DOMAIN = '.melodraft.com';

type Choice = 'granted' | 'denied';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readChoice(): Choice | null {
  const value = document.cookie
    .split('; ')
    .find((cookie) => cookie.startsWith(`${CONSENT_COOKIE}=`))
    ?.slice(CONSENT_COOKIE.length + 1);
  return value === 'granted' || value === 'denied' ? value : null;
}
function saveChoice(choice: Choice): void {
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${CONSENT_SECONDS}; Path=/; SameSite=Lax; Domain=${DOMAIN}; Secure`;
}

/** Google's own off switch: with it on, gtag.js sends nothing, not even the pings without cookies. */
function switchOff(off: boolean): void {
  (window as unknown as Record<string, unknown>)[`ga-disable-${GA_ID}`] = off;
}

let loaded = false;
/** The app's events to gtag, from now on (and those that waited for it). */
function sendEvents(): void {
  allowEvents(true);
  sendEventsTo((name, params) => window.gtag?.('event', name, params));
}

function startAnalytics(): void {
  switchOff(false);
  if (loaded) {
    window.gtag?.('consent', 'update', { analytics_storage: 'granted' });
    sendEvents();
    return;
  }
  loaded = true;
  window.dataLayer = [];
  // (gtag.js reads the Arguments object itself, not an array: a plain function)
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
  window.gtag('consent', 'update', { analytics_storage: 'granted' });
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    page_title: 'Melodraft',
    page_location: `${NEW_ADDRESS}/`,
    // (the site the visitor came from, without the page)
    page_referrer: document.referrer ? `${new URL(document.referrer).origin}/` : '',
  });
  sendEvents();
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  // (no network, or a blocker: the app goes on without it)
  document.head.append(script);
}

function stopAnalytics(): void {
  allowEvents(false);
  switchOff(true);
  window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
  for (const cookie of document.cookie.split('; ')) {
    const name = cookie.split('=')[0];
    if (name !== '_ga' && !name.startsWith('_ga_')) continue;
    for (const domain of ['', `; Domain=${DOMAIN}`, '; Domain=.app.melodraft.com']) document.cookie = `${name}=; Max-Age=0; Path=/${domain}`;
  }
}

/** Once the app's first screen is there, and only if the answer is still yes. */
function whenIdle(run: () => void): void {
  const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(run, { timeout: 5000 }) : setTimeout(run, 1000));
  if (document.readyState === 'complete') idle();
  else addEventListener('load', idle, { once: true });
}

/** `heading`: what the question goes under on a first visit; `links`: Home's line of links, which gets the one that asks
 *  again; `next`: where the keyboard goes once the first question is answered. */
export function startConsent({ heading, links, next }: { heading: HTMLElement; links: HTMLElement; next: HTMLElement }): void {
  // (a browser that keeps no cookies could not keep the answer, and would be asked at every visit: nothing is loaded)
  if (location.origin !== NEW_ADDRESS || !navigator.cookieEnabled) return;

  const strip = document.createElement('section');
  strip.className = 'ck';
  strip.id = 'consent';
  strip.setAttribute('aria-labelledby', 'consent-title');
  const title = document.createElement('h2');
  title.id = 'consent-title';
  title.tabIndex = -1;
  title.textContent = t('consentTitle');
  const text = document.createElement('p');
  const locale = { en: '', pt: 'pt-br/', zh: 'zh-cn/' }[languageCode().split(/[-_]/)[0]] ?? `${languageCode()}/`;
  const policy = document.createElement('a');
  policy.href = `https://melodraft.com/${locale}cookie-policy/`;
  policy.target = '_blank';
  policy.rel = 'noopener';
  policy.textContent = t('consentPolicy');
  text.append(t('consentText'), ' ', policy);
  const status = document.createElement('p');
  status.className = 'ck-now';
  const answers = document.createElement('div');
  answers.className = 'ck-do';
  const accept = button(t('consentAccept'), 'btn');
  const decline = button(t('consentDecline'), 'btn');
  answers.append(accept, decline);
  strip.append(title, text, status, answers);

  const again = button(t('consentSettings'), 'ck-again');
  again.setAttribute('aria-controls', strip.id);
  links.append(again);

  let current: Choice | null = null;
  let reopened = false;
  const show = (open: boolean) => {
    strip.hidden = !open;
    again.setAttribute('aria-expanded', String(open));
  };
  const apply = (choice: Choice | null) => {
    current = choice;
    if (choice === 'granted') startAnalytics();
    else stopAnalytics();
  };
  /** As the kept answer says; written again, so it lasts a year from the last visit. */
  const start = (choice: Choice | null) => {
    if (choice) saveChoice(choice);
    reopened = false;
    status.hidden = true;
    if (!choice) heading.after(strip);
    show(!choice);
    // (a yes given before: not before the app's own first screen)
    if (choice === 'granted' && !loaded) {
      current = choice;
      // (what is done meanwhile waits for gtag, and goes with it)
      allowEvents(true);
      whenIdle(() => current === 'granted' && startAnalytics());
    } else apply(choice);
  };
  start(readChoice());

  const close = () => {
    show(false);
    (reopened ? again : next).focus();
    reopened = false;
  };
  for (const [answer, choice] of [[accept, 'granted'], [decline, 'denied']] as const) {
    answer.addEventListener('click', (event) => {
      // (the second click of a double one on the link: the strip may have come under the pointer)
      if (event.detail > 1) return;
      saveChoice(choice);
      apply(choice);
      close();
    });
  }
  again.addEventListener('click', () => {
    if (reopened) {
      close();
      return;
    }
    if (current) {
      reopened = true;
      status.textContent = t(current === 'granted' ? 'consentIsYes' : 'consentIsNo');
      status.hidden = false;
      links.after(strip);
      show(true);
    }
    strip.scrollIntoView({ block: 'nearest' });
    // (its title: neither answer is put forward)
    title.focus({ preventScroll: true });
  });
  strip.addEventListener('keydown', (event) => {
    // (a first question stays until it is answered)
    if (event.key !== 'Escape' || !reopened) return;
    event.stopPropagation();
    close();
  });

  // The answer may have changed on the site, or in another tab, while this page was out of sight
  const refresh = () => {
    const choice = readChoice();
    if (choice !== current) start(choice);
  };
  window.addEventListener('pageshow', (event) => event.persisted && refresh());
  addEventListener('focus', refresh);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
}
