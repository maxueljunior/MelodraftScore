// `npm run check:exposed -- --live`: the sites as anybody sees them. Reads only, and little: files that should not answer,
// the home page with the scripts and styles it names, and its headers. That every file up is the one published is
// landing/deploy-pages.mjs --check's work.
import { headerProblems, openAsBrowser } from '../../landing/scripts/check-site.mjs';

// [address, whether a missing header is a failure]. The app's headers are L19 of docs/LEVE.md, still to do: until then they
// are only told.
const SITES = [
  ['https://melodraft.com', true],
  ['https://melodraft.pages.dev', true],
  ['https://app.melodraft.com', false],
  ['https://notavia.pages.dev', false],
];

const INTERNAL = [
  '.env', '.env.local', '.env.production', '.git/HEAD', '.git/config', '.gitignore', '.npmrc', '.DS_Store', '.claude/settings.local.json',
  '_headers', '_redirects', 'package.json', 'package-lock.json', 'wrangler.toml', 'wrangler.jsonc', 'Dockerfile', 'Caddyfile',
  'docs/LANDING.md', 'CLAUDE.md', 'alvaro_resume.txt',
];
const AT_ONCE = 4;

export async function checkLive({ scan, report, note }, sites = SITES) {
  for (const [site, strict] of sites) {
    const missing = await openAsBrowser(`${site}/no-such-file-${Date.now()}`);
    const left = [...INTERNAL];
    await Promise.all(Array.from({ length: AT_ONCE }, async () => {
      while (left.length) {
        const path = left.pop();
        const answer = await openAsBrowser(`${site}/${path}`);
        // (some servers answer 200 with the same page for anything)
        if (answer.status === 200 && !answer.body.equals(missing.body)) report('file that should not answer', `${site}/${path}`, {});
      }
    }));

    const home = await openAsBrowser(`${site}/`);
    if (home.status !== 200) throw new Error(`${site}/ answers ${home.status}`);
    const html = home.body.toString('utf8');
    scan(home.body, `${site}/`, { served: true });
    const named = [...html.matchAll(/(?:src|href)="([^"]+\.(?:m?js|css|webmanifest))"/g)].map(([, path]) => new URL(path, `${site}/`));
    const own = [...new Set(named.filter((url) => url.origin === site).map((url) => url.href))];
    for (const url of own) scan((await openAsBrowser(url)).body, url, { served: true });

    const wrong = headerProblems(home.headers, html);
    for (const problem of strict ? wrong : []) report(`header: ${problem}`, `${site}/`, {});
    note(`${site}: ${INTERNAL.length} internal files asked for, the home page and ${own.length} of its files read`);
    if (wrong.length && !strict) note(`  warning, headers (L19 of docs/LEVE.md): ${wrong.join('; ')}`);
  }
}
