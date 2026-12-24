// Item L23u of docs/LEVE.md: `npm run iphone:leve -- --converter=http://127.0.0.1:8124` (tools/leve/serve.mjs), Convert file
// on a phone of the network with a conversion service of this computer: the published one answers only the published app.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { settings } from '../../tools/leve/conversao/servico/config.mjs';
import { createService } from '../../tools/leve/conversao/servico/server.mjs';
import { serve } from '../../tools/leve/serve.mjs';
import { CONVERTER_ADDRESS } from '../../leve/src/addresses';

const FAKE = resolve('tests/unit/conversaoFake.mjs');
const ending: (() => unknown)[] = [];
afterEach(async () => {
  for (const end of ending.splice(0).reverse()) await end();
});

describe('the app served with a conversion service of this computer', () => {
  it('sends the app to it, and passes a conversion through', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'serve-'));
    ending.push(() => rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
    writeFileSync(join(dir, 'a.js'), `fetch(\`${CONVERTER_ADDRESS}/limits\`)`);
    const s = settings({ WORK_DIR: join(dir, 'jobs'), FEEDBACK_DIR: join(dir, 'feedback'), MIN_FREE_DISK_BYTES: '0' });
    s.runner = [process.execPath, FAKE, 'run'];
    s.probe = [process.execPath, FAKE, 'probe'];
    const service = createService(s, { log: () => {} });
    ending.push(() => service.close());
    await new Promise<void>((done) => service.server.listen(0, '127.0.0.1', done));
    const { port } = service.server.address() as { port: number };
    const app = await serve(dir, { converter: `http://127.0.0.1:${port}` });
    ending.push(() => app.close());

    expect(await (await fetch(`${app.url}a.js`)).text()).toBe('fetch(`/converter/limits`)');
    expect(await (await fetch(`${app.url}converter/health`)).json()).toMatchObject({ ok: true });
    const form = new FormData();
    form.append('file', new Blob(['%PDF-1.7 music']), 'a.pdf');
    // (from an address of the network, which the service would refuse)
    const sent = await fetch(`${app.url}converter/jobs`, { method: 'POST', body: form, headers: { origin: 'https://192.168.0.2:4174' } });
    expect(sent.status).toBe(202);
    const { id } = (await sent.json()) as { id: string };
    await expect.poll(async () => ((await (await fetch(`${app.url}converter/jobs/${id}`)).json()) as { state: string }).state, { timeout: 10_000 }).toBe('done');
    expect(await (await fetch(`${app.url}converter/jobs/${id}/result`)).text()).toContain('<score-partwise');
  });

  // Item L23a2: PowerShell's npm drops the `--` of `npm run iphone:leve -- --converter=…`, and the app was served without it
  it.each([
    ['as an option', ['--converter=http://127.0.0.1:8124'], {}],
    ['kept by npm in PowerShell', [], { npm_config_converter: 'http://127.0.0.1:8124' }],
  ])('taken %s', async (_, args, env) => {
    const run = spawn(process.execPath, ['tools/leve/serve.mjs', 'leve/public', '--port', '0', ...args], { env: { ...process.env, ...env } });
    ending.push(() => run.kill());
    let said = '';
    run.stdout.on('data', (text) => (said += text));
    await expect.poll(() => said, { timeout: 10_000 }).toContain('pelo serviço deste computador, http://127.0.0.1:8124');
  });

  it('never the published service', async () => {
    await expect(serve('leve/public', { converter: CONVERTER_ADDRESS })).rejects.toThrow('this computer');
  });
});
