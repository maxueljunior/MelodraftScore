// File > Export as PDF or SVG (item L6b of docs/LEVE.md), on the engine's side: the engine worker hands its pages'
// draw commands and its font files here, and HarfBuzz (hb.ts, downloaded only now) shapes the text, gives the
// outlines and cuts the fonts. The Node tools in tools/leve/ call it the same way.
//
// Also imported by the Node tools (Node strips the types): only erasable TypeScript here.
import type { DrawFont, DrawPage, FaceFile } from './draw.ts';
import type { HarfBuzz, HbFont } from './hb.ts';
import { writePdf, type ExportFace } from './pdf.ts';
import { writeSvg } from './svg.ts';

/** What the engine gives: its pages, the font file it measured each style with, and the files' bytes. */
export interface PageSource {
  pageCount: number;
  page(index: number): DrawPage;
  /** leve_font_file: the file of a family and style (bold is Qt's weight 75 or more, as fontStylesOf). */
  faceFile(family: string, bold: boolean, italic: boolean, type: number): FaceFile | null;
  fontBytes(file: string): Uint8Array;
}

export interface PageExportOptions {
  /** The score's name: the files' names and the documents' titles. */
  name: string;
  transparent?: boolean;
  grayscale?: boolean;
}

export interface ExportedFile {
  path: string;
  bytes: Uint8Array;
}

/** The fonts of a score, each file opened once in HarfBuzz. */
export function faces(source: PageSource, hb: HarfBuzz): { faceOf(font: DrawFont): ExportFace | null; close(): void } {
  const files = new Map<string, HbFont>();
  const byStyle = new Map<string, ExportFace | null>();
  return {
    faceOf(font) {
      const bold = font.weight >= 75;
      const key = `${font.family}|${bold}|${Boolean(font.italic)}|${font.type ?? 0}`;
      let face = byStyle.get(key);
      if (face === undefined) {
        const file = source.faceFile(font.family, bold, Boolean(font.italic), font.type ?? 0);
        let hbFont = file ? files.get(file.file) : undefined;
        if (file && !hbFont) {
          hbFont = hb.open(source.fontBytes(file.file));
          files.set(file.file, hbFont);
        }
        face = file && hbFont ? { face: file, font: hbFont } : null;
        byStyle.set(key, face);
      }
      return face;
    },
    close() {
      for (const font of files.values()) font.close();
    },
  };
}

/** The desktop's names (ExportProjectScenario::completeExportPath): one PDF; an SVG per page, "-1", "-2"… added. */
export async function exportPages(format: 'pdf' | 'svg', source: PageSource, hb: HarfBuzz, options: PageExportOptions): Promise<ExportedFile[]> {
  const fonts = faces(source, hb);
  try {
    if (format === 'pdf') {
      const bytes = await writePdf(source.pageCount, (i) => source.page(i), fonts.faceOf, {
        title: options.name,
        transparent: options.transparent,
        grayscale: options.grayscale,
      });
      return [{ path: `${options.name}.pdf`, bytes }];
    }
    const files: ExportedFile[] = [];
    const encoder = new TextEncoder();
    for (let i = 0; i < source.pageCount; i += 1) {
      const title = source.pageCount > 1 ? `${options.name} (${i + 1})` : options.name;
      const svg = writeSvg(source.page(i), { text: 'paths', faceOf: fonts.faceOf, title, transparent: options.transparent });
      files.push({ path: `${options.name}-${i + 1}.svg`, bytes: encoder.encode(svg) });
    }
    return files;
  } finally {
    fonts.close();
  }
}
