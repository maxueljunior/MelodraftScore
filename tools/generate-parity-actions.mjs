// Lists every action MuseScore Studio registers, as the checklist in docs/parity-actions.md.
// Boxes already ticked stay ticked, so this can be re-run on a newer version.
// Usage: node tools/generate-parity-actions.mjs .cache/ms
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const OUTPUT = 'docs/parity-actions.md';
const SOURCES = {
  'Notação': 'src/notationscene/internal/notationuiactions.cpp',
  'Aplicativo e janelas': 'src/appshell/internal/applicationuiactions.cpp',
  'Projeto e arquivos': 'src/project/internal/projectuiactions.cpp',
  'Reprodução': 'src/playback/internal/playbackuiactions.cpp',
  'Áudio': 'src/framework/audio/main/internal/audiouiactions.cpp',
  'Instrumentos': 'src/instrumentsscene/internal/instrumentsuiactions.cpp',
  'Paletas': 'src/palette/internal/paletteuiactions.cpp',
  'Plugins e extensões': 'src/framework/extensions/internal/extensionsuiactions.cpp',
  'Espaços de trabalho': 'src/framework/workspace/internal/workspaceuiactions.cpp',
  'Navegação por teclado': 'src/framework/ui/internal/navigationuiactions.cpp',
  'Várias janelas': 'src/framework/multiwindows/internal/multiwindowsuiactions.cpp',
  'MuseSampler': 'src/framework/musesampler/internal/musesampleruiactions.cpp',
  'Atualizações': 'src/framework/update/internal/updateuiactions.cpp',
  'VST': 'src/framework/vst/internal/vstuiactions.cpp',
};

const clone = process.argv[2];
if (!clone) throw new Error('Pass the path of a MuseScore clone.');

// Ticked actions, with the note saying which version was checked (" — só WebAssembly"). Unticked ones
// keep their notes too (what is done and what is still missing).
const NOTE = ' — ';
const done = new Map();
const notes = new Map();
if (fs.existsSync(OUTPUT)) {
  for (const match of fs.readFileSync(OUTPUT, 'utf8').matchAll(/^- \[([ x])\] `([^`]+)`(.*)$/gm)) {
    const at = match[3].indexOf(NOTE);
    const note = at < 0 ? '' : match[3].slice(at).trimEnd();
    if (match[1] === 'x') done.set(match[2], note);
    else if (note) notes.set(match[2], note);
  }
}

function actionsIn(text) {
  // Codes kept in constants, as static const ActionCode FULL_SCREEN_CODE("fullscreen"): left out before item 2f2
  const constants = new Map([...text.matchAll(/\bActionCode\s+(\w+)\s*\(\s*"([^"]+)"\s*\)/g)].map((m) => [m[1], m[2]]));
  const found = new Map();
  for (const block of text.split(/\bUiAction\(/).slice(1)) {
    const code = /^\s*"([^"]+)"/.exec(block)?.[1] ?? constants.get(/^\s*(\w+)\s*,/.exec(block)?.[1]);
    if (!code) continue;
    const name = code.replace(/^action:\/\//, '');
    const title = /TranslatableString\("[^"]*",\s*"((?:[^"\\]|\\.)*)"/.exec(block)?.[1] ?? '';
    if (!found.has(name)) found.set(name, title);
  }
  return found;
}

let total = 0;
let ticked = 0;
const sections = [];
for (const [area, path] of Object.entries(SOURCES)) {
  const text = execFileSync('git', ['-C', clone, 'show', `HEAD:${path}`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = [];
  for (const [name, title] of actionsIn(text)) {
    const isDone = done.has(name);
    total++;
    if (isDone) ticked++;
    lines.push(`- [${isDone ? 'x' : ' '}] \`${name}\`${title ? ` ${title}` : ''}${done.get(name) ?? notes.get(name) ?? ''}`);
  }
  sections.push(`## ${area} (${lines.length})\n\nFonte: \`${path}\`\n\n${lines.join('\n')}\n`);
}

fs.writeFileSync(
  OUTPUT,
  `# Ações do MuseScore Studio 4.7.6\n\nGerado por \`tools/generate-parity-actions.mjs\` a partir do código-fonte. Marque \`[x]\` só depois de verificar contra o app real. Sem nota, a marca vale para a versão com Verovio; \`— só WebAssembly\` indica que foi verificada apenas na versão WebAssembly; \`— só na entrada de notas\` indica que a ação funciona no modo de entrada de notas, mas ainda não sobre uma seleção fora dele.\n\n**${ticked} de ${total} feitas.**\n\n${sections.join('\n')}`,
);
console.log(`${ticked} of ${total} done`);
