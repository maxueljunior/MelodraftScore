// Item L23b: a stand-in for the programs of the conversion service (tools/leve/conversao/servico), for
// conversaoServico.test.ts. What it does is written in the test files themselves:
//   probe <kind> <file>...       pdf: "pages=N"; image: "w=W h=H"; audio: "seconds=S" ("broken" gives an error)
//                                ("slowprobe=MS": it waits first)
//   run <engine> <dir> <input>.. waits "sleep=MS", exits "exit=N" (0 writes out/result.<ext> and stats.txt); "env=NAME"
//                                writes that variable in the result, "says" an error as homr's, with a title in it
import fs from 'node:fs';
import path from 'node:path';

const [mode, ...args] = process.argv.slice(2);
const read = f => fs.readFileSync(f, 'latin1');
const num = (text, key, fallback) => Number((new RegExp(key + '=(\\d+(?:\\.\\d+)?)').exec(text) || [])[1] ?? fallback);

if (mode === 'probe') {
    const [kind, ...files] = args;
    const text = read(files[0]);
    await new Promise(r => setTimeout(r, num(text, 'slowprobe', 0)));
    if (text.includes('broken')) { console.log(JSON.stringify({ error: 'invalid' })); process.exit(0); }
    if (kind === 'pdf') console.log(JSON.stringify({ pages: num(text, 'pages', 1) }));
    if (kind === 'image') console.log(JSON.stringify({ images: files.map(f => ({ width: num(read(f), 'w', 100), height: num(read(f), 'h', 100) })) }));
    if (kind === 'audio') console.log(JSON.stringify({ seconds: num(text, 'seconds', 30) }));
} else {
    const [engine, dir, ...inputs] = args;
    const text = read(inputs[0]);
    if (text.includes('says')) console.error(`Found title: Minha Valsa\nAn error occurred while processing ${inputs[0]}: Minha Valsa\nValueError at writer.py:12`);
    const name = /env=(\w+)/.exec(text)?.[1];
    setTimeout(() => {
        const code = num(text, 'exit', 0);
        if (code === 0) {
            fs.mkdirSync(path.join(dir, 'out'), { recursive: true });
            const ext = { homr: 'musicxml', audiveris: 'mxl', transkun: 'mid', mt3: 'mid', basicpitch: 'mid' }[engine];
            fs.writeFileSync(path.join(dir, 'out', 'result.' + ext), `<score engine="${engine}" inputs="${inputs.length}"${name ? ` env="${process.env[name] ?? ''}"` : ''}/>`);
        }
        fs.writeFileSync(path.join(dir, 'stats.txt'), '51200 0.50 0.40 0.10\n');
        process.exit(code);
    }, num(text, 'sleep', 0));
}
