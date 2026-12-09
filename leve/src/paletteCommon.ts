// What the Palettes panel (palettes.ts, item L10g) and the Master palette (masterPalette.ts, item L10g6) share, in a
// file of its own so that each downloads only it of the other: the palettes' texts in the app's language, the palettes'
// scale, the cells' ink, and a palette's cells drawn by the engine as one picture.
import { drawPage } from './draw';
import { lang } from './i18n';
import type { EngineClient } from './engineClient';
import type { PageFont } from './protocol';

/** The palettes' texts in the app's language (locales/palette.<code>.data.ts, tools/leve/menus.mjs); English needs none. */
const TEXTS: Partial<Record<typeof lang, () => Promise<{ default: string }>>> = {
  pt: () => import('./locales/palette.pt.data'),
  es: () => import('./locales/palette.es.data'),
  fr: () => import('./locales/palette.fr.data'),
  de: () => import('./locales/palette.de.data'),
  ja: () => import('./locales/palette.ja.data'),
  zh: () => import('./locales/palette.zh.data'),
};

/** The palettes' texts of the app's language, in the form of the status bar's file (null in English) */
export function paletteTextsSource(): Promise<string | null> {
  const texts = TEXTS[lang];
  return texts ? texts().then((module) => module.default) : Promise.resolve(null);
}

/** The texts of the contexts `contexts` of the palettes' texts, source to translation (the first of a source wins).
 *  By default the contexts "palette" and "global": the panel's own ("Add palettes"...), and the palettes' names, as the
 *  engine translates them (muse::mtrc("palette", name)). */
export function paletteTexts(texts: string | null, contexts: readonly string[] = ['palette', 'global']): Map<string, string> {
  const map = new Map<string, string>();
  let context = '';
  for (const line of texts?.split('\n') ?? []) {
    if (line.startsWith('\u0001')) {
      context = line.slice(1);
      continue;
    }
    const [, source, translation] = line.split('\t');
    if (contexts.includes(context) && source && translation && !map.has(source)) map.set(source, translation);
  }
  return map;
}

export const PALETTE_SCALE_STORE = 'leve.paletteScale';

/** PaletteConfiguration::paletteScaling: the value kept, within the setting's 0.5 to 5, else 1 */
export function paletteScaling(): number {
  let kept = NaN;
  try {
    kept = Number(localStorage.getItem(PALETTE_SCALE_STORE) ?? NaN);
  } catch {
    // (the default)
  }
  return kept >= 0.5 && kept <= 5 ? kept : 1;
}

/** The ink of the cells: the theme's elementsColor, the app's ink, as #rrggbb */
export function inkColor(): string {
  const probe = document.createElement('span');
  probe.style.color = 'var(--ink)';
  document.body.append(probe);
  const [r, g, b] = (getComputedStyle(probe).color.match(/\d+/g) ?? ['0', '0', '0']).map(Number);
  probe.remove();
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

/** A palette's cells drawn by the engine, one under the other, as a picture (leve_action_palette_cells): the palette
 *  `palette` of the user's tree, of the master tree (`master`) or of the Master palette's editors (`editors`); null
 *  when it could not be drawn */
export async function paletteSprite(
  engine: EngineClient,
  fontsReady: (fonts: PageFont[]) => Promise<void>,
  ask: { palette: number; width: number; height: number; scale: number; master?: boolean; editors?: boolean },
): Promise<string | null> {
  const data = await engine.request('paletteCells', { ...ask, color: inkColor() });
  if (!data) return null;
  await fontsReady(data.fonts);
  const ratio = Math.max(1, Math.ceil(window.devicePixelRatio || 1));
  const [, , count] = data.cells;
  const canvas = document.createElement('canvas');
  canvas.width = ask.width * ratio;
  canvas.height = Math.max(1, ask.height * count * ratio);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  drawPage(ctx, data.page, ratio, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve));
  return blob ? URL.createObjectURL(blob) : null;
}
