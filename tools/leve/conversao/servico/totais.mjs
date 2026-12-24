// Item L28b: how many people used the Converter, by day (UTC), from the service in use (totals.mjs), with the token
// respostas.mjs uses (FEEDBACK_TOKEN in ~/.config/notavia/conversao.env, outside the repository). What Chrome and Edge
// convert on the person's own computer never reaches the service, and is not here: only in Google Analytics.
//
//   node tools/leve/conversao/servico/totais.mjs [days]     the last 14 days, or that many
//   node tools/leve/conversao/servico/totais.mjs --json     as the service gives them
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const file = path.join(os.homedir(), '.config', 'notavia', 'conversao.env');
const token = fs.existsSync(file) ? (/^FEEDBACK_TOKEN=(.+)$/m.exec(fs.readFileSync(file, 'utf8'))?.[1] ?? '').trim() : '';
if (!token) {
    console.error(`FEEDBACK_TOKEN is missing in ${file}`);
    process.exit(1);
}
const r = await fetch('https://convert.melodraft.com/totals', { headers: { Authorization: 'Bearer ' + token } });
if (!r.ok) {
    console.error(`/totals ${r.status} ${(await r.text()).slice(0, 300)}`);
    process.exit(1);
}
const all = await r.json();
const time = s => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);
const some = (o, names) => Object.entries(names).filter(([k]) => o[k]).map(([k, name]) => `${o[k]} ${name}`).join(', ');
if (process.argv.includes('--json')) process.stdout.write(JSON.stringify(all, null, 1) + '\n');
else {
    for (const d of all.slice(-(Number(process.argv[2]) || 14))) {
        const kinds = [d.foto, d.pdf, d.audio];
        const sum = k => kinds.reduce((n, x) => n + x[k], 0);
        const open = sum('comecadas') - sum('terminadas') - sum('falhas') - sum('canceladas');
        const waited = d.espera.reduce((a, b) => a + b, 0);
        let n = 0;
        const half = d.espera_ate_s[d.espera.findIndex(x => (n += x) >= waited / 2)];
        const failed = some(d.motivos, { sem_notas: 'sem música', tempo: 'demoraram demais', erro: 'com erro' });
        const refused = some(d.recusados, { cheio: 'por estar cheio', limite: 'pelo limite', arquivo: 'pelo arquivo', envio: 'cortados no envio', erro: 'com erro' });
        console.log(`${d.dia}  aparelhos: ${d.partidas > 1 ? 'até ' : ''}${d.aparelhos}${d.sem_numero ? `, e ${d.sem_numero} endereços sem número (app antigo)` : ''}${d.partidas ? `; o serviço ligou ${d.partidas}x` : ''}`);
        console.log(`  conversões: ${sum('comecadas')} (${d.foto.comecadas} foto, ${d.pdf.comecadas} PDF, ${d.audio.comecadas} áudio): ${sum('terminadas')} prontas, ${sum('falhas')} falharam${failed ? ` (${failed})` : ''}, ${sum('canceladas')} canceladas${open ? `, ${open} em andamento ou perdidas ao religar` : ''}`);
        if (waited) console.log(`  espera na fila: metade em até ${time(half)}; a maior, ${time(d.espera_maior_s)}`);
        if (refused) console.log(`  arquivos recusados: ${refused}`);
    }
    if (!all.length) console.log('nothing counted yet');
}
