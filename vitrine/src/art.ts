// The drawings for whoever has no photo: one for each kind of music, printed in the profile's own color. Drawn for the
// Vitrine, in the inks of DESIGN.md. Served as pictures (/art/violin-wine.svg), so a photo and a drawing work the same.
import { ARTS, SLEEVES, type Art, type Kind, type Sleeve } from './env';

/** The ground, its darker shape, the two inks of the drawing and its lines. */
interface Print {
  bg: string;
  far: string;
  a: string;
  b: string;
  l: string;
}
const INK = '#0d1120', CREAM = '#eeeae0', COBALT = '#1f3e9e', WINE = '#7c1f38', GREEN = '#1c5a45', MUSTARD = '#e2ae35', SKY = '#d2dbf4';
const PRINT: Record<Sleeve, Print> = {
  cobalt: { bg: COBALT, far: '#19338a', a: CREAM, b: MUSTARD, l: INK },
  wine: { bg: WINE, far: '#6a182c', a: CREAM, b: MUSTARD, l: INK },
  green: { bg: GREEN, far: '#164a35', a: MUSTARD, b: CREAM, l: INK },
  mustard: { bg: MUSTARD, far: '#d39d22', a: WINE, b: CREAM, l: INK },
  cream: { bg: '#e6e0d1', far: '#d9d1bd', a: COBALT, b: WINE, l: INK },
  sky: { bg: SKY, far: '#bdcaed', a: COBALT, b: MUSTARD, l: INK },
  ink: { bg: INK, far: '#1a2036', a: SKY, b: MUSTARD, l: COBALT },
};
const range = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => f(i)).join('');
const BODY = 'M0-110C45-110 70-85 66-55C63-35 44-30 42-8C40 14 66 18 78 52C92 98 60 130 0 130C-60 130-92 98-78 52C-66 18-40 14-42-8C-44-30-63-35-66-55C-70-85-45-110 0-110Z';
const GUITAR = 'M0-92C50-92 74-64 68-30C64-8 62 0 74 22C102 72 86 142 0 142C-86 142-102 72-74 22C-62 0-64-8-68-30C-74-64-50-92 0-92Z';
const DRAW: Record<Art, (c: Print) => string> = {
  violin: (c) => `<g transform="translate(196 300) rotate(24) scale(1.42)"><path d="${BODY}" fill="${c.a}"/><path d="${BODY}" fill="none" stroke="${c.l}" stroke-width="3" transform="scale(.9)"/>
    <path d="M-34 22c10-6 12 6 6 16s-6 22 4 18M34 22c-10-6-12 6-6 16s6 22-4 18" fill="none" stroke="${c.l}" stroke-width="5" stroke-linecap="round"/>
    <path d="M-8-226H8L13 12H-13Z" fill="${c.l}"/><circle cy="-238" r="17" fill="${c.a}"/><circle cy="-238" r="7" fill="${c.l}"/><path d="M-26-212h52M-26-194h52" stroke="${c.b}" stroke-width="8" stroke-linecap="round"/>
    <path d="M-12 66H12L8 122H-8Z" fill="${c.l}"/><rect x="-26" y="40" width="52" height="7" rx="3" fill="${c.b}"/>${range(4, (i) => `<path d="M${-6 + i * 4}-224V70" stroke="${c.a}" stroke-width="1.3"/>`)}</g>
    <g transform="translate(250 250) rotate(-38)"><path d="M-8-300V300" stroke="${c.b}" stroke-width="9" stroke-linecap="round"/><path d="M8-280V262" stroke="${c.a}" stroke-width="4"/><rect x="-14" y="250" width="28" height="30" rx="4" fill="${c.l}"/></g>`,
  guitar: (c) => `<g transform="translate(182 318) rotate(28) scale(1.5)"><path d="${GUITAR}" fill="${c.a}"/><path d="${GUITAR}" fill="none" stroke="${c.l}" stroke-width="3" transform="scale(.92)"/><circle cy="8" r="31" fill="${c.b}"/><circle cy="8" r="25" fill="${c.l}"/>
    <path d="M-12-300H12V-4H-12Z" fill="${c.l}"/>${range(9, (i) => `<path d="M-12 ${-250 + i * 26}H12" stroke="${c.b}" stroke-width="2"/>`)}<rect x="-38" y="82" width="76" height="13" rx="4" fill="${c.l}"/>${range(6, (i) => `<path d="M${-8 + i * 3.2}-300V88" stroke="${c.b}" stroke-width="1"/>`)}</g>`,
  piano: (c) => `<g transform="translate(200 270) rotate(-16)">${range(9, (i) => `<rect x="${-330 + i * 74}" y="-190" width="70" height="420" rx="8" fill="${i === 5 ? c.b : c.a}"/>`)}${[0, 1, 3, 4, 5, 7].map((i) => `<rect x="${-279 + i * 74}" y="-196" width="44" height="258" rx="6" fill="${c.l}"/>`).join('')}<rect x="-360" y="-250" width="720" height="66" fill="${c.b}"/></g>`,
  drum: (c) => `<circle cx="312" cy="118" r="98" fill="${c.b}"/><circle cx="312" cy="118" r="80" fill="${c.a}"/><circle cx="312" cy="118" r="26" fill="${c.b}"/><circle cx="176" cy="312" r="176" fill="${c.l}"/><circle cx="176" cy="312" r="158" fill="${c.a}"/><circle cx="176" cy="312" r="158" fill="none" stroke="${c.b}" stroke-width="10"/><circle cx="176" cy="312" r="58" fill="${c.b}"/>
    ${range(8, (i) => `<rect x="-9" y="-188" width="18" height="30" rx="5" fill="${c.b}" transform="translate(176 312) rotate(${i * 45 + 20})"/>`)}<g stroke="${c.l}" stroke-width="15" stroke-linecap="round"><path d="M402 236L206 292M330 500L214 346"/></g><circle cx="204" cy="293" r="14" fill="${c.l}"/><circle cx="212" cy="344" r="14" fill="${c.l}"/>`,
  mic: (c) => `<path d="M238 520C300 440 150 430 96 520" fill="none" stroke="${c.b}" stroke-width="14"/><g transform="translate(226 176) rotate(34) scale(1.12)"><path d="M-44 88H44L26 330H-26Z" fill="${c.l}"/><rect x="-54" y="66" width="108" height="30" rx="8" fill="${c.b}"/><rect x="-9" y="150" width="18" height="46" rx="9" fill="${c.b}"/><path d="M-84 0a84 84 0 0 1 168 0c0 34-14 56-30 70H-54C-70 56-84 34-84 0Z" fill="${c.a}"/>${range(6, (i) => `<path d="M${-62 + i * 25}-${[54, 74, 82, 82, 74, 52][i]}V66" stroke="${c.l}" stroke-width="2.5"/>`)}${range(5, (i) => `<path d="M-${[70, 82, 83, 76, 62][i]} ${-46 + i * 25}H${[70, 82, 83, 76, 62][i]}" stroke="${c.l}" stroke-width="2.5"/>`)}</g>`,
  trumpet: (c) => `<g transform="translate(214 262) rotate(-24) scale(.93)"><g fill="none" stroke="${c.a}" stroke-width="17"><path d="M-70 0H168M-30 0H92a42 42 0 0 1 0 84H-24a42 42 0 0 1 0-84"/></g><path d="M-196-92C-150-24-120-9-60-9V9C-120 9-150 24-196 92Z" fill="${c.a}"/><ellipse cx="-196" rx="15" ry="94" fill="${c.b}"/><path d="M160-13h26l12-9v44l-12-9h-26Z" fill="${c.b}"/>${range(3, (i) => `<rect x="${2 + i * 28}" y="-34" width="21" height="138" rx="5" fill="${c.l}"/><rect x="${8 + i * 28}" y="-${[58, 48, 58][i]}" width="9" height="26" fill="${c.b}"/><rect x="${2 + i * 28}" y="-${[66, 56, 66][i]}" width="21" height="11" rx="5" fill="${c.b}"/>`)}</g>`,
  accordion: (c) => `<g transform="translate(200 520) scale(.62)">${range(13, (i) => `<rect x="-17" y="-600" width="36" height="300" fill="${i % 2 ? c.a : c.l}" transform="rotate(${-21.6 + i * 3.6})"/>`)}<g transform="rotate(-31)"><rect x="-54" y="-612" width="92" height="324" rx="14" fill="${c.a}"/>${range(5, (r) => range(3, (k) => `<circle cx="${-32 + k * 24}" cy="${-576 + r * 60 + k * 8}" r="8" fill="${c.b}"/>`))}</g><g transform="rotate(31)"><rect x="-38" y="-612" width="108" height="324" rx="14" fill="${c.a}"/>${range(8, (i) => `<rect x="12" y="${-600 + i * 38}" width="66" height="34" rx="4" fill="${c.b}"/>`)}${[0, 1, 3, 4, 5].map((i) => `<rect x="12" y="${-576 + i * 38}" width="38" height="20" rx="3" fill="${c.l}"/>`).join('')}</g></g>`,
  flute: (c) => `<g transform="translate(200 250) rotate(-52)"><rect x="-340" y="-74" width="680" height="44" rx="22" fill="${c.b}"/><rect x="-340" y="12" width="680" height="58" rx="29" fill="${c.a}"/>${range(7, (i) => `<circle cx="${-120 + i * 48}" cy="41" r="${i % 3 === 2 ? 13 : 18}" fill="${c.l}"/><circle cx="${-120 + i * 48}" cy="41" r="6" fill="${c.a}"/>`)}<rect x="-190" y="4" width="16" height="74" fill="${c.b}"/><rect x="212" y="4" width="16" height="74" fill="${c.b}"/>${range(4, (i) => `<circle cx="${-60 + i * 62}" cy="-52" r="11" fill="${c.l}"/>`)}</g>`,
  pandeiro: (c) => `<circle cx="206" cy="262" r="184" fill="${c.a}"/><circle cx="206" cy="262" r="146" fill="${c.b}"/><circle cx="206" cy="262" r="134" fill="${c.bg}"/>${range(7, (i) => `<g transform="translate(206 262) rotate(${i * 51.4 + 10})"><rect x="-37" y="-181" width="74" height="33" rx="6" fill="${c.l}"/><rect x="-28" y="-188" width="10" height="46" rx="5" fill="${c.b}"/><rect x="-5" y="-190" width="10" height="50" rx="5" fill="${c.b}"/><rect x="18" y="-188" width="10" height="46" rx="5" fill="${c.b}"/></g>`)}<path d="M130 262a76 76 0 0 1 152 0" fill="none" stroke="${c.a}" stroke-width="10"/><circle cx="206" cy="262" r="30" fill="${c.a}"/>`,
  score: (c) => `<g transform="translate(0 40) rotate(-9 200 220)">${range(5, (i) => `<path d="M-60 ${120 + i * 44}C60 ${60 + i * 44} 140 ${190 + i * 44} 250 ${120 + i * 44}S420 ${90 + i * 44} 480 ${130 + i * 44}" fill="none" stroke="${c.a}" stroke-width="6"/>`)}<g fill="${c.l}"><ellipse cx="92" cy="258" rx="33" ry="24" transform="rotate(-22 92 258)"/><ellipse cx="206" cy="226" rx="33" ry="24" transform="rotate(-22 206 226)"/><path d="M112 250V92L238 54V218H226V104L124 134V250Z"/></g><ellipse cx="330" cy="190" rx="33" ry="24" transform="rotate(-22 330 190)" fill="${c.b}"/><path d="M356 182V20" stroke="${c.b}" stroke-width="12"/></g>`,
  luthier: (c) => `<g transform="translate(200 270) rotate(-12) scale(1.75)"><path d="${BODY}" fill="${c.b}"/><path d="${BODY}" fill="${c.bg}" transform="scale(.84)"/><path d="${BODY}" fill="none" stroke="${c.a}" stroke-width="5" transform="scale(1.13)" stroke-dasharray="12 8"/><path d="M-26 22c10-6 12 6 6 16s-6 22 4 18M26 22c-10-6-12 6-6 16s6 22-4 18" fill="none" stroke="${c.a}" stroke-width="6" stroke-linecap="round"/><path d="M0-124V146" stroke="${c.a}" stroke-width="2.5"/></g><g transform="translate(318 112) rotate(38)"><rect x="-17" y="-120" width="34" height="116" rx="14" fill="${c.a}"/><path d="M-13 0H13V96L0 124L-13 104Z" fill="${c.l}"/><rect x="-17" y="-10" width="34" height="16" fill="${c.b}"/></g>`,
  studio: (c) => `<g transform="rotate(-8 200 250)">${range(6, (i) => `<rect x="${-6 + i * 74}" y="40" width="16" height="430" rx="8" fill="${c.l}"/><rect x="${-6 + i * 74}" y="${[250, 150, 300, 110, 220, 180][i]}" width="16" height="${470 - [250, 150, 300, 110, 220, 180][i]!}" rx="8" fill="${c.b}"/><rect x="${-26 + i * 74}" y="${[214, 114, 264, 74, 184, 144][i]}" width="56" height="78" rx="12" fill="${c.a}"/><rect x="${-26 + i * 74}" y="${[250, 150, 300, 110, 220, 180][i]}" width="56" height="6" fill="${INK}"/>`)}</g>`,
  disc: (c) => `<circle cx="236" cy="268" r="206" fill="${c.l}"/>${range(6, (i) => `<circle cx="236" cy="268" r="${96 + i * 18}" fill="none" stroke="${c.a}" stroke-opacity=".34" stroke-width="2"/>`)}<circle cx="236" cy="268" r="80" fill="${c.b}"/><circle cx="236" cy="268" r="13" fill="${c.bg}"/><g transform="translate(66 74) rotate(24)"><circle r="34" fill="${c.a}"/><rect x="-8" y="0" width="16" height="230" fill="${c.a}"/><rect x="-18" y="214" width="36" height="58" rx="6" fill="${c.a}"/></g>`,
  voices: (c) => `${([[70, 214, c.b, 1], [330, 200, c.b, 1], [200, 150, c.a, 1.12], [118, 330, c.a, 1.2], [286, 326, c.b, 1.2]] as const).map(([x, y, f, s], i) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-92 240C-92 110-50 74 0 74S92 110 92 240Z" fill="${i % 2 ? c.l : f}"/><circle r="58" fill="${f}" stroke="${c.bg}" stroke-width="6"/><ellipse cy="20" rx="15" ry="${[17, 11, 20, 14, 19][i]}" fill="${c.l}"/><path d="M-32-10q9-9 18 0M14-10q9-9 18 0" fill="none" stroke="${c.l}" stroke-width="6" stroke-linecap="round"/></g>`).join('')}`,
};
const BACK: ((c: Print) => string)[] = [
  (c) => `<circle cx="330" cy="120" r="230" fill="${c.far}"/>`,
  (c) => `<path d="M-4000 2620L4000 -1980V6000H-4000Z" fill="${c.far}"/>`,
  (c) => `<circle cx="60" cy="470" r="300" fill="${c.far}"/>`,
  (c) => `<path d="M190 -4000H4000V4000H190Z" fill="${c.far}"/>`,
];

/** What a profile shows until its owner chooses. */
export const FIRST: Record<Kind, Art> = {
  musician: 'violin',
  band: 'accordion',
  teacher: 'guitar',
  school: 'piano',
  composer: 'score',
  luthier: 'luthier',
  studio: 'studio',
  shop: 'disc',
};
export const artUrl = (art: Art, sleeve: Sleeve): string => `/art/${art}-${sleeve}.svg`;

/** The picture of "violin-wine.svg", or nothing when there is no such drawing or color. */
export function draw(file: string): string | null {
  const [, art, sleeve] = /^([a-z]+)-([a-z]+)\.svg$/.exec(file) ?? [];
  const at = ARTS.indexOf(art as Art);
  if (at < 0 || !SLEEVES.includes(sleeve as Sleeve)) return null;
  const c = PRINT[sleeve as Sleeve];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 400 500"><path fill="${c.bg}" d="M0 0h400v500H0z"/>${BACK[at % BACK.length]!(c)}${DRAW[art as Art](c)}</svg>`;
}
