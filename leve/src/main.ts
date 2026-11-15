// The light version's page, for now only what is needed to test the engine in a page: open a file
// (button or drag and drop), see the score, zoom. The app's real screen is item L3 of docs/LEVE.md.
import './style.css';
import type { DrawPage } from './draw';
import { EngineClient } from './engineClient';
import { registerFont } from './fonts';
import type { PageFont } from './protocol';
import { ScoreView } from './scoreView';

/** MuseScore's zoom steps (notationviewinputcontroller.cpp), up to 400% for now. */
const ZOOMS = [5, 10, 15, 25, 50, 75, 100, 150, 200, 400];

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const openButton = $<HTMLButtonElement>('open');
const fileInput = $<HTMLInputElement>('file');
const zoomIn = $<HTMLButtonElement>('zoom-in');
const zoomOut = $<HTMLButtonElement>('zoom-out');
const zoomLevel = $<HTMLOutputElement>('zoom-level');
const status = $<HTMLElement>('status');
const scroller = $<HTMLElement>('score');
const hint = $<HTMLElement>('hint');

const engine = new EngineClient();
const ready = engine.request('init', { base: new URL('.', document.baseURI).href });

/** Each font file is registered once, under the family the score asks for; drawing waits for it. */
const fonts = new Map<string, Promise<void>>();
function fontsReady(list: PageFont[]): Promise<unknown> {
  for (const font of list) {
    if (font.bytes && !fonts.has(font.key)) {
      fonts.set(
        font.key,
        registerFont(font, font.bytes).catch((error: unknown) => console.warn(`font for "${font.family}" refused:`, error)),
      );
    }
  }
  return Promise.all(list.map((font) => fonts.get(font.key)));
}

async function loadPage(index: number): Promise<DrawPage> {
  const { page, fonts: used } = await engine.request('page', { index });
  await fontsReady(used);
  return page;
}

const view = new ScoreView(scroller, loadPage, () => {
  if (scroller.dataset.state === 'opening') scroller.dataset.state = 'shown';
});

function showZoom(): void {
  const percent = Math.round(view.zoom * 100);
  zoomLevel.value = `${percent}%`;
  zoomOut.disabled = percent <= ZOOMS[0];
  zoomIn.disabled = percent >= ZOOMS[ZOOMS.length - 1];
}

function stepZoom(direction: 1 | -1): void {
  const percent = Math.round(view.zoom * 100);
  const next = direction > 0 ? ZOOMS.find((z) => z > percent) : [...ZOOMS].reverse().find((z) => z < percent);
  if (next === undefined) return;
  view.setZoom(next / 100);
  showZoom();
}

async function openFile(file: File): Promise<void> {
  status.textContent = `Abrindo ${file.name}…`;
  scroller.dataset.state = 'opening';
  try {
    const bytes = await file.arrayBuffer();
    await ready;
    const score = await engine.request('open', { name: file.name, bytes }, [bytes]);
    hint.hidden = true;
    view.show(score.pageSizes);
    scroller.dataset.pages = String(score.pageCount);
    document.title = `${file.name} – Notavia`;
    status.textContent = `${file.name}: ${score.pageCount} ${score.pageCount === 1 ? 'página' : 'páginas'}`;
    scroller.focus();
  } catch (error) {
    scroller.dataset.state = 'error';
    status.textContent = `Não foi possível abrir ${file.name}: ${error instanceof Error ? error.message : error}`;
  }
}

openButton.addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', () => {
  const file = fileInput.files?.[0];
  if (file) void openFile(file);
  fileInput.value = '';
});
zoomIn.addEventListener('click', () => stepZoom(1));
zoomOut.addEventListener('click', () => stepZoom(-1));

// Drag and drop anywhere on the page.
document.addEventListener('dragover', (event) => {
  if (!event.dataTransfer?.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  document.body.classList.add('dropping');
});
document.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) document.body.classList.remove('dropping');
});
document.addEventListener('drop', (event) => {
  event.preventDefault();
  document.body.classList.remove('dropping');
  const file = event.dataTransfer?.files[0];
  if (file) void openFile(file);
});

// MuseScore's shortcuts: Ctrl++ and Ctrl+- zoom, Ctrl+O opens.
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
  if (event.key === '+' || event.key === '=') stepZoom(1);
  else if (event.key === '-') stepZoom(-1);
  else if (event.key.toLowerCase() === 'o') fileInput.click();
  else return;
  event.preventDefault();
});

ready.then(
  () => {
    if (!status.textContent) status.textContent = 'Pronto.';
  },
  (error: unknown) => {
    status.textContent = `O motor não iniciou: ${error instanceof Error ? error.message : error}`;
  },
);
showZoom();

// For the browser test and tools/leve/measure-app.mjs: what the worker downloaded and how much memory the engine has.
Object.assign(window, { leveStats: () => engine.request('stats', {}) });
