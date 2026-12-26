// Testa a busca com as frases gravadas: node prototipos/busca/testes/frases.mjs [frases-a.json ...]
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
const aqui = new URL('.', import.meta.url);
const ctx = vm.createContext({ console });
for (const f of ['partitura.js', 'dados.js', 'busca.js']) vm.runInContext(readFileSync(new URL('../' + f, aqui), 'utf8'), ctx, { filename: f });
const arquivos = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(aqui).filter((f) => /^frases-.*\.json$/.test(f)).sort();
let certo = 0, total = 0;
for (const a of arquivos) {
  let c = 0; const { frases } = JSON.parse(readFileSync(new URL(a, aqui), 'utf8'));
  for (const [, texto, quer] of frases) {
    const r = vm.runInContext(`Busca.procura(${JSON.stringify(texto)})`, ctx);
    const ids = r.achados.map((f) => f.id); const [tipo, id] = quer.split(/:(.*)/s);
    const ok = tipo === 'ok' ? r.tipo === 'certo' && ids[0] === id : tipo === 'opcoes' ? r.tipo === 'duvida' && ids.includes(id) : ['nada', 'naofaz'].includes(r.tipo);
    if (ok) c++; else console.log(`  x "${texto}" queria ${quer}, veio ${r.tipo} ${ids.join(', ')}`);
  }
  console.log(`${a}: ${c} de ${frases.length}`); certo += c; total += frases.length;
}
console.log(`total: ${certo} de ${total}`);
