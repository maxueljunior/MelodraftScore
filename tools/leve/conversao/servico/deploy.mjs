// Item L23b: puts the conversion service on the VPS through Coolify's API, as landing/deploy-coolify.mjs does for the
// landing. Coolify's "Dockerfile without Git" has only the Dockerfile, so this writes every file of its COPY lines into it
// (heredocs), sends it, deploys (Coolify builds it on the VPS) and checks the service from outside, through Cloudflare.
//
//   node tools/leve/conversao/servico/deploy.mjs --print     the Dockerfile Coolify gets, on stdout
//   node tools/leve/conversao/servico/deploy.mjs --create    once: makes the resource (project "Notavia (teste)")
//   node tools/leve/conversao/servico/deploy.mjs             sends the Dockerfile and deploys
//   node tools/leve/conversao/servico/deploy.mjs --env K=V   sets a variable of the service (config.mjs) and deploys
//   node tools/leve/conversao/servico/deploy.mjs --unset K   takes it away (back to config.mjs's value) and deploys
//
// Reads COOLIFY_URL and COOLIFY_TOKEN (write and deploy) from ~/.config/notavia/coolify-landing.env, and keeps the
// resource's uuid in ~/.config/notavia/conversao.env (both outside the repository, never committed).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SITE = 'https://converter.melodraft.com';
const PROJECT = 'ca57jie3q9yfwmhhkilfju45'; // "Notavia (teste)", where the landing is
const SERVER = 'caxxegeropfu5hnss3g0vh7x'; // localhost: the VPS itself
// The limits of the container (decision of the user, 2026-12-19: about --cpus=1.5 --memory=3g), so the rest of the VPS
// (2 processors, 8 GB) keeps running. No swap: the memory limit is the swap limit.
const LIMITS = { limits_cpus: '1.5', limits_memory: '3g', limits_memory_swap: '3g', limits_memory_reservation: '0' };

// Item L23h2: files larger than this go packed (a RUN that unpacks them), so the Dockerfile stays under the command line
// Coolify writes it with: Linux takes 128 KiB (131,072 bytes) in one argument, and the whole goes there in base64. The
// smaller ones stay readable, as heredocs. Item L23t: the files of one COPY line go in one tar, not each in its own:
// what they have in common is written once (125 KB became 112 KB). Item L23x: packed with Brotli, not gzip, which Node
// unpacks in the image (125 KB became 110 KB). Item L23o5: without the Dockerfile's own comments (121 KB became 117 KB).
// Item L23o6: nor the lines of the Python files that are only a comment (withoutComments: 122 KB became 110 KB).
// Item L30: nor those of the service's own .mjs files (125 KB became 111 KB); they stay in the image GitHub builds.
export const PACK_OVER = 3000;
// Item L33: written with 85 characters, 5 for each 4 bytes, and not in base64, 4 for each 3 (126 KB became 119 KB): the ones from
// "(" on, but for "!" and "#" in the places of "<" (two of them begin a heredoc) and of the backslash.
export function pack85(bytes) {
    const whole = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
    let text = '';
    for (let at = 0; at < whole.length; at += 4) {
        let value = whole.readUInt32BE(at), five = '';
        for (let k = 0; k < 5; k++, value = Math.floor(value / 85)) five = String.fromCharCode(40 + (value % 85)) + five;
        text += five;
    }
    return text.replaceAll('<', '!').replaceAll('\\', '#');
}
const unpack = (length) => `node -e "let s=require('fs').readFileSync(0,'latin1').trim(),b=Buffer.alloc(s.length/5*4),i=0,j,v,c;for(;i<s.length;i+=5){for(v=j=0;j<5;j++){c=s.charCodeAt(i+j);v=v*85+(c==33?20:c==35?52:c-40)}b.writeUInt32BE(v,i/5*4)}process.stdout.write(require('zlib').brotliDecompressSync(b.subarray(0,${length})))"`;

// A tar (ustar) of the files: { name, body, mode }. No owner and no date, so the same files give the same line, and
// Docker's cache of it.
export function tar(files) {
    const out = [];
    for (const { name, body, mode = '644' } of files) {
        const data = Buffer.from(body);
        const h = Buffer.alloc(512);
        h.write(name, 0, 100);
        h.write(mode.padStart(7, '0'), 100);
        h.write('0000000', 108);
        h.write('0000000', 116);
        h.write(data.length.toString(8).padStart(11, '0'), 124);
        h.write('00000000000', 136);
        h.write('        0', 148); // (the sum is taken with its own place blank; then the kind: a file)
        h.write('ustar\0' + '00', 257);
        h.write(h.reduce((sum, b) => sum + b, 0).toString(8).padStart(6, '0') + '\0 ', 148);
        out.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
    }
    return Buffer.concat([...out, Buffer.alloc(1024)]);
}

// A Python file without the lines that are only a comment, outside its strings (homr_patch.py has code in them, whose
// comments homr's files get). The test reads both with Python: the same program.
export function withoutComments(python) {
    let open = ''; // the three quotes of the string the line begins in
    return python.split('\n').filter((line, i) => {
        const kept = open || i === 0 || !/^\s*#/.test(line);
        for (let at = 0; at < line.length;) {
            // inside: up to its end; outside: past a short string or a comment, up to where a long one begins
            const next = (open ? /\\.|'{3}|"{3}/g : /'{3}|"{3}|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|#.*/g);
            next.lastIndex = at;
            const found = next.exec(line);
            if (!found) break;
            at = next.lastIndex;
            if (open) open = found[0] === open ? '' : open;
            else if (/^('{3}|"{3})$/.test(found[0])) open = found[0];
        }
        return kept;
    }).join('\n');
}

// The Dockerfile with each "COPY [--chmod=..] <files> <dir>/" of local files written as heredocs (or packed: PACK_OVER).
export function inlineDockerfile() {
    const text = fs.readFileSync(path.join(here, 'Dockerfile'), 'utf8').replace(/\r\n/g, '\n');
    return text.split('\n').filter((line, i) => i === 0 || !/^\s*#/.test(line)).map(line => {
        const m = /^COPY\s+((?:--chmod=\S+\s+)?)(?!--from)(.+?)\s+(\S+\/)$/.exec(line);
        if (!m) return line;
        const mode = /--chmod=(\S+)/.exec(m[1])?.[1];
        const files = m[2].split(/\s+/).map(name => {
            const body = fs.readFileSync(path.join(here, name), 'utf8').replace(/\r\n/g, '\n');
            return { name, mode, body: name.endsWith('.py') ? withoutComments(body) : name.endsWith('.mjs') ? body.replace(/^[ \t]*\/\/.*\n/gm, '') : body };
        });
        if (files.reduce((sum, f) => sum + Buffer.byteLength(f.body), 0) > PACK_OVER) {
            const all = tar(files);
            const packed = zlib.brotliCompressSync(all, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: all.length } });
            return `RUN mkdir -p ${m[3]} && echo '${pack85(packed)}' | ${unpack(packed.length)} | tar -x --no-same-owner -C ${m[3]}`;
        }
        return files.map(({ name, body }) => {
            const end = 'L23B_END_OF_' + name.replace(/\W/g, '_').toUpperCase();
            if (body.split('\n').includes(end)) throw new Error(`${name} has a line ${end}`);
            return `COPY ${m[1]}<<"${end}" ${m[3]}${name}\n${body.replace(/\n$/, '')}\n${end}`;
        }).join('\n');
    }).join('\n');
}

function readEnv(file) {
    if (!fs.existsSync(file)) return {};
    return Object.fromEntries(fs.readFileSync(file, 'utf8').split(/\r?\n/)
        .filter(l => l && !l.startsWith('#') && l.includes('='))
        .map(l => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]));
}

async function main(args) {
    const dockerfile = inlineDockerfile();
    if (args.includes('--print')) {
        process.stdout.write(dockerfile + '\n');
        return;
    }
    const config = path.join(os.homedir(), '.config', 'notavia');
    const env = readEnv(path.join(config, 'coolify-landing.env'));
    const ours = path.join(config, 'conversao.env');
    for (const k of ['COOLIFY_URL', 'COOLIFY_TOKEN']) if (!env[k]) throw new Error(`${k} is missing in ${config}/coolify-landing.env`);
    const api = async (method, p, body) => {
        const r = await fetch(env.COOLIFY_URL.replace(/\/$/, '') + '/api/v1' + p, {
            method,
            headers: { Authorization: 'Bearer ' + env.COOLIFY_TOKEN, 'Content-Type': 'application/json', Accept: 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
        });
        const text = await r.text();
        if (!r.ok) throw new Error(`${method} ${p}: ${r.status} ${text.slice(0, 500)}`);
        return text ? JSON.parse(text) : {};
    };
    const encoded = Buffer.from(dockerfile).toString('base64');
    console.log(`Dockerfile: ${dockerfile.length} characters, ${encoded.length} in base64`);
    let uuid = readEnv(ours).COOLIFY_CONVERSAO_UUID;

    if (args.includes('--create')) {
        if (uuid) throw new Error(`the resource exists already (${ours})`);
        const made = await api('POST', '/applications/dockerfile', {
            project_uuid: PROJECT, server_uuid: SERVER, environment_name: 'production', dockerfile: encoded,
            ports_exposes: '8000', name: 'Melodraft Conversão', description: 'Converter arquivo (L23b) - homr, Audiveris, Transkun',
            domains: SITE, instant_deploy: false,
        });
        uuid = made.uuid;
        fs.mkdirSync(config, { recursive: true });
        fs.writeFileSync(ours, `# Item L23b (tools/leve/conversao/servico/deploy.mjs). Outside the repository.\nCOOLIFY_CONVERSAO_UUID=${uuid}\n`);
        console.log(`made ${uuid}`);
    }
    if (!uuid) throw new Error(`no resource yet: run with --create (${ours})`);

    await api('PATCH', `/applications/${uuid}`, {
        dockerfile: encoded, ...LIMITS,
        health_check_enabled: true, health_check_path: '/health', health_check_port: '8000', health_check_host: '127.0.0.1',
        health_check_start_period: 30,
    });
    // Only at run time: a value given to the build too would change the image's cache and rebuild it all.
    const envs = await api('GET', `/applications/${uuid}/envs`);
    for (const kv of args.filter((a, i) => args[i - 1] === '--env')) {
        const [key, value] = [kv.slice(0, kv.indexOf('=')), kv.slice(kv.indexOf('=') + 1)];
        const body = { key, value, is_preview: false, is_buildtime: false, is_runtime: true };
        if (envs.some(e => e.key === key && !e.is_preview)) await api('PATCH', `/applications/${uuid}/envs`, body);
        else await api('POST', `/applications/${uuid}/envs`, body);
        console.log(`set ${key}`);
    }
    for (const key of args.filter((a, i) => args[i - 1] === '--unset')) {
        for (const e of envs.filter(x => x.key === key)) await api('DELETE', `/applications/${uuid}/envs/${e.uuid}`);
        console.log(`unset ${key}`);
    }
    if (args.includes('--no-deploy')) return;

    console.log('deploy: Coolify builds the image on the VPS');
    const q = await api('POST', `/deploy?uuid=${uuid}&force=false`, { uuid, force: false });
    const depUuid = q.deployments?.[0]?.deployment_uuid;
    let dep;
    for (let i = 0; i < 180; i++) {
        await new Promise(r => setTimeout(r, 10000));
        const list = await api('GET', `/deployments/applications/${uuid}`);
        const all = list.deployments || list;
        dep = all.find(d => d.deployment_uuid === depUuid) || all[0];
        if (['finished', 'failed', 'cancelled-by-user'].includes(dep.status)) break;
    }
    let logs = [];
    try { logs = JSON.parse(dep.logs || '[]'); } catch { /* none */ }
    console.log(logs.map(e => e.output).filter(o => o && !/^#\d+ (sha256|extracting|DONE|CACHED)/.test(o)).slice(-15).join('\n'));
    const app = await api('GET', `/applications/${uuid}`);
    console.log(`deployment ${dep.status}; app ${app.status}`);
    if (dep.status !== 'finished') process.exit(1);

    const r = await fetch(SITE + '/health');
    console.log(`${SITE}/health ${r.status} ${await r.text()}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main(process.argv.slice(2)).catch(e => { console.error(e.message); process.exit(1); });
}
