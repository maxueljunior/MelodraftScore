// The page's entry (item L3d): the file of the app's language first, when it is not English or Portuguese, then the
// app (main.ts), which index.html downloads at the same time as this file (modulepreload, leve/vite.config.ts) and
// which only runs once the texts are here, so nothing shows in another language first.
import './style.css';
import './consent.css'; // (here, with the first style sheet: in main.ts it would be one more file to wait for)
import './convertBand.css'; // (item L23i, Home's band of Convert file: the same)
import { isBringing } from './addresses';
import { startAppearance } from './appearance';
import { localeReady } from './i18n';
import { filesOf } from './pieces';

// the theme, accent, typeface and paper the user chose (Preferences > Appearance), before anything is drawn
startAppearance();

/** Item L29: the page's guard (guard.ts), which loads the page again when something the app starts with did not come. */
const guard = window.leveGuard;
const sheet = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');

async function start(): Promise<void> {
  await localeReady;
  // The app never starts without its look. Safari runs this before the style sheet has come, Firefox before it says that
  // it failed; one that was not there is a sheet without rules, and the guard hears its error.
  if (guard && sheet && !sheet.sheet?.cssRules.length) await new Promise((come) => sheet.addEventListener('load', come));
  if (guard?.trying) return;
  // (item L16 of docs/LEVE.md: at #bring the new address first takes in what the old one kept, with the app not started)
  if (isBringing()) (await import('./bring')).startBring();
  else await import('./main');
}
start().catch((error: unknown) => {
  // (an error of the app itself, once it runs, is not a file that did not come)
  if (!guard || guard.running) throw error;
  console.error('the app did not start:', error);
  // (an import whose files do not come fails with a TypeError)
  guard.missing(filesOf(error), !(error instanceof TypeError));
});
