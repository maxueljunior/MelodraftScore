// Item L23g: reads what people wrote after rating a converted score "Bad" (feedback.mjs), from the service's public
// addresses (the one in use and the one before, kept in reserve: docs/CONVERSOR.md), with the token of the service. The token is FEEDBACK_TOKEN in ~/.config/notavia/conversao.env (outside the
// repository, never committed), the same value deploy.mjs gave the service (--env FEEDBACK_TOKEN=...).
//
//   node tools/leve/conversao/servico/respostas.mjs           each record, the newest last
//   node tools/leve/conversao/servico/respostas.mjs --json    as the service gives them
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SITE as BEFORE } from './deploy.mjs';

const file = path.join(os.homedir(), '.config', 'notavia', 'conversao.env');
const token = fs.existsSync(file)
    ? (/^FEEDBACK_TOKEN=(.+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '').trim()
    : '';
if (!token) {
    console.error(`FEEDBACK_TOKEN is missing in ${file}`);
    process.exit(1);
}
const all = [];
for (const site of ['https://convert.melodraft.com', BEFORE]) {
    // (one that is off, or refuses, doesn't hide what the other has)
    const r = await fetch(site + '/feedback', { headers: { Authorization: 'Bearer ' + token } }).catch((e) => e);
    if (r.ok) all.push(...await r.json());
    else {
        console.error(`${site}/feedback ${r.status ? `${r.status} ${(await r.text()).slice(0, 300)}` : r.message}`);
        process.exitCode = 1;
    }
}
all.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));
if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(all, null, 1) + '\n');
} else {
    for (const f of all) console.log(`${f.dia}  ${f.tipo} / ${f.motor} / ${f.lingua}\n  ${f.texto.replace(/\n/g, '\n  ')}\n`);
    console.log(`${all.length} kept`);
}
