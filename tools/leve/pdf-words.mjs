// The words of a PDF and where they are, to compare a PDF of the engine's pages with the desktop's (items L7, L2i
// and L3h): poppler's pdftotext -bbox (PDFTOTEXT=<path> picks one).
import { execFileSync } from 'node:child_process';

/** The words poppler reads from a PDF, page by page: [text, xMin, yMin, xMax, yMax] in points. */
export function wordsOf(pdf) {
  const html = execFileSync(process.env.PDFTOTEXT || 'pdftotext', ['-bbox', pdf, '-']).toString();
  const pages = [];
  for (const page of html.split('<page ').slice(1)) {
    const words = [];
    for (const m of page.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)<\/word>/g)) {
      words.push([m[5], Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])]);
    }
    pages.push(words);
  }
  return pages;
}

/** Each word of `theirs` matched to the nearest one of `mine` with the same text: how many there are, and the
 *  largest distance between the boxes' corners, in points. */
export function compareWords(mine, theirs) {
  let matched = 0;
  let worst = 0;
  const missing = [];
  const left = [...mine];
  for (const word of theirs) {
    let best = -1;
    let bestDistance = Infinity;
    left.forEach((other, i) => {
      if (other[0] !== word[0]) return;
      const d = Math.max(Math.abs(other[1] - word[1]), Math.abs(other[2] - word[2]));
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (best >= 0 && bestDistance < 5) {
      matched += 1;
      worst = Math.max(worst, bestDistance);
      left.splice(best, 1);
    } else {
      missing.push(word);
    }
  }
  return { matched, of: theirs.length, mine: mine.length, worst, missing, extra: left };
}
