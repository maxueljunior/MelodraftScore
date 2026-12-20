// Item L23i of docs/LEVE.md: Home's band for File > Convert file… (convertFile.ts). It shows what the function does
// before anyone opens it: three sheets (a photo of a printed page, a PDF and a recording) pass under a line, the
// app's playback cursor, and come out on the other side as the score the app engraves (convert-band.webp: four bars
// engraved by the app itself, tools/leve/convert-band.musicxml). The pass runs once, under 5 seconds, when Home is
// first shown, and again when the mouse comes onto it; with reduced motion it stays at rest, the photo half read and
// half engraved. The band is decorative around its words and its button: the drawing is hidden from screen readers.
import picture from './convert-band.webp';

/** A recording's waveform: bursts that start loud and die away, one for each note, as a piano's. */
function waveform(): string {
  const bars: string[] = [];
  const count = 72;
  for (let i = 0; i < count; i += 1) {
    const inNote = i % 9;
    const level = 0.18 + 0.82 * Math.exp(-inNote / 3.2) * (0.55 + 0.45 * Math.abs(Math.sin(i * 1.7)));
    const h = Math.max(2, level * 36);
    bars.push(`<rect x="${(i * 2).toFixed(1)}" y="${(20 - h / 2).toFixed(2)}" width="1.15" height="${h.toFixed(2)}"/>`);
  }
  return `<svg class="cvb-wave" viewBox="0 0 144 40" preserveAspectRatio="none" aria-hidden="true">${bars.join('')}</svg>`;
}

type Kind = 'photo' | 'pdf' | 'audio';
const KINDS: Kind[] = ['photo', 'pdf', 'audio'];

function sheet(kind: Kind, side: 'in' | 'out', tags: Record<Kind, string>): HTMLElement {
  const el = document.createElement('div');
  el.className = `cvb-sheet is-${kind}`;
  const paper = document.createElement('div');
  paper.className = 'cvb-paper';
  if (side === 'in' && kind === 'audio') paper.innerHTML = waveform();
  else {
    const ink = document.createElement('div');
    ink.className = 'cvb-ink';
    paper.append(ink);
  }
  el.append(paper);
  if (side === 'in') {
    const tag = document.createElement('span');
    tag.className = 'cvb-tag';
    tag.textContent = tags[kind];
    el.append(tag);
  }
  return el;
}

export interface ConvertBand {
  /** Home shown: the first pass, if it has not run yet (only when motion is allowed and the band shows). */
  shown(): void;
}

/** Fills the band's stage and starts it. `open` opens File > Convert file…. */
export function startConvertBand(band: HTMLElement, texts: Record<Kind | 'score', string>, open: () => void): ConvertBand {
  const stage = band.querySelector<HTMLElement>('.cvb-stage')!;
  const layers = (['in', 'out'] as const).map((side) => {
    const layer = document.createElement('div');
    layer.className = `cvb-layer cvb-${side}`;
    const track = document.createElement('div');
    track.className = 'cvb-track';
    track.append(...KINDS.map((kind) => sheet(kind, side, texts)));
    layer.append(track);
    return layer;
  });
  const line = document.createElement('div');
  line.className = 'cvb-line';
  const out = document.createElement('span');
  out.className = 'cvb-tag cvb-tag-out';
  out.textContent = texts.score;
  stage.replaceChildren(...layers, line, out);

  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let running = false;
  let passed = false;
  const play = (first = false) => {
    if (still.matches || running || (first && passed) || band.hidden || !band.checkVisibility()) return;
    running = true;
    passed = true;
    band.classList.remove('cvb-run');
    void band.offsetWidth;
    band.classList.add('cvb-run');
  };
  layers[1].querySelector('.cvb-track')!.addEventListener('animationend', () => {
    running = false;
  });
  stage.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') play();
  });
  // (the drawing is the button's too, for the mouse and the finger; the keyboard has the button)
  stage.addEventListener('click', open);
  // The first pass once the picture is there, so the sheets never pass empty
  const image = new Image();
  image.src = picture;
  void image
    .decode()
    .catch(() => {})
    .then(() => requestAnimationFrame(() => play(true)));
  return { shown: () => requestAnimationFrame(() => play(true)) };
}
