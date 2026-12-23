// Item L28: builds the image of the conversion service on GitHub (.github/workflows/converter-image.yml) and publishes it
// as ghcr.io/maxueljunior/melodraft-converter, tagged with today's date and the hash of its files. The branch it pushes,
// wip/converter-image, has only the Dockerfile, the files its COPY lines name and the workflow, with no history: nothing
// else of this computer goes, and the branch in use and its files are not touched.
//
//   node tools/leve/conversao/servico/image.mjs            sends the files, waits for the build, says the tag
//   node tools/leve/conversao/servico/image.mjs --list     only says what would be sent
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const DIR = 'tools/leve/conversao/servico/';
const BRANCH = 'wip/converter-image';
const IMAGE = 'ghcr.io/maxueljunior/melodraft-converter';

export function imageFiles() {
    const dockerfile = fs.readFileSync(path.join(here, 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
    const copied = [...dockerfile.matchAll(/^COPY\s+(?!--from)(?:--chmod=\S+\s+)?(.+?)\s+\S+\/$/gm)].flatMap(m => m[1].split(/\s+/));
    return ['.github/workflows/converter-image.yml', DIR + 'Dockerfile', ...copied.map(n => DIR + n)];
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const files = imageFiles();
    const hash = createHash('sha256');
    for (const f of files) hash.update(f + '\0' + fs.readFileSync(path.join(root, f), 'utf8').replace(/\r\n/g, '\n') + '\0');
    const tag = new Date().toISOString().slice(0, 10) + '-' + hash.digest('hex').slice(0, 8);
    console.log(files.join('\n'));
    console.log(`${IMAGE}:${tag}`);
    if (process.argv.includes('--list')) process.exit(0);

    const index = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'converter-image-')), 'index');
    const run = (cmd, args, env = {}) => execFileSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'inherit'] }).trim();
    const git = (...args) => run('git', args, { GIT_INDEX_FILE: index });
    git('add', '--', ...files); // (into an index of its own)
    const commit = git('commit-tree', git('write-tree'), '-m', tag);
    git('push', '--force', 'origin', `${commit}:refs/heads/${BRANCH}`);
    fs.rmSync(path.dirname(index), { recursive: true, force: true });

    let id = '';
    for (let i = 0; i < 30 && !id; i++) {
        await new Promise(r => setTimeout(r, 4000));
        id = run('gh', ['run', 'list', '--commit', commit, '--json', 'databaseId', '--jq', '.[0].databaseId // ""']);
    }
    if (!id) throw new Error('GitHub started no build');
    console.log(`build ${id}`);
    for (;;) {
        await new Promise(r => setTimeout(r, 15000));
        const [status, conclusion] = run('gh', ['run', 'view', id, '--json', 'status,conclusion', '--jq', '.status + " " + (.conclusion // "")']).split(' ');
        if (status !== 'completed') continue;
        if (conclusion !== 'success') throw new Error(`the build ended with ${conclusion}: gh run view ${id} --log-failed`);
        break;
    }
    console.log(`ready: ${IMAGE}:${tag}`);
}
