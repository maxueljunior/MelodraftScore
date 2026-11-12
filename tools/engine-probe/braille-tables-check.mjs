// Item 2e3e of docs/PARIDADE.md: for every table of Preferences > Braille's list, are the files the page would have
// (the embedded ones and the ones distr/brailletables.js downloads) enough for liblouis?
//
// For each of the list's tables (BrailleConfiguration::brailleTableList, read from the tag's source), a folder gets
// only the files of EMBEDDED_TABLES and of tableClosure(table) (the page's own code), from <tables>, the folder that
// make-braille-tables.mjs writes. Then, in the parity-wasm image, the tag's liblouis is compiled natively with
// braille-tables-check.c, which checks the table and translates a word with "unicode.dis,<table>" in each folder, as
// the app does (NotationBraille::updateTableForLyricsFromPreferences, Braille::brailleLyrics).
// Usage: node tools/engine-probe/braille-tables-check.mjs <tables folder> <work folder> [<brailleconfiguration.cpp>]
// The tables folder can be .cache/phase0/out/web/braille-tables. Writes <work>/report.txt; exit 1 on a failure.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { EMBEDDED_TABLES, tableClosure, tableFileOf } from './overlay/src/web/appjs/distr/brailletables.js';

const tables = resolve(process.argv[2] ?? '.cache/phase0/out/web/braille-tables');
const work = resolve(process.argv[3] ?? '.cache/braille-tables-check');
const here = resolve(fileURLToPath(new URL('.', import.meta.url)));
const configSource = process.argv[4]
  ? readFileSync(process.argv[4], 'utf8')
  : execFileSync('git', ['-C', '.cache/ms', 'show', 'HEAD:src/braille/internal/brailleconfiguration.cpp'], { encoding: 'utf8' });

// The list's entries: the strings of brailleTableList()
const list = configSource.slice(configSource.indexOf('brailleTableList()'));
const entries = [...list.matchAll(/^\s*"([^"]+\[[^\]]+\])",?\s*$/gm)].map((m) => m[1]);
const manifest = JSON.parse(readFileSync(join(tables, 'tables.json'), 'utf8'));

rmSync(work, { recursive: true, force: true });
mkdirSync(join(work, 'cases'), { recursive: true });
const lines = [];
const notOnSite = [];
for (const entry of entries) {
  const name = tableFileOf(entry);
  if (!manifest.files.includes(name)) {
    notOnSite.push(name);
    continue;
  }
  const dir = join(work, 'cases', name);
  mkdirSync(dir);
  const files = new Set([...EMBEDDED_TABLES, ...tableClosure(name, manifest.includes)]);
  for (const f of files) copyFileSync(join(tables, f), join(dir, f));
  lines.push(name);
}
// A control: a table whose includes are left out must fail, or the check proves nothing
const control = lines.find((n) => tableClosure(n, manifest.includes).some((f) => f !== n && !EMBEDDED_TABLES.has(f)));
const controlDir = join(work, 'cases', 'control');
mkdirSync(controlDir);
for (const f of [...EMBEDDED_TABLES, control]) copyFileSync(join(tables, f), join(controlDir, f));
writeFileSync(join(work, 'cases.txt'), lines.join('\n') + '\n');
console.log(`${entries.length} entries in the list, ${lines.length} folders, not on the site: ${notOnSite.join(', ') || 'none'}`);

const script = `set -e
SRC=/work/ms/src/braille/thirdparty/liblouis
B=/tmp/louis && rm -rf $B && mkdir -p $B/liblouis
cp $SRC/liblouis/*.c $SRC/liblouis/*.h $B/liblouis/
# configure_file, as the tag's CMakeLists.txt does it (WIDECHARS_ARE_UCS4 is set there)
sed 's/^#cmakedefine WIDECHARS_ARE_UCS4/#define WIDECHARS_ARE_UCS4/' $SRC/configMS.h > $B/liblouis/config.h
sed 's/@WIDECHAR_TYPE@/unsigned int/' $SRC/liblouis/liblouis.h.in > $B/liblouis/liblouis.h
gcc -O1 -w -DTABLESDIR=dataPathPtr -I$B -I$B/liblouis -o $B/check /probe/braille-tables-check.c \\
  $B/liblouis/commonTranslationFunctions.c $B/liblouis/compileTranslationTable.c $B/liblouis/logging.c \\
  $B/liblouis/lou_backTranslateString.c $B/liblouis/lou_translateString.c $B/liblouis/maketable.c \\
  $B/liblouis/pattern.c $B/liblouis/utils.c
set +e
while read -r t; do
  [ -n "$t" ] || continue
  $B/check /cases/"$t" "$t" "the and with knowledge Ou-tra Can-ção über 123" 2>&1 | tail -1
done < /cases.txt
echo "CONTROL $($B/check /cases/control "${control}" "the" 2>&1 | tail -1)"
`;
writeFileSync(join(work, 'run.sh'), script);
const out = execFileSync('docker', ['run', '--rm', '-v', 'parity-ms:/work:ro', '-v', `${here}:/probe:ro`,
  '-v', `${join(work, 'cases')}:/cases:ro`, '-v', `${join(work, 'cases.txt')}:/cases.txt:ro`, '-v', `${join(work, 'run.sh')}:/run.sh:ro`,
  'parity-wasm:1', 'bash', '/run.sh'], { encoding: 'utf8', env: { ...process.env, MSYS_NO_PATHCONV: '1' }, maxBuffer: 64 << 20 });
writeFileSync(join(work, 'report.txt'), out);
const ok = out.split('\n').filter((l) => l.startsWith('OK ')).length;
const failed = out.split('\n').filter((l) => l && !l.startsWith('OK ') && !l.startsWith('CONTROL '));
const controlLine = out.split('\n').find((l) => l.startsWith('CONTROL ')) ?? 'CONTROL (none)';
const controlFailed = controlLine.startsWith(`CONTROL FAIL ${control}`);
console.log(`${ok} of ${lines.length} tables checked and translated with only the page's files; failures: ${failed.length}`);
for (const f of failed.slice(0, 20)) console.log(`  ${f}`);
console.log(`control, ${control} without its includes: ${controlFailed ? 'fails, as it must' : `did not fail (${controlLine})`}`);
if (!existsSync(join(work, 'report.txt')) || failed.length || ok !== lines.length || notOnSite.length || !controlFailed) process.exit(1);
