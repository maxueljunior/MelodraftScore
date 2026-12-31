// Cookie consent and Google Analytics 4 (tasks L7 and L50). Opt-in everywhere: nothing from Google is requested until
// the visitor presses Accept, and never after Decline. The choice lives in a cookie of our own on the whole domain, so
// the app can read the same answer, and in this address's localStorage (src/cookies.ts). The cookie wins: it may hold a
// newer answer, given in the app. The localStorage copy stands in where there is no cookie.
// Only built when PUBLIC_GA_ID is set; the ID reaches this script through the banner's data-ga-id.
//
// Consent Mode v2: the four consent types start as denied, and Accept grants only analytics_storage (this site has
// no advertising, so ad_storage, ad_user_data and ad_personalization stay denied, and Google signals and ad
// personalization are switched off in the config).

import { CONSENT_COOKIE, CONSENT_SECONDS, CONSENT_STORAGE } from '../cookies';
import { VITRINE_URL } from '../vitrine';

type Choice = 'granted' | 'denied';

const banner = document.querySelector<HTMLElement>('[data-consent]');

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

const asChoice = (value: string | null | undefined): Choice | null =>
  value === 'granted' || value === 'denied' ? value : null;

function readChoice(): Choice | null {
  const cookie = document.cookie.split('; ').find((c) => c.startsWith(`${CONSENT_COOKIE}=`));
  const shared = asChoice(cookie?.slice(CONSENT_COOKIE.length + 1));
  if (shared) return shared;
  try {
    return asChoice(window.localStorage.getItem(CONSENT_STORAGE));
  } catch {
    return null;
  }
}

/** The cookie's domain: the landing's own, which covers the app's address. Empty on any other host (a local preview),
 *  where the cookie stays on that host. */
function cookieDomain(): string {
  const domain = banner?.dataset.cookieDomain ?? '';
  const host = window.location.hostname;
  return domain && (host === domain || host.endsWith(`.${domain}`)) ? `; Domain=.${domain}` : '';
}

/** Writes the choice in both places. Where storage is blocked it holds for this page only, and the banner comes back on
 *  the next one. */
function saveChoice(choice: Choice) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${CONSENT_COOKIE}=${choice}; Max-Age=${CONSENT_SECONDS}; Path=/; SameSite=Lax${cookieDomain()}${secure}`;
  try {
    window.localStorage.setItem(CONSENT_STORAGE, choice);
  } catch {
    // The cookie alone, then.
  }
}

/** Google's own off switch: with it on, gtag.js sends nothing, not even the pings without cookies. */
function switchOff(id: string, off: boolean) {
  (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = off;
}

let loaded = false;

function loadAnalytics(id: string) {
  switchOff(id, false);
  if (loaded) {
    window.gtag?.('consent', 'update', { analytics_storage: 'granted' });
    return;
  }
  loaded = true;
  window.dataLayer = window.dataLayer || [];
  // gtag.js reads the Arguments object itself, not an array: this has to stay a plain function.
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments);
  };
  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'denied',
  });
  window.gtag('consent', 'update', { analytics_storage: 'granted' });
  window.gtag('js', new Date());
  window.gtag('config', id, {
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
  });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.append(script);
}

/** Removes the Analytics cookies (_ga, _ga_<id>) from this host and every parent domain they may sit on. */
function clearAnalyticsCookies() {
  const names = document.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((name) => name === '_ga' || name.startsWith('_ga_'));
  if (!names.length) return;
  const parts = window.location.hostname.split('.');
  const domains = [''];
  for (let i = 0; i < parts.length - 1; i++) domains.push(`; domain=.${parts.slice(i).join('.')}`);
  for (const name of names) {
    for (const domain of domains) {
      document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${domain}`;
    }
  }
}

function stopAnalytics(id: string) {
  switchOff(id, true);
  window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
  clearAnalyticsCookies();
}

function init(banner: HTMLElement, id: string) {
  const statuses = document.querySelectorAll<HTMLElement>('[data-consent-status]');
  /** The choice this page is acting on. */
  let current: Choice | null = null;
  let opener: HTMLElement | null = null;

  const show = (from: HTMLElement | null) => {
    opener = from;
    banner.hidden = false;
    // The entrance plays on the next frame, from a state that is already visible.
    requestAnimationFrame(() => banner.classList.add('is-in'));
    if (from) banner.querySelector<HTMLElement>('[data-consent-choice]')?.focus();
  };

  const hide = () => {
    banner.classList.remove('is-in');
    banner.hidden = true;
    // Back to the control that reopened the banner, so keyboard users do not land at the top of the page.
    opener?.focus();
    opener = null;
  };

  const apply = (choice: Choice | null) => {
    current = choice;
    if (choice === 'granted') loadAnalytics(id);
    else stopAnalytics(id);
    for (const el of statuses) el.textContent = el.dataset[choice ?? 'none'] ?? '';
  };

  for (const button of banner.querySelectorAll<HTMLButtonElement>('[data-consent-choice]')) {
    button.addEventListener('click', () => {
      const choice = button.dataset.consentChoice === 'granted' ? 'granted' : 'denied';
      saveChoice(choice);
      apply(choice);
      hide();
    });
  }

  // The controls that reopen the banner are hidden in the HTML: without this script they would do nothing.
  for (const wrap of document.querySelectorAll<HTMLElement>('[data-consent-wrap]')) wrap.hidden = false;
  for (const button of document.querySelectorAll<HTMLElement>('[data-consent-open]')) {
    button.addEventListener('click', () => show(button));
  }

  banner.addEventListener('keydown', (event) => {
    // Escape only closes a banner the visitor reopened: a first visit still needs an answer.
    if (event.key === 'Escape' && readChoice()) hide();
  });

  // Every visit starts here: the kept answer is written again, so the cookie lasts a year from the last visit and an
  // answer from before the cookie existed gets one.
  const start = () => {
    const choice = readChoice();
    if (choice) saveChoice(choice);
    apply(choice);
    if (choice) hide();
    else show(null);
  };
  start();

  // The answer may have changed while this page was out of sight: in another tab, or before the Back button brought the
  // page out of the browser's memory. Not where nothing can be kept, or every return would ask again.
  const refresh = () => {
    const choice = readChoice();
    if (choice !== current && (choice || navigator.cookieEnabled)) start();
  };
  window.addEventListener('pageshow', (event) => event.persisted && refresh());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());

  // The two clicks that are counted: a link that opens the app or the Vitrine, and only after Accept. No detail goes with
  // them.
  const app = banner.dataset.appUrl;
  const countOpening = (event: MouseEvent) => {
    if (current !== 'granted' || (event.type === 'auxclick' && event.button !== 1)) return;
    const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>('a[href]') : null;
    if (link && link.href.replace(/\/+$/, '') === app) window.gtag?.('event', 'open_app');
    else if (link?.href.startsWith(VITRINE_URL)) window.gtag?.('event', 'vitrine_open');
  };
  document.addEventListener('click', countOpening);
  document.addEventListener('auxclick', countOpening);
}

if (banner?.dataset.gaId) init(banner, banner.dataset.gaId);
