// IndexNow (https://www.indexnow.org/documentation): tells Bing and the other engines that share it (not Google) that the
// site's pages changed. Used by deploy-pages.mjs and deploy-coolify.mjs, after the published site passed its check.
//
// The key is the name and the whole content of public/<key>.txt, which the site serves at its root: that file is what
// proves the notice comes from the site's owner. It is public by design. To change it, replace the file.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The shared endpoint: it passes the notice on to every engine. The variable is for a test against a local server.
const ENDPOINT = process.env.INDEXNOW_ENDPOINT || 'https://api.indexnow.org/indexnow';
const TIMEOUT = 30_000;
const MEANING = {
  200: 'received',
  202: 'received; the key is still to be checked',
  400: 'invalid format',
  403: 'the key file was not found, or does not hold the key',
  422: 'addresses of another site, or a key that does not fit',
  429: 'too many notices',
};

// The keys in a folder: files named <key>.txt that hold just <key>.
export const keysIn = (dir) =>
  readdirSync(dir)
    .map((name) => name.match(/^([A-Za-z0-9-]{8,128})\.txt$/)?.[1])
    .filter((key) => key && readFileSync(new URL(`${key}.txt`, dir), 'utf8') === key);

const locs = (xml) => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, '&'));

// What would be sent for the site whose copy runs at `base` (its pages carry the address `site`). Throws when the copy
// does not serve the key or the sitemap.
export async function indexNowNotice(base, site) {
  base = base.replace(/\/+$/, '');
  site = site.replace(/\/+$/, '');
  const get = async (p) => {
    const r = await fetch(base + p, { redirect: 'manual', signal: AbortSignal.timeout(TIMEOUT) });
    if (r.status !== 200) throw new Error(`${p}: ${r.status}`);
    return r.text();
  };
  const pathOf = (url) => {
    if (!url.startsWith(`${site}/`)) throw new Error(`the sitemap lists ${url}, outside ${site}`);
    return url.slice(site.length);
  };

  const keys = keysIn(new URL('../public/', import.meta.url));
  if (keys.length !== 1) throw new Error(`${keys.length} key files in ${fileURLToPath(new URL('../public/', import.meta.url))}, not 1`);
  const [key] = keys;
  if ((await get(`/${key}.txt`)) !== key) throw new Error(`/${key}.txt does not hold the key`);

  const urlList = [];
  for (const sitemap of locs(await get('/sitemap-index.xml'))) urlList.push(...locs(await get(pathOf(sitemap))));
  if (!urlList.length) throw new Error('the sitemap lists no page');
  urlList.forEach(pathOf);
  return { host: new URL(site).host, key, keyLocation: `${site}/${key}.txt`, urlList };
}

// Sends the notice. Returns false, and says why, when it did not go through: never throws, so a notice that fails cannot
// fail a deploy that is already up.
export async function sendIndexNow(base, site) {
  try {
    const notice = await indexNowNotice(base, site);
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify(notice),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    const said = `${r.status}${MEANING[r.status] ? ` (${MEANING[r.status]})` : ''}`;
    if (r.status !== 200 && r.status !== 202) throw new Error(`${ENDPOINT} answered ${said} ${(await r.text()).slice(0, 300)}`.trim());
    console.log(`IndexNow: ${notice.urlList.length} addresses sent to ${ENDPOINT}: ${said}`);
    return true;
  } catch (error) {
    const why = [error.message, error.cause?.message || error.cause?.code].filter(Boolean).join(': ').replace(/\s+/g, ' ');
    // On GitHub the run stays green, so the line is marked to show up in its summary.
    console.log(`${process.env.GITHUB_ACTIONS ? '::warning title=IndexNow::' : ''}IndexNow notice not sent (the site is up all the same): ${why}`);
    return false;
  }
}

/** What follows --indexnow in either script, "<url> [site] [--send]": shows the notice, or with --send sends it. Returns false
 *  when the arguments are wrong. */
export async function indexNowCommand(args) {
  const send = args.at(-1) === '--send';
  const [url, site = url] = send ? args.slice(0, -1) : args;
  if (!url || url.startsWith('--')) return false;
  if (send) {
    if (!(await sendIndexNow(url, site))) process.exitCode = 1;
  } else {
    console.log(JSON.stringify(await indexNowNotice(url, site), null, 2));
    console.error('(not sent)');
  }
  return true;
}
