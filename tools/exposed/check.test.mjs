// Proves that each rule of tools/exposed finds what it is for, that the value found is never printed, and that a clean
// repository passes. Every secret here is made up. Run: npm run test:exposed
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkLive } from './live.mjs';
import { SECRET_FILES, SECRETS, SERVED, SERVED_FILES } from './rules.mjs';

const command = fileURLToPath(new URL('check.mjs', import.meta.url));
const made = [];
const temp = () => {
  made.push(mkdtempSync(join(os.tmpdir(), 'exposed-')));
  return made.at(-1);
};
after(() => made.forEach((folder) => rmSync(folder, { recursive: true, force: true })));

const home = temp(); // with no settings in it, unlike the one of whoever runs this
const git = (cwd, ...args) => {
  const run = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  return run.stdout.trim();
};
const put = (folder, files) => {
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), content);
  }
};
const commit = (repo, files, message = 'a change') => {
  put(repo, files);
  git(repo, 'add', '-A', '--force'); // (the computer may ignore some everywhere)
  git(repo, 'commit', '-q', '--allow-empty', '-m', message);
  return git(repo, 'rev-parse', 'HEAD');
};
/** A repository with these files, and the commit to look from. */
const repository = (files = {}) => {
  const repo = temp();
  git(repo, 'init', '-q');
  return { repo, start: commit(repo, { 'a.txt': 'nothing here\n', ...files }) };
};
const check = (cwd, args, env = {}) => {
  const clean = { ...process.env, HOME: home, USERPROFILE: home };
  for (const name of ['GITHUB_ACTIONS', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) delete clean[name];
  const run = spawnSync(process.execPath, [command, ...args], { cwd, encoding: 'utf8', env: { ...clean, ...env } });
  return { code: run.status, said: run.stdout + run.stderr };
};
const numbered = (rules) => Object.fromEntries(rules.map(([, , example], i) => [`file${i}.txt`, `one line\nbefore ${example} after\n`]));
const eachFound = (rules, said, folder = '') => {
  rules.forEach(([rule, , example], i) => {
    assert.ok(said.includes(`  ${folder}file${i}.txt:2: ${rule}`), `${rule}: its example was not found\n${said}`);
    assert.ok(!said.includes(example), `${rule}: the value was printed`);
  });
};
const secret = SECRETS.find(([rule]) => rule === 'GitHub token')[2];

test('a clean repository passes', () => {
  const { repo, start } = repository({ 'b.md': 'PASSWORD=${{ secrets.PASSWORD }}\nC:\\Users\\me, http://localhost:4321\n', '.env.example': 'TOKEN=\n' });
  const { code, said } = check(repo, ['--since', start]);
  assert.equal(code, 0, said);
  assert.match(said, /nothing exposed/);
});

test('every rule for secrets finds its example in a file in Git', () => {
  const { repo, start } = repository(numbered(SECRETS));
  const { code, said } = check(repo, ['--since', start]);
  assert.equal(code, 1);
  eachFound(SECRETS, said);
});

test('a build is also checked for what only matters in public', () => {
  const rules = [...SECRETS, ...SERVED];
  const { repo } = repository();
  put(repo, Object.fromEntries(Object.entries(numbered(rules)).map(([name, text]) => [`dist/${name}`, text])));
  const { code, said } = check(repo, ['dist']);
  assert.equal(code, 1);
  eachFound(rules, said, 'dist/');
});

test("a person's folder counts, GitHub's own machine does not", () => {
  const { repo } = repository();
  put(repo, { 'out/engine.wasm': 'x /home/runner/work/a/b.cpp y\n' });
  const clean = check(repo, ['out']);
  assert.equal(clean.code, 0, clean.said);
  for (const path of ['/home/somebody/a.cpp', '/home/runner2/a.cpp', '/Users/somebody/a.cpp']) {
    put(repo, { 'out/engine.wasm': `x /home/runner/work/a/b.cpp ${path} y\n` });
    const found = check(repo, ['out']);
    assert.equal(found.code, 1, `${path}: not found`);
    assert.ok(found.said.includes('path of a computer'), found.said);
  }
});

test('files that should not be there, by their names', () => {
  const { repo, start } = repository(Object.fromEntries(SECRET_FILES.map(([, , path]) => [path, 'x'])));
  const inGit = check(repo, ['--since', start]);
  assert.equal(inGit.code, 1);
  for (const [rule, , path] of SECRET_FILES) assert.ok(inGit.said.includes(`  ${path}: ${rule}`), `${rule}\n${inGit.said}`);

  const site = temp();
  const rules = [...SECRET_FILES, ...SERVED_FILES].filter(([, , path]) => !path.startsWith('.git/')); // (a folder Git would take for its own)
  git(site, 'init', '-q');
  put(site, Object.fromEntries(rules.map(([, , path]) => [`dist/${path}`, 'x'])));
  put(site, { 'dist/.git/HEAD': 'x' });
  const served = check(site, ['dist']);
  for (const [rule, , path] of [...SECRET_FILES, ...SERVED_FILES]) assert.ok(served.said.includes(`  dist/${path}: ${rule}`), `${rule}\n${served.said}`);
});

test('a secret taken out by a later commit, and one only in what a commit says', () => {
  const { repo, start } = repository();
  const bad = commit(repo, { 'gone.txt': `a\n${secret}\n` });
  commit(repo, { 'gone.txt': 'a\n' });
  const told = commit(repo, {}, `key ${secret}`);
  const { code, said } = check(repo, ['--since', start]);
  assert.equal(code, 1);
  assert.ok(said.includes(`  gone.txt:2: GitHub token, in the history, commit ${bad.slice(0, 7)}`), said);
  assert.ok(said.includes(`  commit ${told.slice(0, 7)}:1: GitHub token`), said);
  assert.ok(!said.includes(secret));
  assert.equal(check(repo, ['--history']).code, 1);
  assert.equal(check(repo, ['--since', told]).code, 0, 'what came before --since is not looked at');
  assert.equal(check(repo, ['--since', 'no-such-commit']).code, 2);
});

test('a file added and not committed yet, and text as PowerShell 5 writes it', () => {
  const { repo, start } = repository();
  put(repo, { 'wide.txt': Buffer.from(`\ufeffx\r\n${secret}\r\n`, 'utf16le') });
  assert.equal(check(repo, ['--since', start]).code, 0, 'a file Git does not know stays on the computer');
  git(repo, 'add', 'wide.txt');
  assert.match(check(repo, ['--since', start]).said, / {2}wide\.txt:2: GitHub token/);
});

test("this computer's real values, which no rule would know and no exception covers", () => {
  const me = temp();
  const [value, ip] = ['plain words 42', [203, 0, 113, 7].join('.')];
  put(me, { '.config/notavia/x.env': `# notes\nA_KEY=${value}\nPUBLIC_GA_ID=G-PUBLIC1234\nPANEL_URL=http://${ip}:8000\n` });
  const { repo, start } = repository({ 'b.txt': `G-PUBLIC1234\n${value}\n`, 'c.txt': ip, 'tools/exposed/allow.json': JSON.stringify([{ rule: 'the real A_KEY of x.env', path: '*', why: 'no' }]) });
  const { code, said } = check(repo, ['--since', start], { HOME: me, USERPROFILE: me });
  assert.equal(code, 1);
  assert.ok(said.includes('  b.txt:2: the real A_KEY of x.env'), said);
  assert.ok(said.includes('  c.txt:1: the real server address of x.env'), said);
  assert.ok(!said.includes(value) && !said.includes(ip) && !/\[\w{12}\]/.test(said), said);
  assert.match(said, /^2 found/m);
});

test('an exception counts for its rule, path and value only', () => {
  const { repo, start } = repository({ 'docs/a.txt': secret });
  const [, print] = check(repo, ['--since', start]).said.match(/docs\/a\.txt:1: GitHub token \[(\w{12})\]/);
  const allow = (entry) => put(repo, { 'tools/exposed/allow.json': JSON.stringify([{ rule: 'GitHub token', path: 'docs/*.txt', value: print, why: 'made up', ...entry }]) });
  allow({});
  assert.equal(check(repo, ['--since', start]).code, 0);
  for (const other of [{ path: 'doc.txt' }, { value: '000000000000' }, { value: undefined }, { rule: 'npm token' }]) {
    allow(other);
    assert.equal(check(repo, ['--since', start]).code, 1, JSON.stringify(other));
  }
  allow({ why: '' });
  assert.equal(check(repo, ['--since', start]).code, 2);
});

test("GitHub's log, which is public, gets the place and nothing of the value", () => {
  const { repo, start } = repository({ 'b.txt': secret, [`${secret}.txt`]: 'x' });
  const { code, said } = check(repo, ['--since', start], { GITHUB_ACTIONS: 'true' });
  assert.equal(code, 1);
  assert.match(said, /^::error title=Exposed data::b\.txt:1: GitHub token$/m);
  assert.match(said, /\[hidden\]\.txt:1: GitHub token, in the name of the file/);
  assert.ok(!said.includes(secret) && !/\[\w{12}\]/.test(said), said);
});

test('a site that is up: an internal file, a secret in a script, headers', async () => {
  const server = http.createServer((request, response) => {
    const files = { '/': '<script src="/a.js"></script>', '/a.js': secret, '/.env': 'A=1' };
    response.writeHead(files[request.url] ? 200 : 404, { 'Content-Type': 'text/html' }).end(files[request.url] ?? 'not here');
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const site = `http://127.0.0.1:${server.address().port}`;
  const run = async (strict) => {
    const reported = [];
    const said = [];
    const scan = (bytes, path) => bytes.includes(secret) && reported.push(`secret ${path}`);
    await checkLive({ scan, report: (rule, path) => reported.push(`${rule.split(' "')[0]} ${path}`), note: (line) => said.push(line) }, [[site, strict]]);
    return { reported, said: said.join('\n') };
  };
  try {
    const strict = await run(true);
    assert.deepEqual(strict.reported.slice(0, 2), [`file that should not answer ${site}/.env`, `secret ${site}/a.js`]);
    assert.ok(strict.reported.includes(`header: X-Frame-Options ${site}/`), strict.reported.join('\n'));
    const loose = await run(false);
    assert.equal(loose.reported.length, 2);
    assert.match(loose.said, /warning, headers/);
  } finally {
    server.close();
  }
});
