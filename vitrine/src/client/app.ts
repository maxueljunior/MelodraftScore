// What the page does by itself: the crate, the star without reloading, the profile's form, the passkey.
// Without it the list, the profiles, the star and the report still work, as plain links and forms.
import { fit } from '../fit';

interface Words {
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
  const box = Object.assign(document.createElement('div'), { className: 'person' });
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

// The crate: one number, where the hand is, followed by a spring that never swings past it.

const crate = one('[data-crate]');
if (crate) {
  const items = every<HTMLLIElement>('.crate__item', crate);
  const label = one<HTMLAnchorElement>('.crate__label', crate)!;
  const last = items.length - 1;
  let at = Number(crate.dataset.start);
  let target = at;
  let speed = 0;
  let before = 0;
  let front = at;
  let running = false;

  const paint = () => {
    items.forEach((item, i) => {
      const depth = i - at;
      const seen = depth > -1 && depth < 10;
      item.style.visibility = seen ? 'visible' : 'hidden';
      if (seen) item.style.setProperty('--d', depth.toFixed(4));
    });
  };
  const name = () => {
    const now = Math.min(last, Math.max(0, Math.round(target)));
    if (now === front) return;
    const [old, next] = [items[front]!, items[now]!];
    one('a', old)!.tabIndex = -1;
    const link = one<HTMLAnchorElement>('a', next)!;
    link.tabIndex = 0;
    front = now;
    label.href = link.href;
    label.replaceChildren(
      Object.assign(document.createElement('strong'), { textContent: next.dataset.name }),
      ...[next.dataset.note, next.dataset.place].filter(Boolean).map((text) => Object.assign(document.createElement('span'), { textContent: text })),
    );
  };
  const step = (time: number) => {
    const dt = Math.min(0.032, (time - before) / 1000);
    before = time;
    const pull = 13;
    speed += (-2 * pull * speed - pull * pull * (at - target)) * dt;
    at += speed * dt;
    if (Math.abs(at - target) < 0.001 && Math.abs(speed) < 0.01) {
      at = target;
      speed = 0;
      running = false;
    } else requestAnimationFrame(step);
    paint();
  };
  const go = (to: number) => {
    target = Math.min(last, Math.max(0, to));
    name();
    if (calm.matches) {
      at = target;
      paint();
    } else if (!running) {
      running = true;
      before = performance.now();
      requestAnimationFrame(step);
    }
  };
  // Past either end the crate begins again, so neither button is ever dead.
  const turn = (by: number) => {
    const to = Math.round(target) + by;
    go(to > last ? 0 : to < 0 ? last : to);
  };

  every('[data-turn]', crate).forEach((button) => button.addEventListener('click', () => turn(Number(button.dataset.turn))));
  crate.addEventListener('keydown', (event) => {
    const by = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const inside = (event.target as HTMLElement).closest('.crate__item');
    turn(by);
    if (inside) one('a', items[front]!)!.focus({ preventScroll: true });
  });

  const stage = one('.crate__stage', crate)!;
  let from: { x: number; at: number; moved: boolean } | null = null;
  let dragged = false;
  stage.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    from = { x: event.clientX, at: target, moved: false };
    dragged = false;
  });
  addEventListener('pointermove', (event) => {
    if (!from) return;
    const moved = from.x - event.clientX;
    if (!from.moved && Math.abs(moved) < 8) return;
    from.moved = dragged = true;
    go(from.at + moved / 70);
  });
  const drop = () => {
    if (from?.moved) go(Math.round(target));
    from = null;
  };
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  stage.addEventListener('dragstart', (event) => event.preventDefault());
  stage.addEventListener('click', (event) => {
    const item = (event.target as HTMLElement).closest<HTMLLIElement>('.crate__item');
    if (dragged) event.preventDefault();
    else if (item && items.indexOf(item) !== front) {
      event.preventDefault();
      go(items.indexOf(item));
    }
    dragged = false;
  });
  paint();
}

// On a phone the kinds scroll sideways: the chosen one is brought into sight.

const kinds = one('.kinds');
const chosen = kinds && one('[aria-current]', kinds);
if (kinds && chosen) kinds.scrollLeft = chosen.offsetLeft - (kinds.clientWidth - chosen.offsetWidth) / 2;

// The filters answer as soon as they are chosen.

every<HTMLSelectElement>('.find select').forEach((select) => select.addEventListener('change', () => select.form!.requestSubmit()));

// The sleeve that was touched is the one that opens.

every<HTMLAnchorElement>('.record__cover[href], .crate__item a').forEach((link) =>
  link.addEventListener('click', (event) => {
    if (!event.defaultPrevented) one('.sleeve', link)?.style.setProperty('view-transition-name', 'sleeve');
  }),
);

// Stars.

every<HTMLFormElement>('.star-form').forEach((form) =>
  form.addEventListener('submit', async (event) => {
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
      else button.setAttribute('aria-label', `${label}: ${one('.record__cover', form.closest('li')!)?.getAttribute('aria-label') ?? ''}`);
    };
    form.nextElementSibling?.matches('.problem') && form.nextElementSibling.remove();
    show(on, String(Math.max(0, Number(old) + (on ? 1 : -1))));
    button.setAttribute('aria-busy', 'true');
    if (on) {
      button.classList.remove('just');
      void button.offsetWidth;
      button.classList.add('just');
      const record = one('[data-record]');
      if (record) {
        record.classList.add('turn');
        record.addEventListener('animationend', () => record.classList.remove('turn'), { once: true });
      }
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
    } catch (error) {
      show(!on, old);
      const problem = Object.assign(document.createElement('p'), { className: 'problem', textContent: say(error) });
      problem.setAttribute('role', 'alert');
      form.after(problem);
    } finally {
      button.removeAttribute('aria-busy');
    }
  }),
);

// Sharing.

every<HTMLButtonElement>('[data-share]').forEach((button) => {
  button.hidden = !(navigator.share || navigator.clipboard);
  const text = button.textContent;
  button.addEventListener('click', async () => {
    const url = one<HTMLAnchorElement>('[data-done-link]')?.href ?? location.origin + location.pathname;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) return void navigator.share({ title: document.title, url }).catch(() => {});
    try {
      await navigator.clipboard.writeText(url);
      button.textContent = words.copied;
      setTimeout(() => (button.textContent = text), 2500);
    } catch {
      prompt('', url);
    }
  });
});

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

// The profile's form, with the sleeve beside it changing as one writes.

/** Draws the middle square again, small. What the camera wrote in the file, the place included, does not come along. */
async function shrink(file: File): Promise<Blob> {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!picture) throw new Problem('photo');
  const side = Math.min(picture.width, picture.height);
  for (const [size, quality] of [[640, 0.82], [640, 0.68], [560, 0.6], [420, 0.55], [320, 0.5]] as const) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.fillRect(0, 0, size, size);
    pen.imageSmoothingQuality = 'high';
    pen.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, size, size);
    for (const type of ['image/webp', 'image/jpeg']) {
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
      // A browser that cannot write WebP gives a PNG without a word.
      if (blob?.type === type && blob.size <= 98_000) return blob;
    }
  }
  throw new Problem('photo');
}

const profile = one<HTMLFormElement>('[data-profile]');
if (profile) {
  const cover = one('[data-preview] .sleeve')!;
  const title = one('.sleeve__name', cover)!;
  const grooves = one('[data-preview] .grooves');
  const empty = title.textContent!;
  const drop = one<HTMLButtonElement>('[data-photo-remove]')!;
  const file = one<HTMLInputElement>('[name=picture]', profile)!;
  const problem = one('[data-problem]', profile);
  const mark = (key: string, code: string) => {
    tell(document.getElementById(`e-${key}`), code && (words.errors[code] ?? words.errors.general!));
    const field = document.getElementById(`f-${key}`);
    if (!field) return;
    if (code) {
      field.setAttribute('aria-invalid', 'true');
      field.setAttribute('aria-errormessage', `e-${key}`);
    } else field.removeAttribute('aria-invalid');
  };
  let photo: Blob | null = null;
  let gone = false;
  let shown = '';
  const draw = (src: string) => {
    one('img', cover)?.remove();
    cover.classList.toggle('has-photo', !!src);
    if (src) cover.prepend(Object.assign(new Image(640, 640), { src, alt: '' }));
    else if (grooves) cover.prepend(grooves);
    if (src) one('.grooves', cover)?.remove();
    drop.hidden = !src;
  };
  const preview = () => {
    const form = new FormData(profile);
    const name = String(form.get('name')).trim() || empty;
    title.textContent = name;
    title.className = `sleeve__name fit-${fit(name)}`;
    cover.className = `sleeve s-${String(form.get('sleeve'))}${one('img', cover) ? ' has-photo' : ''}`;
  };
  profile.addEventListener('input', (event) => {
    preview();
    const key = (event.target as HTMLElement).id.replace('f-', '');
    if (key) mark(key, '');
  });
  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    file.value = '';
    if (!chosen) return;
    mark('photo', '');
    try {
      photo = await shrink(chosen);
      gone = false;
      URL.revokeObjectURL(shown);
      draw((shown = URL.createObjectURL(photo)));
    } catch {
      mark('photo', 'photo');
    }
  });
  drop.addEventListener('click', () => {
    photo = null;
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
    if (photo) form.set('photo', photo, 'photo');
    else if (gone) form.set('photo_remove', '1');
    tell(problem, '');
    ['photo', 'name', 'kind', 'city', 'phrase', 'link0', 'link1', 'link2', 'link3', 'agree'].forEach((key) => mark(key, ''));
    button.disabled = true;
    try {
      const { slug } = await send<{ slug: string }>('profile', form);
      const first = !!document.getElementById('f-agree');
      const done = one('[data-done]')!;
      tell(one('[data-done-text]'), first ? words.live : words.saved);
      one<HTMLAnchorElement>('[data-done-link]')!.href = `${words.base}p/${slug}`;
      one('[data-field=agree]')?.remove();
      button.textContent = button.dataset.save!;
      photo = null;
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
  preview();
}
