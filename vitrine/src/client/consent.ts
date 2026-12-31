// The question about Google Analytics. One answer serves melodraft.com, the app and here: the cookie the site writes
// (landing/src/cookies.ts), with the same name, values and duration. Nothing of Google is asked for before Accept, nor after
// Decline. Google never gets who was looked at, what was searched for, or anything written: the title, the address and the
// place one came from are set here, without them.

const COOKIE = 'melodraft-consent';
const YEAR = 365 * 24 * 60 * 60;
const DOMAIN = '.melodraft.com';

type Choice = 'granted' | 'denied';
type Global = Window & { dataLayer?: unknown[]; gtag?: (...args: unknown[]) => void } & Record<string, unknown>;
const global = window as unknown as Global;

const box = document.querySelector<HTMLElement>('[data-consent]');
const id = box?.dataset.consent ?? '';
let current: Choice | null = null;
let loaded = false;

const read = (): Choice | null => {
  const value = document.cookie.split('; ').find((x) => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  return value === 'granted' || value === 'denied' ? value : null;
};
function keep(choice: Choice): void {
  const wide = `.${location.hostname}`.endsWith(DOMAIN) ? `; Domain=${DOMAIN}` : '';
  document.cookie = `${COOKIE}=${choice}; Max-Age=${YEAR}; Path=/; SameSite=Lax${wide}${location.protocol === 'https:' ? '; Secure' : ''}`;
}

/** What Google is told of the page: its kind, and never whose profile it is. */
function where(): { page_title: string; page_location: string; page_referrer: string } {
  const person = document.body.classList.contains('on-person');
  let from = '';
  try {
    from = document.referrer ? `${new URL(document.referrer).origin}/` : '';
  } catch {
    // (no address)
  }
  return {
    page_title: person ? 'Vitrine: perfil' : document.body.classList.contains('on-home') ? 'Vitrine' : 'Vitrine: outra página',
    page_location: location.origin + (person ? location.pathname.replace(/\/p\/.*$/, '/p/') : location.pathname),
    page_referrer: from,
  };
}

function start(): void {
  global[`ga-disable-${id}`] = false;
  if (loaded) return void global.gtag!('consent', 'update', { analytics_storage: 'granted' });
  loaded = true;
  global.dataLayer = [];
  // (Google's script reads the Arguments object itself, not an array: a plain function)
  global.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    global.dataLayer!.push(arguments);
  };
  global.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
  global.gtag('consent', 'update', { analytics_storage: 'granted' });
  global.gtag('js', new Date());
  global.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false, ...where() });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.append(script);
}

function stop(): void {
  global[`ga-disable-${id}`] = true;
  global.gtag?.('consent', 'update', { analytics_storage: 'denied' });
  for (const pair of document.cookie.split('; ')) {
    const name = pair.split('=')[0]!;
    if (name !== '_ga' && !name.startsWith('_ga_')) continue;
    for (const domain of ['', `; Domain=${DOMAIN}`, `; Domain=.${location.hostname}`]) document.cookie = `${name}=; Max-Age=0; Path=/${domain}`;
  }
}

/** Something that was done, by its name and at most a kind from a fixed list. Only after the yes. */
export function tally(name: 'vitrine_publish' | 'vitrine_star' | 'vitrine_share' | 'vitrine_contact', detail: { tipo?: string } = {}): void {
  if (current === 'granted') global.gtag?.('event', name, detail);
}

// (a browser that keeps no cookies could not keep the answer, and would be asked on every page: nothing is loaded)
if (box && id && navigator.cookieEnabled) {
  const again = document.querySelector<HTMLButtonElement>('[data-consent-open]')!;
  let reopened = false;
  const show = (on: boolean) => {
    box.hidden = !on;
    again.setAttribute('aria-expanded', String(on));
  };
  const apply = (choice: Choice | null) => {
    current = choice;
    // Written again, so that it lasts a year from the last visit.
    if (choice) keep(choice);
    if (choice === 'granted') start();
    else stop();
  };
  const begin = () => {
    apply(read());
    reopened = false;
    show(!current);
  };
  const close = () => {
    show(false);
    if (reopened) again.focus();
    reopened = false;
  };
  for (const button of box.querySelectorAll<HTMLButtonElement>('[data-consent-choice]'))
    button.addEventListener('click', () => {
      apply(button.dataset.consentChoice as Choice);
      close();
    });
  again.hidden = false;
  again.addEventListener('click', () => {
    reopened = true;
    show(true);
    box.querySelector<HTMLElement>('h2')!.focus();
  });
  box.addEventListener('keydown', (event) => {
    // (a first question stays until it is answered)
    if (event.key === 'Escape' && reopened && current) close();
  });
  begin();
  // The answer may have changed on the site or in another tab while this page was out of sight.
  const refresh = () => read() !== current && begin();
  addEventListener('pageshow', (event) => event.persisted && refresh());
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && refresh());
}
