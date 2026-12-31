// The pages.
import { byEmail, providers, type ProviderName } from './account';
import { KINDS, ORDERS, REASONS, SLEEVES, type Env, type Kind, type Sleeve } from './env';
import { fit } from './fit';
import { data, html, raw, type Raw } from './html';
import { down, left, mark, place, right, star as starIcon } from './icons';
import { LOCALES, NAMES, path, TAGS, words, type Dict, type Locale, type Text } from './i18n';
import { MAX } from './check';
import type { Profile, Query } from './profiles';

export interface View {
  env: Env;
  locale: Locale;
  signedIn: boolean;
  /** This page's address after the language, with its query. */
  at: string;
  assets: { css: string; js: string };
}

const site = (locale: Locale) => `https://melodraft.com${path(locale)}`;
const app = (locale: Locale) => `https://app.melodraft.com/${locale === 'en' ? '' : `?lang=${TAGS[locale]}`}`;

/** Inside a sentence a noun loses its capital, except in German. */
const within = (locale: Locale, text: string): string => (locale === 'de' ? text : text.toLowerCase());

interface Head {
  title: string;
  description?: string;
  image?: string;
  canonical?: string;
  index?: boolean;
  kind?: string;
}

function layout(view: View, head: Head, body: Raw): string {
  const { env, locale, at, assets } = view;
  const t = words(locale);
  const clean = at.split('?')[0]!;
  const canonical = head.canonical ?? `${env.ORIGIN}${path(locale, clean)}`;
  const errors = t.errors;
  return html`<!doctype html>
<html lang="${TAGS[locale]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${head.title}</title>
<meta name="description" content="${head.description ?? t.description}">
<meta name="theme-color" content="#1f3e9e">
${head.index === false ? html`<meta name="robots" content="noindex">` : html`<link rel="canonical" href="${canonical}">`}
${head.index !== false && !head.canonical && LOCALES.map((l) => html`<link rel="alternate" hreflang="${TAGS[l]}" href="${env.ORIGIN}${path(l, clean)}">`)}
<meta property="og:site_name" content="Vitrine Melodraft">
<meta property="og:title" content="${head.title}">
<meta property="og:description" content="${head.description ?? t.description}">
<meta property="og:url" content="${canonical}">
<meta property="og:type" content="website">
${head.image && html`<meta property="og:image" content="${env.ORIGIN}${head.image}">`}
<meta name="twitter:card" content="summary">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${assets.css}">
<script type="module" src="${assets.js}"></script>
</head>
<body class="on-${head.kind ?? 'page'}">
<a class="skip" href="#content">${t.nav.skip}</a>
<header class="bar">
  <a class="bar__brand" href="${site(locale)}">${mark}<span>Melodraft</span></a>
  ${head.kind !== 'home' && html`<a class="bar__shop" href="${path(locale)}">Vitrine</a>`}
  <nav class="bar__nav">
    <a class="bar__editor" href="${app(locale)}">${t.nav.editor}</a>
    ${view.signedIn ? html`<a href="${path(locale, 'me')}">${t.nav.mine}</a>` : html`<a href="${path(locale, 'enter')}">${t.nav.signIn}</a>`}
    <details class="menu">
      <summary aria-label="${t.nav.language}: ${NAMES[locale]}"><span>${TAGS[locale].slice(0, 2).toUpperCase()}</span>${down}</summary>
      <ul>${LOCALES.map(
        (l) => html`<li><a lang="${TAGS[l]}" hreflang="${TAGS[l]}" href="/lang/${l}?to=${encodeURIComponent(at)}"${l === locale && raw(' aria-current="true"')}>${NAMES[l]}</a></li>`,
      )}</ul>
    </details>
  </nav>
</header>
<main id="content" tabindex="-1">${body}</main>
<footer class="foot">
  <p>${t.footer.note}</p>
  <p class="foot__links"><a href="${path(locale, 'rules')}">${t.footer.rules}</a> <a href="${path(locale, 'privacy')}">${t.footer.privacy}</a> <a href="mailto:contato@melodraft.com">contato@melodraft.com</a></p>
  <p class="foot__legal">${t.footer.legal}</p>
</footer>
<script type="application/json" id="words">${data({ errors, copied: t.profile.copied, star: t.profile.star, starred: t.profile.starred, thanks: t.report.thanks, checking: t.enter.checking, live: t.form.live, saved: t.form.saved, passkeyAdded: t.form.passkeyAdded, turnstile: env.TURNSTILE_SECRET ? (env.TURNSTILE_SITE ?? '') : '', base: path(locale) })}</script>
</body>
</html>`.text;
}

// A record sleeve: the person's picture with the name on a band, or the name itself printed large over the grooves.

const grooves = raw(
  `<svg class="grooves" viewBox="0 0 200 200" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width=".7">${[98, 90, 82, 74, 66, 58, 50, 42, 34].map((r) => `<circle cx="100" cy="100" r="${r}"/>`).join('')}</g></svg>`,
);
export const disc = raw(
  '<span class="disc"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="100" fill="#0d1120"/><g fill="none" stroke="#d2dbf4" stroke-opacity=".28" stroke-width=".7"><circle cx="100" cy="100" r="94"/><circle cx="100" cy="100" r="87"/><circle cx="100" cy="100" r="80"/><circle cx="100" cy="100" r="73"/><circle cx="100" cy="100" r="66"/><circle cx="100" cy="100" r="59"/><circle cx="100" cy="100" r="52"/><circle cx="100" cy="100" r="45"/></g><circle cx="100" cy="100" r="36" fill="#1f3e9e"/><path d="M76 100h48" stroke="#fff" stroke-width="3"/><circle cx="100" cy="100" r="4" fill="#fff"/></svg></span>',
);

export const photoUrl = (profile: Pick<Profile, 'id' | 'photo'>): string => `/photo/${profile.id}/${profile.photo}`;

interface Print {
  name: string;
  sleeve: Sleeve;
  lang: Locale;
  image?: string | null;
  eager?: boolean;
}
const sleeve = ({ name, sleeve: color, lang, image, eager }: Print): Raw =>
  html`<span class="sleeve s-${color}${image ? ' has-photo' : ''}" lang="${TAGS[lang]}">${
    image ? html`<img src="${image}" alt="" width="640" height="640" decoding="async"${!eager && raw(' loading="lazy"')}>` : grooves
  }<span class="sleeve__name fit-${fit(name)}">${name}</span></span>`;

const printed = (profile: Profile, eager = false): Print => ({
  name: profile.name,
  sleeve: profile.sleeve,
  lang: profile.lang,
  image: profile.photo && photoUrl(profile),
  eager,
});

const where = (t: Dict, profile: Profile): string => [profile.city, profile.online ? t.profile.online : ''].filter(Boolean).join(', ');

function starButton(view: View, profile: Profile, on: boolean, large: boolean): Raw {
  const t = words(view.locale);
  const label = on ? t.profile.starred : t.profile.star;
  return html`<form class="star-form" method="post" action="/api/star">
    <input type="hidden" name="id" value="${profile.id}"><input type="hidden" name="on" value="${on ? 0 : 1}"><input type="hidden" name="back" value="${path(view.locale, view.at)}">
    <button class="star${large ? ' star--large' : ''}" aria-pressed="${on ? 'true' : 'false'}"${!large && html` aria-label="${label}: ${profile.name}"`}>${starIcon}${large && html`<span class="star__label">${label}</span>`}<span class="star__count"><span class="sr-only">${t.profile.stars}: </span><span data-count>${profile.stars}</span></span></button>
  </form>`;
}

const stock = (i: number): Sleeve => (['wine', 'cobalt', 'mustard', 'green', 'ink', 'cream'] as const)[i % 6]!;

/** The crate: a divider for each kind of person and, behind it, some of its records; an empty place asks for one. */
function crate(view: View, profiles: Profile[]): Raw {
  const { locale } = view;
  const t = words(locale);
  interface Slot {
    body: Raw;
    href: string;
    name: string;
    note: string;
    place?: string;
    first?: boolean;
  }
  const slots: Slot[] = [];
  KINDS.forEach((kind, i) => {
    const [one, many] = t.kinds[kind];
    slots.push({
      body: html`<span class="divider tab-${i % 4}"><span class="divider__tab">${many}</span><span class="divider__name fit-${fit(many)}">${many}</span></span>`,
      href: `${path(locale)}?kind=${kind}#shelf`,
      name: many,
      note: t.home.shelf,
    });
    const own = profiles.filter((profile) => profile.kind === kind).slice(0, 3);
    for (const profile of own)
      slots.push({
        body: html`${disc}${sleeve(printed(profile, profile === profiles[0]))}`,
        href: path(locale, `p/${profile.slug}`),
        name: profile.name,
        note: t.kinds[kind][0],
        place: where(t, profile),
        first: profile === profiles[0],
      });
    if (!own.length)
      slots.push({
        body: html`${disc}${sleeve({ name: t.home.blank, sleeve: stock(i), lang: locale })}`,
        href: path(locale, view.signedIn ? 'me' : 'enter'),
        name: t.home.publish,
        note: one,
        first: !profiles.length && i === 0,
      });
  });
  const start = Math.max(0, slots.findIndex((slot) => slot.first));
  const front = slots[start]!;
  return html`<section class="crate" aria-label="${t.home.crate}" data-crate data-start="${start}">
    <div class="crate__stage">
      <ul class="crate__items">${slots.map((slot, i) => {
        const depth = i - start;
        return html`<li class="crate__item ${depth < 0 ? 'gone' : depth > 9 ? 'deep' : `d${depth}`}" data-name="${slot.name}" data-note="${slot.note}" data-place="${slot.place ?? ''}"><a href="${slot.href}" tabindex="${depth ? -1 : 0}" aria-label="${[slot.name, slot.note, slot.place].filter(Boolean).join(', ')}">${slot.body}</a></li>`;
      })}</ul>
    </div>
    <div class="crate__front">
      <button type="button" class="crate__turn" data-turn="-1" aria-label="${t.home.previous}">${left}</button>
      <a class="crate__label" href="${front.href}" tabindex="-1" aria-live="polite"><strong>${front.name}</strong><span>${front.note}</span>${front.place && html`<span>${front.place}</span>`}</a>
      <button type="button" class="crate__turn" data-turn="1" aria-label="${t.home.next}">${right}</button>
    </div>
  </section>`;
}

function address(locale: Locale, query: Query, change: Partial<Query>): string {
  const next = { ...query, page: 1, ...change };
  const out = new URLSearchParams();
  if (next.kind) out.set('kind', next.kind);
  if (next.q) out.set('q', next.q);
  if (next.lang) out.set('lang', next.lang);
  if (next.order !== 'featured') out.set('order', next.order);
  if (next.page > 1) out.set('page', String(next.page));
  const text = out.toString();
  return `${path(locale)}${text ? `?${text}` : ''}#shelf`;
}

export function home(view: View, query: Query, profiles: Profile[], more: boolean, given: Set<string>, front: Profile[]): string {
  const { locale } = view;
  const t = words(locale);
  const searching = !!(query.kind || query.q || query.lang);
  const empty = !front.length;
  return layout(
    view,
    { title: t.title, kind: 'home', index: !searching && query.page === 1 },
    html`<div class="hero">
  <div class="hero__text">
    <h1>Vitrine</h1>
    <p class="hero__lead">${t.home.lead}</p>
    <a class="sticker" href="${path(locale, view.signedIn ? 'me' : 'enter')}"><span>${t.home.publish}</span></a>
  </div>
  ${crate(view, front)}
</div>
<section class="shelf" id="shelf" aria-labelledby="shelf-title">
  <h2 id="shelf-title">${empty ? t.home.empty : t.home.shelf}</h2>
  ${empty && html`<p class="shelf__lead">${t.home.emptyLead}</p>`}
  <nav class="kinds" aria-label="${t.form.kind}"><ul>
    <li><a href="${address(locale, query, { kind: null })}"${!query.kind && raw(' aria-current="true"')}>${t.home.everyone}</a></li>
    ${KINDS.map((kind) => html`<li><a href="${address(locale, query, { kind })}"${query.kind === kind && raw(' aria-current="true"')}>${t.kinds[kind][1]}</a></li>`)}
  </ul></nav>
  ${!empty &&
  html`<form class="find" action="${path(locale)}#shelf" method="get" role="search">
    ${query.kind && html`<input type="hidden" name="kind" value="${query.kind}">`}
    <label class="find__q"><span>${t.home.search}</span><input type="search" name="q" value="${query.q}" maxlength="60" enterkeyhint="search"></label>
    <label><span>${t.home.language}</span><select name="lang"><option value="">${t.home.anyLanguage}</option>${LOCALES.map((l) => html`<option value="${l}"${query.lang === l && raw(' selected')}>${NAMES[l]}</option>`)}</select></label>
    <label><span>${t.home.order}</span><select name="order">${ORDERS.map((o) => html`<option value="${o}"${query.order === o && raw(' selected')}>${t.home.orders[o]}</option>`)}</select></label>
    <button class="button">${t.home.go}</button>
  </form>`}
  ${
    profiles.length
      ? html`<ul class="records">${profiles.map(
          (profile) => html`<li class="record">
        <a class="record__cover" href="${path(locale, `p/${profile.slug}`)}" aria-label="${profile.name}">${disc}${sleeve(printed(profile))}</a>
        <div class="record__line"><p><strong>${t.kinds[profile.kind][0]}</strong><span>${where(t, profile)}</span></p>${starButton(view, profile, given.has(profile.id), false)}</div>
      </li>`,
        )}</ul>`
      : !empty && html`<div class="nobody"><p>${t.home.nothing}</p><a class="button" href="${path(locale)}#shelf">${t.home.clear}</a></div>`
  }
  ${
    (more || query.page > 1) &&
    html`<p class="pages">${query.page > 1 && html`<a class="button" href="${address(locale, query, { page: query.page - 1 })}">${left}${t.home.back}</a>`}${more && html`<a class="button" href="${address(locale, query, { page: query.page + 1 })}">${t.home.more}${right}</a>`}</p>`
  }
</section>`,
  );
}

function linkList(profile: Profile): Raw | false {
  const links = JSON.parse(profile.links) as string[];
  return (
    links.length > 0 &&
    html`<ul class="fold__links">${links.map((href) => {
      const { name, label, icon } = place(href);
      return html`<li><a href="${href}" rel="ugc nofollow noopener" target="_blank">${icon}<span><strong>${name}</strong>${label && html` <span>${label}</span>`}</span></a></li>`;
    })}</ul>`
  );
}

export function profilePage(view: View, profile: Profile, own: boolean, on: boolean): string {
  const { env, locale } = view;
  const t = words(locale);
  const kind = t.kinds[profile.kind][0];
  const place = where(t, profile);
  return layout(
    view,
    {
      title: `${profile.name}, ${within(locale, kind)} | Vitrine Melodraft`,
      description: profile.phrase,
      image: profile.photo ? photoUrl(profile) : undefined,
      canonical: `${env.ORIGIN}${path(profile.lang, `p/${profile.slug}`)}`,
      index: profile.state === 'public',
      kind: 'person',
    },
    html`<p class="back"><a href="${path(locale)}#shelf">${left}${t.profile.shelf}</a></p>
${own && profile.state !== 'public' && html`<p class="notice">${stateNote(t, profile)}</p>`}
<article class="fold s-${profile.sleeve}">
  <div class="fold__leaf"><div class="fold__record" data-record>${grooves}<span class="fold__label">${
    profile.photo ? html`<img src="${photoUrl(profile)}" alt="${profile.name}" width="640" height="640">` : html`<span class="fold__initial" aria-hidden="true">${[...profile.name][0]!.toUpperCase()}</span>`
  }</span></div></div>
  <div class="fold__print">
    <h1 class="fit-${fit(profile.name)}" lang="${TAGS[profile.lang]}">${profile.name}</h1>
    <p class="fold__lead"><span>${kind}</span>${place && html`<span>${place}</span>`}</p>
    <p class="fold__text" lang="${TAGS[profile.lang]}" dir="auto">${profile.phrase}</p>
    ${linkList(profile)}
    <div class="fold__do">
      ${own ? html`<a class="button button--fold" href="${path(locale, 'me')}">${t.profile.edit}</a>` : starButton(view, profile, on, true)}
      <button type="button" class="button button--fold" data-share data-title="${profile.name}" hidden>${t.profile.share}</button>
      ${own && html`<p class="fold__stars">${t.profile.stars}: ${profile.stars}</p>`}
    </div>
  </div>
</article>
${
  !own &&
  html`<details class="report" id="report"><summary>${t.profile.report}</summary>
  <form method="post" action="/api/report" data-report>
    <h2>${t.report.title.replace('{name}', profile.name)}</h2>
    <p>${t.report.lead}</p>
    <input type="hidden" name="id" value="${profile.id}"><input type="hidden" name="back" value="${path(locale, `p/${profile.slug}`)}">
    <ul class="report__reasons">${REASONS.map((reason) => html`<li><label><input type="radio" name="reason" value="${reason}" required><span>${t.report.reasons[reason]}</span></label></li>`)}</ul>
    <label class="field"><span>${t.report.detail}</span><textarea name="detail" rows="3" maxlength="500"></textarea></label>
    <p class="problem" role="alert" hidden></p>
    <button class="button button--ink">${t.report.send}</button>
  </form></details>`
}`,
  );
}

const stateNote = (t: Dict, profile: Profile): string =>
  ({ public: '', hidden: t.form.hidden, review: t.form.review, blocked: t.form.blocked })[profile.state];

const PROVIDER_NAMES: Record<ProviderName, string> = { google: 'Google', microsoft: 'Microsoft', discord: 'Discord' };

export function enterPage(view: View, problem: string): string {
  const { env, locale } = view;
  const t = words(locale);
  const ways = providers(env);
  return layout(
    view,
    { title: `${t.enter.title} | Vitrine Melodraft`, kind: 'narrow', index: false },
    html`<div class="enter">
  <div class="enter__cover"><h1>${t.enter.title}</h1><p>${t.enter.lead}</p>${disc}</div>
  <div class="enter__ways" data-enter>
    <p class="problem" role="alert"${!problem && raw(' hidden')}>${problem && (t.errors[problem] ?? t.errors.general!)}</p>
    ${ways.map((name) => html`<a class="button button--wide" href="/auth/${name}?from=${locale}">${t.enter.with.replace('{name}', PROVIDER_NAMES[name])}</a>`)}
    ${
      byEmail(env) &&
      html`<form data-email><label class="field"><span>${t.enter.email}</span><input type="email" name="email" autocomplete="email" required maxlength="254"></label><button class="button button--wide">${t.enter.send}</button></form>
    <form data-code hidden><label class="field"><span>${t.enter.code}</span><input name="code" inputmode="numeric" autocomplete="one-time-code" required maxlength="7"></label><button class="button button--ink button--wide">${t.enter.go}</button></form>`
    }
    ${(ways.length > 0 || byEmail(env)) && html`<p class="or"><span>${t.enter.or}</span></p>`}
    <button type="button" class="button button--sticker button--wide" data-passkey="new">${t.enter.create}</button>
    <p class="hint">${t.enter.note}</p>
    <button type="button" class="button button--wide" data-passkey="in">${t.enter.have}</button>
    <p class="problem" data-old hidden>${t.enter.old}</p>
    <div data-turnstile></div>
    <noscript><p class="problem">${t.enter.old}</p></noscript>
  </div>
</div>`,
  );
}

export function mePage(view: View, profile: Profile | null, hasPasskey: boolean): string {
  const { locale } = view;
  const t = words(locale);
  const f = t.form;
  const links = profile ? (JSON.parse(profile.links) as string[]) : [];
  const [before = '', after = ''] = f.agree.split('{rules}');
  const field = (key: string, label: string, control: Raw, hint = '') =>
    html`<div class="field" data-field="${key}"><label for="f-${key}">${label}</label>${control}${hint && html`<p class="hint" id="h-${key}">${hint}</p>`}<p class="problem" id="e-${key}" hidden></p></div>`;
  const color: Sleeve = profile?.sleeve ?? 'cobalt';
  return layout(
    view,
    { title: `${profile ? f.again : f.first} | Vitrine Melodraft`, kind: 'me', index: false },
    html`<div class="me">
  <h1>${profile ? f.again : f.first}</h1>
  ${profile && profile.state !== 'public' && html`<p class="notice">${stateNote(t, profile)}</p>`}
  <div class="done" data-done tabindex="-1" hidden><p data-done-text></p><a class="button button--ink" data-done-link href="${profile ? path(locale, `p/${profile.slug}`) : ''}">${f.see}</a><button type="button" class="button" data-share hidden>${t.profile.share}</button></div>
  <div class="me__desk">
  <aside class="me__preview" aria-label="${f.preview}"><div class="record__cover" data-preview>${disc}${sleeve({ name: profile?.name ?? f.name, sleeve: color, lang: locale, image: profile?.photo && photoUrl(profile), eager: true })}</div><p class="hint">${f.preview}</p></aside>
  <form class="me__form" method="post" action="/api/profile" enctype="multipart/form-data" data-profile novalidate>
    <div class="field" data-field="photo"><span class="label" id="l-photo">${f.photo}</span>
      <div class="pick"><label class="button"><input type="file" name="picture" accept="image/*" class="sr-only" aria-describedby="h-photo">${f.pick}</label><button type="button" class="button" data-photo-remove${!profile?.photo && raw(' hidden')}>${f.remove}</button></div>
      <p class="hint" id="h-photo">${f.photoHint}</p><p class="problem" id="e-photo" hidden></p></div>
    ${field('name', f.name, html`<input id="f-name" name="name" required maxlength="${MAX.name}" autocomplete="name" value="${profile?.name ?? ''}">`)}
    <div class="pair">
    ${field('kind', f.kind, html`<select id="f-kind" name="kind" required>${KINDS.map((kind) => html`<option value="${kind}"${profile?.kind === kind && raw(' selected')}>${t.kinds[kind as Kind][0]}</option>`)}</select>`)}
    ${field('city', f.city, html`<input id="f-city" name="city" maxlength="${MAX.city}" autocomplete="address-level2" value="${profile?.city ?? ''}">`)}
    </div>
    <label class="check"><input type="checkbox" name="online" value="1"${profile?.online ? raw(' checked') : ''}><span>${f.online}</span></label>
    ${field('phrase', f.phrase, html`<textarea id="f-phrase" name="phrase" rows="4" required maxlength="${MAX.phrase}" aria-describedby="h-phrase">${profile?.phrase ?? ''}</textarea>`, f.phraseHint)}
    <fieldset class="field"><legend>${f.sleeve}</legend><div class="colors">${SLEEVES.map((c) => html`<label class="color s-${c}"><input type="radio" name="sleeve" value="${c}"${c === color && raw(' checked')}><span>${f.sleeves[c]}</span></label>`)}</div></fieldset>
    <fieldset class="field"><legend>${f.links}</legend><p class="hint" id="h-links">${f.linksHint}</p>
      ${[0, 1, 2, 3].map((i) => html`<div data-field="link${i}"><input id="f-link${i}" name="link" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="${MAX.link}" aria-label="${f.links} ${i + 1}" aria-describedby="h-links" placeholder="${['instagram.com/…', 'youtube.com/@…', 'wa.me/…', 'https://…'][i]!}" value="${links[i] ?? ''}"><p class="problem" id="e-link${i}" hidden></p></div>`)}</fieldset>
    ${field('lang', f.lang, html`<select id="f-lang" name="lang">${LOCALES.map((l) => html`<option value="${l}"${(profile?.lang ?? locale) === l && raw(' selected')}>${NAMES[l]}</option>`)}</select>`)}
    ${!profile && html`<div data-field="agree"><label class="check"><input type="checkbox" name="agree" value="1" id="f-agree" required><span>${before}<a href="${path(locale, 'rules')}" target="_blank">${within(locale, t.footer.rules)}</a>${after}</span></label><p class="problem" id="e-agree" hidden></p></div>`}
    <p class="problem" data-problem role="alert" hidden></p>
    <button class="button button--sticker button--main" data-save="${f.save}">${profile ? f.save : f.publish}</button>
  </form>
  </div>
  <section class="account"><h2>${f.account}</h2>
    <div class="account__do">
    ${profile && (profile.state === 'public' || profile.state === 'hidden') && html`<form method="post" action="/api/show"><input type="hidden" name="on" value="${profile.state === 'hidden' ? 1 : 0}"><input type="hidden" name="back" value="${path(locale, 'me')}"><button class="button">${profile.state === 'hidden' ? f.show : f.hide}</button></form>`}
    ${hasPasskey && html`<button type="button" class="button" data-passkey="add">${f.addPasskey}</button>`}
    <form method="post" action="/api/leave"><input type="hidden" name="back" value="${path(locale)}"><button class="button">${f.signOut}</button></form>
    </div>
    <p class="problem" data-passkey-note role="status" hidden></p>
    <details class="erase"><summary>${f.erase}</summary><form method="post" action="/api/erase"><p>${f.eraseAsk}</p><input type="hidden" name="back" value="${path(locale)}"><button class="button button--ink">${f.eraseYes}</button></form></details>
  </section>
</div>`,
  );
}

export function textPage(view: View, text: Text): string {
  return layout(
    view,
    { title: `${text.title} | Melodraft`, description: text.lead, kind: 'narrow' },
    html`<article class="insert"><h1>${text.title}</h1><p class="insert__lead">${text.lead}</p>${text.parts.map(([heading, body]) => html`<section><h2>${heading}</h2><p>${body}</p></section>`)}</article>`,
  );
}

export function messagePage(view: View, title: string, lead: string): string {
  const t = words(view.locale);
  return layout(
    view,
    { title: `${title} | Vitrine Melodraft`, kind: 'narrow', index: false },
    html`<div class="message"><h1>${title}</h1><p>${lead}</p><a class="button button--ink" href="${path(view.locale)}">${t.profile.shelf}</a></div>`,
  );
}

/** Only in Portuguese: only whoever takes care of the Vitrine gets here, by the link in the e-mail. */
export function decidePage(
  view: View,
  profile: Profile,
  reports: { label: string; detail: string }[],
  image: string | null,
  link: { p: string; e: string; s: string },
  closed: boolean,
): string {
  const state = { public: 'No ar', hidden: 'Escondido pela própria pessoa', review: 'Oculto, à espera da sua decisão', blocked: 'Oculto por você' }[profile.state];
  const hidden = html`<input type="hidden" name="p" value="${link.p}"><input type="hidden" name="e" value="${link.e}"><input type="hidden" name="s" value="${link.s}">`;
  return layout(
    view,
    { title: 'Decidir | Vitrine Melodraft', kind: 'narrow', index: false },
    html`<article class="insert"><h1>${profile.name}</h1><p class="insert__lead">${state}</p>
  ${image && html`<img class="insert__photo" src="${image}" alt="" width="320" height="320">`}
  <section><h2>O perfil</h2><p>${words('pt-br').kinds[profile.kind][0]}, ${where(words('pt-br'), profile)}</p><p>${profile.phrase}</p><ul>${(JSON.parse(profile.links) as string[]).map((href) => html`<li>${href}</li>`)}</ul></section>
  <section><h2>Denúncias em aberto: ${reports.length}</h2><ul>${reports.map((r) => html`<li><strong>${r.label}</strong>${r.detail && html`: ${r.detail}`}</li>`)}</ul></section>
  <form class="decide" method="post" action="/decidir">${hidden}
    <button class="button button--ink" name="verdict" value="hide">Ocultar o perfil</button>
    <button class="button" name="verdict" value="keep">Manter no ar</button>
    <button class="button" name="verdict" value="ban">Banir a pessoa</button>
  </form>
  <p class="hint">Manter: as mesmas pessoas não conseguem ocultar este perfil de novo. Banir: oculta e fecha a conta; "Manter" desfaz.</p>
  <section><h2>Cadastros novos</h2><p>${closed ? 'Estão fechados.' : 'Estão abertos.'}</p><form class="decide" method="post" action="/decidir">${hidden}<button class="button" name="verdict" value="${closed ? 'open' : 'close'}">${closed ? 'Abrir cadastros' : 'Fechar cadastros'}</button></form></section>
</article>`,
  );
}
