// Gives the browser the font files the engine measures text with, so both use the same font for each text.
// The engine says which file a family and style use (leve_font_file); the page only registers it.
//
// Also imported by the Node tools in tools/leve/ (see draw.ts): only erasable TypeScript here. In Chromium the tools
// load draw.ts before this file, as plain scripts that share one scope, so the import goes.
import { noteFace } from './draw.ts';

/**
 * Chromium refuses a font whose character table (cmap, format 4) doesn't end with the segment 0xFFFF-0xFFFF.
 * BravuraText.otf ends it with 0xF52B-0xFFFF, a segment that maps no character (its other table, format 12,
 * has them all). This closes the table the standard way, in the page's copy only (fontForBrowser): the file
 * itself is not changed, because Bravura's licence reserves its name for unmodified files.
 * @param bytes a .otf or .ttf file, changed in place
 */
function repairFont(bytes: Uint8Array): void {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tableCount = view.getUint16(4);
  let cmap = -1;
  for (let i = 0; i < tableCount; i += 1) {
    const record = 12 + 16 * i;
    if (view.getUint32(record) === 0x636d6170) cmap = view.getUint32(record + 8);
  }
  if (cmap < 0) return;

  const seen = new Set<number>();
  const subtableCount = view.getUint16(cmap + 2);
  for (let i = 0; i < subtableCount; i += 1) {
    const subtable = cmap + view.getUint32(cmap + 4 + 8 * i + 4);
    if (seen.has(subtable) || view.getUint16(subtable) !== 4) continue;
    seen.add(subtable);
    const segments = view.getUint16(subtable + 6) / 2;
    const lastEnd = subtable + 14 + 2 * (segments - 1);
    const lastStart = lastEnd + 2 * segments + 2;
    if (view.getUint16(lastEnd) !== 0xffff || view.getUint16(lastStart) === 0xffff) continue;
    view.setUint16(lastStart, 0xffff);
    view.setUint16(lastStart + 2 * segments, 1); // idDelta: 0xFFFF maps to "no glyph"
    view.setUint16(lastStart + 4 * segments, 0); // idRangeOffset
  }
}

/**
 * The copy of a font file the browser is given: repaired (repairFont) and with room after it (item L3m). Chromium
 * checks every font it is given with OTS, which writes the checked copy into a buffer the size of what it was given,
 * doubles that buffer when the copy comes out a little longer (FreeSerif.ttf: 1 to 2 KB longer than its 3.3 MB), and
 * keeps the whole buffer for as long as the font is registered. With room for the copy the buffer stays the size of
 * the file: with `triumph`, the fonts cost the page about 5 MB less. OTS reads the tables where the file's own
 * directory says they are, so the zeros after them change nothing that is drawn.
 * @param file a .otf or .ttf file (not changed)
 * @returns a copy, with 4 KB and 1/256 of its size of zeros at the end
 */
export function fontForBrowser(file: Uint8Array): Uint8Array {
  const out = new Uint8Array(file.length + 4096 + (file.length >> 8));
  out.set(file);
  repairFont(out);
  return out;
}

export interface FontFile {
  family: string;
  /** What the file itself is. When the score asks for a bold or italic the file doesn't have, the browser imitates it, as Qt does. */
  bold: boolean;
  italic: boolean;
  /** Item L2k2: Segoe UI's kerning, for a file of Selawik (draw.ts's segoePairs). */
  kerning?: Map<string, number>;
}

/** Registers a font under the family name the score asks for, from its copy for the browser (fontForBrowser), and
 *  tells draw.ts what it needs of the file (item L2h), and the kerning it is drawn with (item L2k2). */
export async function addFont(face: FontFile, prepared: Uint8Array, fontSet: FontFaceSet = document.fonts): Promise<FontFace> {
  const loaded = await new FontFace(face.family, prepared as Uint8Array<ArrayBuffer>, {
    weight: face.bold ? '700' : '400',
    style: face.italic ? 'italic' : 'normal',
  }).load();
  noteFace(face.family, face.bold, face.italic, prepared, face.kerning);
  fontSet.add(loaded);
  return loaded;
}

/** Registers one font file under the family name the score asks for. */
export function registerFont(face: FontFile, file: Uint8Array, fontSet: FontFaceSet = document.fonts): Promise<FontFace> {
  return addFont(face, fontForBrowser(file), fontSet);
}
