// Item L8: checks that the built app (dist-leve/) fits Cloudflare Pages before `npm run deploy:leve` sends it.
//   node tools/leve/check-pages-limits.mjs [dir]
// The limits (developers.cloudflare.com/pages/platform/limits/, December 2026): 25 MiB a file, 20,000 files on the
// Free plan, and a _headers file of at most 100 rules with lines of at most 2,000 characters.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const FILE_LIMIT = 25 * 1024 * 1024;
const FILES_LIMIT = 20_000;
const RULES_LIMIT = 100;
const LINE_LIMIT = 2000;

const dir = process.argv[2] ?? 'dist-leve';
const files = [];
const walk = (at) => {
  for (const name of readdirSync(at)) {
    const path = join(at, name);
    if (statSync(path).isDirectory()) walk(path);
    else files.push({ path: relative(dir, path).replace(/\\/g, '/'), size: statSync(path).size });
  }
};
walk(dir);

const problems = [];
for (const file of files) if (file.size > FILE_LIMIT) problems.push(`${file.path}: ${(file.size / 1048576).toFixed(2)} MiB, over 25 MiB`);
if (files.length > FILES_LIMIT) problems.push(`${files.length} files, over ${FILES_LIMIT}`);
const headers = join(dir, '_headers');
if (!existsSync(headers)) problems.push('no _headers (leve/public/_headers)');
else {
  const lines = readFileSync(headers, 'utf8').split(/\r?\n/);
  const rules = lines.filter((line) => line.startsWith('/')).length;
  if (rules > RULES_LIMIT) problems.push(`_headers: ${rules} rules, over ${RULES_LIMIT}`);
  for (const line of lines) if (line.length > LINE_LIMIT) problems.push(`_headers: a line of ${line.length} characters`);
}

const biggest = files.reduce((a, b) => (b.size > a.size ? b : a));
const total = files.reduce((sum, file) => sum + file.size, 0);
console.log(`${dir}: ${files.length} files, ${(total / 1048576).toFixed(1)} MiB; the biggest is ${biggest.path} (${(biggest.size / 1048576).toFixed(2)} MiB)`);
if (problems.length) {
  console.error(`does not fit Cloudflare Pages:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log('fits Cloudflare Pages');
