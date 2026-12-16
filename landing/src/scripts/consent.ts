// Cookie consent and Google Analytics 4 (task L7). Opt-in everywhere: nothing from Google is requested until the
// visitor presses Accept, and never after Decline. The choice lives in localStorage under STORAGE_KEY.
// Only built when PUBLIC_GA_ID is set; the ID reaches this script through the banner's data-ga-id.
//
// Consent Mode v2: the four consent types start as denied, and Accept grants only analytics_storage (this site has
// no advertising, so ad_storage, ad_user_data and ad_personalization stay denied, and Google signals and ad
// personalization are switched off in the config).

type Choice = 'granted' | 'denied';

// Kept from before the name Melodraft (task L46): the names of stored data do not change.
const STORAGE_KEY = 'notavia-consent';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function readChoice(): Choice | null {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    return value === 'granted' || value === 'denied' ? value : null;
  } catch {
    return null;
  }
}

function saveChoice(choice: Choice) {
  try {
    window.localStorage.setItem(STORAGE_KEY, choice);
  } catch {
    // Storage blocked: the choice holds for this page only, and the banner comes back on the next one.
  }
}

let loaded = false;

function loadAnalytics(id: string) {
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

function init() {
  const banner = document.querySelector<HTMLElement>('[data-consent]');
  if (!banner) return;
  const id = banner.dataset.gaId ?? '';
  if (!id) return;

  const statuses = document.querySelectorAll<HTMLElement>('[data-consent-status]');
  const showStatus = () => {
    const choice = readChoice() ?? 'none';
    for (const el of statuses) el.textContent = el.dataset[choice] ?? '';
  };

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

  for (const button of banner.querySelectorAll<HTMLButtonElement>('[data-consent-choice]')) {
    button.addEventListener('click', () => {
      const choice = button.dataset.consentChoice === 'granted' ? 'granted' : 'denied';
      saveChoice(choice);
      if (choice === 'granted') {
        loadAnalytics(id);
      } else {
        window.gtag?.('consent', 'update', { analytics_storage: 'denied' });
        clearAnalyticsCookies();
      }
      showStatus();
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

  const choice = readChoice();
  showStatus();
  if (choice === 'granted') loadAnalytics(id);
  else if (choice === null) show(null);
}

init();

// A module, so that the Window augmentation above applies.
export {};
