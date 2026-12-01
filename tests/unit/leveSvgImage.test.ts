// An SVG image as paths in the PDF and the SVG (item L4s of docs/LEVE.md): svgImage.ts reads the file as QSvgHandler
// does, and the exports write its shapes as the desktop's QSvgRenderer paints them.
import { beforeAll, describe, expect, it } from 'vitest';
import { pixmapRect, qimageDpi, withPainterFont, type DrawFont, type DrawPage } from '../../leve/src/draw';
import type { HbFont } from '../../leve/src/hb';
import type { ExportFace } from '../../leve/src/pdf';
import { svgImagesOf, writePdf } from '../../leve/src/pdf';
import { charAttributes } from '../../leve/src/qtLineBreak';
import { writeSvg } from '../../leve/src/svg';
import { drawnAsQt, drawnBounds, loadLineBreaks, qtBounds, readSvgImage, textAreasAsPaths, unclipped } from '../../leve/src/svgImage';
import { layerRect, tiledAt, type PatternTileAt } from '../../leve/src/svgLayer';
import { colorMatrixOf, qtFilter, type FilterAt, type Pixels } from '../../leve/src/svgFilter';

// With an Indic character written by number, so the Indic forms come too (item L4z4).
// (measuring: also Segoe UI's kerning, item L4t7)
beforeAll(() => loadLineBreaks('<textArea>&#x915;</textArea>', true));

describe('charAttributes (QUnicodeTools, item L4z)', () => {
  /** The text with a | at each line break opportunity. */
  const breaks = (text: string) => {
    const a = charAttributes(text);
    return [...text].map((c, i) => (a.lineBreak[i] ? '|' : '') + c).join('');
  };
  it('breaks as Qt 6.10 with its Unicode 16 tables', () => {
    expect(breaks('well-known and/or 50% $5 x-1 -1')).toBe('well-|known |and/|or |50% |$5 |x-1 |-1');
    expect(breaks('a+b|c}d{e (a)(b) Wow!Great')).toBe('a+b||c}|d{e |(a)|(b) |Wow!|Great');
    expect(breaks('“quoted” it\'s "q"')).toBe('“quoted” |it\'s |"q"');
    // Ideographs break between themselves, not before a closing mark (CL); Hangul as letters, so only at spaces here
    // (Qt's HangulLineBreakTailoring).
    expect(breaks('中文字。ab한국어 말')).toBe('中|文|字。|ab한국어 |말');
    expect(breaks('a\u00a0b—c')).toBe('a\u00a0b|—|c');
  });
  it('keeps a letter and its combining marks one grapheme, and marks white space as QChar::isSpace', () => {
    const a = charAttributes('e\u0301x \u00a0\u3000');
    expect([...a.graphemeBoundary]).toEqual([1, 0, 1, 1, 1, 1, 1]);
    // After a space, before the no-break space.
    expect([...a.lineBreak.slice(0, 6)]).toEqual([0, 0, 0, 0, 1, 0]);
    expect([...a.whiteSpace]).toEqual([0, 0, 0, 1, 1, 1, 0]);
  });
});

// tests/fixtures/canvas/svg-image.mscz's first picture, its root as the engine gives it (leveimages.cpp).
const FIXTURE = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="400" height="150" viewBox="0 0 400 150" preserveAspectRatio="none">
  <rect x="5" y="5" width="390" height="140" fill="#2050c0" stroke="#000000" stroke-width="10"/>
  <circle cx="100" cy="75" r="50" fill="#ff8020"/>
  <path d="M200 20 L380 130 L200 130 Z" fill="#20a040"/>
</svg>`;

const svgOf = (body: string, box = '0 0 100 100') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>`;
const base64 = (text: string) => btoa(text);

/** A page with only the image, at (100, 200) and 400 × 150 of the state's units, in a state that scales by 2. */
function pageWith(svg: string): DrawPage {
  const pen = { style: 0, color: '#000000', width: 1, capStyle: 0, joinStyle: 0 };
  return {
    a_viewport: [0, 0, 2000000, 2000000],
    states: { 1: { pen, brush: { style: 0, color: '#000000' }, font: { family: 'x', pointSize: 10, weight: 50, italic: false }, transform: [2000, 0, 0, 0, 2000, 0, 0, 0, 1000] } },
    item: { datas: [{ state: 1, pixmaps: [{ point: [100000, 200000], pmSize: [400, 150], data: base64(svg) }] }] },
  };
}

describe('readSvgImage', () => {
  it('reads the fixture as the desktop paints it: the fill, then the stroke, as QPainterPath builds them', () => {
    const image = readSvgImage(FIXTURE)!;
    expect(image.box).toEqual([0, 0, 400, 150]);
    expect(image.shapes.map((s) => [s.fill?.color ?? null, s.stroke?.color ?? null, s.evenOdd])).toEqual([
      ['#2050c0', null, true],
      [null, '#000000', true],
      ['#ff8020', null, true],
      ['#20a040', null, false],
    ]);
    // The desktop's SVG: "M5,5 L395,5 L395,145 L5,145 L5,5" and "M200,20 L380,130 L200,130 L200,20".
    expect(image.shapes[0].elements).toEqual([[0, 5, 5], [1, 395, 5], [1, 395, 145], [1, 5, 145], [1, 5, 5]]);
    expect(image.shapes[3].elements).toEqual([[0, 200, 20], [1, 380, 130], [1, 200, 130], [1, 200, 20]]);
    // "M150,75 C150,102.614 127.614,125 100,125 …"
    expect(image.shapes[2].elements[0]).toEqual([0, 150, 75]);
    expect(image.shapes[2].elements[1][2]).toBeCloseTo(102.614, 3);
    expect(image.shapes[2].elements[3]).toEqual([2, 100, 125]);
    expect(image.shapes[1].stroke).toMatchObject({ width: 10, cap: 'butt', join: 'miter', miterLimit: 4, dashes: [] });
  });

  it('leaves to the pixels what it does not draw', () => {
    expect(readSvgImage(svgOf('<defs><pattern id="p"/></defs><rect width="1" height="1" fill="url(#p)"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<rect width="1" height="1" fill="url(#missing)"/>'))).toBeNull();
    // A text, without fonts (item L4v).
    expect(readSvgImage(svgOf('<text font-family="Edwin" font-size="10">a</text>'))).toBeNull();
    expect(readSvgImage(svgOf('<style>rect[x]{fill:red}</style><rect width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<style>rect:first-child{fill:red}</style><rect width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<style>@media print{rect{fill:red}}</style><rect width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage(svgOf('<foreignObject width="1" height="1"/>'))).toBeNull();
    // An image Qt reads and the browser may draw otherwise (item L4w): an SVG, an icon.
    expect(readSvgImage(svgOf('<image href="data:image/svg+xml,%3Csvg/%3E" width="1" height="1"/>'))).toBeNull();
    expect(readSvgImage('<svg xmlns="http://www.w3.org/2000/svg"><rect width="1" height="1"/></svg>')).toBeNull();
    expect(readSvgImage('not svg')).toBeNull();
  });

  it('inherits paint and multiplies the opacities, per shape as Qt does (a group of several: a layer, item L4w)', () => {
    const image = readSvgImage(
      svgOf(
        '<g fill="red" opacity="0.5" stroke="blue" stroke-width="2"><g style="opacity:.5; fill-opacity: 0.8">' +
          '<rect width="10" height="10"/><circle cx="5" cy="5" r="2" fill="currentColor" color="lime" stroke="none"/>' +
          '<rect width="1" height="1" display="none"/><rect width="1" height="1" visibility="hidden"/></g></g>',
      ),
    )!;
    // The inner group has more than one child and an opacity: the desktop draws it into an image (a layer), with
    // its opacity, 0.25; its shapes are what Node writes, with their opacities.
    expect(image.shapes).toHaveLength(1);
    const layer = image.shapes[0].layer!;
    expect([layer.kind, layer.alpha]).toEqual(['group', 0.25]);
    expect(layer.fallback.map((s) => [s.fill?.color ?? s.stroke!.color, (s.fill ?? s.stroke)!.alpha])).toEqual([
      ['#ff0000', 0.2],
      ['#0000ff', 0.25],
      ['#00ff00', 0.2],
    ]);
  });

  it('reads the path commands, closes and arcs as QSvgHandler does', () => {
    const [shape] = readSvgImage(svgOf('<path d="m10 10 h5 v5 z l5 0 Q20 0 30 10 T50 10 a5 5 0 0010 0"/>'))!.shapes;
    const els = shape.elements;
    // The close is the line back to the start, and the line after it starts a new subpath there.
    expect(els.slice(0, 6)).toEqual([[0, 10, 10], [1, 15, 10], [1, 15, 15], [1, 10, 10], [0, 10, 10], [1, 15, 10]]);
    // The quadratic as a cubic (QPainterPath::quadTo), the smooth one mirrored, the arc in two quarter turns.
    expect(els[6][1]).toBeCloseTo(15 + (2 / 3) * 5, 9);
    expect(els[8]).toEqual([2, 30, 10]);
    expect(els[9][1]).toBeCloseTo(30 + (2 / 3) * 10, 9);
    expect(els[11]).toEqual([2, 50, 10]);
    expect(els.length).toBe(18);
    expect(els[17][1]).toBeCloseTo(60, 9);
    expect(els[17][2]).toBeCloseTo(10, 9);
  });

  it('places what <use> refers to, under the transforms around it', () => {
    const image = readSvgImage(
      svgOf('<defs><rect id="r" width="2" height="1"/></defs><g transform="translate(10 20) scale(2)"><use href="#r" x="3" y="4" fill="#123456"/></g>'),
    )!;
    expect(image.shapes).toHaveLength(1);
    expect(image.shapes[0].matrix).toEqual([2, 0, 0, 2, 16, 28]);
    expect(image.shapes[0].fill!.color).toBe('#123456');
  });

  // Item L4u, against the desktop app (its SVG, PDF and PNG of .cache/leve/l4u's fixtures).
  it('applies style sheets as the desktop: after the attributes, before the style attribute, to what comes after', () => {
    const image = readSvgImage(
      svgOf(
        '<rect class="late" width="1" height="1"/>' +
          '<style><![CDATA[ rect { fill: blue } .warm { fill: #ff8a1f; stroke: black; stroke-width: 3 } #special { fill: green }' +
          ' .thin { stroke: red; stroke-width: 1 } g.box > rect { fill: purple } .late { fill: lime } RECT.big { fill: teal } ]]></style>' +
          '<rect class="warm" fill="red" width="1" height="1"/><rect id="special" class="warm" width="1" height="1"/>' +
          '<rect class="warm thin" style="stroke-width: 6" width="1" height="1"/><g class="box"><rect width="1" height="1"/></g>' +
          '<rect class="late" width="1" height="1"/><rect class="big" width="1" height="1"/>',
      ),
    )!;
    expect(image.shapes.map((s) => (s.fill ? s.fill.color : `${s.stroke!.color} ${s.stroke!.width}`))).toEqual([
      '#000000',
      '#ff8a1f', '#000000 3',
      '#008000', '#000000 3',
      '#ff8a1f', '#ff0000 6',
      '#800080',
      '#00ff00',
      '#0000ff',
    ]);
  });

  it('draws a clipped shape whole, as the desktop app does', () => {
    const image = readSvgImage(svgOf('<clipPath id="c"><circle r="5"/></clipPath><rect width="10" height="10" clip-path="url(#c)"/>'))!;
    expect(image.shapes).toHaveLength(1);
    expect(image.shapes[0].elements).toHaveLength(5);
  });

  it('reads gradients as QSvgHandler: stops along the href, fractions, the bounding box', () => {
    const image = readSvgImage(
      svgOf(
        '<path d="M100 95 C100 50 140 50 140 95" fill="none" stroke="url(#later)" stroke-width="6"/>' +
          '<rect x="10" y="20" width="40" height="30" fill="url(#pct)" fill-opacity="0.5"/>' +
          '<circle cx="50" cy="50" r="10" fill="url(#rad)"/>' +
          '<defs><linearGradient id="later" href="#base"/>' +
          '<linearGradient id="base" gradientTransform="rotate(45)"><stop offset="0" stop-color="navy"/><stop offset="1" stop-color="cyan"/></linearGradient>' +
          '<linearGradient id="pct" x2="50%" spreadMethod="reflect"><stop offset="0.6" style="stop-color: orange" stop-opacity="0.5"/>' +
          '<stop offset="0.4" stop-color="red"/><stop offset="2" stop-color="blue"/></linearGradient>' +
          '<radialGradient id="rad" gradientUnits="userSpaceOnUse" r="20%" fx="40" gradientTransform="translate(5 0)"><stop stop-color="white"/></radialGradient></defs>',
        '0 0 200 100',
      ),
    )!;
    const [arch, rect, circle] = image.shapes;
    // The curve's tight bounding box (95 - 61.25 high), and no gradientTransform for objectBoundingBox (the desktop's PDF).
    expect(arch.stroke!.color).toBe('#000000');
    expect(arch.stroke!.gradient).toMatchObject({ radial: false, coords: [0, 0, 1, 0], spread: 'pad', stops: [[0, '#000080', 255], [1, '#00ffff', 255]] });
    expect(arch.stroke!.gradient!.matrix).toEqual([40, 0, 0, 33.75, 100, 61.25]);
    const g = rect.fill!.gradient!;
    expect(rect.fill!.alpha).toBe(0.5);
    expect(g.coords).toEqual([0, 0, 0.5, 0]);
    expect(g.spread).toBe('reflect');
    // Increasing: 0.4 after 0.6 moves just after it; 2 is 1.
    expect(g.stops.map((s) => s[2])).toEqual([128, 255, 255]);
    expect(g.stops[1][0]).toBeCloseTo(0.6 + 1.1920929e-7, 12);
    expect(g.stops[2][0]).toBe(1);
    expect(g.matrix).toEqual([40, 0, 0, 30, 10, 20]);
    expect(circle.fill!.gradient).toMatchObject({ radial: true, coords: [40, 0.5, 0.5, 0.5, 0.2], matrix: [1, 0, 0, 1, 5, 0] });
  });

  // Item L4v, against the desktop app's SVG and PDF of .cache/leve/l4v's fixture (tests/fixtures/canvas/svg-text.mscz).
  it('lays a text out as QSvgText: its ranges, FreeType advances, the kerning, text-anchor; tspan x and y ignored', () => {
    const image = readSvgImage(
      svgOf(
        '<text x="5" y="25" font-family="Edwin" font-size="18">Andante <tspan fill="#c00000" font-size="26">con</tspan> <tspan font-weight="bold">moto</tspan></text>' +
          '<text x="100" y="60" text-anchor="middle" font-family="Edwin" font-size="16" opacity="0.5">AVe</text>' +
          '<text x="10" y="90" font-family="Edwin" font-size="20" stroke="blue"><tspan x="70" y="0">e</tspan></text>',
        '0 0 200 100',
      ),
      fakeFaces,
    )!;
    const texts = image.shapes.filter((s) => s.text);
    // "Andante " (with the space before the tspan), "con", " " (the space between the tspans), "moto".
    expect(texts.slice(0, 4).map((s) => [s.text!.glyphs.map((g) => g.text).join(''), s.text!.size, s.fill!.color, s.text!.face.face.bold])).toEqual([
      ['Andante ', 18, '#000000', false],
      ['con', 26, '#c00000', false],
      [' ', 18, '#000000', false],
      ['moto', 18, '#000000', true],
    ]);
    // 500 units at 18: FreeType's 8.99993, cut to 575/64 (the desktop's "e" in Edwin); a space of 278 is 5.
    expect(texts[0].text!.glyphs.map((g) => g.x * 64)).toEqual([0, 575, 1150, 1725, 2300, 2875, 3450, 4025]);
    expect(texts[0].matrix).toEqual([1, 0, 0, 1, 5, 25]);
    expect(texts[1].matrix[4]).toBe(5 + (7 * 575 + 320) / 64);
    // The space range draws no outline (the SVG writes nothing for it).
    expect(texts[2].elements).toEqual([]);
    // "AVe" centred: A's 500 at 16 (512/64) less a kerning of 50 (51.2/64, rounded), V, e; the opacity on the paint.
    const centred = texts[4];
    expect(centred.text!.glyphs.map((g) => g.x * 64)).toEqual([0, 461, 973]);
    // Half its width, 1485/64, cut to 1/64 by QTextLine::setPosition (item L4w8: the desktop's "cresc. poco a poco").
    expect(centred.matrix[4]).toBe(100 - 742 / 64);
    expect(centred.fill!.alpha).toBe(0.5);
    // The glyph's outline: its points at the size in 1/64 (FreeType's FT_MulFix by Qt's scale, item L6l), y down, from
    // the baseline's start.
    expect(texts[0].elements.slice(0, 5)).toEqual([[0, 12 / 64, 0], [1, 565 / 64, 0], [1, 565 / 64, -9], [1, 12 / 64, -9], [1, 12 / 64, 0]]);
    // tspan x and y ignored; the pen's outline after the fill, in the text's own space.
    const last = image.shapes.slice(-2);
    expect(last[0].matrix).toEqual([1, 0, 0, 1, 10, 90]);
    expect(last[1]).toMatchObject({ outline: true, matrix: [1, 0, 0, 1, 0, 0], stroke: { color: '#0000ff', width: 1 } });
    expect(last[1].elements[0]).toEqual([0, 10 + 13 / 64, 90]);
  });

  it('leaves a text to the pixels when the app leve has not got its font, its style or a character', () => {
    for (const body of [
      '<text font-family="Comic Sans MS" font-size="10">a</text>',
      '<text font-family="Edwin" font-size="10" font-weight="bolder">a</text>',
      '<text font-family="Edwin" font-size="10">a中</text>',
      '<text font-size="10">a</text>',
      '<text font-family="Edwin">a</text>',
      '<text font-family="Edwin" font-size="10" fill="url(#g)">a<linearGradient id="g"/></text>',
      '<text font-family="Edwin" font-size="10"><tspan><g>a</g></tspan></text>',
    ]) {
      expect(readSvgImage(svgOf(body), fakeFaces), body).toBeNull();
    }
    expect(readSvgImage(svgOf('<text font-family="Edwin" font-size="10" xml:space="preserve"> a  b </text>'), fakeFaces)!.shapes[0].text!.glyphs).toHaveLength(6);
  });

  // Item L4x, against the desktop app's exports of .cache/leve/l4x's scores (tests/fixtures/canvas/svg-text-styles.mscz).
  it('reads a tspan in a tspan as the outer one’s text, and not the font shorthand, as QSvgHandler', () => {
    const image = readSvgImage(
      svgOf('<text font-family="Edwin" font-size="18" style="font: bold 30px Arial">a <tspan fill="#c00000">b<tspan font-size="30" fill="blue">c</tspan>d</tspan></text>'),
      fakeFaces,
    )!;
    expect(image.shapes.map((s) => [s.text!.glyphs.map((g) => g.text).join(''), s.text!.size, s.fill!.color, s.text!.face.face.bold])).toEqual([
      ['a ', 18, '#000000', false],
      ['bcd', 18, '#c00000', false],
    ]);
  });

  it('imitates a bold or an italic the font has not, as the FreeType engine of the desktop app', () => {
    const shapes = (body: string) => readSvgImage(svgOf(body), fakeFaces)!.shapes;
    const box = (s: { elements: [number, number, number][] }) => {
      const xs = s.elements.map((e) => e[1]);
      const ys = s.elements.map((e) => e[2]);
      return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)].map((v) => v * 64);
    };
    // The box of 10 to 490 by 0 to 500 at 10: grown by 1333/64 units right and up (FT_Outline_EmboldenXY at the
    // unscaled size), the advances the file's; the PDF draws it again half a line (1 pixel, at the least) to the left.
    const [bold] = shapes('<text font-family="Solo" font-size="10" font-weight="bold">a</text>');
    expect(box(bold)).toEqual([6, 340, -346, 0]);
    expect(bold.text!.synthetic).toEqual({ bold: 0.5, italic: false });
    // Italic: slanted by 0x0366A from the baseline, the box's top 500 units moved by 106.3.
    const [italic] = shapes('<text font-family="Edwin" font-size="10" font-style="italic">a</text>');
    expect(italic.elements.slice(0, 4)).toEqual([[0, 6 / 64, 0], [1, 313 / 64, 0], [1, 381 / 64, -5], [1, 74 / 64, -5]]);
    expect(italic.text!.synthetic).toEqual({ bold: 0, italic: true });
    // Bold only from 700, and not from 64 pixels on (QFontEngineFT), though the PDF still draws it twice.
    expect(shapes('<text font-family="Solo" font-size="10" font-weight="600">a</text>')[0].text!.synthetic).toBeUndefined();
    const [big] = shapes('<text font-family="Solo" font-size="64" font-weight="bold">a</text>');
    expect(box(big)).toEqual([41, 2007, -2048, 0]);
    expect(big.text!.synthetic!.bold).toBe(205 / 128);
  });

  // Item L4y, against the desktop app's exports of .cache/leve/l4y's scores (tests/fixtures/canvas/svg-textarea.mscz).
  // At 10 pixels the fake font's letters are 5 wide and a space 177/64; the line 8 up and 2 down, so 11 apart.
  const area = (attrs: string, body: string) => readSvgImage(svgOf(`<textArea font-family="Edwin" font-size="10" ${attrs}>${body}</textArea>`), fakeFaces);
  const linesOf = (image: ReturnType<typeof readSvgImage>) =>
    image!.shapes.filter((s) => s.text).map((s) => [s.text!.glyphs.map((g) => g.text).join(''), s.matrix[4], s.matrix[5]]);

  it('breaks a textArea into lines as QTextLayout: at spaces, a word wider than the line anywhere, 1.1 lines apart', () => {
    // "aaaa bb" fits in 40 (32.77); "cccccccccc" (50) does not fit anywhere, so its line breaks inside it.
    expect(linesOf(area('x="5" y="5" width="40" height="90"', 'aaaa bb cccccccccc d'))).toEqual([
      ['aaaa bb', 5, 13],
      ['cccccccc', 5, 24],
      ['cc d', 5, 35],
    ]);
    // The spaces at the end of a line are not drawn; xml:space="preserve" keeps them all.
    expect(linesOf(area('x="5" y="5" width="12" xml:space="preserve"', 'a   b'))).toEqual([
      ['a', 5, 13],
      ['b', 5, 24],
    ]);
    // Where QUnicodeTools breaks without a space: after ! before a letter, between ) and (; never at a quote.
    expect(linesOf(area('width="16"', 'ab!cd')).map((l) => l[0])).toEqual(['ab!', 'cd']);
    expect(linesOf(area('width="16"', '(a)(b)')).map((l) => l[0])).toEqual(['(a)', '(b)']);
  });

  it('breaks a textArea as QUnicodeTools: after a hyphen or a slash, not inside a number or a grapheme (item L4z)', () => {
    const lines = (width: number, text: string) => linesOf(area(`width="${width}"`, text)).map((l) => l[0]);
    expect(lines(30, 'well-known')).toEqual(['well-', 'known']);
    expect(lines(22, 'and/or')).toEqual(['and/', 'or']);
    // No break in "x-1" or in "-12" after a space (LB25, LB20a), nor before % or after $ next to a number.
    expect(lines(22, 'ab -12')).toEqual(['ab', '-12']);
    expect(lines(17, '50% $40')).toEqual(['50%', '$40']);
    // After | and } before a letter; not before }.
    expect(lines(17, 'ab|cd')).toEqual(['ab|', 'cd']);
    expect(lines(22, '{ab}cd')).toEqual(['{ab}', 'cd']);
    // Broken anywhere only between graphemes: an e and its combining acute stay together.
    expect(lines(12, 'e\u0301e\u0301e\u0301')).toEqual(['e\u0301', 'e\u0301', 'e\u0301']);
    // A no-break space (kept by xml:space; QString::simplified makes it a space) joins: "aa bb" goes down whole.
    expect(linesOf(area('width="30" xml:space="preserve"', 'x aa\u00a0bb')).map((l) => l[0])).toEqual(['x', 'aa\u00a0bb']);
    // A character the font has not stays pixels.
    expect(area('width="40"', 'a中')).toBeNull();
  });

  it('shows a soft hyphen where a line ends at it, counted in the line’s width (item L4z2)', () => {
    // "abc" and the hyphen (5 each) end the first line: text-anchor end puts it at 27 - 20; "def" at 27 - 15.
    expect(linesOf(area('x="5" width="22" text-anchor="end"', 'abc\u00addef'))).toEqual([
      ['abc\u00ad', 7, 8],
      ['def', 12, 19],
    ]);
    // Inside a line, hidden: no glyph, no width.
    expect(linesOf(area('x="5" width="40" text-anchor="end"', 'abc\u00addef'))).toEqual([['abcdef', 15, 8]]);
  });

  it('breaks a textArea at a line separator, and takes a paragraph separator as a space of no width (item L4z2)', () => {
    const lines = (width: number, text: string) => linesOf(area(`width="${width}" xml:space="preserve"`, text)).map((l) => l[0]);
    expect(lines(40, 'ab\u2028cd ef')).toEqual(['ab', 'cd ef']);
    expect(lines(40, 'ab\u2029cd')).toEqual(['abcd']);
    expect(lines(12, 'ab\u2029cd')).toEqual(['ab', 'cd']);
    // Without xml:space they are spaces (QString::simplified).
    expect(linesOf(area('width="40"', 'ab\u2028cd')).map((l) => l[0])).toEqual(['ab cd']);
    // A line of only a separator, or a separator before a tbreak, takes the height of the desktop app's own font.
    expect(area('width="40" xml:space="preserve"', 'a\u2028\u2028b')).toBeNull();
    expect(area('width="40" xml:space="preserve"', 'a\u2028<tbreak/>b')).toBeNull();
  });

  it('lays out Thai and Indic textAreas, an item per script (item L4z2), an Indic word broken at its syllables (L4z4)', () => {
    // Latin and Thai: two items (two runs) on one line; Thai untailored, as the desktop app without libthai.
    expect(linesOf(area('width="40"', 'a\u0e01')).map((l) => l[0])).toEqual(['a', '\u0e01']);
    expect(linesOf(area('width="40"', '\u0915\u0916')).map((l) => l[0])).toEqual(['\u0915\u0916']);
    // Wider than the line, Devanagari breaks between syllables (indicAttributes): \u0915\u094d\u0937, \u0924\u094d\u0930\u093f, \u092f; not after \u0924\u094d.
    const lines = (width: number, text: string) => linesOf(area(`width="${width}"`, text)).map((l) => l[0]);
    expect(lines(27, '\u0915\u094d\u0937\u0924\u094d\u0930\u093f\u092f')).toEqual(['\u0915\u094d\u0937', '\u0924\u094d\u0930\u093f\u092f']);
    // Bengali's own rules, by the item's script: vowel A, halant, ya is one syllable.
    expect(lines(22, '\u0995\u0985\u09cd\u09af\u09be')).toEqual(['\u0995', '\u0985\u09cd\u09af\u09be']);
    // A syllable ends at its item: a tspan inside it lets the line break there.
    expect(lines(12, '\u0915\u094d<tspan>\u0937</tspan>')).toEqual(['\u0915\u094d', '\u0937']);
    // Myanmar's tailoring also moves the line breaks, and Tibetan's syllables are not here: pixels.
    expect(area('width="40"', '\u1000')).toBeNull();
    expect(area('width="8"', '\u0f40\u0f41\u0f42')).toBeNull();
  });

  it('starts a paragraph at each tbreak, an empty one a line of a space; aligns each line in the width', () => {
    expect(linesOf(area('x="5" y="5" width="40"', 'a<tbreak/><tbreak/>b<tspan>c<tbreak/></tspan>'))).toEqual([
      ['a', 5, 13],
      ['b', 5, 35],
      ['c', 10, 35],
    ]);
    // text-anchor: the line's natural width (no space at the end) from the middle or the end of the area, in 1/64.
    expect(linesOf(area('x="5" width="40" text-anchor="middle"', 'aaaa bb ccc')).map((l) => l[1])).toEqual([25 - Math.trunc((32 + 49 / 64) * 32) / 64, 25 - 7.5]);
    expect(linesOf(area('x="5" width="40" text-anchor="end"', 'aaaa bb ccc')).map((l) => l[1])).toEqual([45 - (32 + 49 / 64), 45 - 15]);
  });

  it('ends a textArea at the first line that passes its bottom, or overlays its lines when Qt’s clip is empty', () => {
    // The third line's bottom (22 + 10) passes 30: the lines above it are drawn.
    expect(linesOf(area('x="5" y="5" width="40" height="30"', 'aaaa bb cccccccccc d')).map((l) => l[0])).toEqual(['aaaa bb', 'cccccccc']);
    // The first line is wider than the area (a letter is 5): the clip is empty, so every line is drawn, the ones never
    // placed at the paragraph's start (the desktop app draws "WMW" so, one letter over the other).
    expect(linesOf(area('x="5" y="5" width="4" height="40"', 'aaa'))).toEqual([
      ['a', 5, 13],
      ['a', 5, 13],
      ['a', 5, 13],
    ]);
    // QFont's pixel size is an int: 14.7 is 14, in a text too.
    expect(readSvgImage(svgOf('<text font-family="Edwin" font-size="14.7">a</text>'), fakeFaces)!.shapes[0].text!.size).toBe(14);
  });

  it('gives the browser the textAreas as paths, in their places, and leaves the rest of the file', () => {
    const file = svgOf('<g opacity="0.5"><textArea x="5" y="5" width="40" font-family="Edwin" font-size="10" fill="#c00000">ab</textArea></g><rect width="1" height="1"/><textArea font-family="Comic Sans MS" font-size="10">x</textArea>');
    const out = textAreasAsPaths(file, fakeFaces)!;
    expect(out).toContain('<g opacity="0.5"><path transform="matrix(1 0 0 1 5 13)" d="M0.0938 0L4.8906 0L4.8906 -5L0.0938 -5L0.0938 0M5.0938 0');
    expect(out).toContain(' fill="#c00000" fill-opacity="1" fill-rule="nonzero" stroke="none"/></g><rect width="1" height="1"/><textArea font-family="Comic Sans MS"');
    expect(textAreasAsPaths(svgOf('<rect width="1" height="1"/>'), fakeFaces)).toBeNull();
  });

  it('gives the browser a <use> of a textArea as paths, in the style the <use> gives (item L4z)', () => {
    const file = svgOf('<defs><textArea id="t" width="40" font-family="Edwin" font-size="10">ab</textArea></defs><use href="#t" x="5" y="5" fill="#c00000"/><use href="#r"/><rect id="r" width="1" height="1"/>');
    const out = textAreasAsPaths(file, fakeFaces)!;
    expect(out).toContain('</defs><path transform="matrix(1 0 0 1 5 13)" d="M0.0938 0L4.8906 0L4.8906 -5L0.0938 -5L0.0938 0M5.0938 0');
    expect(out).toContain(' fill="#c00000" fill-opacity="1" fill-rule="nonzero" stroke="none"/><use href="#r"/>');
  });

  it('gives the browser each <text> as paths, a Latin one too, and leaves one in a font the app has not (items L4z3, L4z5)', () => {
    const file = svgOf(
      '<text x="5" y="20" font-family="Edwin" font-size="10" fill="#c00000">क ab</text><text x="5" y="40" font-family="Edwin" font-size="10">a<tspan fill="#00c000">b</tspan></text>' +
        '<text font-family="Comic Sans MS" font-size="10">x</text><defs><text id="t" font-family="Edwin" font-size="10">a</text></defs><use href="#t" x="5" y="60"/>',
    );
    for (const out of [textAreasAsPaths(file, fakeFaces)!, drawnAsQt(file, fakeFaces, [100, 100])!]) {
      // Two items (Devanagari, then Latin), each a path.
      expect(out).not.toContain('क');
      expect(out).toContain('<path transform="matrix(1 0 0 1 5 20)" d="M0.0938 0L4.8906 0L4.8906 -5L0.0938 -5L0.0938 0');
      expect(out).toContain(' fill="#c00000" fill-opacity="1" fill-rule="nonzero" stroke="none"/><path transform="matrix(1 0 0 1 12.7656 20)"');
      // The Latin text and its tspan, each run a path in its colour, on one line (the browser would put the tspan's
      // run where its own font ends the first).
      expect(out).toContain('<path transform="matrix(1 0 0 1 5 40)" d="M0.0938 0L4.8906 0L4.8906 -5L0.0938 -5L0.0938 0" fill="#000000"');
      expect(out).toMatch(/<path transform="matrix\(1 0 0 1 10 40\)" d="[^"]+" fill="#00c000"/);
      expect(out).not.toContain('<text x="5" y="40"');
      // A <use> of a <text>, as paths in the <use>'s place.
      expect(out).toContain('<path transform="matrix(1 0 0 1 5 60)"');
      expect(out).toContain('<text font-family="Comic Sans MS" font-size="10">x</text>');
    }
    expect(textAreasAsPaths(svgOf('<text font-family="Comic Sans MS" font-size="10">x</text>'), fakeFaces)).toBeNull();
  });

  it('gives the browser markers, symbols, <image>s and patterns as Qt draws them, and takes out a filter Qt does not apply (item L4w2)', () => {
    const marker = '<marker id="m" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3L0 6z" fill="red"/></marker>';
    const symbol = '<symbol id="s" viewBox="0 0 20 20"><rect width="30" height="10" fill="blue"/></symbol>';
    const pattern = '<pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3"/></pattern>';
    const filter = '<filter id="f"><feTurbulence baseFrequency="0.05"/></filter><filter id="b"><feGaussianBlur stdDeviation="2"/></filter>';
    const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVQImWNgAAIAAAUAAWJVMogAAAAASUVORK5CYII=';
    const file = svgOf(
      `<defs>${marker}${symbol}${pattern}${filter}</defs><g opacity="0.5"><path d="M0 0L10 0" stroke="black" stroke-width="2" marker-end="url(#m)"/></g>` +
        `<use href="#s" x="5" y="5"/><image x="1" y="2" width="30" height="5" href="data:image/png;base64,${png}"/>` +
        `<rect id="r" width="20" height="20" fill="url(#p)"/><rect width="5" height="5" filter="url(#f)"/><rect width="5" height="5" filter="url(#b)"/>`,
    );
    const tiles: PatternTileAt[] = [];
    const out = drawnAsQt(file, undefined, [360, 360], tiles)!;
    // The marker in the fill's pass (the pen's width 1) and in the stroke's (2), each under its viewport's clip; a
    // shape with a marker and an opacity is a layer (its shapes in a group), the opacity around it the browser's.
    expect(out).toContain('<g opacity="0.5"><g opacity="1"><path transform="matrix(1 0 0 1 0 0)" d="M0 0L10 0" fill="#000000" fill-opacity="1"');
    expect(out).toMatch(/<path transform="matrix\(1 0 0 1 10 0\)" d="M0 0L6 3L0 6L0 0" fill="#ff0000"[^>]*clip-path="url\(#qt-\d+\)"\/>/);
    expect(out).toMatch(/<path transform="matrix\(2 0 0 2 10 0\)" d="M0 0L6 3L0 6L0 0" fill="#ff0000"[^>]*clip-path="url\(#qt-\d+\)"\/>/);
    // The symbol without a size: its viewBox's, clipped to it.
    expect(out).toMatch(/<path transform="matrix\(1 0 0 1 5 5\)" d="M0 0L30 0L30 10L0 10L0 0" fill="#0000ff"[^>]*clip-path="url\(#qt-\d+\)"\/>/);
    // The image stretched over its rectangle.
    expect(out).toContain(`<image transform="matrix(1 0 0 1 0 0)" x="1" y="2" width="30" height="5" preserveAspectRatio="none" opacity="1" href="data:image/png;base64,${png}"/>`);
    // The pattern's tile at 1200 dpi (100 viewBox units over 360 pixels at 360 dpi, an inch: 12 pixels a unit),
    // from the user space's origin, in a group with the rect's id kept.
    expect(out).toMatch(/<g id="r"><pattern id="qt-\d+" patternUnits="userSpaceOnUse" x="0" y="0" width="120" height="120" patternTransform="matrix\(0\.083333 0 0 0\.083333 0 0\)">/);
    // Item L4w3: the page makes the tile again at the drawing's resolution: at 120 dpi (a third of the 360 dpi
    // pixels), 1.2 pixels a unit; and none where it would not fit in memory.
    expect(tiles).toHaveLength(1);
    const at120 = tiledAt(out, tiles, [1 / 3, 0, 0, 1 / 3, 0, 0]);
    expect(at120).toMatch(/<g id="r"><pattern id="qt-\d+" patternUnits="userSpaceOnUse" x="0" y="0" width="12" height="12" patternTransform="matrix\(0\.833333 0 0 0\.833333 0 0\)"><g transform="matrix\(1\.2 0 0 1\.2 0 0\)"><defs>/);
    expect(tiledAt(out, tiles, [1e5, 0, 0, 1e5, 0, 0])).toMatch(/<pattern id="qt-\d+" width="0" height="0"><g><defs>/);
    // The turbulence is not Qt's: its filter is taken out (its id from the copies in the tiles); the blur stays, for
    // the page to draw as Qt (item L4w4).
    expect(out).not.toContain('id="f"');
    expect(out).toContain('<filter id="b"><feGaussianBlur stdDeviation="2"/></filter></defs>');
    expect(out).toMatch(/<rect width="5" height="5" filter="url\(#f\)"\/><!--qt-\d+--><rect width="5" height="5" filter="url\(#b\)"\/><!--\/qt-\d+-->/);
    // Nothing to change: null.
    expect(drawnAsQt(svgOf('<rect width="1" height="1"/>'), undefined, [1, 1])).toBeNull();
  });

  it('marks a filter of offsets, blurs and merges for the page to draw as Qt (item L4w4)', () => {
    const shadow =
      '<filter id="s" x="-20%" y="-20%" width="150%" height="150%"><feOffset in="SourceAlpha" dx="3" dy="3" result="o"/>' +
      '<feGaussianBlur in="o" stdDeviation="1.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
    const file = svgOf(
      `<defs>${shadow}<filter id="t"><feOffset dx="1" x="2"/></filter></defs><g opacity="0.5"><g filter="url(#s)" opacity="0.4" transform="translate(1 2)">` +
        '<rect x="10" y="55" width="40" height="30" fill="orange"/><circle cx="60" cy="70" r="12"/></g></g><rect width="5" height="5" filter="url(#t)"/>',
    );
    const filters: FilterAt[] = [];
    const out = drawnAsQt(file, undefined, [200, 200], [], filters)!;
    // The offset with its own subregion is Qt's too (item L4w5).
    expect(filters).toHaveLength(2);
    expect(filters[1].primitives).toEqual([{ type: 'offset', in: '', result: '', dx: 1, dy: 0, sub: { v: [2, 0, 1, 1], u: [1, 0, 0, 0] } }]);
    const [f] = filters;
    expect(out).toContain(`<g opacity="0.5"><!--${f.id}--><g filter="url(#s)"`);
    expect(out).toContain(`</g><!--/${f.id}--></g><!--${filters[1].id}--><rect width="5" height="5" filter="url(#t)"/>`);
    expect(f.primitives).toEqual([
      { type: 'offset', in: 'SourceAlpha', result: 'o', dx: 3, dy: 3 },
      { type: 'blur', in: 'o', result: 'b', sx: 1.5, sy: 1.5 },
      { type: 'merge', in: '', result: '', inputs: ['b', 'SourceGraphic'] },
    ]);
    // The region: from 20% of the group's bounds (10, 55 to 72, 85) before, 150% of them, in the group's own space,
    // which its transform and the viewBox's 2 pixels a unit take to the image's.
    f.region.forEach((v, i) => expect(v).toBeCloseTo([-2.4, 49, 90.6, 94][i], 9));
    expect(f.m).toEqual([2, 0, 0, 2, 2, 4]);
    expect(f.parent).toEqual([2, 0, 0, 2, 0, 0]);
    expect(f.opacity).toBeCloseTo(0.4, 12);
    // The element alone, without its filter, its opacity and its transform.
    expect(f.svg).toContain(';opacity:1;transform:none;filter:none;mask:none"><rect x="10"');
  });

  it("puts each mask's content through a filter that swaps red and blue, as Qt reads the mask (item L4w7)", () => {
    const file = svgOf(
      '<defs><mask id="m"><rect width="9" height="9" fill="red"/></mask><mask id="e"/></defs>' +
        '<s:mask xmlns:s="http://www.w3.org/2000/svg" id="n"><rect width="9" height="9" fill="blue"/></s:mask>' +
        '<rect width="5" height="5" mask="url(#m)"/>',
    );
    const out = drawnAsQt(file, undefined, [100, 100])!;
    expect(out).toContain(
      '<mask id="m"><g filter="url(#qt-rb)"><rect width="9" height="9" fill="red"/></g><filter id="qt-rb" filterUnits="userSpaceOnUse"' +
        ' x="-1e6" y="-1e6" width="2e6" height="2e6" color-interpolation-filters="sRGB"><feColorMatrix type="matrix"' +
        ' values="0 0 1 0 0 0 1 0 0 0 1 0 0 0 0 0 0 0 1 0"/></filter></mask><mask id="e"/>',
    );
    // In the namespace's prefix, and the filter once.
    expect(out).toContain('<s:mask xmlns:s="http://www.w3.org/2000/svg" id="n"><s:g filter="url(#qt-rb)"><rect width="9" height="9" fill="blue"/></s:g></s:mask>');
    // An id the file has already: another.
    expect(drawnAsQt(svgOf('<mask id="qt-rb"><rect width="1" height="1"/></mask>'), undefined, [1, 1])).toContain('<g filter="url(#qt-rbx)">');
  });
});

describe('an SVG image past its viewBox (item L4w9)', () => {
  it('measures what Qt draws: the shapes, a stroke with room for its joins, a filter’s region, not <defs>', () => {
    expect(drawnBounds(svgOf('<defs><rect x="-50" width="10" height="10"/></defs><rect x="90" y="-5" width="20" height="10"/>'))).toEqual([90, -5, 110, 5]);
    // A miter's limit 4 at half the width 2: 8 around the path, on every side.
    expect(drawnBounds(svgOf('<path d="M10,10 L20,10" stroke="#000" stroke-width="4"/>'))).toEqual([2, 2, 28, 18]);
    // The filter's region, 10% of the bounds around them.
    const blur = '<defs><filter id="f"><feGaussianBlur stdDeviation="2"/></filter></defs><rect x="0" y="80" width="100" height="20" filter="url(#f)"/>';
    expect(drawnBounds(svgOf(blur))).toEqual([-10, 78, 110, 102]);
    // A file the reader does not read: no bounds (the browser's clip stays).
    expect(drawnBounds(svgOf('<rect width="10" height="10" vector-effect="non-scaling-stroke"/>'))).toBeNull();
    expect(drawnBounds('<svg/>')).toBeNull();
  });

  it('gives the browser a root around the drawing, the file’s inside it in its place and not clipped', () => {
    const file =
      '<?xml version="1.0"?><!-- a <svg> in a comment --><!DOCTYPE svg [<!ENTITY a "b">]>\n' +
      '<svg xmlns="http://www.w3.org/2000/svg" x=\'3\' width="200" height="100" viewBox="0 0 200 100" preserveAspectRatio="none" data-a="x>y">' +
      '<rect x="-10" y="20" width="30" height="20"/><circle cx="195" cy="40" r="20"/></svg>';
    const out = unclipped(file, drawnBounds(file)!)!;
    // 2% of the larger side more on each side the drawing passes (here 4): 14 on the left and 19 on the right.
    expect(out.overflow).toEqual([14 / 200, 0, 19 / 200, 0]);
    expect(out.svg).toBe(
      '<?xml version="1.0"?><!-- a <svg> in a comment --><!DOCTYPE svg [<!ENTITY a "b">]>\n' +
        '<svg xmlns="http://www.w3.org/2000/svg" width="233" height="100" viewBox="-14 0 233 100" preserveAspectRatio="none">' +
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" preserveAspectRatio="none" data-a="x>y" x="0" y="0" width="200" height="100" overflow="visible">' +
        '<rect x="-10" y="20" width="30" height="20"/><circle cx="195" cy="40" r="20"/></svg></svg>',
    );
    // A drawing in its box stays as it is; one far away is cut at four times the box.
    expect(unclipped(file, [0, 0, 200, 100])).toBeNull();
    expect(unclipped(file, [0, 0, 5000, 100])!.overflow).toEqual([0, 0, 4, 0]);
  });

  it('draws the page’s image over its box and what passes it, on the screen and when printing', () => {
    const p = { point: [0, 0] as [number, number], pmSize: [200, 100] as [number, number], overflow: [0.25, 0, 0.125, 0.5] as [number, number, number, number] };
    expect(pixmapRect(p, 10, 20)).toEqual([10 - 50, 20, 275, 150]);
    expect(pixmapRect({ ...p, overflow: undefined }, 10, 20)).toEqual([10, 20, 200, 100]);
  });
});

describe('qtFilter (QSvgFilterContainer::applyFilter, item L4w4)', () => {
  const filled = (x: number, y: number, w: number, h: number, rgba: number[]): Pixels => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
    return { x, y, w, h, data };
  };
  const at = (p: Pixels, x: number, y: number) => {
    const i = ((y - p.y) * p.w + (x - p.x)) * 4;
    return [...p.data.subarray(i, i + 4)];
  };
  const region: [number, number, number, number] = [0.3, 0.4, 20.3, 20.4];

  it('moves by whole pixels (the offset cut to whole units, then each end rounded) and clears outside the region', () => {
    const source = filled(1, 1, 20, 20, [0, 0, 0, 0]);
    source.data.set([255, 0, 0, 255], (4 * 20 + 4) * 4);
    const out = qtFilter(source, { region, primitives: [{ type: 'offset', in: '', result: '', dx: 2.7, dy: 1 }] }, [1, 0, 0, 1, 0, 0])!;
    expect([out.x, out.y, out.w, out.h]).toEqual([0, 0, 20, 20]);
    // From (5, 5): 2 units (2.7 cut), 1 unit.
    expect(at(out, 7, 6)).toEqual([255, 0, 0, 255]);
    // 3 units of 0.66 pixel from 0.51: 2.49 rounds to 2, 0.51 to 1, so 1 pixel (1.98 would be 2).
    const moved = qtFilter({ ...source, y: 0 }, { region: [0, 0, 30, 30], primitives: [{ type: 'offset', in: '', result: '', dx: 3, dy: 0 }] }, [0.66, 0, 0, 0.66, 0.51, 0])!;
    expect([moved.x, moved.y, moved.w, moved.h]).toEqual([1, 0, 20, 20]);
    expect(at(moved, 6, 4)).toEqual([255, 0, 0, 255]);
    expect(at(moved, 7, 4)).toEqual([0, 0, 0, 0]);
    // The region's edge: the first column 0.7 inside, the last whole.
    const merged = qtFilter(filled(0, 0, 20, 20, [0, 0, 255, 255]), { region, primitives: [{ type: 'merge', in: '', result: '', inputs: [''] }] }, [1, 0, 0, 1, 0, 0])!;
    expect(at(merged, 10, 10)).toEqual([0, 0, 255, 255]);
    expect(at(merged, 0, 10)).toEqual([0, 0, 178, 178]);
    expect(at(merged, 19, 10)).toEqual([0, 0, 255, 255]);
  });

  it('blurs with three boxes of d pixels that leave out the first column and row, as Qt', () => {
    // sigma 0.5 pixel: d = 1, a box of the pixel alone, which Qt's sums leave empty in the first column and row.
    const f = { region: [0, 0, 6, 4] as [number, number, number, number], primitives: [{ type: 'blur' as const, in: '', result: '', sx: 0.5, sy: 0.5 }] };
    const out = qtFilter(filled(0, 0, 6, 4, [255, 255, 255, 255]), f, [1, 0, 0, 1, 0, 0])!;
    expect(at(out, 0, 2)).toEqual([0, 0, 0, 0]);
    expect(at(out, 3, 0)).toEqual([0, 0, 0, 0]);
    expect(at(out, 3, 2)).toEqual([255, 255, 255, 255]);
    // SourceAlpha: black with the alpha.
    const alpha = qtFilter(filled(0, 0, 6, 4, [200, 100, 50, 200]), { ...f, primitives: [{ type: 'offset', in: 'SourceAlpha', result: '', dx: 0, dy: 0 }] }, [1, 0, 0, 1, 0, 0])!;
    expect(at(alpha, 2, 2)).toEqual([0, 0, 0, 200]);
    // A missing input: nothing.
    expect(qtFilter(filled(0, 0, 6, 4, [0, 0, 0, 0]), { ...f, primitives: [{ type: 'blur', in: 'x', result: '', sx: 1, sy: 1 }] }, [1, 0, 0, 1, 0, 0])).toBeNull();
  });

  // Item L4w5.
  const id: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
  const box: [number, number, number, number] = [0, 0, 4, 4];
  const io = { in: '', result: '' };

  it('reads feColorMatrix, feComposite, feFlood and feBlend as QSvgHandler does', () => {
    const file = svgOf(
      '<defs><filter id="f" primitiveUnits="objectBoundingBox"><feColorMatrix type="hueRotate"/><feColorMatrix values="1,0 0 0 0 x 0"/>' +
        '<feComposite operator="arithmetic" k1="0.5" k3="y" in2="SourceAlpha"/><feComposite operator="inside"/><feFlood/><feFlood flood-color="red" flood-opacity="0.5" x="10%" y="2"/>' +
        '<feFlood flood-color="nope" flood-opacity="0.25"/><feBlend mode="screen" in2="a"/><feBlend mode="hue"/></filter></defs><rect width="10" height="10" filter="url(#f)"/>',
    );
    const filters: FilterAt[] = [];
    drawnAsQt(file, undefined, [100, 100], [], filters);
    expect(filters).toHaveLength(1);
    expect(filters[0].boxUnits).toBe(true);
    expect(filters[0].bounds).toEqual([0, 0, 10, 10]);
    expect(filters[0].primitives).toEqual([
      { type: 'matrix', ...io, kind: 'hueRotate', values: null },
      // "x" is not a number: left out, the rest moved up.
      { type: 'matrix', ...io, kind: 'matrix', values: [1, 0, 0, 0, 0, 0] },
      { type: 'composite', ...io, in2: 'SourceAlpha', op: 'arithmetic', k: [0.5, 0, 0, 0] },
      { type: 'composite', ...io, in2: '', op: 'in', k: [0, 0, 0, 0] },
      // No colour and no opacity: black with an alpha of 0 (QSvgUtils::toDouble of nothing is 0, and fine).
      { type: 'flood', ...io, color: [0, 0, 0, 0] },
      // A percentage marks x a fraction, as Qt.
      { type: 'flood', ...io, color: [255, 0, 0, 128], sub: { v: [0.1, 2, 1, 1], u: [2, 1, 0, 0] } },
      { type: 'flood', ...io, color: [0, 0, 0, 64] },
      { type: 'blend', ...io, in2: 'a', mode: 'screen' },
      { type: 'blend', ...io, in2: '', mode: 'normal' },
    ]);
  });

  it('runs feColorMatrix on the unpremultiplied colours, cut to ints, and makes the types as Qt', () => {
    const half = filled(0, 0, 4, 4, [100, 50, 0, 128]);
    // Unpremultiplied (199, 100, 0, 128); the matrix swaps red and green and halves the alpha.
    const values = [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0.5, 0];
    const out = qtFilter(half, { region: box, primitives: [{ type: 'matrix', ...io, kind: 'matrix', values }] }, id)!;
    expect(at(out, 1, 1)).toEqual([25, 50, 0, 64]);
    // luminanceToAlpha: the colours 0; the alpha from the unpremultiplied colours.
    const lum = qtFilter(filled(0, 0, 4, 4, [255, 255, 255, 255]), { region: box, primitives: [{ type: 'matrix', ...io, kind: 'luminanceToAlpha', values: null }] }, id)!;
    expect(at(lum, 1, 1)).toEqual([0, 0, 0, 255]);
    // hueRotate without values turns by 1 degree (the identity's data[0]); its sums in floats.
    expect(colorMatrixOf('hueRotate', [0])[0]).toBe(Math.fround(Math.fround(Math.fround(0.213) + Math.fround(0.787)) + 0));
    expect(colorMatrixOf('saturate', null)[0]).toBe(Math.fround(0.213) + Math.fround(0.787));
  });

  it('composites as QPainter does, arithmetic per channel, and blends on 0 to 255', () => {
    const red = filled(0, 0, 4, 4, [255, 0, 0, 255]);
    const buffers = (op: 'over' | 'in' | 'out' | 'atop' | 'xor' | 'lighter' | 'arithmetic', k: [number, number, number, number] = [0, 0, 0, 0]) =>
      at(qtFilter(red, { region: box, primitives: [{ type: 'flood', in: '', result: 'b', color: [0, 0, 255, 128] }, { type: 'composite', in: 'SourceGraphic', result: '', in2: 'b', op, k }] }, id)!, 1, 1);
    expect(buffers('over')).toEqual([255, 0, 0, 255]);
    expect(buffers('in')).toEqual([128, 0, 0, 128]);
    expect(buffers('out')).toEqual([127, 0, 0, 127]);
    expect(buffers('atop')).toEqual([128, 0, 0, 128]);
    expect(buffers('xor')).toEqual([127, 0, 0, 127]);
    expect(buffers('lighter')).toEqual([255, 0, 128, 255]);
    // k2 = 0.5 of the first and k4 = 0.1: 127.5 + 25.5 = 153 for red, the rest 25 (cut), the alpha 153.
    expect(buffers('arithmetic', [0, 0.5, 0, 0.1])).toEqual([153, 25, 25, 153]);
    const blend = (mode: 'normal' | 'multiply' | 'screen' | 'darken' | 'lighten', color: [number, number, number, number]) =>
      at(qtFilter(red, { region: box, primitives: [{ type: 'flood', in: '', result: 'b', color }, { type: 'blend', in: 'SourceGraphic', result: '', in2: 'b', mode }] }, id)!, 1, 1);
    expect(blend('normal', [0, 0, 255, 128])).toEqual([255, 0, 0, 255]);
    expect(blend('multiply', [0, 0, 255, 128])).toEqual([127, 0, 0, 255]);
    // Screen on 0 to 255: red 128 + 255 − 128 · 255 is below 0 (in 0 to 1 it would be 1).
    expect(blend('screen', [255, 0, 255, 128])).toEqual([0, 0, 128, 255]);
    expect(blend('lighten', [0, 0, 255, 128])).toEqual([255, 0, 128, 255]);
  });

  it('clips each primitive to its own subregion, and reads objectBoundingBox units', () => {
    const f = { region: [-1, -1, 9, 9] as [number, number, number, number], bounds: [0, 0, 8, 8] as [number, number, number, number] };
    const source = filled(-1, -1, 10, 10, [0, 0, 0, 0]);
    const flood = qtFilter(source, { ...f, primitives: [{ type: 'flood', ...io, color: [0, 255, 0, 255], sub: { v: [2, 3, 4, 2], u: [1, 1, 1, 1] } }] }, id)!;
    expect([flood.x, flood.y, flood.w, flood.h]).toEqual([2, 3, 4, 2]);
    // A fraction of the element's bounds, and the rest of the filter's region.
    const part = qtFilter(source, { ...f, primitives: [{ type: 'flood', ...io, color: [0, 255, 0, 255], sub: { v: [0.5, 0, 1, 1], u: [2, 0, 0, 0] } }] }, id)!;
    expect([part.x, part.y, part.w, part.h]).toEqual([4, -1, 5, 10]);
    // primitiveUnits="objectBoundingBox": the offset in eighths of the element (0.3 · 8 = 2.4, cut to 2).
    source.data.set([255, 0, 0, 255], (2 * 10 + 2) * 4);
    const moved = qtFilter(source, { ...f, boxUnits: true, primitives: [{ type: 'offset', ...io, dx: 0.3, dy: 0 }] }, id)!;
    expect(at(moved, 3, 1)).toEqual([255, 0, 0, 255]);
    // Outside the filter's region: nothing.
    expect(qtFilter(source, { ...f, primitives: [{ type: 'flood', ...io, color: [0, 0, 0, 255], sub: { v: [20, 0, 2, 2], u: [1, 1, 1, 1] } }] }, id)).toBeNull();
  });

  it('runs on a turned or flipped drawing: the region turned, the blur through the scale alone (item L4w6)', () => {
    // A quarter turn around the origin, then 20 pixels right: the region 0..10 × 0..4 is 16..20 × 0..10.
    const turned: [number, number, number, number, number, number] = [0, 1, -1, 0, 20, 0];
    const flood = qtFilter(filled(16, 0, 4, 10, [0, 0, 0, 0]), { region: [0, 0, 10, 4], primitives: [{ type: 'flood', ...io, color: [0, 0, 255, 255] }] }, turned)!;
    expect([flood.x, flood.y, flood.w, flood.h]).toEqual([16, 0, 4, 10]);
    expect(at(flood, 17, 5)).toEqual([0, 0, 255, 255]);
    // An eighth turn: the corners of the bounds are outside the turned region (cleared), the middle inside.
    const c = Math.SQRT1_2;
    const eighth = qtFilter(filled(-1, 0, 16, 16, [0, 0, 0, 0]), { region: [0, 0, 10, 10], primitives: [{ type: 'flood', ...io, color: [0, 255, 0, 255] }] }, [c, c, -c, c, 7.07, 0])!;
    expect(at(eighth, eighth.x, eighth.y)).toEqual([0, 0, 0, 0]);
    expect(at(eighth, 7, 7)).toEqual([0, 255, 0, 255]);
    // An offset of 2 units right goes 2 pixels down.
    const dot = filled(16, 0, 4, 10, [0, 0, 0, 0]);
    dot.data.set([255, 0, 0, 255], (2 * 4 + 1) * 4);
    const moved = qtFilter(dot, { region: [0, 0, 10, 4], primitives: [{ type: 'offset', ...io, dx: 2, dy: 0 }] }, turned)!;
    expect(at(moved, 17, 4)).toEqual([255, 0, 0, 255]);
    // A blur flipped is the blur mirrored.
    const bar = (x0: number) => {
      const p = filled(0, 0, 20, 10, [0, 0, 0, 0]);
      for (let y = 3; y < 7; y += 1) for (let x = x0; x < x0 + 3; x += 1) p.data.set([0, 0, 0, 255], (y * 20 + x) * 4);
      return p;
    };
    const blur = { region: [0, 0, 20, 10] as [number, number, number, number], primitives: [{ type: 'blur' as const, ...io, sx: 1, sy: 1 }] };
    const straight = qtFilter(bar(4), blur, id)!;
    const flipped = qtFilter(bar(13), blur, [-1, 0, 0, 1, 20, 0])!;
    for (const x of [2, 4, 6, 8]) expect(at(flipped, 19 - x, 5)).toEqual(at(straight, x, 5));
  });
});

describe('the rest of the filters (item L4w6)', () => {
  const shadow = '<filter id="s"><feOffset dx="2" dy="2"/></filter>';
  it('reads a flood of currentColor as the colour QSvgHandler has at the filter', () => {
    const file = svgOf(
      `<g color="#102030"><defs><filter id="a"><feFlood flood-color="currentColor" color="#ff00ff"/></filter><filter id="b" color="#00ff00" color-opacity="0.5">` +
        '<feFlood flood-color="currentColor"/><feFlood flood-color="currentColor" flood-opacity="0.25"/></filter></defs></g><defs><filter id="c"><feFlood flood-color="currentColor"/></filter></defs>' +
        '<rect width="5" height="5" filter="url(#a)"/><rect width="5" height="5" filter="url(#b)"/><rect width="5" height="5" filter="url(#c)"/>',
    );
    const filters: FilterAt[] = [];
    drawnAsQt(file, undefined, [100, 100], [], filters);
    // The feFlood's own color is not read; the filter's is, with its color-opacity; none: black.
    expect(filters.map((f) => f.primitives.map((p) => (p.type === 'flood' ? p.color : null)))).toEqual([[[16, 32, 48, 255]], [[0, 255, 0, 128], [0, 255, 0, 64]], [[0, 0, 0, 255]]]);
  });

  it('keeps the mask for after the filter, with its rectangle and units', () => {
    const file = svgOf(
      `<defs>${shadow}<mask id="m" maskContentUnits="objectBoundingBox"><rect width="0.5" height="1" fill="white"/></mask>` +
        '<mask id="u" maskUnits="userSpaceOnUse" x="10" y="50%" width="30"><rect width="99" height="99" fill="white"/></mask><mask id="mm" mask="url(#m)"><rect width="9" height="9" fill="white"/></mask></defs>' +
        '<rect width="20" height="10" filter="url(#s)" mask="url(#m)"/><rect width="20" height="10" filter="url(#s)" mask="url(#u)"/><rect width="20" height="10" filter="url(#s)" mask="url(#mm)"/>',
      '0 0 200 100',
    );
    const filters: FilterAt[] = [];
    drawnAsQt(file, undefined, [100, 100], [], filters);
    expect(filters).toHaveLength(3);
    const [m, u, mm] = filters.map((f) => f.mask);
    expect(m).toMatchObject({ v: [-0.1, -0.1, 1.2, 1.2], box: [true, true, true, true], content: true });
    // The mask's content with its style, not the browser's mask on the element.
    expect(m!.svg).toMatch(/<g id="m" maskContentUnits="objectBoundingBox" style=";transform:none;mask:none;filter:none;clip-path:none"><rect width="0.5" height="1" fill="white"><\/rect><\/g>/);
    expect(filters[0].svg).toContain(';opacity:1;transform:none;filter:none;mask:none"');
    // In user space, a percentage of the viewBox; the height not given: 120% of the bounds.
    expect(u).toMatchObject({ v: [10, 50, 30, 1.2], box: [false, false, false, true], content: false });
    // A mask with a mask of its own makes no image: no mask.
    expect(mm).toBeUndefined();
  });

  it('draws a <use> of a filtered element as a copy in its place, and keeps the element for the other <use>s', () => {
    const file = svgOf(
      `<defs>${shadow}<rect id="r" width="5" height="5" filter="url(#s)"/></defs><use href="#r" x="10" y="20" transform="scale(2)"/>` +
        '<circle id="c" r="3" filter="url(#s)"/><use href="#c" x="7"/><mask id="k"><use href="#c"/></mask>',
    );
    const filters: FilterAt[] = [];
    const out = drawnAsQt(file, undefined, [100, 100], [], filters)!;
    expect(filters).toHaveLength(3);
    // The copy: the <use>'s transform and translation, the element without its id, marked for the page.
    expect(out).toMatch(/<g transform="matrix\(2 0 0 2 20 40\)"><g href="#r" x="10" y="20" transform="scale\(2\)" style=";transform:none"><!--qt-\d+--><rect width="5" height="5" filter="url\(#s\)"\/><!--\/qt-\d+--><\/g><\/g>/);
    expect(filters[0].m).toEqual([2, 0, 0, 2, 20, 40]);
    // The circle in its place is kept for the <use> in the mask; its copy is not.
    expect(filters.map((f) => !!f.keep)).toEqual([false, true, false]);
    expect(filters[2].m).toEqual([1, 0, 0, 1, 7, 0]);
  });

  it('gives the page the markers and patterns in a filtered element as Qt draws them', () => {
    const marker = '<marker id="m" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3L0 6z" fill="red"/></marker>';
    const pattern = '<pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3"/></pattern>';
    const file = svgOf(
      `<defs>${shadow}${marker}${pattern}</defs><g filter="url(#s)"><path d="M0 0L10 0" stroke="black" marker-end="url(#m)"/></g>` +
        '<rect width="20" height="20" fill="url(#p)" filter="url(#s)"/>',
    );
    const filters: FilterAt[] = [];
    const tiles: PatternTileAt[] = [];
    const out = drawnAsQt(file, undefined, [360, 360], tiles, filters)!;
    expect(filters).toHaveLength(2);
    // The file keeps the elements (the browser's first drawing); the page's copies have them as Qt draws them.
    expect(out).toContain('<path d="M0 0L10 0" stroke="black" marker-end="url(#m)"/>');
    expect(filters[0].svg).toMatch(/<path transform="matrix\(1 0 0 1 10 0\)" d="M0 0L6 3L0 6L0 0" fill="#ff0000"[^>]*clip-path="url\(#qt-\d+\)"\/>/);
    expect(filters[1].svg).toMatch(/<g><pattern id="qt-\d+" patternUnits="userSpaceOnUse"/);
    // Its tile is made again at the drawing's resolution in the copy too.
    expect(tiles).toHaveLength(1);
    expect(tiledAt(filters[1].svg, tiles, [1 / 3, 0, 0, 1 / 3, 0, 0])).toContain('width="12" height="12"');
  });
});

/** A font for the tests: every character its own glyph, 500 units wide (a space 278) in a 1000 em; "AV" kerned by
 *  -50; each glyph's outline a box of 10 to 490 by 0 to 500; Edwin in roman and bold only, and no CJK. */
function fakeFaces(font: DrawFont): ExportFace | null {
  const bold = font.weight >= 75;
  const metrics = { underlineThickness: 50, fixedPitch: false, weightClass: 400, ascent: 800, descent: 200, minRightBearing: 0 };
  if (font.family === 'Solo') return { face: { file: 'fonts/solo.ttf', bold: false, italic: false }, font: fakeFont, metrics };
  if (font.family !== 'Edwin' || font.italic) return { face: { file: 'fonts/edwin/Edwin-Roman.otf', bold: false, italic: false, substituted: font.family !== 'Edwin' }, font: fakeFont, metrics };
  return { face: { file: `fonts/edwin/Edwin-${bold ? 'Bold' : 'Roman'}.otf`, bold, italic: false }, font: bold ? fakeBold : fakeFont, metrics };
}
const width = (c: string) => (c === ' ' ? 278 : 500);
const fakeFont = {
  info: { upem: 1000, glyphs: 100, name: 'Fake', ascent: 800, descent: -200, capHeight: 700, italicAngle: 0, bbox: [0, 0, 500, 500], cff: false },
  subset: () => new Uint8Array([0]),
  shape: (text: string) =>
    [...text].map((c, i) => ({ id: c.charCodeAt(0) > 0x3000 ? 0 : c.charCodeAt(0), cluster: i, advance: width(c) - (c === 'A' && text[i + 1] === 'V' ? 50 : 0), dx: 0, dy: 0 })),
  advances: (ids: number[]) => ids.map((id) => width(String.fromCharCode(id))),
  // Its cmap: each character's glyph is its code (item L6o)
  unicodes: (ids: number[]) => ids,
  // (a pilcrow reaches past its advance, to 560: a negative right bearing)
  outline: (id: number) => new Float32Array(id === 32 ? [] : [0, 10, 0, 1, id === 0xb6 ? 560 : 490, 0, 1, 490, 500, 1, 10, 500, 4]),
} as unknown as HbFont;
/** fakeFaces, and Selawik for Segoe UI as the engine has it (item L4t5). */
function segoeFaces(font: DrawFont): ExportFace | null {
  if (font.family !== 'Segoe UI') return fakeFaces(font);
  const bold = font.weight >= 75;
  const metrics = { underlineThickness: 50, fixedPitch: false, weightClass: 400, ascent: 800, descent: 200, minRightBearing: 0 };
  return { face: { file: `fonts/selawik/${bold ? 'selawkb' : 'selawk'}.ttf`, bold, italic: false }, font: fakeFont, metrics };
}
const fakeBold = { ...fakeFont } as HbFont;

describe('the exports', () => {
  it('write the SVG image as paths in the SVG, with the box in the matrix', async () => {
    const page = pageWith(FIXTURE);
    const svgImages = await svgImagesOf(page);
    const svg = writeSvg(page, { text: 'text', classes: true, svgImages });
    expect(svg).not.toContain('<image');
    const paths = svg.split('\n').filter((l) => l.includes('class=""') && l.includes('matrix'));
    expect(paths).toHaveLength(4);
    // 1/360 inch to 1/1200, the state's 2, and the box over 400 × 150 user units: 1/1200 inch per unit times 20/3.
    expect(paths[1]).toBe(
      '<path class="" fill="none" stroke="#000000" stroke-width="10.00" stroke-linejoin="miter" stroke-miterlimit="4"' +
        ' transform="matrix(6.66667,0,0,6.66667,666.667,1333.33)" fill-rule="evenodd" d="M5,5 L395,5 L395,145 L5,145 L5,5 "/>',
    );
    // Without the shapes, the file in an <image>, as before.
    expect(writeSvg(page, { text: 'text' })).toContain('<image');
  });

  it('write the SVG image as paths in the PDF, closed where they end at their start', async () => {
    const pdf = new TextDecoder('latin1').decode(
      await writePdf(1, () => pageWith(FIXTURE), () => null, { title: 't', date: new Date(0) }, async (bytes) => bytes),
    );
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toContain('q 1 0 0 1 100 200 cm');
    expect(pdf).toContain('5 5 m 395 5 l 395 145 l 5 145 l 5 5 l h\nS');
    expect(pdf).toContain('0 0 0 RG 10 w 0 J 0 j 4 M [] 0 d');
    expect(pdf).toContain('200 20 m 380 130 l 200 130 l 200 20 l h\nf\nQ');
  });

  // Item L4u: what the desktop's PDF writes for a gradient (.cache/leve/l4u/real), and its SVG's black.
  it('write a gradient as the desktop: a shading in the PDF, black in the SVG', async () => {
    const svg = svgOf(
      '<linearGradient id="lin"><stop offset="0" stop-color="#1f4fd1"/><stop offset="0.5" stop-color="#fff" stop-opacity="0.5"/><stop offset="1" stop-color="#ff8a1f"/></linearGradient>' +
        '<linearGradient id="half"><stop offset="0" stop-color="red" stop-opacity="0.5"/><stop offset="1" stop-color="blue" stop-opacity="0.5"/></linearGradient>' +
        '<linearGradient id="rep" x2="0.25" spreadMethod="reflect"><stop offset="0" stop-color="black"/><stop offset="1" stop-color="white"/></linearGradient>' +
        '<radialGradient id="rad" fx="0.3"><stop offset="0.1" stop-color="yellow"/><stop offset="0.9" stop-color="green"/></radialGradient>' +
        '<rect x="5" y="5" width="60" height="40" fill="url(#lin)" opacity="0.8"/><rect width="10" height="10" fill="url(#half)"/>' +
        '<rect width="10" height="10" fill="url(#rep)"/><circle cx="50" cy="50" r="10" fill="url(#rad)" stroke="url(#lin)"/>',
      '0 0 200 100',
    );
    const pdf = new TextDecoder('latin1').decode(
      await writePdf(1, () => pageWith(svg), () => null, { title: 't', date: new Date(0) }, async (bytes) => bytes),
    );
    // The stops' colours in pairs, stitched at the middle stop; the opacity and the varying alpha not used.
    expect(pdf).toContain('/FunctionType 2/Domain[0 1]/N 1/C0[0.121568627 0.309803922 0.819607843]/C1[1 1 1]');
    expect(pdf).toMatch(/\/FunctionType 3\/Domain\[0 1\]\/Functions\[\d+ 0 R \d+ 0 R\]\/Bounds\[0.5\]\/Encode\[0 1 0 1\]/);
    expect(pdf).toContain('/ShadingType 2/ColorSpace/DeviceRGB/AntiAlias true/Coords[0 0 1 0]/Extend[true true]');
    expect(pdf).toMatch(/\/Type\/Pattern\/PatternType 2\/Shading \d+ 0 R\/Matrix\[/);
    expect(pdf).toContain('/Pattern cs /P1 scn\n');
    // The same alpha in every stop is the fill's alpha.
    expect(pdf).toMatch(/\/Pattern cs \/P2 scn \/A\d gs/);
    expect(pdf).toContain('<</ca 0.502>>');
    // A reflection over the periods that cover the page, every other one backwards.
    expect(pdf).toMatch(/\/Encode\[0 1 1 0 0 1 1 0 /);
    // Radial: from the focal point, the first and last colours to 0 and 1.
    expect(pdf).toContain('/ShadingType 3/ColorSpace/DeviceRGB/AntiAlias true/Domain[0 1]/Coords[0.3 0.5 0 0.5 0.5 0.5]');
    expect(pdf).toContain('/Bounds[0.1 0.9]/Encode[0 1 0 1 0 1]');
    // A stroke with a gradient.
    expect(pdf).toMatch(/\/Pattern CS \/P5 SCN 1 w 0 J 0 j 4 M \[\] 0 d/);
    expect(pdf).toMatch(/\/Pattern<<\/P1 \d+ 0 R\/P2 \d+ 0 R\/P3 \d+ 0 R\/P4 \d+ 0 R\/P5 \d+ 0 R>>/);

    const page = pageWith(svg);
    const out = writeSvg(page, { text: 'text', classes: true, svgImages: await svgImagesOf(page) });
    const paths = out.split('\n').filter((l) => l.includes('matrix'));
    // The opacity is the painter's (fill-opacity is QPainter::setOpacity in QSvgNode::fillThenStroke, item L4w8).
    expect(paths[0]).toMatch(/^<path class="" opacity="0.8" transform/);
    // A width of 1 is SVG's own, which SvgPaintEngine leaves out (item L6l).
    expect(paths[4]).toMatch(/^<path class="" fill="none" stroke="#000000" stroke-linejoin/);
  });

  // Item L4v: as the desktop's SVG (a path of the range's outlines, none for a range of spaces, the pen's outline with
  // fill-opacity="0") and PDF (the font at the text's size, flipped, each glyph moved from the one before).
  it('write the text of an SVG image as the desktop: outlines in the SVG, the font in the PDF', async () => {
    const svg = svgOf('<text x="5" y="25" font-family="Edwin" font-size="18" stroke="#00f">An <tspan fill="#c00000">e</tspan></text>', '0 0 400 150');
    const page = pageWith(svg);
    const out = writeSvg(page, { text: 'text', classes: true, svgImages: await svgImagesOf(page, undefined, fakeFaces) });
    const paths = out.split('\n').filter((l) => l.includes('matrix'));
    // The state's 2 and 1/360 inch to 1/1200: 20/3; the range's start (5 + 1470/64 for "e") in the matrix.
    const pen = ' fill-opacity="0" stroke="#0000ff" stroke-linejoin="miter" stroke-miterlimit="4" transform="matrix(6.66667,0,0,6.66667,666.667,1333.33)"/>';
    expect(paths.map((l) => l.replace(/ d="[^"]*"/, ''))).toEqual([
      '<path class="" transform="matrix(6.66667,0,0,6.66667,700,1500)"/>',
      `<path class=""${pen}`,
      '<path class="" fill="#c00000" transform="matrix(6.66667,0,0,6.66667,853.125,1500)"/>',
      `<path class=""${pen}`,
    ]);
    expect(paths[0]).toContain(' d="M0.1875,0 L8.82813,0 L8.82813,-9 L0.1875,-9 L0.1875,0 M9.17188,0 ');
    expect(paths[1]).toContain(' d="M5.1875,25 L13.8281,25 ');
    const pdf = new TextDecoder('latin1').decode(
      await writePdf(1, () => pageWith(svg), fakeFaces, { title: 't', date: new Date(0) }, async (bytes) => bytes),
    );
    expect(pdf).not.toContain('/Subtype/Image');
    expect(pdf).toContain('q 1 0 0 1 105 225 cm\n0 0 0 rg\n0 Tr BT /F1 18 Tf 1 0 0 -1 0 0 Tm 0 0 Td <0041> Tj 8.984375 0 Td <006e> Tj 8.984375 0 Td <0020> Tj ET\nQ');
    expect(pdf).toContain('0 0 1 RG 1 w 0 J 0 j 4 M [] 0 d\n5.1875 25 m 13.828125 25 l 13.828125 16 l 5.1875 16 l 5.1875 25 l h ');
    expect(pdf).toContain('q 1 0 0 1 127.96875 225 cm\n0.753 0 0 rg\n0 Tr BT /F1 18 Tf 1 0 0 -1 0 0 Tm 0 0 Td <0065> Tj ET');
    // The glyphs' widths and text, for the reader and for copying.
    expect(pdf).toContain('/W[32[278] 65[500] 101[500] 110[500]]');
    expect(pdf).toContain('<0041><0041>');
  });

  // Item L4x: QPdfEngine's imitated italic (the text matrix slanted by .3, each place moved back along it) and bold
  // (the glyphs again, half the line thickness to the left, with no text of their own).
  it('write an imitated bold and italic in the PDF as the desktop', async () => {
    const svg = svgOf('<text x="5" y="25" font-family="Solo" font-size="10" font-weight="bold" font-style="italic">ab</text>', '0 0 400 150');
    const pdf = new TextDecoder('latin1').decode(
      await writePdf(1, () => pageWith(svg), fakeFaces, { title: 't', date: new Date(0) }, async (bytes) => bytes),
    );
    expect(pdf).toContain(
      'BT /F1 10 Tf 1 0 .3 -1 0 0 Tm 0 0 Td <0061> Tj 5 0 Td <0062> Tj 1 0 .3 -1 0 0 Tm /Span << /ActualText <> >> BDC -0.5 0 Td <0061> Tj 5 0 Td <0062> Tj EMC ET',
    );
  });
});

// Item L4w: markers, symbols, <image>s, masks, filters, layers and patterns, against the desktop app's exports of
// tests/fixtures/canvas/svg-effects.mscz (MuseScore4.exe -r 120 -o, Qt 6.10.2).
describe('markers, symbols, images, layers and patterns (item L4w)', () => {
  const box = (i: number): [number, number, number, number, number, number] => [6.61417, 0, 0, 6.61417, 708.661 + i * 1488.19, 2114.17];
  const page = (m: number[], s: number[]) => [m[0] * s[0] + m[2] * s[1], m[1] * s[0] + m[3] * s[1], m[0] * s[2] + m[2] * s[3], m[1] * s[2] + m[3] * s[3], m[0] * s[4] + m[2] * s[5] + m[4], m[1] * s[4] + m[3] * s[5] + m[5]];
  const close = (a: number[], b: number[]) => a.every((v, i) => Math.abs(v - b[i]) < 0.01);

  it('draws a marker in the fill pass (a pen of 1) and again in the stroke pass, clipped to its viewport', () => {
    const image = readSvgImage(
      svgOf(
        '<defs><marker id="a" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="red"/></marker></defs>' +
          '<path d="M10 20 L80 20" stroke="black" stroke-width="2" marker-end="url(#a)"/>',
        '0 0 200 100',
      ),
    )!;
    expect(image.shapes.map((s) => [s.fill?.color ?? null, s.stroke?.color ?? null, !!s.clip])).toEqual([
      ['#000000', null, false],
      ['#ff0000', null, true],
      [null, '#000000', false],
      ['#ff0000', null, true],
    ]);
    // The desktop's "matrix(6.61417,0,0,6.61417,1217.95,2226.61)" and "matrix(13.2283,0,0,13.2283,1198.11,2206.77)".
    expect(close(page(box(0), image.shapes[1].matrix), [6.61417, 0, 0, 6.61417, 1217.95, 2226.61])).toBe(true);
    expect(close(page(box(0), image.shapes[3].matrix), [13.2283, 0, 0, 13.2283, 1198.11, 2206.77])).toBe(true);
    expect(image.shapes[1].clip).toEqual([[0, 0, 0], [1, 6, 0], [1, 6, 6], [1, 0, 6], [1, 0, 0]]);
  });

  it('places a polyline’s markers as Qt: the middle ones marker-start’s, the end one unturned, only with a stroke', () => {
    const marks = (attrs: string) =>
      readSvgImage(
        svgOf(
          '<defs><marker id="s" markerWidth="2" markerHeight="2" orient="auto"><rect width="1" height="1" fill="blue"/></marker>' +
            '<marker id="m" markerWidth="2" markerHeight="2" orient="auto"><rect width="1" height="1" fill="red"/></marker></defs>' +
            `<polyline points="0,0 10,10 20,0" fill="none" ${attrs} marker-start="url(#s)" marker-mid="url(#m)" marker-end="url(#s)"/>`,
        ),
      )!.shapes.filter((s) => s.clip);
    const drawn = marks('stroke="black"');
    expect(drawn.map((s) => s.fill!.color)).toEqual(['#0000ff', '#0000ff', '#0000ff']);
    expect(drawn[2].matrix.map((v) => Math.round(v * 1e6) / 1e6)).toEqual([1, 0, 0, 1, 20, 0]);
    expect(marks('')).toHaveLength(0);
  });

  it('draws a symbol through <use> in its viewport, clipped unless its overflow is visible; an <image> as its file', () => {
    const png = btoa('\x89PNG\r\n\x1a\nrest');
    const image = readSvgImage(
      svgOf(
        '<defs><symbol id="s" viewBox="0 0 40 20" preserveAspectRatio="xMinYMax slice" width="30" height="30"><rect width="10" height="10"/></symbol>' +
          '<symbol id="f" overflow="visible"><rect width="10" height="10"/></symbol></defs>' +
          `<use href="#s" x="60" y="5"/><use href="#f" x="110" y="10"/><image x="1" y="2" width="60" height="40" opacity="0.6" href="data:image/png;base64,${png}"/>`,
        '0 0 200 100',
      ),
    )!;
    // The desktop's "matrix(9.92126,0,0,9.92126,2593.7,2147.24)", clipped to "M0,0 L20,0 L20,20 L0,20".
    expect(close(page(box(1), image.shapes[0].matrix), [9.92126, 0, 0, 9.92126, 2593.7, 2147.24])).toBe(true);
    expect(image.shapes[0].clip!.map(([, x, y]) => [Math.round(x) + 0, Math.round(y) + 0])).toEqual([[0, 0], [20, 0], [20, 20], [0, 20], [0, 0]]);
    expect(image.shapes[1].clip).toBeUndefined();
    expect(image.shapes[2].image).toMatchObject({ data: png, rect: [1, 2, 60, 40], alpha: 0.6 });
    // The painter's brush and pen there (item L4w8): initPainter's black brush and pen without a brush.
    expect(image.shapes[2].image!.state).toEqual({
      brush: { color: '#000000', alpha: 1 },
      pen: { color: '#000000', alpha: 1, width: 1, cap: 'butt', join: 'miter', miterLimit: 4, dashes: [], dashOffset: 0 },
    });
  });

  it('makes a mask, a filter and a group with an opacity images of the desktop’s rectangles', () => {
    const shapes = readSvgImage(
      svgOf(
        '<defs><mask id="m"><rect width="200" height="100" fill="white"/></mask><filter id="b"><feGaussianBlur stdDeviation="2"/></filter>' +
          '<filter id="t"><feTurbulence baseFrequency="0.05"/></filter></defs>' +
          '<rect x="5" y="5" width="60" height="40" fill="green" mask="url(#m)"/><circle cx="150" cy="25" r="18" filter="url(#b)"/>' +
          '<g opacity="0.5"><rect x="5" y="5" width="50" height="40"/><rect x="30" y="25" width="50" height="40"/></g>' +
          '<rect x="130" y="55" width="50" height="35" fill="teal" filter="url(#t)"/>',
        '0 0 200 100',
      ),
    )!.shapes;
    expect(shapes.map((s) => s.layer?.kind ?? s.fill!.color)).toEqual(['mask', 'filter', 'group', '#008080']);
    expect(layerRect(shapes[0].layer!, page(box(2), shapes[0].matrix) as never)).toEqual([3718, 2147, 397, 265]);
    expect(layerRect(shapes[1].layer!, page(box(2), shapes[1].matrix) as never)).toEqual([4534, 2137, 286, 286]);
    expect(layerRect(shapes[2].layer!, page(box(3), shapes[2].matrix) as never)).toEqual([5157, 2108, 595, 476]);
    expect(shapes[2].layer!.alpha).toBe(0.5);
    // The browser draws the element alone, its opacity left to the image.
    expect(shapes[2].layer!.svg).toContain('<g opacity="0.5" style=";opacity:1;transform:none"><rect x="5"');
  });

  // Item L4w8: against the desktop's SVG of svg-effects.mscz (MuseScore4.exe -o).
  it('measures a layer as the desktop and writes the painter’s state, a polyline and a polygon as its SVG', () => {
    const svg = svgOf(
      '<defs><marker id="m" markerWidth="6" markerHeight="6" refX="3" refY="3" orient="auto"><path d="M0 0 L6 3 L0 6 z" fill="red"/></marker></defs>' +
        '<path d="M95 70 L150 70" stroke="black" stroke-width="3" opacity="0.5" marker-end="url(#m)"/>' +
        '<polyline points="10,40 40,60" fill="none" stroke="#444444" stroke-width="1.5"/><polygon points="120,10 180,10 170,45" fill="#ffd080"/>' +
        '<g opacity="0.6"><circle cx="110" cy="25" r="20" fill="green"/></g>',
      '0 0 200 100',
    );
    const shapes = readSvgImage(svg)!.shapes;
    // The path with a marker: its square caps, and the marker measured with the path's pen (3 wide, its viewport 3
    // times as big): the desktop's x="5747" y="2474" width="536" height="207".
    expect(layerRect(shapes[0].layer!, page(box(3), shapes[0].matrix) as never)).toEqual([5747, 2474, 536, 207]);
    expect(shapes[0].layer!.state!.pen).toMatchObject({ color: '#000000', width: 3, join: 'miter', miterLimit: 4 });
    const page1 = pageWith(svg);
    const out = writeSvg(page1, { text: 'text', classes: true, svgImages: new Map([[page1.item.datas![0].pixmaps![0].data!, readSvgImage(svg)]]), layers: new Map() });
    // SvgPaintEngine::drawPolygon: a polyline's stroke as <polyline>, a polygon's path odd-even.
    expect(out).toMatch(/<polyline class="" fill="none" stroke="#444444" stroke-width="1.50" stroke-linejoin="miter" stroke-miterlimit="4" transform="matrix\([^"]*\)" points="10,40 40,60" \/>/);
    expect(out).toMatch(/<path class="" fill="#ffd080" transform="matrix\([^"]*\)" fill-rule="evenodd" d="M120,10 L180,10 L170,45 L120,10 "\/>/);
    // A group's opacity on one shape is the painter's: opacity, not fill-opacity.
    expect(out).toMatch(/<path class="" fill="#008000" opacity="0.6" transform=/);
  });

  it('writes a pattern’s fill in the SVG as the desktop: one transparent pixel', () => {
    const svg = svgOf('<defs><pattern id="p" width="10" height="10" patternUnits="userSpaceOnUse"><circle cx="5" cy="5" r="3"/></pattern></defs><rect x="5" y="5" width="40" height="40" fill="url(#p)"/>', '0 0 400 150');
    const page1 = pageWith(svg);
    const svgImages = new Map([[page1.item.datas![0].pixmaps![0].data!, readSvgImage(svg)]]);
    const out = writeSvg(page1, { text: 'text', classes: true, svgImages });
    expect(out).toMatch(/<image class="" transform="matrix\([^"]*\)" x="0" y="0" width="1" height="1" preserveAspectRatio="none" xlink:href="data:image\/png;base64,iVBORw0KGgo/);
    const pattern = readSvgImage(svg)!.shapes[0].fill!.pattern!;
    expect([pattern.rect, pattern.translation, pattern.viewBox, pattern.bounds]).toEqual([[0, 0, 10, 10], [0, 0], null, null]);
  });
});

describe('qtBounds (item L4t2): a file without a viewBox, width or height is the size of its drawing', () => {
  const svg = (body: string) => `<svg xmlns="http://www.w3.org/2000/svg">${body}</svg>`;
  const close = (got: number[] | null, want: number[]) => {
    expect(got).not.toBeNull();
    got!.forEach((v, i) => expect(v).toBeCloseTo(want[i], 6));
  };

  it('unites the shapes, those not shown and those in defs too', () => {
    close(qtBounds(svg('<rect x="10" y="20" width="30" height="40"/><circle cx="100" cy="50" r="10" display="none"/><defs><rect x="-5" y="0" width="1" height="1"/></defs>')), [-5, 0, 115, 60]);
    // nothing drawn: a null rectangle
    expect(qtBounds(svg(''))).toEqual([0, 0, 0, 0]);
  });

  it('takes half the pen around a shape, square caps at a line and the transforms', () => {
    close(qtBounds(svg('<rect x="10" y="10" width="20" height="20" stroke="black" stroke-width="4"/>')), [8, 8, 24, 24]);
    // a horizontal line: its square caps reach half the pen past each end
    close(qtBounds(svg('<line x1="0" y1="0" x2="10" y2="0" stroke="red" stroke-width="2"/>')), [-1, -1, 12, 2]);
    // without a pen (stroke none), a line is its two points
    close(qtBounds(svg('<line x1="0" y1="5" x2="10" y2="7"/>')), [0, 5, 10, 2]);
    close(qtBounds(svg('<g transform="translate(100 0) scale(2)"><rect x="0" y="0" width="10" height="5"/></g>')), [100, 0, 20, 10]);
    // a <use>, moved by x and y, and what it uses where it is
    close(qtBounds(svg('<defs><rect id="r" width="10" height="10"/></defs><use href="#r" x="50" y="50"/>')), [0, 0, 60, 60]);
  });

  it('measures a text by its line, from its ascent to its descent', () => {
    // Two glyphs of 639/64 units at 20 px (FreeType's scale cut as Qt does), ascent 16 and descent 4
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20">AB</text>'), fakeFaces), [10, 34, 1278 / 64, 20]);
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20" text-anchor="end">AB</text>'), fakeFaces), [10 - 1278 / 64, 34, 1278 / 64, 20]);
    // without the fonts, not measured
    expect(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20">AB</text>'))).toBeNull();
  });

  it('measures what has no node and the empty lines as the desktop does (item L4t3)', () => {
    const square = '<rect x="50" y="50" width="10" height="10"/>';
    // an image without a size, and a nested svg: no node
    close(qtBounds(svg(`<image x="0" y="0" href="data:image/png;base64,AAAA"/>${square}`)), [50, 50, 10, 10]);
    close(qtBounds(svg(`${square}<svg width="300" height="300"><rect width="300" height="300"/></svg>`)), [50, 50, 10, 10]);
    // an empty text and one of a space, with a font or without: a line of no width in QFont()'s 12 px Segoe UI, its
    // ascent and descent rounded (13 and 3)
    for (const text of ['<text x="10" y="100" font-family="Edwin" font-size="40"></text>', '<text x="10" y="100"> </text>']) {
      close(qtBounds(svg(text + square), fakeFaces), [10, 50, 50, 53]);
    }
    close(qtBounds(svg('<text x="10" y="100"/><rect x="50" y="99" width="10" height="1"/>'), fakeFaces), [10, 87, 50, 16]);
    // a textArea's empty last paragraph: its line 1.1 lines below (the line of 20 units, rounded up), 16 high
    close(qtBounds(svg('<textArea x="10" y="10" font-family="Edwin" font-size="20">A<tbreak/></textArea>'), fakeFaces), [10, 10, 639 / 64, 22 + 16]);
    close(qtBounds(svg(`<textArea x="10" y="10" font-family="Edwin" font-size="40"/>${square}`), fakeFaces), [10, 10, 50, 50]);
  });

  it('measures a text without a font in the bounds painter\'s, Segoe UI at 9 pixels, with Selawik (item L4t5)', () => {
    // font-size 20: as Edwin's above, in Segoe UI
    close(qtBounds(svg('<text x="10" y="50" font-size="20">AB</text>'), segoeFaces), [10, 34, 1278 / 64, 20]);
    // no font-size: 9 pixels (each glyph 288/64; ascent and descent cut to 1/64, 460 and 115)
    close(qtBounds(svg('<text x="10" y="50">AB</text>'), segoeFaces), [10, 50 - 460 / 64, 576 / 64, 575 / 64]);
    // a tspan with its own font
    close(qtBounds(svg('<text x="10" y="50" font-size="20">A<tspan font-family="Edwin">B</tspan></text>'), segoeFaces), [10, 34, 1278 / 64, 20]);
    // Bold is Selawik's bold; Segoe UI's italic, semibold, and a character whose advance Selawik has not, are not measured
    close(qtBounds(svg('<text x="10" y="50" font-size="20" font-weight="bold">AB</text>'), segoeFaces), [10, 34, 1278 / 64, 20]);
    for (const text of ['<text font-style="italic">AB</text>', '<text font-weight="600">AB</text>', '<text>aľ</text>']) {
      expect(qtBounds(svg(text), segoeFaces), text).toBeNull();
    }
    // without the fonts, not measured
    expect(qtBounds(svg('<text x="10" y="50" font-size="20">AB</text>'))).toBeNull();
  });

  it('kerns a text in Segoe UI as Segoe UI does, which Selawik has not (item L4t7)', () => {
    // "To": Segoe UI regular -200 of 2048, bold -184: at 20 pixels, -125 and -115 of 1/64
    close(qtBounds(svg('<text x="10" y="50" font-size="20">To</text>'), segoeFaces), [10, 34, 1153 / 64, 20]);
    close(qtBounds(svg('<text x="10" y="50" font-size="20" font-weight="bold">To</text>'), segoeFaces), [10, 34, 1163 / 64, 20]);
    // over a soft hyphen, as HarfBuzz skips it; not across a tspan (Qt shapes each format range by itself)
    close(qtBounds(svg('<text x="10" y="50" font-size="20">T&#xad;o</text>'), segoeFaces), [10, 34, 1153 / 64, 20]);
    close(qtBounds(svg('<text x="10" y="50" font-size="20">T<tspan fill="red">o</tspan></text>'), segoeFaces), [10, 34, 1278 / 64, 20]);
    // another font: no Segoe UI kerning
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20">To</text>'), segoeFaces), [10, 34, 1278 / 64, 20]);
  });

  it('takes the last glyph\'s negative right bearing in a text\'s width, as QFontEngineFT has it (item L4t5)', () => {
    // the pilcrow: its advance rounded to 10 pixels, its right edge (11.2) up to 12: 2 pixels more
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20">A¶</text>'), fakeFaces), [10, 34, 1278 / 64 + 2, 20]);
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20" text-anchor="end">A¶</text>'), fakeFaces), [10 - 1278 / 64 - 2, 34, 1278 / 64 + 2, 20]);
    // not before a space at the end (xml:space="preserve"), nor for a glyph before the last
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20" xml:space="preserve">¶ </text>'), fakeFaces), [10, 34, 639 / 64, 20]);
    close(qtBounds(svg('<text x="10" y="50" font-family="Edwin" font-size="20">¶A</text>'), fakeFaces), [10, 34, 1278 / 64, 20]);
  });

  it('draws no nested svg, as Qt skips it (item L4t3)', () => {
    const file = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10"/><svg width="300" height="300"><rect width="300" height="300" fill="red"/></svg></svg>';
    expect(readSvgImage(file)!.shapes).toHaveLength(1);
    expect(drawnAsQt(file, undefined, [100, 100])).toBe('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="10" height="10"/></svg>');
  });
});

describe('the painter’s font (item L4t6)', () => {
  // The state's font at the image: the instrument name's Edwin 10 pt, which the engine (360 dpi) has as 33.333333.
  const edwin: DrawFont = { family: 'Edwin', pointSize: 33.333333, weight: 50, italic: false };
  it('gives the root the family and size of the painter for the device, where the file has none', () => {
    const file = svgOf('<text x="10" y="50">Ab</text>');
    // The SVG's and the PDF's 1200 dpi: 10 points, which QSvgText takes as 10 pixels; the PNG's 120 dpi: 100.
    expect(withPainterFont(file, edwin, 1200)).toBe(svgOf('<text x="10" y="50">Ab</text>').replace('">', '" font-family="Edwin" font-size="10">'));
    expect(withPainterFont(file, edwin, 120)).toContain(' font-family="Edwin" font-size="100">');
    expect(withPainterFont(file, { ...edwin, weight: 75, italic: true }, 1200)).toContain(' font-size="10" font-weight="700" font-style="italic">');
    // What the root says stays its own; nothing to add, or no family or root: null.
    const own = '<svg xmlns="http://www.w3.org/2000/svg" font-size = "7" font-family="A&amp;B" viewBox="0 0 1 1"/>';
    expect(withPainterFont(own.replace('/>', '></svg>'), edwin, 1200)).toBeNull();
    expect(withPainterFont(own, edwin, 1200)).toBeNull();
    expect(withPainterFont(file, { ...edwin, family: '' }, 1200)).toBeNull();
    expect(withPainterFont('<?xml version="1.0"?><!-- <svg> -->\n<svg a="x>y"></svg>', { ...edwin, family: 'A "B"' }, 1200)).toBe(
      '<?xml version="1.0"?><!-- <svg> -->\n<svg a="x>y" font-family="A &quot;B&quot;" font-size="10"></svg>',
    );
  });

  it('draws a text without a family or a size in the painter’s font, the file’s own where it has one', () => {
    const shapes = (body: string) => readSvgImage(withPainterFont(svgOf(body), edwin, 1200)!, fakeFaces)!.shapes;
    expect(shapes('<text x="10" y="50">Ab</text>')[0].text).toMatchObject({ size: 10 });
    expect(shapes('<text x="10" y="50" font-size="40">Ab</text>')[0].text).toMatchObject({ size: 40 });
    expect(shapes('<textArea x="10" y="10" width="300">Ab</textArea>')[0].text).toMatchObject({ size: 10 });
    expect(shapes('<text x="10" y="50" font-family="Solo">Ab</text>')).toHaveLength(1);
  });

  it('takes the logical dpi of a QImage as Qt does, from its dots per meter', () => {
    expect([qimageDpi(120), qimageDpi(96), qimageDpi(1200), qimageDpi(72.5)]).toEqual([120, 96, 1200, 72]);
  });

  it('cuts a drawing far away at the limit it is given, and says it did', () => {
    const file = svgOf('<rect width="10" height="10"/>', '0 0 200 100');
    expect(unclipped(file, [0, 0, 5000, 100])).toMatchObject({ overflow: [0, 0, 4, 0], cut: true });
    expect(unclipped(file, [0, 0, 5000, 100], [4, 4, 30, 4])).toMatchObject({ overflow: [0, 0, 4804 / 200, 0], cut: false });
    expect(unclipped(file, [-10, 0, 200, 100])).toMatchObject({ cut: false });
  });
});
