// Item L19: leve/public/_headers read as Cloudflare Pages reads it (developers.cloudflare.com/pages/configuration/headers/),
// for this computer's own servers and the tests: the app runs there under the same Content-Security-Policy as when it is
// up, so a change the policy would block fails here first. `npm run pages:leve` is Cloudflare's own reading of the file.
import { readFileSync } from 'node:fs';

/** The rules, in the file's order: the address (with at most one *) and what each line does. */
export function readRules(text) {
  const rules = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\s/.test(line)) {
      if (!/^\/[^*:]*\*?[^*:]*$/.test(trimmed)) throw new Error(`_headers: an address this reader does not know: ${trimmed}`);
      const pattern = trimmed.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*');
      rules.push({ address: new RegExp(`^${pattern}$`), lines: [] });
      continue;
    }
    const header = trimmed.startsWith('! ') ? [trimmed.slice(2).trim().toLowerCase(), null] : /^([\w-]+):\s*(.+)$/.exec(trimmed)?.slice(1);
    if (!header || !rules.length) throw new Error(`_headers: a line this reader does not know: ${line}`);
    rules.at(-1).lines.push([header[0].toLowerCase(), header[1]]);
  }
  return rules;
}

/** The headers of the answer at `path`, by their lower-case names: every rule that matches, in order; "! Name" drops
 *  what came before, and a header given twice gets both values. */
export function headersFor(rules, path) {
  const headers = {};
  for (const { address, lines } of rules) {
    if (!address.test(path)) continue;
    for (const [name, value] of lines) {
      if (value === null) delete headers[name];
      else headers[name] = name in headers ? `${headers[name]}, ${value}` : value;
    }
  }
  return headers;
}

/** The same for a server on this computer, without what is only for the published site: how long the browser keeps each
 *  file, and https from now on. */
export function localHeaders(file) {
  const rules = readRules(readFileSync(file, 'utf8'));
  return (path) => {
    const { 'cache-control': _cache, 'strict-transport-security': _https, ...headers } = headersFor(rules, path);
    return headers;
  };
}
