// The pages.
import { byEmail, providers, type ProviderName } from './account';
import { artUrl, FIRST } from './art';
import { ARTS, KINDS, REASONS, SLEEVES, type Env, type Kind, type Sleeve } from './env';
import { fit } from './fit';
import { data, html, raw, type Raw } from './html';
import { down, flag, key, left, letter, mark, notes, pictureIcon, pin, place, plus, right, search, share, star as starIcon, WAYS } from './icons';
import { LOCALES, NAMES, path, TAGS, words, type Dict, type Locale, type Text } from './i18n';
import { clean, MAX } from './check';
import { analytics } from './http';
import type { Profile, Query, Seen } from './profiles';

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
  /** Nothing is asked and nothing is counted: the page where a report is decided. */
  quiet?: boolean;
  /** What the bar has between the brand and the menu. */
  bar?: Raw | false;
}

function layout(view: View, head: Head, body: Raw): string {
  const { env, locale, at, assets } = view;
  const t = words(locale);
  const clean = at.split('?')[0]!;
  const canonical = head.canonical ?? `${env.ORIGIN}${path(locale, clean)}`;
  const errors = t.errors;
  const counter = head.quiet ? '' : analytics(env);
  return html`<!doctype html>
<html lang="${TAGS[locale]}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${head.title}</title>
<meta name="description" content="${head.description ?? t.description}">
<meta name="theme-color" content="${head.kind === 'home' ? '#ffffff' : '#f7f5ee'}">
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
<a class="strip" href="${app(locale)}">${notes}<span>${t.nav.editor}</span>${right}</a>
<header class="bar">
  <a class="bar__brand" href="${path(locale)}"${head.kind === 'home' && raw(' aria-current="page"')}>${mark}<span>Vitrine</span></a>
  ${head.bar}
  <nav class="bar__nav">
    <a class="button bar__editor" href="${app(locale)}">${notes}<span>${t.nav.editor}</span></a>
    <details class="menu">
      <summary aria-label="${t.nav.language}: ${NAMES[locale]}"><span>${TAGS[locale].slice(0, 2).toUpperCase()}</span>${down}</summary>
      <ul>${LOCALES.map(
        (l) => html`<li><a lang="${TAGS[l]}" hreflang="${TAGS[l]}" href="/lang/${l}?to=${encodeURIComponent(at)}"${l === locale && raw(' aria-current="true"')}>${NAMES[l]}</a></li>`,
      )}</ul>
    </details>
    ${
      view.signedIn
        ? html`<a class="bar__link" href="${path(locale, 'me')}">${t.nav.mine}</a>`
        : html`<a class="bar__link" href="${path(locale, 'enter')}">${t.nav.signIn}</a>
    ${head.kind === 'home' && html`<a class="button button--main bar__publish" href="${path(locale, 'enter')}"><span class="long">${t.home.publish}</span><span class="short">${t.form.publish}</span></a>`}`
    }
  </nav>
</header>
<main id="content" tabindex="-1">${body}</main>
<footer class="foot">
  <p>${t.footer.note}</p>
  <p class="foot__links"><a href="${app(locale)}">${t.nav.editor}</a> <a href="${site(locale)}">melodraft.com</a> <a href="${path(locale, 'rules')}">${t.footer.rules}</a> <a href="${path(locale, 'privacy')}">${t.footer.privacy}</a> <a href="mailto:contato@melodraft.com">contato@melodraft.com</a>${counter && html` <button type="button" data-consent-open aria-controls="consent" hidden>${t.consent.settings}</button>`}</p>
  <p class="foot__legal">${t.footer.legal}</p>
</footer>
${
  counter &&
  html`<section class="consent" id="consent" data-consent="${counter}" aria-labelledby="consent-title" hidden>
  <h2 id="consent-title" tabindex="-1">${t.consent.title}</h2>
  <p>${t.consent.text} <a href="${site(locale)}cookie-policy/" target="_blank" rel="noopener">${t.consent.policy}</a></p>
  <div><button type="button" class="button" data-consent-choice="granted">${t.consent.accept}</button><button type="button" class="button" data-consent-choice="denied">${t.consent.decline}</button></div>
</section>`
}
<script type="application/json" id="words">${data({ errors, copied: t.profile.copied, star: t.profile.star, starred: t.profile.starred, thanks: t.report.thanks, checking: t.enter.checking, live: t.form.live, saved: t.form.saved, passkeyAdded: t.form.passkeyAdded, story: { one: t.form.storyOne, many: t.form.storyMany }, ready: t.enter.ready, turnstile: env.TURNSTILE_SECRET ? (env.TURNSTILE_SITE ?? '') : '', base: path(locale) })}</script>
</body>
</html>`.text;
}

export const photoUrl = (profile: Pick<Profile, 'id' | 'photo'>): string => `/photo/${profile.id}/${profile.photo}`;

/**
 * The person's photo or, with none, the drawing they chose. A drawing fills whatever place it is given; a photo is shown
 * whole, in the square the person framed it in. `sizes` says how wide it is drawn, for the browser to choose between the two.
 */
const picture = (profile: Profile, sizes: string, eager = false, alt = ''): Raw =>
  profile.photo
    ? html`<img src="${photoUrl(profile)}" srcset="${photoUrl(profile)}/small 640w, ${photoUrl(profile)} 1280w" sizes="${sizes}" alt="${alt}" width="1280" height="1280" decoding="async"${!eager && raw(' loading="lazy"')}>`
    : html`<img src="${artUrl(profile.art || FIRST[profile.kind], profile.sleeve)}" alt="" width="800" height="1000" decoding="async"${!eager && raw(' loading="lazy"')}>`;

const where = (t: Dict, profile: Profile): string => [profile.city, profile.online ? t.profile.online : ''].filter(Boolean).join(', ');

function starButton(view: View, profile: Profile, on: boolean, large: boolean): Raw {
  const t = words(view.locale);
  const label = on ? t.profile.starred : t.profile.star;
  return html`<form class="star-form" method="post" action="/api/star">
    <input type="hidden" name="id" value="${profile.id}"><input type="hidden" name="on" value="${on ? 0 : 1}"><input type="hidden" name="back" value="${path(view.locale, view.at)}">
    <button class="star${large ? ' star--large' : ''}" aria-pressed="${on ? 'true' : 'false'}" data-name="${profile.name}"${!large && html` aria-label="${label}: ${profile.name}"`}>${starIcon}${large && html`<span class="star__label">${label}</span>`}<span class="star__count"><span class="sr-only">${t.profile.stars}: </span><span data-count>${profile.stars}</span></span></button>
  </form>`;
}

/**
 * The wall. The first tile is the largest and a few are tall, always at the same places, so that the wall reads as one
 * picture (never a photo, which is shown whole); the browser fills the gaps. The third tile is for whoever is looking.
 */
const TALL = [2, 3, 6, 9, 11, 14, 17, 20, 22];
function wall(view: View, profiles: Profile[], given: Set<string>, asks: boolean): Raw {
  const { locale } = view;
  const t = words(locale);
  // (two people are the same size)
  const big = profiles.length === 2 ? 2 : 1;
  const tiles = profiles.map(
    (profile, i) => html`<li class="tile${i < big ? ' tile--big' : !profile.photo && TALL.includes(i) && (i < 4 || i < profiles.length - 5) ? ' tile--tall' : ''}" data-id="${profile.id}">
      <span class="tile__picture${profile.photo ? ' tile__picture--photo' : ''}">${picture(profile, i < big ? '(max-width: 760px) 100vw, 50vw' : '(max-width: 760px) 50vw, (max-width: 1100px) 33vw, 25vw', i < 5)}</span>
      <div class="tag"><div><h2 lang="${TAGS[profile.lang]}"><a href="${path(locale, `p/${profile.slug}`)}">${profile.name}</a></h2><p>${[t.kinds[profile.kind][0], profile.city || t.profile.online].join(', ')}</p></div>${starButton(view, profile, given.has(profile.id), false)}</div>
    </li>`,
  );
  if (asks)
    tiles.splice(
      Math.min(2, tiles.length),
      0,
      html`<li class="tile tile--you" data-id="you"><a href="${path(locale, 'enter')}"><strong>${t.home.blank}</strong><span>${plus}${t.form.publish}</span></a></li>`,
    );
  return html`<ul class="wall${profiles.length < 4 && ` wall--${profiles.length}`}">${tiles}</ul>`;
}

/** Nobody yet: one tile for each kind of person, true and full, and each asks for the first of its kind. */
function opening(view: View): Raw {
  const { locale } = view;
  const t = words(locale);
  const to = path(locale, view.signedIn ? 'me' : 'enter');
  const inks: Sleeve[] = ['cobalt', 'mustard', 'green', 'wine', 'sky', 'cream', 'ink', 'cobalt'];
  return html`<ul class="wall wall--opening">
    <li class="tile tile--you tile--first"><a href="${to}"><strong>${t.home.empty}</strong><em>${t.home.emptyLead}</em><span>${plus}${t.home.publish}</span></a></li>
    ${KINDS.map(
      (kind, i) => html`<li class="tile">
      <span class="tile__picture"><img src="${artUrl(FIRST[kind], inks[i]!)}" alt="" width="800" height="1000" decoding="async"></span>
      <div class="tag"><div><h2><a href="${to}">${t.kinds[kind][1]}</a></h2></div>${plus}</div>
    </li>`,
    )}
  </ul>`;
}

function address(locale: Locale, query: Query, change: Partial<Query>): string {
  const next = { ...query, page: 1, ...change };
  const out = new URLSearchParams();
  if (next.kind) out.set('kind', next.kind);
  if (next.q) out.set('q', next.q);
  if (next.lang) out.set('lang', next.lang);
  if (next.page > 1) out.set('page', String(next.page));
  const text = out.toString();
  return `${path(locale)}${text ? `?${text}` : ''}`;
}

export function home(view: View, query: Query, profiles: Profile[], more: boolean, given: Set<string>, empty: boolean): string {
  const { locale } = view;
  const t = words(locale);
  const searching = !!(query.kind || query.q || query.lang);
  const pick = (kind: Kind | null, text: string) =>
    html`<li><a data-key="${kind ?? 'all'}" href="${address(locale, query, { kind })}"${query.kind === kind && raw(' aria-current="true"')}>${text}</a></li>`;
  return layout(
    view,
    {
      title: t.title,
      kind: 'home',
      index: !searching && query.page === 1,
      bar:
        !empty &&
        html`<form class="find" id="find" action="${path(locale)}" method="get" role="search">
    ${query.kind && html`<input type="hidden" name="kind" value="${query.kind}">`}
    <input type="search" name="q" value="${query.q}" maxlength="60" enterkeyhint="search" placeholder="${t.home.search}" aria-label="${t.home.search}">
    <button aria-label="${t.home.go}">${search}</button>
  </form>`,
    },
    html`<h1 class="sr-only">${t.title}</h1>
  ${
    empty
      ? opening(view)
      : html`<div class="filters">
    <nav class="kinds" aria-label="${t.form.kind}"><ul>${pick(null, t.home.everyone)}${KINDS.map((kind) => pick(kind, t.kinds[kind][1]))}</ul></nav>
    <label><span class="sr-only">${t.home.language}</span><select name="lang" form="find" data-key="lang"><option value="">${t.home.anyLanguage}</option>${LOCALES.map((l) => html`<option value="${l}"${query.lang === l && raw(' selected')}>${NAMES[l]}</option>`)}</select></label>
  </div>
  <div class="found" id="found">
    <p class="sr-only" role="status">${profiles.length ? `${t.home.wall}: ${profiles.length}${more ? '+' : ''}` : t.home.nothing}</p>
    ${
      profiles.length
        ? wall(view, profiles, given, !view.signedIn && query.page === 1)
        : html`<div class="nobody"><h2>${t.home.nothing}</h2><p><a class="button" href="${path(locale)}">${t.home.clear}</a>${!view.signedIn && html`<a class="button button--main" href="${path(locale, 'enter')}">${t.home.publish}</a>`}</p></div>`
    }
    ${
      (more || query.page > 1) &&
      html`<p class="pages">${query.page > 1 && html`<a class="button" href="${address(locale, query, { page: query.page - 1 })}">${left}${t.home.back}</a>`}${more && html`<a class="button" href="${address(locale, query, { page: query.page + 1 })}">${t.home.more}${right}</a>`}</p>`
    }
  </div>`
  }`,
  );
}

function linkList(profile: Profile): Raw | false {
  const links = JSON.parse(profile.links) as string[];
  return (
    links.length > 0 &&
    html`<ul class="links">${links.map((href) => {
      const { name, label, icon } = place(href);
      return html`<li><a href="${href}" rel="ugc nofollow noopener" target="_blank">${icon}<span><strong>${name}</strong>${label && html` <span>${label}</span>`}</span></a></li>`;
    })}</ul>`
  );
}

/** The picture for a story, made in the browser (client/story.ts), for whoever owns the profile. */
const story = (t: Dict, kind?: Kind): Raw =>
  html`<div class="story" data-story${kind && raw(` data-kind="${kind}"`)}><button type="button" class="button" data-story-make>${pictureIcon}<span>${t.form.storyMake}</span></button>
  <div class="story__ready" data-story-ready hidden><img alt="${t.form.story}" width="1080" height="1920"><div class="story__do"><button type="button" class="button button--main" data-story-share hidden>${t.profile.share}</button><a class="button" data-story-save download="melodraft-vitrine.png">${t.form.storySave}</a><p class="hint" data-story-linked role="status" hidden>${t.form.storyLinked}</p></div></div><p class="problem" role="alert" hidden></p></div>`;

/** The start of the text, in one line, for Google and for a shared link. */
const brief = (text: string): string => {
  const line = clean(text);
  return line.length > 200 ? `${line.slice(0, 200).replace(/\s+\S*$/, '')}…` : line;
};

export function profilePage(view: View, profile: Profile, own: boolean, on: boolean): string {
  const { env, locale } = view;
  const t = words(locale);
  const kind = t.kinds[profile.kind][0];
  const place = where(t, profile);
  return layout(
    view,
    {
      title: `${profile.name}, ${within(locale, kind)} | Vitrine Melodraft`,
      description: brief(profile.phrase),
      image: profile.photo ? photoUrl(profile) : undefined,
      canonical: `${env.ORIGIN}${path(profile.lang, `p/${profile.slug}`)}`,
      index: profile.state === 'public',
      kind: 'person',
    },
    html`<p class="back"><a href="${path(locale)}">${left}${t.profile.home}</a></p>
${own && profile.state !== 'public' && html`<p class="notice">${stateNote(t, profile)}</p>`}
<article class="person${profile.photo ? ' person--photo' : ''}${profile.phrase.length > 300 ? ' person--long' : ''}"${!own && raw(` data-person="${profile.id}"`)}>
  <div class="person__picture">${picture(profile, '(max-width: 760px) 100vw, 590px', true, profile.name)}</div>
  <div class="person__text">
    <h1 class="fit-${fit(profile.name)}" lang="${TAGS[profile.lang]}">${profile.name}</h1>
    <p class="person__kind">${kind}</p>
    ${place && html`<p class="person__place">${pin}<span>${place}</span></p>`}
    <p class="person__phrase" lang="${TAGS[profile.lang]}" dir="auto">${profile.phrase}</p>
    ${linkList(profile)}
    <div class="person__do">
      ${own ? html`<a class="button" href="${path(locale, 'me')}">${t.profile.edit}</a>` : starButton(view, profile, on, true)}
      <button type="button" class="button" data-share hidden>${share}<span>${t.profile.share}</span></button>
      ${own && html`<p class="person__stars">${t.profile.stars}: ${profile.stars}</p>`}
    </div>
    ${own && profile.state === 'public' && story(t, profile.kind)}
  </div>
</article>
${
  !own &&
  html`<details class="report" id="report"><summary>${flag}${t.profile.report}</summary>
  <form method="post" action="/api/report" data-report>
    <h2>${t.report.title.replace('{name}', profile.name)}</h2>
    <p>${t.report.lead}</p>
    <input type="hidden" name="id" value="${profile.id}"><input type="hidden" name="back" value="${path(locale, `p/${profile.slug}`)}">
    <ul class="report__reasons">${REASONS.map((reason) => html`<li><label><input type="radio" name="reason" value="${reason}" required><span>${t.report.reasons[reason]}</span></label></li>`)}</ul>
    <label class="field"><span>${t.report.detail}</span><textarea name="detail" rows="3" maxlength="500"></textarea></label>
    <p class="problem" role="alert" hidden></p>
    <button class="button button--main">${t.report.send}</button>
  </form></details>`
}`,
  );
}

const stateNote = (t: Dict, profile: Profile): string =>
  ({ public: '', hidden: t.form.hidden, blocked: t.form.blocked })[profile.state];

const PROVIDER_NAMES: Record<ProviderName, string> = { google: 'Google', microsoft: 'Microsoft (Hotmail, Outlook)', discord: 'Discord' };

export function enterPage(view: View, problem: string): string {
  const { env, locale } = view;
  const t = words(locale);
  const ways = providers(env);
  const others = ways.length > 0 || byEmail(env);
  return layout(
    view,
    { title: `${t.enter.title} | Vitrine Melodraft`, kind: 'narrow', index: false },
    html`<div class="enter">
  <div class="enter__picture"><img src="${artUrl('voices', 'cobalt')}" alt="" width="800" height="1000"></div>
  <div class="enter__ways" data-enter>
    <h1>${t.enter.title}</h1><p class="enter__lead">${t.enter.lead}</p>
    <p class="problem" role="alert"${!problem && raw(' hidden')}>${problem && ((Object.hasOwn(t.errors, problem) && t.errors[problem]) || t.errors.general!)}</p>
    ${ways.map((name) => html`<a class="way" href="/auth/${name}?from=${locale}">${WAYS[name]}<span>${t.enter.with.replace('{name}', PROVIDER_NAMES[name])}</span></a>`)}
    ${
      byEmail(env) &&
      html`<form data-email><label class="field"><span>${t.enter.email}</span><input type="email" name="email" autocomplete="email" required maxlength="254"></label><button class="way">${letter}<span>${t.enter.send}</span></button></form>
    <form data-code hidden><label class="field"><span>${t.enter.code}</span><input name="code" inputmode="numeric" autocomplete="one-time-code" required maxlength="7"></label><button class="button button--main button--wide">${t.enter.go}</button></form>`
    }
    ${others && html`<p class="or"><span>${t.enter.or}</span></p>`}
    <button type="button" class="${others ? 'way' : 'button button--main button--wide'}" data-passkey="new">${key}<span>${t.enter.create}</span></button>
    <p class="hint">${t.enter.note}</p>
    <button type="button" class="button button--wide" data-passkey="in">${t.enter.have}</button>
    <p class="problem" data-old hidden>${t.enter.old}</p>
    <div data-turnstile></div>
    <noscript><p class="problem">${t.enter.old}</p></noscript>
  </div>
</div>`,
  );
}

/** Few visits make a sad number: until there are ten, what one can do about it is said instead. */
const FEW = 10;
const totals = (t: Dict, locale: Locale, { views, clicks }: Seen): Raw =>
  html`<section class="seen"${views >= FEW && raw(' aria-labelledby="seen-title"')}>
  ${
    views < FEW
      ? html`<p class="seen__few">${t.form.seen.few}</p>`
      : html`<h2 id="seen-title">${t.form.seen.title}</h2>
  <dl><div><dt>${t.form.seen.views}</dt><dd>${views.toLocaleString(TAGS[locale])}</dd></div><div><dt>${t.form.seen.clicks}</dt><dd>${clicks.toLocaleString(TAGS[locale])}</dd></div></dl>`
  }
  <button type="button" class="button" data-share hidden>${share}<span>${t.profile.share}</span></button>
  ${views >= FEW && html`<p class="hint">${t.form.seen.note}</p>`}
</section>`;

export function mePage(view: View, profile: Profile | null, hasPasskey: boolean, visits: Seen | null = null): string {
  const { locale } = view;
  const t = words(locale);
  const f = t.form;
  const links = profile ? (JSON.parse(profile.links) as string[]) : [];
  const [before = '', after = ''] = f.agree.split('{rules}');
  const field = (key: string, label: string, control: Raw, hint = '') =>
    html`<div class="field" data-field="${key}"><label for="f-${key}">${label}</label>${control}${hint && html`<p class="hint" id="h-${key}">${hint}</p>`}<p class="problem" id="e-${key}" hidden></p></div>`;
  const color: Sleeve = profile?.sleeve ?? 'cobalt';
  const kind = profile?.kind ?? KINDS[0];
  const art = profile?.art || FIRST[kind];
  return layout(
    view,
    { title: `${profile ? f.again : f.first} | Vitrine Melodraft`, kind: 'me', index: false },
    html`<div class="me">
  <h1>${profile ? f.again : f.first}</h1>
  ${profile && profile.state !== 'public' && html`<p class="notice">${stateNote(t, profile)}</p>`}
  <div class="done" data-done tabindex="-1" hidden><p data-done-text></p><a class="button button--main" data-done-link href="${profile ? path(locale, `p/${profile.slug}`) : ''}">${f.see}</a><button type="button" class="button" data-share hidden>${t.profile.share}</button>${story(t)}</div>
  ${visits && totals(t, locale, visits)}
  <div class="me__desk">
  <aside class="me__preview" aria-label="${f.preview}"><p class="hint">${f.preview}</p><div class="tile" data-preview><span class="tile__picture${profile?.photo ? ' tile__picture--photo' : ''}"><img src="${profile?.photo ? photoUrl(profile) : artUrl(art, color)}" alt="" width="640" height="640"></span><div class="tag"><div><h2>${profile?.name ?? f.name}</h2><p></p></div>${starIcon}</div></div></aside>
  <form class="me__form" method="post" action="/api/profile" enctype="multipart/form-data" data-profile novalidate>
    <div class="field" data-field="photo"><span class="label" id="l-photo">${f.photo}</span>
      <div class="pick"><label class="button"><input type="file" name="picture" accept="image/*" class="sr-only" aria-describedby="h-photo">${f.pick}</label><button type="button" class="button" data-photo-remove${!profile?.photo && raw(' hidden')}>${f.remove}</button></div>
      <div class="frame" data-frame hidden><canvas width="720" height="720" tabindex="0" role="img" aria-label="${f.frame.label}" aria-describedby="h-frame"></canvas>
        <p class="hint" id="h-frame">${f.frame.hint}</p>
        <label class="frame__zoom"><span>${f.frame.zoom}</span><input type="range" min="0" max="100" step="any" value="0" autocomplete="off"></label>
        <p class="frame__few" data-frame-few role="status" hidden>${f.frame.few}</p></div>
      <p class="hint" id="h-photo">${f.photoHint}</p><p class="problem" id="e-photo" hidden></p></div>
    <div class="drawing" data-drawing${!!profile?.photo && raw(' hidden')}>
      <fieldset><legend>${f.art}</legend><div class="arts">${ARTS.map((a) => html`<label class="art"><input type="radio" name="art" value="${a}"${a === art && raw(' checked')}><img src="${artUrl(a, color)}" alt="" width="800" height="1000"><span>${f.arts[a]}</span></label>`)}</div></fieldset>
      <fieldset><legend>${f.sleeve}</legend><div class="colors">${SLEEVES.map((c) => html`<label class="color ink-${c}"><input type="radio" name="sleeve" value="${c}"${c === color && raw(' checked')}><span class="sr-only">${f.sleeves[c]}</span></label>`)}</div></fieldset>
    </div>
    ${field('name', f.name, html`<input id="f-name" name="name" required maxlength="${MAX.name}" autocomplete="name" value="${profile?.name ?? ''}">`)}
    <div class="pair">
    ${field('kind', f.kind, html`<select id="f-kind" name="kind" required>${KINDS.map((kind) => html`<option value="${kind}" data-art="${FIRST[kind]}"${profile?.kind === kind && raw(' selected')}>${t.kinds[kind][0]}</option>`)}</select>`)}
    ${field('city', f.city, html`<input id="f-city" name="city" maxlength="${MAX.city}" autocomplete="address-level2" value="${profile?.city ?? ''}">`)}
    </div>
    <label class="check"><input type="checkbox" name="online" value="1"${profile?.online ? raw(' checked') : ''}><span>${f.online}</span></label>
    ${field('phrase', f.phrase, html`<textarea id="f-phrase" name="phrase" rows="5" required aria-describedby="h-phrase c-phrase">${profile?.phrase ?? ''}</textarea><p class="count" id="c-phrase" data-most="${MAX.phrase}">${[...(profile?.phrase ?? '')].length} / ${MAX.phrase.toLocaleString(TAGS[locale])}</p>`, f.phraseHint)}
    <fieldset class="field"><legend>${f.links}</legend><p class="hint" id="h-links">${f.linksHint}</p>
      ${[0, 1, 2, 3].map((i) => html`<div data-field="link${i}"><input id="f-link${i}" name="link" inputmode="url" autocapitalize="none" spellcheck="false" maxlength="${MAX.link}" aria-label="${f.links} ${i + 1}" aria-describedby="h-links" placeholder="${['instagram.com/…', 'youtube.com/@…', 'wa.me/…', 'https://…'][i]!}" value="${links[i] ?? ''}"><p class="problem" id="e-link${i}" hidden></p></div>`)}</fieldset>
    ${field('lang', f.lang, html`<select id="f-lang" name="lang">${LOCALES.map((l) => html`<option value="${l}"${(profile?.lang ?? locale) === l && raw(' selected')}>${NAMES[l]}</option>`)}</select>`)}
    ${!profile && html`<div data-field="agree"><label class="check"><input type="checkbox" name="agree" value="1" id="f-agree" required><span>${before}<a href="${path(locale, 'rules')}" target="_blank">${within(locale, t.footer.rules)}</a>${after}</span></label><p class="problem" id="e-agree" hidden></p></div>`}
    <p class="problem" data-problem role="alert" hidden></p>
    <button class="button button--main button--wide" data-save="${f.save}">${profile ? f.save : f.publish}</button>
  </form>
  </div>
  <section class="account"><h2>${f.account}</h2>
    <div class="account__do">
    ${profile && (profile.state === 'public' || profile.state === 'hidden') && html`<form method="post" action="/api/show"><input type="hidden" name="on" value="${profile.state === 'hidden' ? 1 : 0}"><input type="hidden" name="back" value="${path(locale, 'me')}"><button class="button">${profile.state === 'hidden' ? f.show : f.hide}</button></form>`}
    ${hasPasskey && html`<button type="button" class="button" data-passkey="add">${f.addPasskey}</button>`}
    <form method="post" action="/api/leave"><input type="hidden" name="back" value="${path(locale)}"><button class="button">${f.signOut}</button></form>
    </div>
    <p class="problem" data-passkey-note role="status" hidden></p>
    <details class="erase"><summary>${f.erase}</summary><form method="post" action="/api/erase"><p>${f.eraseAsk}</p><input type="hidden" name="back" value="${path(locale)}"><button class="button button--main">${f.eraseYes}</button></form></details>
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
    html`<div class="message"><h1>${title}</h1><p>${lead}</p><a class="button button--main" href="${path(view.locale)}">${t.profile.home}</a></div>`,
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
  const state = { public: 'No ar', hidden: 'Escondido pela própria pessoa', blocked: 'Oculto por você' }[profile.state];
  const hidden = html`<input type="hidden" name="p" value="${link.p}"><input type="hidden" name="e" value="${link.e}"><input type="hidden" name="s" value="${link.s}">`;
  return layout(
    view,
    { title: 'Decidir | Vitrine Melodraft', kind: 'narrow', index: false, quiet: true },
    html`<article class="insert"><h1>${profile.name}</h1><p class="insert__lead">${state}</p>
  ${image && html`<img class="insert__photo" src="${image}" alt="" width="320" height="320">`}
  <section><h2>O perfil</h2><p>${words('pt-br').kinds[profile.kind][0]}, ${where(words('pt-br'), profile)}</p><p>${profile.phrase}</p><ul>${(JSON.parse(profile.links) as string[]).map((href) => html`<li>${href}</li>`)}</ul></section>
  <section><h2>Denúncias em aberto: ${reports.length}</h2><ul>${reports.map((r) => html`<li><strong>${r.label}</strong>${r.detail && html`: ${r.detail}`}</li>`)}</ul></section>
  <form class="decide" method="post" action="/decidir">${hidden}
    <button class="button button--main" name="verdict" value="hide">Ocultar o perfil</button>
    <button class="button" name="verdict" value="keep">Manter no ar</button>
    <button class="button" name="verdict" value="ban">Banir a pessoa</button>
  </form>
  <p class="hint">Nada sai do ar sem você. Manter: encerra estas denúncias, e as mesmas pessoas não conseguem denunciar este perfil de novo. Banir: oculta e fecha a conta; "Manter" desfaz.</p>
  <section><h2>Cadastros novos</h2><p>${closed ? 'Estão fechados.' : 'Estão abertos.'}</p><form class="decide" method="post" action="/decidir">${hidden}<button class="button" name="verdict" value="${closed ? 'open' : 'close'}">${closed ? 'Abrir cadastros' : 'Fechar cadastros'}</button></form></section>
</article>`,
  );
}
