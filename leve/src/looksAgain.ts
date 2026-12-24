// Item L29 of docs/LEVE.md: what the page only shows, its typeface and its pictures, taken again when it did not come. A
// browser asks for them once, so a page loaded while a new version was being published kept another typeface and an empty
// frame until it was loaded again. Nothing waits for them, so it is done in silence (pieces.ts, ahead).
import archivo from './fonts/archivo-latin-wdth-normal.woff2?url';
import { fetchAgain } from './fetchAgain';
import { ahead } from './pieces';

const FAMILY = 'Archivo Variable';
const asked = new Set<string>();
/** The file at `url`, whole and in the browser's cache; once for each, as one that comes and does not read never will. */
async function bytesOf(url: string): Promise<ArrayBuffer | null> {
  if (asked.has(url)) return null;
  asked.add(url);
  return ahead(() => fetchAgain(url, (response) => response.arrayBuffer())).catch(() => null);
}

async function typefaceAgain(): Promise<void> {
  if (![...document.fonts].some((face) => face.status === 'error' && face.family.replace(/["']/g, '') === FAMILY)) return;
  const bytes = await bytesOf(archivo);
  // (as style.css has it)
  if (bytes) document.fonts.add(new FontFace(FAMILY, bytes, { weight: '100 900', stretch: '62% 125%', display: 'swap' }));
}

async function pictureAgain(image: HTMLImageElement): Promise<void> {
  const { src } = image;
  if (src.startsWith(new URL('assets/', document.baseURI).href) && (await bytesOf(src)) && image.src === src) image.src = src;
}

export function looksAgain(): void {
  void typefaceAgain();
  document.fonts.addEventListener('loadingerror', () => void typefaceAgain());
  for (const image of document.images) if (image.complete && image.src && !image.naturalWidth) void pictureAgain(image);
  addEventListener(
    'error',
    ({ target }) => {
      if (target instanceof HTMLImageElement) void pictureAgain(target);
    },
    true,
  );
}
