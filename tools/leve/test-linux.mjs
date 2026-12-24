// Item L21 of docs/LEVE.md: `npm run test:linux`, the app's tests as GitHub runs them before publishing
// (.github/workflows/publish.yml, jobs app-build and app-tests), in Docker, on this computer: Ubuntu 24.04, the browsers of
// this Playwright version, the Node of publish.yml and the virtual sound card. Chromium on Linux is not the one on Windows:
// on 2026-12-17 it rejected a name in the Permissions-Policy that Windows took, and the tests failed only on GitHub.
//
// What it tests is this folder as it is, commits or not: Git's files, also new ones not ignored, and of .cache/ only
// publish.yml's ENGINE_FILES (bash tools/leve/setup.sh makes them). npm test, npm run build:leve and the browser tests run
// in the container, in a copy, so node_modules/ and dist-leve/ here are not touched. And .cache/leve/homr/ (item L23a4,
// tools/leve/homr-files.mjs). The results, when there are, go to
// .cache/test-linux/. Needs Docker; the first time it makes the image (about 4 GB, 10 minutes) and keeps it.
//
//   npm run test:linux                          everything, as on GitHub (45 to 60 minutes)
//   npm run test:linux -- --no-unit -g "Headers"  without npm test; the other arguments go to Playwright
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const out = resolve(root, '.cache/test-linux');
const args = process.argv.slice(2);
const unit = !args.includes('--no-unit');
const playwrightArgs = args.filter((arg) => arg !== '--no-unit');

const fail = (message) => {
  console.error(`test:linux: ${message}`);
  process.exit(1);
};
const run = (command, commandArgs) => {
  const result = spawnSync(command, commandArgs, { stdio: 'inherit', cwd: root });
  if (result.error) fail(`${command}: ${result.error.message}`);
  return result.status ?? 1;
};

// The versions GitHub uses: Node from publish.yml, Playwright (and so its browsers) from package-lock.json
const workflow = readFileSync(resolve(root, '.github/workflows/publish.yml'), 'utf8');
const nodes = new Set([...workflow.matchAll(/node-version: *(\S+)/g)].map((match) => match[1]));
if (nodes.size !== 1) fail(`publish.yml should name one version of Node, and names ${[...nodes].join(', ') || 'none'}`);
const [node] = nodes;
const lock = JSON.parse(readFileSync(resolve(root, 'package-lock.json'), 'utf8'));
const playwright = lock.packages?.['node_modules/@playwright/test']?.version;
if (!playwright) fail('package-lock.json has no @playwright/test');

// What GitHub keeps of the prepared engine
const engineBlock = workflow.match(/ENGINE_FILES: *\|\r?\n((?:[ \t]+\S.*\r?\n)+)/);
if (!engineBlock) fail('publish.yml has no ENGINE_FILES');
const engineFiles = engineBlock[1].split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
const missing = engineFiles.filter((file) => !existsSync(resolve(root, file)));
if (missing.length) fail(`the engine is not prepared (bash tools/leve/setup.sh): no ${missing.join(', ')}`);
// homr in the browser (item L23a4), which GitHub makes and keeps apart (publish.yml, app-build)
if (!existsSync(resolve(root, '.cache/leve/homr/files.json'))) fail('homr in the browser is not prepared: node tools/leve/homr-files.mjs');
engineFiles.push('.cache/leve/homr');

const listed = spawnSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root,
  maxBuffer: 256 * 1024 * 1024,
});
if (listed.status !== 0) fail(`git ls-files: ${listed.stderr}`);
const files = listed.stdout.toString('utf8').split('\0').filter((file) => file && existsSync(resolve(root, file)));

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'files.lst'), [...files, ...engineFiles].join('\0') + '\0');

const image = `melodraft-test-linux:pw${playwright}-node${node}`;
console.log(`test:linux: ${files.length} files and the engine, Playwright ${playwright}, Node ${node}`);
const started = Date.now();
if (run('docker', ['build', '-q', '-t', image, '--build-arg', `PLAYWRIGHT=${playwright}`, '--build-arg', `NODE=${node}`, resolve(root, 'tools/leve/linux')]) !== 0) {
  fail('docker build failed (is Docker running?)');
}
const status = run('docker', [
  'run', '--rm', '--init', '--ipc=host', '--name', 'melodraft-test-linux',
  '-e', `UNIT=${unit ? 1 : 0}`,
  '-v', `${root}:/src:ro`,
  '-v', `${out}:/out`,
  '-v', 'melodraft-test-linux-npm:/home/pwuser/.npm',
  image, 'melodraft-test-linux', ...playwrightArgs,
]);
const minutes = ((Date.now() - started) / 60000).toFixed(1);
console.log(`\ntest:linux: ${status === 0 ? 'passed' : 'FAILED'} in ${minutes} min${status === 0 ? '' : '; the results are in .cache/test-linux/'}`);
process.exit(status);
