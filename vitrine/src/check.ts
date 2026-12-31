// What a person may write in a profile, checked on the server whatever the page did before.
import { FIRST } from './art';
import { ARTS, KINDS, SLEEVES, type Art, type Kind, type Sleeve } from './env';
import { Refusal } from './http';
import { LOCALES, type Locale } from './i18n';

export interface Draft {
  name: string;
  kind: Kind;
  city: string;
  online: boolean;
  phrase: string;
  lang: Locale;
  sleeve: Sleeve;
  art: Art;
  links: string[];
}

export const MAX = { name: 48, city: 60, phrase: 1000, link: 200, links: 4 };

// Words with no place in a music directory, whole words only and without accents. Short on purpose: a report catches
// the rest, and a list that is too eager would refuse honest people ("pianista acompanhante").
const BANNED = [
  'porn', 'porno', 'pornografia', 'pornography', 'xxx', 'nudes', 'onlyfans', 'privacy.com.br', 'escort', 'escorts', 'camgirl', 'webcam sex',
  'garota de programa', 'garotas de programa', 'prostituta', 'puta', 'putas', 'hentai', 'casino', 'cassino', 'bet365', 'jogo do tigrinho',
  'viagra', 'cialis', 'cocaina', 'cocaine', 'buy followers', 'comprar seguidores', 'forex', 'renda extra garantida', 'dinheiro facil',
  'nigger', 'niggers', 'faggot', 'faggots', 'kike', 'macaco preto', 'viado', 'heil hitler', 'nazi', 'nazista', 'hure', 'schlampe', 'salope',
  'maricon', 'follar',
];
const BANNED_CJK = ['援交', '援助交際', '风俗店', '裸聊', '赌博', '博彩', '色情', '約炮', '约炮', 'ポルノ', '出会い系', '无码', '無修正'];
const BAD_HOSTS = /(^|\.)(onlyfans\.com|fansly\.com|privacy\.com\.br|pornhub\.com|xvideos\.com|bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|rebrand\.ly|shorturl\.at|grabify\.link)$/;

export const fold = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .trim();

export function rude(text: string): boolean {
  const padded = ` ${fold(text)} `;
  return BANNED.some((word) => padded.includes(` ${word} `)) || BANNED_CJK.some((word) => text.includes(word));
}

/** One line of plain text: no control marks, no invisible ones that turn a name around, no pile of accents. */
export const clean = (value: unknown): string =>
  (typeof value === 'string' ? value : '')
    .normalize('NFC')
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, ' ')
    .replace(/[\u00AD\u061C\u180E\u200B\u200E\u200F\u202A-\u202E\u2060-\u206F\uFEFF\p{Co}\p{Cn}\p{Cs}]/gu, '')
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')
    .trim();

/** The same with its paragraphs: one empty line at most between two, and no more lines than a profile can take. */
export const lines = (value: unknown): string => {
  const rows = (typeof value === 'string' ? value : '').split(/\r\n?|\n/).map(clean).join('\n').trim().replace(/\n{3,}/g, '\n\n').split('\n');
  return [...rows.slice(0, 30), rows.slice(30).filter(Boolean).join(' ')].join('\n').trim();
};

const long = (text: string): number => [...text].length;

export function link(value: string): string | null {
  const text = value.trim();
  if (!text || text.length > MAX.link) return null;
  const typed = /^[a-z][a-z0-9+.-]*:/i.test(text) && !/^[^/:]+\.[a-z]{2,}:\d/i.test(text) ? text : `https://${text}`;
  let url: URL;
  try {
    url = new URL(typed);
  } catch {
    return null;
  }
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.toLowerCase();
  // A name with a dot, never a number: no address of a house's own network.
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z][a-z0-9-]+$/.test(host) || BAD_HOSTS.test(host) || url.href.length > MAX.link) return null;
  return url.href;
}

export function draft(form: FormData): Draft {
  const wrong: Record<string, string> = {};
  const text = (key: 'name' | 'city' | 'phrase', required: boolean): string => {
    const value = (key === 'phrase' ? lines : clean)(form.get(key));
    if (required && !value) wrong[key] = 'required';
    else if (long(value) > MAX[key]) wrong[key] = 'long';
    else if (/https?:|www\./i.test(value)) wrong[key] = 'link_in_text';
    else if (rude(value)) wrong[key] = 'words';
    return value;
  };
  const name = text('name', true);
  if (name && !/[\p{L}\p{N}]/u.test(name)) wrong.name = 'required';
  const online = form.get('online') === '1';
  const city = text('city', !online);
  const phrase = text('phrase', true);
  const kind = form.get('kind') as Kind;
  if (!KINDS.includes(kind)) wrong.kind = 'required';
  const given = form.get('lang') as Locale;
  const color = form.get('sleeve') as Sleeve;
  const drawing = form.get('art') as Art;
  const links: string[] = [];
  form
    .getAll('link')
    .slice(0, MAX.links)
    .forEach((value, i) => {
      if (typeof value !== 'string' || !value.trim()) return;
      const good = link(value);
      if (!good) wrong[`link${i}`] = 'link';
      else if (!links.includes(good)) links.push(good);
    });
  if (Object.keys(wrong).length) throw new Refusal(422, 'fields', wrong);
  return {
    name,
    kind,
    city,
    online,
    phrase,
    lang: LOCALES.includes(given) ? given : 'en',
    sleeve: SLEEVES.includes(color) ? color : 'cobalt',
    art: ARTS.includes(drawing) ? drawing : FIRST[kind],
    links,
  };
}

/** The address of a profile: the name in plain letters, or nothing when it has none (a Japanese name). */
export const slugOf = (name: string): string =>
  fold(name.replace(/ß/g, 'ss').replace(/[øØ]/g, 'o').replace(/[æÆ]/g, 'ae').replace(/[łŁ]/g, 'l'))
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');

/** In bytes: the large photo, for the profile, and the small one, for the wall (src/client/frame.ts draws both). */
export const PHOTO_BYTES = { large: 480_000, small: 150_000 };
const PHOTO_SIDE = { large: 1280, small: 640 };

/**
 * The photo arrives already small and redrawn by the page, which leaves out what a camera writes in it (the place, by
 * GPS). Here it is only accepted if that is so: a WebP or a JPEG, small, with no such notes inside.
 */
export function photo(bytes: Uint8Array, size: 'large' | 'small' = 'large'): 'image/webp' | 'image/jpeg' {
  const bad = () => new Refusal(422, 'fields', { photo: 'photo' });
  if (bytes.length > PHOTO_BYTES[size] || bytes.length < 64) throw bad();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  // (each part that tells a size has to fit: a small one after a huge one would hide it)
  const fits = (w: number, h: number) => w >= 32 && h >= 32 && w <= PHOTO_SIDE[size] && h <= PHOTO_SIDE[size];
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') {
    let at = 12;
    let sides: [number, number] | null = null;
    while (at + 8 <= bytes.length) {
      const kind = tag(at);
      const length = view.getUint32(at + 4, true);
      const body = at + 8;
      if (body + length > bytes.length) throw bad();
      if (!['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP'].includes(kind)) throw bad();
      if (sides && kind.startsWith('VP8')) throw bad();
      if (kind === 'VP8X') {
        const side = (from: number) => 1 + (view.getUint16(from, true) | (bytes[from + 2]! << 16));
        if (length !== 10 || !fits(side(body + 4), side(body + 7))) throw bad();
      }
      if (kind === 'VP8 ' && length > 10) sides = [view.getUint16(body + 6, true) & 0x3fff, view.getUint16(body + 8, true) & 0x3fff];
      if (kind === 'VP8L' && length > 5) {
        const bits = view.getUint32(body + 1, true);
        sides = [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
      }
      at = body + length + (length & 1);
    }
    if (!sides || !fits(...sides)) throw bad();
    return 'image/webp';
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let at = 2;
    while (at + 4 <= bytes.length) {
      if (bytes[at] !== 0xff) throw bad();
      const marker = bytes[at + 1]!;
      const length = view.getUint16(at + 2);
      if (length < 2 || at + 2 + length > bytes.length) throw bad();
      // APP1 (EXIF, XMP), APP13 (IPTC) and comments are where a camera and a program write about the person.
      if (marker === 0xe1 || marker === 0xed || marker === 0xfe) throw bad();
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        if (length < 8 || !fits(view.getUint16(at + 7), view.getUint16(at + 5))) throw bad();
        return 'image/jpeg';
      }
      if (marker === 0xda) throw bad();
      at += 2 + length;
    }
  }
  throw bad();
}
