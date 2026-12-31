// What the page does by itself: the search while one types, the star without reloading, the profile's form, the passkey.
// Without it the wall, the search, the profiles, the star and the report still work, as plain links and forms.
import { tally } from './consent';
import { framer } from './frame';
import { drawStory } from './story';

interface Words {
  story: { one: string; many: string };
  ready: string;
  errors: Record<string, string>;
  copied: string;
  star: string;
  starred: string;
  thanks: string;
  live: string;
  saved: string;
  passkeyAdded: string;
  turnstile: string;
  checking: string;
  base: string;
}
const words = JSON.parse(document.getElementById('words')!.textContent!) as Words;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const one = <T extends HTMLElement>(selector: string, root: ParentNode = document): T | null => root.querySelector<T>(selector);
const every = <T extends HTMLElement>(selector: string, root: ParentNode = document): T[] => [...root.querySelectorAll<T>(selector)];

class Problem extends Error {
  constructor(
    readonly code: string,
    readonly fields: Record<string, string> = {},
  ) {
    super(code);
  }
}
const say = (error: unknown): string => words.errors[error instanceof Problem ? error.code : 'general'] ?? words.errors.general!;

async function send<T>(name: string, body: FormData | Record<string, unknown>): Promise<T> {
  const form = body instanceof FormData;
  let answer: Response;
  try {
    answer = await fetch(`/api/${name}`, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(form ? {} : { 'Content-Type': 'application/json' }) },
      body: form ? body : JSON.stringify(body),
    });
  } catch {
    throw new Problem('offline');
  }
  const result = (await answer.json().catch(() => ({}))) as { error?: string; fields?: Record<string, string> };
  if (!answer.ok) throw new Problem(result.error ?? 'general', result.fields);
  return result as T;
}

function tell(place: HTMLElement | null, text: string): void {
  if (!place) return;
  place.textContent = text;
  place.hidden = !text;
}

// Cloudflare's check that there is a person: loaded only at the moment it is needed.

interface Turnstile {
  render(place: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
let loading: Promise<Turnstile> | null = null;
function turnstile(): Promise<Turnstile> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.onload = () => resolve((window as unknown as { turnstile: Turnstile }).turnstile);
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Problem('human'));
    };
    document.head.append(script);
  });
  return loading;
}
let leave = (): void => {};
/** Usually it answers by itself, unseen: the line says what is happening meanwhile. */
async function person(place: HTMLElement): Promise<string> {
  if (!words.turnstile) return '';
  leave();
  const box = Object.assign(document.createElement('div'), { className: 'person-check' });
  const note = Object.assign(document.createElement('p'), { className: 'hint', textContent: words.checking });
  note.setAttribute('role', 'status');
  const frame = document.createElement('div');
  box.append(note, frame);
  place.append(box);
  let id = '';
  let check: Turnstile | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  leave = () => {
    clearTimeout(timer);
    if (id) check?.remove(id);
    id = '';
    box.remove();
  };
  const close = leave;
  try {
    check = await turnstile();
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Problem('human'));
      timer = setTimeout(fail, 45_000);
      id = check!.render(frame, {
        sitekey: words.turnstile,
        language: document.documentElement.lang.toLowerCase(),
        theme: 'light',
        // (the wide one needs 300 pixels)
        size: box.clientWidth < 300 ? 'compact' : 'flexible',
        appearance: 'interaction-only',
        // It asks for a tap: from here on the person sets the pace.
        'before-interactive-callback': () => clearTimeout(timer),
        'unsupported-callback': fail,
        'error-callback': () => {
          fail();
          return true;
        },
        callback: resolve,
      });
    });
  } finally {
    // (after the widget's own turn, which is still speaking to us)
    setTimeout(close);
  }
}

// The language menu closes as a menu does.

const menu = one<HTMLDetailsElement>('.menu');
addEventListener('click', (event) => {
  if (menu?.open && !menu.contains(event.target as Node)) menu.open = false;
});
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && menu?.open) {
    menu.open = false;
    one('summary', menu)?.focus();
  }
});

// The wall. It answers while the person types, and when a kind or a language is chosen: the server draws the
// same page as ever, and only the wall and the filters are taken from it.

const find = one<HTMLFormElement>('#find');
const inSight = () => {
  // On a phone the kinds scroll sideways: the chosen one is brought into sight.
  const row = one('.filters');
  const chosen = row && one('[aria-current]', row);
  if (row && chosen) row.scrollLeft = chosen.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
};
inSight();
if (find && one('#found')) {
  const box = one<HTMLInputElement>('[name=q]', find)!;
  let asked: AbortController | null = null;
  let typing: ReturnType<typeof setTimeout> | undefined;

  /** Each tile goes from its old place to its new one. The names are only there meanwhile. */
  const named = (on: boolean) => every('.tile[data-id]').forEach((tile, i) => tile.style.setProperty('view-transition-name', on && i < 30 ? `tile-${tile.dataset.id}` : 'none'));
  const load = async (url: string, how: 'push' | 'replace' | 'none') => {
    asked?.abort();
    const own = (asked = new AbortController());
    clearTimeout(typing);
    try {
      const answer = await fetch(url, { signal: own.signal, headers: { Accept: 'text/html' } });
      const page = new DOMParser().parseFromString(await answer.text(), 'text/html');
      const [found, filters, kind] = [one('#found', page), one('.filters', page), one('#find [name=kind]', page)];
      if (!answer.ok || !found || !filters) throw new Error();
      if (own.signal.aborted) return;
      const swap = () => {
        one('#found')!.replaceChildren(...found.childNodes);
        const row = one('.filters')!;
        const [scroll, inside] = [row.scrollLeft, row.contains(document.activeElement) ? document.activeElement!.getAttribute('data-key') : null];
        row.replaceChildren(...filters.childNodes);
        row.scrollLeft = scroll;
        if (inside) one(`[data-key="${inside}"]`, row)?.focus({ preventScroll: true });
        one('[name=kind]', find)?.remove();
        if (kind) find.prepend(kind);
      };
      if (how !== 'none') history[how === 'push' ? 'pushState' : 'replaceState'](null, '', url);
      if (!document.startViewTransition || calm.matches) return swap();
      named(true);
      const move = document.startViewTransition(() => {
        swap();
        named(true);
      });
      // (one that is overtaken by the next is no fault)
      move.ready.catch(() => {});
      await move.finished.catch(() => {});
      if (asked === own) named(false);
    } catch {
      // The network failed: the browser goes there by itself, and says so.
      if (!own.signal.aborted) location.assign(url);
    }
  };
  const address = () => {
    const query = new URLSearchParams();
    for (const [key, value] of new FormData(find)) if (value && value !== 'featured') query.set(key, String(value).trim());
    return `${find.getAttribute('action')}${query.size ? `?${query}` : ''}`;
  };
  box.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(() => void load(address(), 'replace'), 220);
  });
  find.addEventListener('submit', (event) => {
    event.preventDefault();
    void load(address(), 'replace');
  });
  document.addEventListener('change', (event) => {
    if ((event.target as HTMLElement).matches('.filters select')) void load(address(), 'push');
  });
  document.addEventListener('click', (event) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('.kinds a');
    if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void load(link.href, 'push');
  });
  addEventListener('popstate', () => {
    box.value = new URLSearchParams(location.search).get('q') ?? '';
    void load(location.href, 'none');
  });
}

// The picture that was touched is the one that opens.

document.addEventListener('click', (event) => {
  const link = (event.target as HTMLElement).closest('.tag h2 a');
  if (link && !event.defaultPrevented) one('.tile__picture', link.closest('.tile')!)?.style.setProperty('view-transition-name', 'person');
});

// The visit to a profile and the opening of a contact, for the totals its owner sees. It waits until somebody can see it, and
// nothing here ever gets in the way of the page.

const shown = one('.person[data-person]');
if (shown) {
  const id = shown.dataset.person!;
  const note = (click: boolean) =>
    void fetch('/api/visit', { method: 'POST', keepalive: true, headers: { Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify({ id, click }) }).catch(() => {});
  const seen = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', seen);
    note(false);
  };
  document.addEventListener('visibilitychange', seen);
  seen();
  const KNOWN: Record<string, string> = { 'instagram.com': 'instagram', 'youtube.com': 'youtube', 'youtu.be': 'youtube', 'wa.me': 'whatsapp', 'api.whatsapp.com': 'whatsapp', 'facebook.com': 'facebook', 'tiktok.com': 'tiktok', 'open.spotify.com': 'spotify', 'soundcloud.com': 'soundcloud' };
  const opened = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest<HTMLAnchorElement>('.links a');
    if (!link || (event.type === 'auxclick' && event.button !== 1)) return;
    note(true);
    tally('vitrine_contact', { tipo: KNOWN[link.hostname.replace(/^(www|m)\./, '')] ?? 'outro' });
  };
  shown.addEventListener('click', opened);
  shown.addEventListener('auxclick', opened);
}

// Stars.

document.addEventListener('submit', async (event) => {
  const form = event.target as HTMLFormElement;
  if (!form.matches('.star-form')) return;
  event.preventDefault();
  const button = one<HTMLButtonElement>('.star', form)!;
  if (button.getAttribute('aria-busy') === 'true') return;
  const field = form.elements.namedItem('on') as HTMLInputElement;
  const on = field.value === '1';
  const count = one('[data-count]', form)!;
  const text = one('.star__label', form);
  const old = count.textContent!;
  const show = (given: boolean, stars: string) => {
    button.setAttribute('aria-pressed', String(given));
    field.value = given ? '0' : '1';
    count.textContent = stars;
    const label = given ? words.starred : words.star;
    if (text) text.textContent = label;
    else button.setAttribute('aria-label', `${label}: ${button.dataset.name}`);
  };
  form.nextElementSibling?.matches('.problem') && form.nextElementSibling.remove();
  show(on, String(Math.max(0, Number(old) + (on ? 1 : -1))));
  button.setAttribute('aria-busy', 'true');
  if (on) {
    button.classList.remove('just');
    void button.offsetWidth;
    button.classList.add('just');
  }
  const id = (form.elements.namedItem('id') as HTMLInputElement).value;
  try {
    let result: { stars: number; on: boolean };
    try {
      result = await send('star', { id, on });
    } catch (error) {
      if (!(error instanceof Problem && error.code === 'human')) throw error;
      result = await send('star', { id, on, turnstile: await person(form) });
    }
    show(result.on, String(result.stars));
    if (result.on) tally('vitrine_star');
  } catch (error) {
    show(!on, old);
    const problem = Object.assign(document.createElement('p'), { className: 'problem', textContent: say(error) });
    problem.setAttribute('role', 'alert');
    form.after(problem);
  } finally {
    button.removeAttribute('aria-busy');
  }
});

// Sharing.

every<HTMLButtonElement>('[data-share]').forEach((button) => {
  button.hidden = !(navigator.share || navigator.clipboard);
  const label = one('span', button) ?? button;
  const text = label.textContent;
  button.addEventListener('click', async () => {
    tally('vitrine_share');
    const url = one<HTMLAnchorElement>('[data-done-link]')?.href ?? location.origin + location.pathname;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share({ title: document.title, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      label.textContent = words.copied;
      setTimeout(() => (label.textContent = text), 2500);
    } catch {
      prompt('', url);
    }
  });
});

// The picture for a story: shown first, so what one shares is what one saw.

const story = one('[data-story]');
if (story) {
  const make = one<HTMLButtonElement>('[data-story-make]', story)!;
  const [picture, pass, save] = [one<HTMLImageElement>('img', story)!, one<HTMLButtonElement>('[data-story-share]', story)!, one<HTMLAnchorElement>('[data-story-save]', story)!];
  const problem = one('.problem', story);
  const linked = one('[data-story-linked]', story)!;
  const address = () => one<HTMLAnchorElement>('[data-done-link]')?.href ?? location.origin + location.pathname;
  let file: File | null = null;
  make.addEventListener('click', async () => {
    make.disabled = true;
    tell(problem, '');
    try {
      const form = one<HTMLFormElement>('[data-profile]');
      const text = (selector: string) => one(selector)?.textContent!.trim() ?? '';
      const kind = form ? one<HTMLSelectElement>('#f-kind', form)!.value : story.dataset.kind!;
      const blob = await drawStory({
        title: ['band', 'school', 'studio', 'shop'].includes(kind) ? words.story.many : words.story.one,
        name: text(form ? '[data-preview] h2' : 'h1'),
        line: form ? text('[data-preview] .tag p') : [text('.person__kind'), text('.person__place')].filter(Boolean).join(', '),
        site: location.host,
        picture: one<HTMLImageElement>(form ? '[data-preview] img' : '.person__picture img')!.src,
      });
      file = new File([blob], 'melodraft-vitrine.png', { type: 'image/png' });
      URL.revokeObjectURL(picture.src);
      picture.src = save.href = URL.createObjectURL(blob);
      await picture.decode();
      pass.hidden = !navigator.canShare?.({ files: [file] });
      save.classList.toggle('button--main', pass.hidden);
      linked.hidden = true;
      one('[data-story-ready]', story)!.hidden = false;
      make.hidden = true;
      (pass.hidden ? save : pass).focus();
    } catch (error) {
      tell(problem, say(error));
    } finally {
      make.disabled = false;
    }
  });
  // A picture has no link in it: the person pastes this one in the link sticker.
  const copy = () => {
    tally('vitrine_share');
    navigator.clipboard?.writeText(address()).then(
      () => (linked.hidden = false),
      () => {},
    );
  };
  pass.addEventListener('click', () => {
    copy();
    void navigator.share({ files: [file!] }).catch(() => {});
  });
  save.addEventListener('click', copy);
}

// Reporting.

const report = one<HTMLFormElement>('[data-report]');
report?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = one<HTMLButtonElement>('button', report)!;
  button.disabled = true;
  try {
    await send('report', new FormData(report));
    const thanks = Object.assign(document.createElement('p'), { className: 'notice', textContent: words.thanks, tabIndex: -1 });
    report.replaceWith(thanks);
    thanks.focus();
  } catch (error) {
    tell(one('.problem', report), say(error));
    button.disabled = false;
  }
});

// Coming in: passkeys, and the code by e-mail.

const encode = (bytes: ArrayBuffer): string =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
const decode = (text: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));

interface Options extends Omit<PublicKeyCredentialCreationOptions, 'challenge' | 'user' | 'excludeCredentials'> {
  challenge: string;
  user: { id: string; name: string; displayName: string };
  excludeCredentials: { type: 'public-key'; id: string }[];
}

async function createPasskey(place: HTMLElement | null): Promise<void> {
  // Both at once: the device asks for the finger while the check runs.
  const checked = place ? person(place) : Promise.resolve('');
  checked.catch(() => {});
  const options = await send<Options>('passkey-start', { create: true });
  const made = (await navigator.credentials.create({
    publicKey: {
      ...options,
      challenge: decode(options.challenge),
      user: { ...options.user, id: decode(options.user.id) },
      excludeCredentials: options.excludeCredentials.map((key) => ({ ...key, id: decode(key.id) })),
    },
  })) as PublicKeyCredential;
  const answer = made.response as AuthenticatorAttestationResponse;
  const key = answer.getPublicKey?.();
  if (!key) throw new Problem('passkey');
  await send('passkey-create', {
    id: made.id,
    clientDataJSON: encode(answer.clientDataJSON),
    authenticatorData: encode(answer.getAuthenticatorData()),
    publicKey: encode(key),
    alg: answer.getPublicKeyAlgorithm(),
    turnstile: await checked,
  });
}

async function usePasskey(): Promise<void> {
  const options = await send<{ challenge: string; rpId: string; timeout: number }>('passkey-start', { create: false });
  const used = (await navigator.credentials.get({
    publicKey: { ...options, challenge: decode(options.challenge), userVerification: 'preferred' },
  })) as PublicKeyCredential;
  const answer = used.response as AuthenticatorAssertionResponse;
  await send('passkey-enter', {
    id: used.id,
    clientDataJSON: encode(answer.clientDataJSON),
    authenticatorData: encode(answer.authenticatorData),
    signature: encode(answer.signature),
  });
}

const able = 'PublicKeyCredential' in window && 'getPublicKey' in (window.AuthenticatorAttestationResponse?.prototype ?? {});
every<HTMLButtonElement>('[data-passkey]').forEach((button) => {
  const place = one('.problem', button.closest('.enter__ways') ?? document.createElement('i')) ?? one('[data-passkey-note]');
  if (!able) {
    button.hidden = true;
    const old = one('[data-old]');
    if (old) old.hidden = false;
    return;
  }
  button.addEventListener('click', async () => {
    const adding = button.dataset.passkey === 'add';
    button.disabled = true;
    tell(place, '');
    try {
      if (button.dataset.passkey === 'in') await usePasskey();
      else await createPasskey(adding ? null : one('[data-turnstile]'));
      if (adding) tell(place, words.passkeyAdded);
      else location.assign(`${words.base}me`);
    } catch (error) {
      // The window of the device closed by the person is not a fault: only say that it was not confirmed.
      tell(place, error instanceof Problem ? say(error) : words.errors.passkey!);
      leave();
    } finally {
      button.disabled = false;
    }
  });
});

const ask = one<HTMLFormElement>('[data-email]');
const answer = one<HTMLFormElement>('[data-code]');
if (ask && answer) {
  const place = one('.enter__ways > .problem');
  let id = '';
  ask.addEventListener('submit', async (event) => {
    event.preventDefault();
    tell(place, '');
    try {
      const email = new FormData(ask).get('email');
      ({ id } = await send<{ id: string }>('email-start', { email, locale: words.base.replaceAll('/', '') || 'en', turnstile: await person(one('[data-turnstile]')!) }));
      ask.hidden = true;
      answer.hidden = false;
      one('input', answer)!.focus();
    } catch (error) {
      tell(place, say(error));
    }
  });
  answer.addEventListener('submit', async (event) => {
    event.preventDefault();
    tell(place, '');
    try {
      await send('email-enter', { id, code: new FormData(answer).get('code') });
      location.assign(`${words.base}me`);
    } catch (error) {
      tell(place, say(error));
      if (error instanceof Problem && error.code === 'code_old') {
        answer.hidden = true;
        ask.hidden = false;
      }
    }
  });
}

// A profile that comes filled in: from the wall of melodraft.com, or in an invitation. It is after the address's "#", so it
// is never sent: it waits in this tab until there is an account, and only the person publishes it.

const START = 'vitrine.start';
const FIELDS = ['name', 'kind', 'city', 'online', 'phrase', 'art', 'sleeve', 'lang', 'link'];
let start = new URLSearchParams(location.hash.slice(1));
if (one('[data-enter], [data-profile]')) {
  try {
    if (FIELDS.some((field) => start.has(field))) {
      sessionStorage.setItem(START, start.toString());
      history.replaceState(null, '', location.pathname + location.search);
    } else start = new URLSearchParams(sessionStorage.getItem(START) ?? '');
  } catch {
    // (nothing is kept here: the form starts empty)
  }
}
const coming = one('[data-enter]') && one<HTMLImageElement>('.enter__picture img');
if (coming && start.get('name')) {
  if (/^[a-z]+$/.test(start.get('art') ?? '') && /^[a-z]+$/.test(start.get('sleeve') ?? '')) {
    const drawn = coming.src;
    coming.onerror = () => {
      coming.onerror = null;
      coming.src = drawn;
    };
    coming.src = `/art/${start.get('art')}-${start.get('sleeve')}.svg`;
  }
  const tag = Object.assign(document.createElement('div'), { className: 'tag' });
  const inner = document.createElement('div');
  inner.append(Object.assign(document.createElement('p'), { className: 'tag__name', textContent: start.get('name')!.slice(0, 48) }));
  tag.append(inner);
  coming.after(tag);
  // An invitation has the whole profile; from the site it is only the name.
  if (start.get('phrase')) one('.enter__lead')!.textContent = words.ready;
}

// The profile's form, with the sleeve beside it changing as one writes.

const profile = one<HTMLFormElement>('[data-profile]');
if (profile) {
  const card = one('[data-preview]')!;
  const picture = one<HTMLImageElement>('img', card)!;
  const title = one('h2', card)!;
  const line = one('.tag p', card)!;
  const drawing = one('[data-drawing]')!;
  const kind = one<HTMLSelectElement>('#f-kind', profile)!;
  const empty = title.textContent!;
  const drop = one<HTMLButtonElement>('[data-photo-remove]')!;
  const file = one<HTMLInputElement>('[name=picture]', profile)!;
  const problem = one('[data-problem]', profile);
  // The text may be pasted whole and then cut: nothing typed is lost, the count says by how much it is over.
  const about = one<HTMLTextAreaElement>('#f-phrase', profile)!;
  const count = document.getElementById('c-phrase')!;
  const most = Number(count.dataset.most);
  const figure = new Intl.NumberFormat(document.documentElement.lang);
  const tooLong = () => {
    const size = [...about.value.normalize('NFC').trim()].length;
    count.textContent = `${figure.format(size)} / ${figure.format(most)}`;
    count.classList.toggle('count--over', size > most);
    return size > most;
  };
  const mark = (key: string, code: string) => {
    tell(document.getElementById(`e-${key}`), code && (words.errors[code] ?? words.errors.general!));
    const field = document.getElementById(`f-${key}`);
    if (!field) return;
    if (code) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-errormessage', `e-${key}`);
    } else field.removeAttribute('aria-invalid');
  };
  let framed = false;
  let gone = false;
  let shown = '';
  // The drawing goes with the kind of person until they choose one themselves.
  let own = !document.getElementById('f-agree');
  let photographed = picture.src.includes('/photo/') ? picture.src : '';
  const draw = (src: string) => {
    photographed = src;
    picture.parentElement!.classList.toggle('tile__picture--photo', !!src);
    drawing.hidden = !!src;
    drop.hidden = !src;
    preview();
  };
  const preview = () => {
    const form = new FormData(profile);
    title.textContent = String(form.get('name')).trim() || empty;
    line.textContent = [kind.selectedOptions[0]!.textContent, String(form.get('city')).trim() || (form.get('online') ? 'online' : '')].filter(Boolean).join(', ');
    const color = String(form.get('sleeve'));
    const src = photographed || `/art/${String(form.get('art'))}-${color}.svg`;
    if (picture.getAttribute('src') !== src) picture.src = src;
    for (const image of every<HTMLImageElement>('.art img', drawing)) {
      const next = image.getAttribute('src')!.replace(/-\w+\.svg$/, `-${color}.svg`);
      if (image.getAttribute('src') !== next) image.src = next;
    }
  };
  profile.addEventListener('input', (event) => {
    if ((event.target as HTMLInputElement).name === 'art') own = true;
    if (event.target === kind && !own) one<HTMLInputElement>(`[name=art][value=${kind.selectedOptions[0]!.dataset.art}]`, profile)!.checked = true;
    preview();
    const key = (event.target as HTMLElement).id.replace('f-', '');
    if (key) mark(key, event.target === about && tooLong() ? 'long' : '');
  });
  const show = (blob: Blob) => {
    const before = shown;
    draw((shown = URL.createObjectURL(blob)));
    URL.revokeObjectURL(before);
  };
  // The tile beside the form follows the square, a moment behind the finger.
  let soon = 0;
  let turn = 0;
  const frame = framer(one('[data-frame]')!, () => {
    framed = true;
    clearTimeout(soon);
    soon = window.setTimeout(
      async () => {
        const mine = ++turn;
        const blob = await frame.look();
        if (blob && mine === turn) show(blob);
      },
      photographed === shown && shown ? 90 : 0,
    );
  });
  const still = () => {
    clearTimeout(soon);
    turn++;
  };
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    mark('photo', '');
    try {
      await frame.open(chosen);
      gone = false;
    } catch {
      mark('photo', 'photo');
    }
  });
  drop.addEventListener('click', () => {
    still();
    frame.close();
    framed = false;
    gone = true;
    draw('');
    file.focus();
  });
  profile.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = one<HTMLButtonElement>('.button--main', profile)!;
    if (button.disabled) return;
    const form = new FormData(profile);
    form.delete('picture');
    if (gone) form.set('photo_remove', '1');
    tell(problem, '');
    ['photo', 'name', 'kind', 'city', 'phrase', 'link0', 'link1', 'link2', 'link3', 'agree'].forEach((key) => mark(key, ''));
    button.disabled = true;
    try {
      if (tooLong()) throw new Problem('fields', { phrase: 'long' });
      if (framed) {
        const taken = await frame.take().catch(() => {
          throw new Problem('fields', { photo: 'photo' });
        });
        form.set('photo', taken.large, 'photo');
        form.set('photo_small', taken.small, 'photo');
        // (the picture for a story is made from this one)
        still();
        show(taken.large);
      }
      const { slug } = await send<{ slug: string }>('profile', form);
      const first = !!document.getElementById('f-agree');
      if (first) tally('vitrine_publish');
      const done = one('[data-done]')!;
      tell(one('[data-done-text]'), first ? words.live : words.saved);
      one<HTMLAnchorElement>('[data-done-link]')!.href = `${words.base}p/${slug}`;
      one('[data-field=agree]')?.remove();
      try {
        sessionStorage.removeItem(START);
      } catch {
        // (nothing was kept)
      }
      // (the profile may have changed since the picture was made)
      one('[data-story-ready]')!.hidden = true;
      one('[data-story-make]')!.hidden = false;
      button.textContent = button.dataset.save!;
      framed = false;
      gone = false;
      done.hidden = false;
      done.focus({ preventScroll: true });
      done.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    } catch (error) {
      if (error instanceof Problem) for (const [key, code] of Object.entries(error.fields)) mark(key, code);
      tell(problem, say(error));
      const first = one<HTMLElement>('[aria-invalid=true]', profile) ?? one('.problem:not([hidden])', profile);
      first?.focus({ preventScroll: true });
      first?.scrollIntoView({ block: 'center', behavior: calm.matches ? 'auto' : 'smooth' });
    } finally {
      button.disabled = false;
    }
  });
  if (document.getElementById('f-agree')) {
    // Each field takes only what it could be given by hand, and the server looks at it again.
    const links = start.getAll('link');
    for (const field of profile.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[name]')) {
      const value = field.name === 'link' ? links.shift() : start.get(field.name);
      if (!value || !FIELDS.includes(field.name)) continue;
      if (field instanceof HTMLInputElement && /radio|checkbox/.test(field.type)) field.checked = field.type === 'checkbox' || field.value === value || field.checked;
      else if (!(field instanceof HTMLSelectElement)) field.value = field.maxLength < 0 ? value : value.slice(0, field.maxLength);
      else if ([...field.options].some((option) => option.value === value)) field.value = value;
    }
    if (!start.get('art')) one<HTMLInputElement>(`[name=art][value=${kind.selectedOptions[0]!.dataset.art}]`, profile)!.checked = true;
  }
  preview();
  tooLong();
}
