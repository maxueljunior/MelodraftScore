// Gives the browser the font files the engine measures text with, so both use the same font for each text.
// The engine says which file a family and style use (leve_font_file); the page only registers it.
//
// Also imported by the Node tools in tools/leve/ (see draw.ts): only erasable TypeScript here.

/**
 * Chromium refuses a font whose character table (cmap, format 4) doesn't end with the segment 0xFFFF-0xFFFF.
 * BravuraText.otf ends it with 0xF52B-0xFFFF, a segment that maps no character (its other table, format 12,
 * has them all). This closes the table the standard way, in the page's copy only: the file itself is not
 * changed, because Bravura's licence reserves its name for unmodified files.
 * @param bytes a .otf or .ttf file
 * @returns the same bytes, or a repaired copy
 */
export function repairFont(bytes: Uint8Array): Uint8Array {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tableCount = view.getUint16(4);
  let cmap = -1;
  for (let i = 0; i < tableCount; i += 1) {
    const record = 12 + 16 * i;
    if (view.getUint32(record) === 0x636d6170) cmap = view.getUint32(record + 8);
  }
  if (cmap < 0) return bytes;

  let out = bytes;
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
    if (out === bytes) out = bytes.slice();
    const fixed = new DataView(out.buffer);
    fixed.setUint16(lastStart, 0xffff);
    fixed.setUint16(lastStart + 2 * segments, 1); // idDelta: 0xFFFF maps to "no glyph"
    fixed.setUint16(lastStart + 4 * segments, 0); // idRangeOffset
  }
  return out;
}

export interface FontFile {
  family: string;
  /** What the file itself is. When the score asks for a bold or italic the file doesn't have, the browser imitates it, as Qt does. */
  bold: boolean;
  italic: boolean;
}

/** Registers one font file under the family name the score asks for. */
export async function registerFont(face: FontFile, bytes: Uint8Array, fontSet: FontFaceSet = document.fonts): Promise<void> {
  const loaded = await new FontFace(face.family, repairFont(bytes) as Uint8Array<ArrayBuffer>, {
    weight: face.bold ? '700' : '400',
    style: face.italic ? 'italic' : 'normal',
  }).load();
  fontSet.add(loaded);
}
