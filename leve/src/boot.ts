// The page's entry (item L3d): the file of the app's language first, when it is not English or Portuguese, then the
// app (main.ts), which index.html downloads at the same time as this file (modulepreload, leve/vite.config.ts) and
// which only runs once the texts are here, so nothing shows in another language first.
import './style.css';
import { startAppearance } from './appearance';
import { localeReady } from './i18n';
import { MOVE_HASH, NEW_ORIGIN } from './moveOrigins';

// the theme, accent, typeface and paper the user chose (Preferences > Appearance), before anything is drawn
startAppearance();

// Item L16: at the new address, the page that takes in the scores of the old one comes first, so the app reads them
void localeReady.then(async () => {
  if (location.origin === NEW_ORIGIN && location.hash === MOVE_HASH) await (await import('./moveIn')).takeIn();
  await import('./main');
});
