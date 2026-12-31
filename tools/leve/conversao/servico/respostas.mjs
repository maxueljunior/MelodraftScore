// Item L23g: reads what people wrote after rating a converted score "Bad" (feedback.mjs), from the service's public
// addresses (the one in use and the one before, kept in reserve: docs/CONVERSOR.md), with the token of the service. The token is FEEDBACK_TOKEN in ~/.config/notavia/conversao.env (outside the
// repository, never committed), the same value as the service's.
// Item L43b: who got no score has why the app said so ("falha") on the first line.
// Item L30: who also sent the file has a code and the files' names under the words (feedbackFiles.mjs).
//
//   node tools/leve/conversao/servico/respostas.mjs                    each record, the newest last
//   node tools/leve/conversao/servico/respostas.mjs --json             as the service gives them
//   node tools/leve/conversao/servico/respostas.mjs --baixar [code]    downloads the files not here yet (or of one code)
//   node tools/leve/conversao/servico/respostas.mjs --apagar <code>    deletes the files and the words of a code, there
//                                                                      and here: for the person who writes asking for it
//   ... --site <address>    another service (a test); its token may come in FEEDBACK_TOKEN
//
// The files go to .cache/conversao/ruins/<day>-<code>/, outside Git. The person was told that they are deleted after 90
// days: each run also deletes the ones here 30 days after they were downloaded, or a day before the 90 (copias.mjs). They come from people nobody knows: open them with that in mind.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copies, copiesDir, copyEnds, downloadedOn, expireCopies } from './copias.mjs';
import { CODE_ONLY, FILE_NAME } from './feedbackFiles.mjs';

const args = process.argv.slice(2);
const after = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const file = path.join(os.homedir(), '.config', 'notavia', 'conversao.env');
const token = process.env.FEEDBACK_TOKEN || (fs.existsSync(file)
    ? (/^FEEDBACK_TOKEN=(.+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '').trim()
    : '');
if (!token) {
    console.error(`FEEDBACK_TOKEN is missing in ${file}`);
    process.exit(1);
}
const sites = after('--site') ? [after('--site')] : ['https://convert.melodraft.com', 'https://converter.melodraft.com'];
const ask = (url, method = 'GET') => fetch(url, { method, headers: { Authorization: 'Bearer ' + token } }).catch((e) => e);
const why = async (r) => (r.status ? `${r.status} ${(await r.text()).slice(0, 300)}` : r.message);

const here = copiesDir();
for (const name of expireCopies()) console.error(`${name}: its time here is over, deleted`);

if (args.includes('--apagar')) {
    const code = String(after('--apagar') ?? '').trim().toUpperCase();
    if (!CODE_ONLY.test(code)) {
        console.error('Say the code, as ABCDE-23456.');
        process.exit(1);
    }
    let found = false;
    for (const site of sites) {
        const r = await ask(`${site}/feedback/files/${code}`, 'DELETE');
        if (r.ok) {
            const gone = await r.json();
            found = true;
            console.log(`${site}: ${[gone.arquivos && 'the files', gone.texto && 'the words'].filter(Boolean).join(' and ')} deleted`);
        } else if (r.status === 404) console.log(`${site}: nothing with this code (or the token is not its own)`);
        else {
            console.error(`${site} ${await why(r)}`);
            process.exitCode = 1;
        }
    }
    for (const name of copies().filter(n => n.endsWith('-' + code))) {
        fs.rmSync(path.join(here, name), { recursive: true, force: true });
        found = true;
        console.log(`${name}: deleted here`);
    }
    if (!found) process.exitCode = 1;
    // (no process.exit(): on Windows Node stops with an error of its own when the connections are still being closed)
} else await show();

async function show() {
    const all = [];
    for (const site of sites) {
        // (one that is off, or refuses, doesn't hide what the other has)
        const r = await ask(site + '/feedback');
        if (r.ok) all.push(...(await r.json()).map((f) => ({ ...f, site })));
        else {
            console.error(`${site}/feedback ${await why(r)}`);
            process.exitCode = 1;
        }
    }
    all.sort((a, b) => (a.dia < b.dia ? -1 : a.dia > b.dia ? 1 : 0));

    if (args.includes('--baixar')) {
        const given = after('--baixar');
        const one = given && !given.startsWith('--') ? given.toUpperCase() : null;
        let n = 0;
        for (const { site, ...f } of all) {
            // (the code and the names are checked again here: they become places on this computer)
            if (!f.arquivos?.length || !CODE_ONLY.test(f.envio) || !/^\d{4}-\d{2}-\d{2}$/.test(f.dia) || (one && f.envio !== one)) continue;
            const dir = path.join(here, `${f.dia}-${f.envio}`);
            const today = new Date().toISOString().slice(0, 10);
            if (copyEnds(f.dia) <= today) {
                console.error(`${f.envio}: the service deletes it in a day, not downloaded`);
                continue;
            }
            // (downloading again does not give it more days)
            const baixado = fs.existsSync(dir) ? downloadedOn(dir, f.dia) : today;
            fs.mkdirSync(dir, { recursive: true });
            fs.writeFileSync(path.join(dir, 'comentario.json'), JSON.stringify({ ...f, baixado }, null, 1) + '\n');
            for (const { nome, bytes } of f.arquivos) {
                const to = path.join(dir, nome);
                if (!FILE_NAME.test(nome) || (fs.existsSync(to) && fs.statSync(to).size === bytes)) continue;
                const r = await ask(`${site}/feedback/files/${f.envio}/${nome}`);
                if (r.ok) fs.writeFileSync(to, Buffer.from(await r.arrayBuffer()));
                else {
                    console.error(`${f.envio}/${nome} ${await why(r)}`);
                    process.exitCode = 1;
                }
            }
            n += 1;
            console.log(`${dir}  (deleted here on ${copyEnds(f.dia, baixado)})`);
        }
        console.log(`${n} with files`);
    } else if (args.includes('--json')) {
        process.stdout.write(JSON.stringify(all.map(({ site, ...f }) => f), null, 1) + '\n');
    } else {
        const mb = (bytes) => `${(bytes / 1048576).toFixed(1)} MB`;
        for (const f of all) {
            const files = !f.envio ? '' : `  [${f.envio}] ${f.arquivos?.length ? f.arquivos.map((x) => `${x.nome} (${mb(x.bytes)})`).join(', ') : 'the files did not come, or their 90 days are over'}\n`;
            console.log(`${f.dia}  ${f.tipo} / ${f.motor} / ${f.lingua}${f.falha ? ` / no score: ${f.falha}` : ''}\n  ${f.texto.replace(/\n/g, '\n  ')}\n${files}`);
        }
        console.log(`${all.length} kept, ${all.filter((f) => f.arquivos?.length).length} with files`);
    }
}
