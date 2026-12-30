// Item L46b of docs/LEVE-REGISTRO.md: a change of the app does not go on air under the number that is already there. The
// check that publish.yml runs, against repositories made here.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkVersion } from '../../tools/leve/check-version.mjs';

const made: string[] = [];
afterEach(() => made.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true })));

// (without the settings of this computer: no hooks, no signing)
const env = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

/** A repository with the app of version 4.8.0, and that commit as the one on air. */
function repository() {
  const dir = mkdtempSync(join(tmpdir(), 'check-version-'));
  made.push(dir);
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', '-c', 'core.autocrlf=false', ...args], { cwd: dir, env, encoding: 'utf8' }).trim();
  const commit = (message: string, files: Record<string, string> = {}) => {
    for (const [path, text] of Object.entries(files)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), text);
    }
    git('add', '-A');
    git('commit', '--allow-empty', '-qm', message);
  };
  const number = (version: string) => ({ 'landing/src/version.ts': `export const MELODRAFT_VERSION = '${version}';\n` });
  git('init', '-q', '-b', 'main');
  commit('The app', { ...number('4.8.0'), 'leve/src/main.ts': 'one\n' });
  const onAir = git('rev-parse', 'HEAD');
  const check = () => checkVersion(onAir, dir);
  return { dir, git, commit, number, onAir, check };
}

describe('the number of a publication', { timeout: 60_000 }, () => {
  it('stops an app that changed under the number on air, and says what to do', () => {
    const { commit, check } = repository();
    commit('A new button [skip ci]', { 'leve/src/main.ts': 'two\n' });
    const { ok, message } = check();
    expect(ok).toBe(false);
    expect(message).toContain('4.8.0');
    expect(message).toContain('A new button');
    expect(message).toContain('docs/PUBLICAR.md');
    expect(message).toContain('[sem novidade]');
  });

  it('lets a higher number go', () => {
    const { commit, number, check } = repository();
    commit('A new button', { 'leve/src/main.ts': 'two\n' });
    commit('Version 4.10.0', number('4.10.0'));
    expect(check().ok).toBe(true);
  });

  it('lets a marked commit go, but not the unmarked one beside it', () => {
    const { commit, check } = repository();
    commit('A tidier file [sem novidade] [skip ci]', { 'leve/src/main.ts': 'two\n' });
    expect(check().ok).toBe(true);
    commit('A new button', { 'leve/src/button.ts': 'b\n' });
    expect(check().message).toContain('A new button');
    expect(check().message).not.toContain('A tidier file');
    commit('More tidying [sem novidade]', { 'leve/src/main.ts': 'three\n' });
    expect(check().ok).toBe(false);
  });

  it('takes the mark only at the end of the first line', () => {
    const { commit, check } = repository();
    commit('Explain the [sem novidade] mark\n\nPut [sem novidade]', { 'leve/src/main.ts': 'two\n' });
    expect(check().ok).toBe(false);
  });

  it('takes an empty marked commit for all that came before it, and only that', () => {
    const { commit, check } = repository();
    commit('Pushed without the mark', { 'leve/src/main.ts': 'two\n' });
    commit('Internal [sem novidade]');
    expect(check().ok).toBe(true);
    commit('After it', { 'leve/src/main.ts': 'three\n' });
    expect(check().message).toContain('After it');
    expect(check().message).not.toContain('Pushed without the mark');
  });

  it('does not mind the landing, the documentation, the automation, the packages or the tools of this computer', () => {
    const { commit, check } = repository();
    commit('Not the app', {
      'landing/src/pages/index.astro': 'x\n',
      'docs/LEVE.md': 'x\n',
      '.github/workflows/publish.yml': 'x\n',
      'package.json': '{}\n',
      'package-lock.json': '{}\n',
      'tools/leve/check-version.mjs': 'x\n',
      'tools/leve/measure-app.mjs': 'x\n',
      'tools/leve/busca/treino.json': '[]\n',
      'tools/leve/busca/LEIA.md': 'x\n',
      'tests/unit/a.test.ts': 'x\n',
    });
    expect(check().ok).toBe(true);
    commit('The landing and the app share this', { 'landing/src/support.ts': 'x\n' });
    expect(check().ok).toBe(false);
  });

  it('stops a number that goes back', () => {
    const { commit, number, check } = repository();
    commit('Version 4.7.9 [sem novidade]', number('4.7.9'));
    const { ok, message } = check();
    expect(ok).toBe(false);
    expect(message).toContain('git revert');
  });

  it('lets a git revert go back, and take back a change of the same number', () => {
    const { dir, git, commit, number } = repository();
    commit('Version 4.9.0', { ...number('4.9.0'), 'leve/src/main.ts': 'two\n' });
    const onAir = git('rev-parse', 'HEAD');
    commit('A fix', { 'leve/src/main.ts': 'three\n' });
    const fixed = git('rev-parse', 'HEAD');
    git('revert', '--no-edit', fixed);
    expect(checkVersion(fixed, dir).ok).toBe(true);
    git('revert', '--no-edit', onAir);
    expect(checkVersion(onAir, dir)).toMatchObject({ ok: true, message: expect.stringContaining('back from 4.9.0 to 4.8.0') });
  });

  it('lets the first publication go, when there is none to compare with', () => {
    const { dir } = repository();
    expect(checkVersion('', dir).ok).toBe(true);
  });

  it('ends with 1 when run by the workflow and it may not go on, and with 2 when it cannot check', () => {
    const { dir, onAir, commit } = repository();
    const run = (base: string) => spawnSync(process.execPath, [resolve('tools/leve/check-version.mjs'), base], { cwd: dir, env: { ...env, GITHUB_ACTIONS: 'true', GITHUB_STEP_SUMMARY: '' }, encoding: 'utf8' });
    expect(run(onAir).status).toBe(0);
    commit('A new button', { 'leve/src/main.ts': 'two\n' });
    const stopped = run(onAir);
    expect(stopped.status).toBe(1);
    expect(stopped.stdout).toContain('::error title=Versão sem histórico::O app mudou');
    expect(run('0123456789012345678901234567890123456789').status).toBe(2);
  });
});
