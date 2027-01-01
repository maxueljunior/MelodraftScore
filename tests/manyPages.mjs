// Item L43 of docs/LEVE.md: a PDF of ours with as many pages as asked, each with staves and its number large, and each kind
// of page a book has: upright, on its side, turned by the file, larger, and of words only. What the stand-in of the
// converter does (unit/conversaoFake.mjs) is written in each page, so it is also in a PDF made of some of them.
import { inflateSync } from 'node:zlib';

/** `does`: what each page does (item L80: "staved" has staves whatever its number, "blank" has nothing drawn), or the one of each by its number (item L43c: a piece of the PDF that fails).
 *  @param {number} count @param {string | ((page: number) => string)} [does] @returns {Buffer} */
export function manyPages(count, does = 'music') {
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', '', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  const kids = [];
  for (let page = 1; page <= count; page += 1) {
    const [width, height] = page % 7 === 3 ? [842, 595] : page % 7 === 6 ? [842, 1191] : [595, 842];
    const doing = typeof does === 'string' ? does : does(page);
    const blank = doing.includes('blank');
    const words = page % 7 === 2 && !doing.includes('staved');
    const staves = Array.from({ length: words ? 0 : Math.floor((height - 260) / 110) }, (_, s) =>
      Array.from({ length: 5 }, (__, line) => `50 ${height - 240 - s * 110 - line * 8} m ${width - 50} ${height - 240 - s * 110 - line * 8} l S`).join('\n'));
    const text = words ? Array.from({ length: 20 }, (_, i) => `BT /F1 14 Tf 60 ${height - 260 - i * 24} Td (Only words on this page, and no music at all.) Tj ET`) : [];
    const content = blank ? `/${doing}_number=${page} BMC EMC` : `BT /F1 150 Tf ${width / 2 - 45 * String(page).length} ${height - 170} Td (${page}) Tj ET\n${[...staves, ...text].join('\n')}\n/${doing}_number=${page} BMC EMC`;
    objects.push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width} ${height}] ${page % 7 === 5 ? '/Rotate 90 ' : ''}/Resources << /Font << /F1 3 0 R >> >> /Contents ${objects.length} 0 R >>`);
    kids.push(`${objects.length} 0 R`);
  }
  objects[1] = `<< /Type /Pages /Count ${count} /Kids [${kids.join(' ')}] >>`;
  let out = '%PDF-1.7\n';
  const at = objects.map((object, i) => {
    const from = out.length;
    out += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return from;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/** What is written in a file, with a PDF's compressed streams (as PDFium writes them) opened after it.
 *  @param {string} text latin1 @returns {string} */
export const opened = (text) =>
  text + [...text.matchAll(/\/FlateDecode[^>]*>>\s*stream\r?\n([\s\S]*?)\r?\nendstream/g)].map((m) => inflateSync(Buffer.from(m[1], 'latin1')).toString('latin1')).join('\n');

/** How many pages a real PDF has; 0 in anything else. @param {string} text @returns {number} */
export const pagesOf = (text) => (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;

/** The pages of such a PDF, by the numbers written in them, in their order there. @param {Buffer} pdf @returns {number[]} */
export const numbersIn = (pdf) => [...opened(pdf.toString('latin1')).matchAll(/_number=(\d+)/g)].map((m) => Number(m[1]));
