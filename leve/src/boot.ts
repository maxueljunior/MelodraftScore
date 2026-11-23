// The page's entry (item L3d): the file of the app's language first, when it is not English or Portuguese, then the
// app (main.ts), which index.html downloads at the same time as this file (modulepreload, leve/vite.config.ts) and
// which only runs once the texts are here, so nothing shows in another language first.
import './style.css';
import { localeReady } from './i18n';

void localeReady.then(() => import('./main'));
