// The page's entry (item L3d): the file of the app's language first, when it is not English or Portuguese, then the
// app (main.ts), which index.html downloads at the same time as this file (modulepreload, leve/vite.config.ts) and
// which only runs once the texts are here, so nothing shows in another language first.
import './style.css';
import './consent.css'; // (here, with the first style sheet: in main.ts it would be one more file to wait for)
import './convertBand.css'; // (item L23i, Home's band of Convert file: the same)
import { isBringing } from './addresses';
import { startAppearance } from './appearance';
import { localeReady } from './i18n';

// the theme, accent, typeface and paper the user chose (Preferences > Appearance), before anything is drawn
startAppearance();

// (item L16 of docs/LEVE.md: at #bring the new address first takes in what the old one kept, with the app not started)
void localeReady.then(async () => {
  if (isBringing()) (await import('./bring')).startBring();
  else await import('./main');
});
