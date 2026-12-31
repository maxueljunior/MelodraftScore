// Item L46b of docs/LEVE-REGISTRO.md: a change of the app does not go on air under the number that is already there, so that
// the person can follow what changed in each version. .github/workflows/publish.yml runs it in its first job, before the
// engine and the tests. docs/PUBLICAR.md, "As novidades", says the rules in Portuguese. Node and Git only.
//
//   node tools/leve/check-version.mjs <commit that is on air>     (empty: there is none yet, and nothing to compare)
//
// Exit codes: 0 it may go on; 1 it may not (the message says what to do); anything else, it could not check.
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const VERSION_FILE = 'landing/src/version.ts';
/** Alone at the end of a commit's first line (other marks, such as [skip ci], may follow): nobody notices what it changes. */
export const MARK = '[sem novidade]';
const MARKED = /\[sem novidade\](\s*\[[^\]]*\])*\s*$/;
const REVERT = /^This reverts commit [0-9a-f]{40}/m;

// What a person can notice: what the job "changes" of publish.yml counts as the app, without the automation, the packages'
// lists, and the tools that only measure, check or teach and are not part of what is served.
const APP = [
  'leve',
  'tools/leve',
  'landing/src/support.ts',
  'landing/src/vitrine.ts',
  'vitrine/src/art.ts',
  VERSION_FILE,
  'tools/engine-probe/overlay',
  ':(exclude,glob)**/*.md',
  ':(exclude,glob)tools/leve/check-*',
  ':(exclude,glob)tools/leve/compare-*',
  ':(exclude,glob)tools/leve/measure*',
  ':(exclude,glob)tools/leve/*.ps1',
  ':(exclude,glob)tools/leve/busca/**',
  ':(exclude,glob)tools/leve/linux/**',
  ':(exclude)tools/leve/test-linux.mjs',
];

export function checkVersion(onAir, cwd = process.cwd()) {
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const versionAt = (commit) => /MELODRAFT_VERSION = '(\d+\.\d+\.\d+)'/.exec(git('show', `${commit}:${VERSION_FILE}`))?.[1];
  const pass = (message) => ({ ok: true, message });

  if (!onAir) return pass('No publication to compare with.');
  const now = versionAt('HEAD');
  if (!now) throw new Error(`no MELODRAFT_VERSION in ${VERSION_FILE}`);
  // (a publication from before the file existed)
  if (!git('ls-tree', '--name-only', onAir, '--', VERSION_FILE).trim()) return pass(`Version ${now}; none on air.`);
  const before = versionAt(onAir);
  if (!before) throw new Error(`no MELODRAFT_VERSION in ${VERSION_FILE} at ${onAir}`);

  const parts = (version) => version.split('.').map(Number);
  const [a, b] = [parts(now), parts(before)];
  const order = Math.sign(a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
  if (order > 0) return pass(`Version ${now}, over ${before} on air.`);

  const range = `${onAir}..HEAD`;
  if (order < 0) {
    // Going back is for a git revert: the last commit that wrote the number has to be one.
    const last = git('log', '-1', '--no-merges', '--format=%B', range, '--', VERSION_FILE);
    if (REVERT.test(last)) return pass(`Version back from ${before} to ${now}, by a git revert.`);
    return {
      ok: false,
      message: [
        `O número voltou atrás: no ar está a versão ${before}, e aqui é a ${now} (${VERSION_FILE}).`,
        `Suba o número e escreva o texto (docs/PUBLICAR.md, "As novidades").`,
        `Para voltar uma versão às pressas, use git revert: o commit dele pode baixar o número.`,
      ].join('\n'),
    };
  }

  if (!git('diff', '--name-only', onAir, 'HEAD', '--', ...APP).trim()) return pass(`Version ${now}, the app did not change.`);

  // Each commit that changed the app says that nobody notices it, or is a git revert (going back in a hurry).
  let silent = git('log', '--no-merges', '--format=%H%x00%s%x00%B%x01', range, '--', ...APP)
    .split('\x01')
    .map((entry) => entry.trim().split('\x00'))
    .filter(([hash, subject, body]) => hash && !MARKED.test(subject) && !REVERT.test(body));
  // A marked commit that changes no file speaks for all that came before it: for a commit that was pushed without the mark.
  for (const entry of git('log', '--no-merges', '--format=%H%x00%s', range).split('\n')) {
    const [hash, subject] = entry.split('\x00');
    if (!silent.length || !subject || !MARKED.test(subject) || git('diff-tree', '--no-commit-id', '--name-only', '-r', hash).trim()) continue;
    const later = new Set(git('rev-list', range, `^${hash}`).split('\n'));
    silent = silent.filter(([other]) => later.has(other));
  }
  if (!silent.length) return pass(`Version ${now}, and every change of the app is marked ${MARK}.`);
  return {
    ok: false,
    message: [
      `O app mudou, mas o número da versão é o que já está no ar (${now}).`,
      ...silent.slice(0, 10).map(([hash, subject]) => `  ${hash.slice(0, 8)} ${subject.slice(0, 100)}`),
      ...(silent.length > 10 ? [`  e mais ${silent.length - 10}`] : []),
      `Se a pessoa percebe a mudança: suba o número em ${VERSION_FILE} e escreva o texto em leve/src/news/news.ts (docs/PUBLICAR.md, "As novidades").`,
      `Se ninguém percebe: termine a primeira linha do commit com ${MARK}. Se ele já foi enviado:`,
      `git commit --allow-empty -m "Ajuste interno ${MARK}"`,
    ].join('\n'),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let result;
  try {
    result = checkVersion(process.argv[2] ?? '');
  } catch (error) {
    console.error(error.message);
    process.exit(2);
  }
  console.log(result.message);
  if (!result.ok) {
    // (the run's page shows the annotation without a login)
    if (process.env.GITHUB_ACTIONS) console.log(`::error title=Versão sem histórico::${result.message.replaceAll('%', '%25').replaceAll('\n', '%0A')}`);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n\`\`\`\n${result.message}\n\`\`\`\n`);
    process.exit(1);
  }
}
