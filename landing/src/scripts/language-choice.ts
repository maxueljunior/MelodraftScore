// Each visitor in their own language (task L62). The root address (/) is the English home page and the x-default of
// every hreflang set; a visitor whose browser asks for one of the other six languages, coming into the site there,
// goes straight on to that language's home page. Google advises against redirecting by the guessed language
// (https://developers.google.com/search/docs/specialty/international/managing-multi-regional-sites), because it can
// keep people and crawlers from the other versions; so it happens only here, and never against a choice:
//   - only at /: every other address, /pt-br/ included, always serves its own language;
//   - only on the way in: a click inside the site that leads to / (a same-site referrer) stays on /;
//   - a language picked by hand in the menu or the footer is kept in the browser (KEY below) and wins from then on,
//     English included; with nothing kept, the browser's languages (navigator.languages) decide, in their order;
//   - robots stay in English: their names are skipped, Googlebot sends no Accept-Language and reads the pages as en-US,
//     and without JavaScript nothing moves. The hreflang links and the sitemap stay as they are.
// The address's query and fragment go along (the links from the social profiles carry their campaign there).
import { DEFAULT_LOCALE, LOCALES, type Locale } from '../i18n/locales';

/** Where the hand-picked language is kept (localStorage). */
export const LANGUAGE_KEY = 'melodraft-language';

/** The script that runs first in the head of /, inline (before anything paints, so the English page never flashes).
 *  The Content-Security-Policy allows it by the hash of this very text (scripts/csp.mjs). */
export function redirectScript(): string {
  const others = LOCALES.filter((l) => l !== DEFAULT_LOCALE);
  return `(()=>{try{
var K=${JSON.stringify(LANGUAGE_KEY)},O=${JSON.stringify(others)};
if(/bot|crawl|spider|slurp|preview|lighthouse/i.test(navigator.userAgent))return;
var go=function(l){if(O.indexOf(l)>=0)location.replace("/"+l+"/"+location.search+location.hash)};
var kept=null;try{kept=localStorage.getItem(K)}catch(e){}
if(kept==="en")return;
var r=document.referrer;if(r){try{if(new URL(r).origin===location.origin)return}catch(e){}}
if(kept){go(kept);return}
var ls=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language||""];
for(var i=0;i<ls.length;i++){var t=String(ls[i]).toLowerCase(),p=t.split("-")[0];
if(p==="en")return;
if(p==="zh"){if(/^zh(-hans)?(-(cn|sg))?$/.test(t)||/-hans/.test(t)){go("zh-cn");return}continue}
var m=p==="pt"?"pt-br":p;if(O.indexOf(m)>=0){go(m);return}}
}catch(e){}})();`;
}

/** Keeps the language a visitor picks by hand: any link that carries data-language (the menu's and the footer's). */
export function keepLanguageChoice(): void {
  document.addEventListener('click', (event) => {
    const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>('a[data-language]');
    const language = link?.dataset.language as Locale | undefined;
    if (!language || !LOCALES.includes(language)) return;
    try {
      localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // Storage refused (a private window in some browsers): the choice lasts only as long as the page.
    }
  });
}
