// Looks for data that should not be public: keys, tokens and passwords in Git and in what the sites serve, and in what they
// serve also paths of this computer, source maps and files of the project. docs/PUBLICAR.md says what to do with a finding.
// Node and Git only, nothing to install.
//
//   npm run check:exposed                     the files in Git, the commits not pushed yet, and the builds that are there
//                                             (landing/dist, landing/dist-pages, dist-leve)
//   npm run check:exposed -- --history        the same, with every commit of every branch
//   npm run check:exposed -- --since <commit> the same, with the commits after that one
//   npm run check:exposed -- <folder>...      only those builds
//   npm run check:exposed -- --live           only the sites that are up: files that should not answer, and the headers
//
// It says the place and the rule, never the value: GitHub's log of a public repository is public. On this computer it also
// looks for the real values of ~/.config/notavia/*.env, which stay in memory, and gives each finding a short fingerprint, to
// be put in allow.json when it is not a secret. Not looked into: zipped files (.mscz) and the pixels of pictures.
//
// Exit codes: 0 nothing found; 1 something found; 2 it could not check.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import os from 'node:os';
import { join, relative, resolve } from 'node:path';
import { expireCopies } from '../leve/conversao/servico/copias.mjs';
import { SECRET_FILES, SECRETS, SERVED, SERVED_FILES } from './rules.mjs';

const BUILDS = ['landing/dist', 'landing/dist-pages', 'dist-leve'];
// The variables of ~/.config/notavia that are public: every other one is a secret. (A number in an address is not public.)
const PUBLIC = /^(?:\w+_URL|IMAGE|PUBLIC_\w+)$/;
const onGitHub = Boolean(process.env.GITHUB_ACTIONS);

let root = '';
const known = []; // [name, value]
let serverToo = true; // whether the server's number counts
let allowed = [];
const findings = new Map();

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(`could not check: ${hide(error.message)}`);
  process.exitCode = 2;
}

async function main(args) {
  // (what people sent with "Bad", downloaded here: run before each push, this keeps the time limit the privacy page gives)
  for (const name of expireCopies()) console.log(`${name}: a downloaded copy whose time is over, deleted`);
  root = git('rev-parse', '--show-toplevel').trim();
  readKnown();
  const file = join(root, 'tools/exposed/allow.json');
  if (existsSync(file)) allowed = JSON.parse(readFileSync(file, 'utf8'));
  for (const { rule, path, why } of allowed) if (!rule || !path || !why) throw new Error('allow.json: an entry without "rule", "path" or "why"');

  const folders = args.filter((arg) => !arg.startsWith('--'));
  const option = args.find((arg) => arg.startsWith('--'));
  const since = option === '--since' ? folders.shift() : undefined;
  if (option && !['--history', '--since', '--live'].includes(option)) throw new Error(`no option ${option}`);
  if (option === '--since' && !since) throw new Error('--since without a commit');
  if (option && folders.length) throw new Error(`${option} and a folder: one at a time`);

  if (option === '--live') await (await import('./live.mjs')).checkLive({ scan, report, note: console.log });
  else if (folders.length) folders.forEach(checkBuild);
  else {
    checkFiles();
    await checkHistory(option === '--history' ? ['--all'] : [`${since ?? upstream()}..HEAD`]);
    for (const folder of BUILDS) {
      if (existsSync(join(root, folder))) checkBuild(join(root, folder));
      else console.log(`${folder}: not built here, not checked`);
    }
  }
  console.log(`${known.length} real values of this computer also looked for`);
  finish();
}

function git(...args) {
  const run = spawnSync('git', args, { cwd: root || undefined, encoding: 'utf8', maxBuffer: 2 ** 30 });
  if (run.status !== 0) throw new Error(`git ${args[0]}: ${run.error?.message ?? run.stderr.trim()}`);
  return run.stdout;
}

/** The commits GitHub does not have yet start here. */
function upstream() {
  const run = spawnSync('git', ['merge-base', 'HEAD', 'origin/main'], { cwd: root, encoding: 'utf8' });
  if (run.status !== 0) throw new Error('no origin/main to compare with: use --since <commit> or --history');
  return run.stdout.trim();
}

/** The secrets this computer has: the settings kept outside the repository, and, on GitHub, the publishing step's own. */
function readKnown() {
  const folder = join(os.homedir(), '.config', 'notavia');
  const add = (name, value) => value.length >= 8 && !known.some(([, v]) => v === value) && known.push([name, value]);
  for (const file of existsSync(folder) ? readdirSync(folder) : []) {
    if (!file.endsWith('.env')) continue;
    for (const [, name, raw] of readFileSync(join(folder, file), 'utf8').matchAll(/^\s*(\w+)\s*=(.*)$/gm)) {
      const value = raw.trim().replace(/^(["'])(.*)\1$/, '$2');
      if (!PUBLIC.test(name)) add(`${name} of ${file}`, value);
      // The server's number, wherever it is written
      for (const [ip] of value.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)) if (!/^(?:127|10|192\.168)\./.test(ip)) add(`server address of ${file}`, ip);
    }
  }
  for (const name of ['CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID']) if (process.env[name]) add(name, process.env[name]);
}

/** A text with every value that a rule finds taken out of it: for what is printed. */
function hide(text) {
  for (const [, value] of known) text = text.replaceAll(value, '[hidden]');
  for (const [, pattern] of SECRETS) text = text.replace(new RegExp(pattern, `g${pattern.flags}`), '[hidden]');
  return text;
}

function fingerprint(value) {
  return createHash('sha256').update(value, 'latin1').digest('hex').slice(0, 12);
}

/** allow.json's "path" may have a * for what changes with each build. */
function fits(path, pattern) {
  return new RegExp(`^${pattern.split('*').map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`).test(path);
}

function report(rule, path, { line, value, where = '', real = false }) {
  const print = value === undefined ? '' : fingerprint(value);
  // A real value of this computer is never an exception.
  if (!real && allowed.some((a) => a.rule === rule && fits(path, a.path) && (!print || a.value === print))) return;
  const key = `${rule}\n${path}\n${print}`;
  const before = findings.get(key);
  if (!before) findings.set(key, { rule, path, line, where, print: real ? '' : print, more: 0 });
  else if (before.where === where) before.more++;
}

/** Looks in the bytes of one file. Bytes as characters: a picture's description or a program's strings count too. */
function scan(bytes, path, { served = false, where } = {}) {
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe; // what PowerShell 5 writes
  const text = bytes.toString(wide ? 'utf16le' : 'latin1');
  const lineOf = (at) => text.slice(0, at).split('\n').length;
  for (const [name, value] of known) {
    if (!serverToo && name.startsWith('server address')) continue;
    for (let at = text.indexOf(value); at >= 0; at = text.indexOf(value, at + value.length)) report(`the real ${name}`, path, { line: lineOf(at), value, where, real: true });
  }
  for (const [rule, pattern] of served ? [...SECRETS, ...SERVED] : SECRETS) {
    for (const match of text.matchAll(new RegExp(pattern, `g${pattern.flags}`))) {
      report(rule, path, { line: lineOf(match.index), value: match[0], where });
    }
  }
}

function checkName(path, { served = false, where } = {}) {
  for (const [rule, pattern] of served ? [...SECRET_FILES, ...SERVED_FILES] : SECRET_FILES) if (pattern.test(path)) report(rule, path, { where });
  scan(Buffer.from(path, 'latin1'), path, { where: 'in the name of the file' });
}

/** Every file Git knows, also one only added (git add), as it is on the disk now. */
function checkFiles() {
  const files = git('ls-files', '-z').split('\0').filter(Boolean);
  for (const path of files) {
    checkName(path);
    const full = join(root, path);
    if (existsSync(full) && statSync(full).isFile()) scan(readFileSync(full), path);
  }
  console.log(`Git: ${files.length} files`);
}

/** Every version of every file that the commits of `range` brought, and what the commits say. */
async function checkHistory(range) {
  // Old commits have the server's number, and the history is not rewritten (docs/LANDING.md, L58).
  serverToo = range[0] !== '--all';
  const commits = git('log', '--format=%h%x00%B%x01', ...range).split('\x01\n').filter((c) => c.includes('\0'));
  for (const commit of commits) {
    const [id, message] = commit.split('\0');
    scan(Buffer.from(message), `commit ${id}`, { where: 'in what the commit says' });
  }
  const paths = new Map();
  for (const line of commits.length ? git('rev-list', '--objects', ...range).split('\n') : []) {
    const cut = line.indexOf(' ');
    if (cut > 0 && cut < line.length - 1) paths.set(line.slice(0, cut), line.slice(cut + 1)); // (a commit has no path)
  }
  let files = 0;
  for await (const [id, bytes] of blobs([...paths.keys()])) {
    files++;
    const path = paths.get(id);
    const before = findings.size;
    const where = 'in an older version';
    checkName(path, { where });
    scan(bytes, path, { where });
    if (findings.size === before) continue;
    const commit = git('log', '--format=%h', `--find-object=${id}`, ...range).trim().split('\n').at(-1);
    for (const found of [...findings.values()].slice(before)) found.where = `in the history, commit ${commit}`;
  }
  serverToo = true;
  console.log(`history (${range[0] === '--all' ? 'every commit' : hide(range[0])}): ${commits.length} commits, ${files} versions of files`);
}

/** The files among these objects, one by one: [id, bytes]. */
async function* blobs(ids) {
  if (!ids.length) return;
  const cat = spawn('git', ['cat-file', '--batch'], { cwd: root, stdio: ['pipe', 'pipe', 'inherit'] });
  cat.stdin.on('error', () => {}); // (the end of cat-file is seen below)
  cat.stdin.end(`${ids.join('\n')}\n`);
  const chunks = [];
  let held = 0;
  let want; // the header read, and how many bytes follow it
  let seen = 0;
  for await (const chunk of cat.stdout) {
    chunks.push(chunk);
    held += chunk.length;
    if (want && held < want.size + 1) continue;
    let data = Buffer.concat(chunks);
    for (;;) {
      if (!want) {
        const end = data.indexOf(10);
        if (end < 0) break;
        const [id, type, size] = data.toString('latin1', 0, end).split(' ');
        if (size === undefined) throw new Error(`git has no object ${id}`);
        want = { id, type, size: Number(size) };
        data = data.subarray(end + 1);
      }
      if (data.length < want.size + 1) break;
      seen++;
      if (want.type === 'blob') yield [want.id, data.subarray(0, want.size)];
      data = data.subarray(want.size + 1);
      want = undefined;
    }
    chunks.splice(0, chunks.length, data);
    held = data.length;
  }
  if (seen !== ids.length) throw new Error(`git cat-file gave ${seen} of ${ids.length} objects`);
}

/** A folder as a site serves it. */
function checkBuild(folder) {
  const pathOf = (full) => relative(root, full).replace(/\\/g, '/');
  const name = pathOf(resolve(folder));
  const files = readdirSync(folder, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile());
  if (!files.length) throw new Error(`${name}: an empty folder`);
  for (const entry of files) {
    const full = join(entry.parentPath, entry.name);
    const path = pathOf(resolve(full));
    checkName(path, { served: true });
    scan(readFileSync(full), path, { served: true });
  }
  console.log(`${name}: ${files.length} files`);
}

function finish() {
  if (!findings.size) return void console.log('nothing exposed');
  console.error(`${findings.size} found (docs/PUBLICAR.md says what to do; a real key is changed first, and cleaned after):`);
  for (const { rule, path, line, where, print, more } of findings.values()) {
    const place = `${hide(path)}${line ? `:${line}` : ''}${more ? ` and ${more} more in it` : ''}`;
    // Not on GitHub: the fingerprint of a short password could be guessed from.
    console.error(`  ${place}: ${rule}${where ? `, ${where}` : ''}${print && !onGitHub ? ` [${print}]` : ''}`);
    if (onGitHub) {
      const text = `${place}: ${rule}${where ? `, ${where}` : ''}`.replace(/%/g, '%25').replace(/[\r\n]+/g, ' ');
      console.log(`::error title=Exposed data::${text}`);
    }
  }
  process.exitCode = 1;
}
