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
// Item L38: why a file was refused, by the service's codes (totals.mjs)
const REASONS = {
    no_file: 'sem arquivo', too_many_parts: 'partes demais no envio', body_too_large: 'envio grande demais', unsupported_format: 'formato não aceito',
    mixed_file_types: 'tipos misturados', multiple_pdf_files: 'mais de um PDF', too_many_audio_files: 'mais de um áudio', too_many_images: 'imagens demais',
    file_too_large: 'PDF grande demais', audio_file_too_large: 'áudio grande demais', combined_image_too_large: 'imagens grandes demais juntas',
    bad_engine: 'programa que não lê esse tipo', bad_instruments: 'instrumentos fora da lista', bad_times: 'compasso de onde continua, escrito errado', invalid_file: 'não deu para ler', too_many_pages: 'páginas demais', image_too_large: 'imagem com pixels demais',
    too_long: 'música longa demais', outro: 'outro motivo',
};
// Item L43d: how a sending broke, and what became of the ones the app sent again
const BROKEN = {
    vazio: 'vazios', sem_partes: 'sem partes', quebrado: 'com o formulário quebrado', cortado: 'cortados no caminho', tamanho: 'com tamanho diferente do dito pelo app',
    sem_formulario: 'sem formulário', lento: 'lentos demais', outro: 'de outro jeito',
};
const AGAIN = { chegou: 'viraram conversão', ja_estava: 'já tinham chegado na primeira vez', recusado: 'recusados', outro: 'de outro jeito' };
const most = (o, name = k => k) => Object.entries(o ?? {}).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${n} ${name(k)}`).join(', ');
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
        const refused = some(d.recusados, { cheio: 'por estar cheio', limite: 'pelo limite', arquivo: 'pelo arquivo', envio: 'que não chegaram inteiros', erro: 'com erro' });
        console.log(`${d.dia}  aparelhos: ${d.partidas > 1 ? 'até ' : ''}${d.aparelhos}${d.sem_numero ? `, e ${d.sem_numero} endereços sem número (app antigo)` : ''}${d.partidas ? `; o serviço ligou ${d.partidas}x` : ''}`);
        console.log(`  conversões: ${sum('comecadas')} (${d.foto.comecadas} foto, ${d.pdf.comecadas} PDF, ${d.audio.comecadas} áudio): ${sum('terminadas')} prontas, ${sum('falhas')} falharam${failed ? ` (${failed})` : ''}, ${sum('canceladas')} canceladas${open ? `, ${open} em andamento ou perdidas ao religar` : ''}`);
        if (waited) console.log(`  espera na fila: metade em até ${time(half)}; a maior, ${time(d.espera_maior_s)}`);
        if (refused) console.log(`  arquivos recusados: ${refused}`);
        // (a day from before L38, or a service still without it, has neither)
        const reasons = most(d.codigos, k => REASONS[k] ?? k);
        if (reasons) console.log(`    motivos: ${reasons}`);
        const broke = most(d.envios, k => BROKEN[k] ?? k);
        if (broke) console.log(`    não chegaram inteiros: ${broke}`);
        const again = most(d.reenvios, k => AGAIN[k] ?? k);
        if (again) console.log(`  enviados de novo pelo app: ${again}`);
        const formats = most(d.formatos);
        if (formats) console.log(`    formatos não aceitos: ${formats}`);
        // Item L38c: apart, what the app refused alone and never sent
        const inApp = Object.values(d.app_codigos ?? {}).reduce((a, b) => a + b, 0);
        if (inApp) console.log(`  recusados no app, antes de enviar: ${inApp}\n    motivos: ${most(d.app_codigos, k => REASONS[k] ?? k)}`);
        const appFormats = most(d.app_formatos);
        if (appFormats) console.log(`    formatos não aceitos: ${appFormats}`);
    }
    if (!all.length) console.log('nothing counted yet');
}
