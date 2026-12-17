// File > Print (item L6b of docs/LEVE.md): the score's pages, each the whole paper at the score's page size, with
// nothing of the app around them.
//
// The desktop (PrintProvider::printNotation) shows the system's print dialog with a printer set to the score's page
// size, full page, the score's title as the document's name, and paints the pages as for the PDF export. A page
// reaches a printer only through the browser's print dialog, which prints the page itself: so while it is open the
// page holds only the score's pages, drawn from the same draw commands as the screen, as SVG with the screen's own
// fonts (svg.ts), at the size the print style sheet gives the paper (@page). The browser's own print, from its menu,
// prints a line saying to use File > Print (style.css, #print-note).
import type { DrawPage } from './draw';
import type { PageSize } from './protocol';
import { svgElements } from './svg';

/** Engine units per inch. */
const UNITS = 360;

export async function printPages(title: string, sizes: PageSize[], load: (index: number) => Promise<DrawPage>): Promise<void> {
  document.getElementById('print-root')?.remove();
  const root = document.createElement('div');
  root.id = 'print-root';
  root.setAttribute('aria-hidden', 'true');
  // MuseScore gives every page of a score the same size.
  const { width, height } = sizes[0];
  const paper = `${width / UNITS}in ${height / UNITS}in`;
  for (let index = 0; index < sizes.length; index += 1) {
    const page = await load(index);
    const [, , w, h] = page.a_viewport.map((v) => v / 1000);
    const sheet = document.createElement('div');
    sheet.className = 'print-page';
    sheet.innerHTML =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="100%" height="100%" preserveAspectRatio="none">` +
      `${svgElements(page, { text: 'text', unitsPerInch: UNITS, transparent: true })}</svg>`;
    root.append(sheet);
  }
  // In the app's own style sheet: the Content-Security-Policy (public/_headers) blocks a <style> made here.
  const styles = document.styleSheets[0];
  const added = [`@page { size: ${paper}; margin: 0; }`, `#print-root .print-page { width: ${width / UNITS}in; height: ${height / UNITS}in; }`].map(
    (rule) => styles.cssRules[styles.insertRule(rule, styles.cssRules.length)],
  );
  document.body.append(root);
  await document.fonts.ready;

  // The print job is named after the page's title, which takes the score's while the dialog is open.
  const pageTitle = document.title;
  document.title = title;
  document.body.classList.add('printing');
  const done = () => {
    document.body.classList.remove('printing');
    document.title = pageTitle;
    root.remove();
    for (const rule of added) {
      const at = [...styles.cssRules].indexOf(rule);
      if (at >= 0) styles.deleteRule(at);
    }
  };
  // Chromium returns from print() when its dialog closes; other browsers say so with "afterprint".
  addEventListener('afterprint', done, { once: true });
  print();
}
