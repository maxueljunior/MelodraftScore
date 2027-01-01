// Item L19 of docs/LEVE.md: the security headers of the light version (leve/public/_headers), as Cloudflare Pages reads
// them (tools/leve/pages-headers.mjs). What they let through is tested in the browser (tests/e2e/leveHeaders.spec.ts).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { headersFor, readRules } from '../../tools/leve/pages-headers.mjs';

const read = (file: string) => readFileSync(file, 'utf8');
const rules = readRules(read('leve/public/_headers'));
const policy = (path: string) =>
  Object.fromEntries(headersFor(rules, path)['content-security-policy'].split('; ').map((part) => [part.split(' ')[0], part.split(' ').slice(1)]));

describe('the rules, read as Cloudflare Pages does', () => {
  const some = readRules('# a comment\n/*\n  X-One: a\n  # inside\n  X-Two: https://b.c/d\n\n/in/*\r\n  X-One: b\r\n/in/some-*.js\n  ! X-Two\n  X-Two: e');
  it('adds up what matches, drops what "!" says and leaves the rest', () => {
    expect(headersFor(some, '/')).toEqual({ 'x-one': 'a', 'x-two': 'https://b.c/d' });
    expect(headersFor(some, '/in/x')).toEqual({ 'x-one': 'a, b', 'x-two': 'https://b.c/d' });
    expect(headersFor(some, '/in/some-1.js')).toEqual({ 'x-one': 'a, b', 'x-two': 'e' });
  });
  it('refuses what it does not know', () => {
    for (const text of ['https://a.b/*\n  X: y', '/:name\n  X: y', '/*/a/*\n  X: y', '  X: y', '/*\n  no colon']) expect(() => readRules(text), text).toThrow();
  });
});

describe("the app's security headers", () => {
  const paths = ['/', '/index.html', '/no-such-page', '/404.css', '/manifest.webmanifest', '/assets/main-x.js', '/assets/engineStart.worker-x.js', '/v/0a1b2c/engine/leve_engine.wasm', '/v/0a1b2c/res/manifest.json', '/sound/x/y.bin', '/v/0a1b2c/audio/MuseAudio.js', '/v/0a1b2c/video/leve_video.mjs'];
  it('are on every answer, once each', () => {
    for (const path of paths) {
      const headers = headersFor(rules, path);
      expect(headers['x-frame-options'], path).toBe('DENY');
      // (this address alone, and no promise that cannot be taken back)
      expect(headers['strict-transport-security'], path).toBe('max-age=31536000');
      // (all off, but for the app itself and no frame: the capture of a tab's sound, item L23f; the screen kept on while a
      //  conversion is waited for, item L27)
      expect(headers['permissions-policy'].split(', ').filter((part) => !/^[a-z-]+=\(\)$/.test(part)), path).toEqual(['display-capture=(self)', 'screen-wake-lock=(self)']);
      expect(headers['content-security-policy'].match(/default-src 'none'/g), path).toHaveLength(1);
      expect(policy(path)['frame-ancestors'], path).toEqual(["'none'"]);
      expect(policy(path)['base-uri'], path).toEqual(["'none'"]);
    }
  });
  it('leave on what the app uses', () => {
    for (const used of ['midi', 'microphone', 'speaker-selection', 'clipboard-read', 'clipboard-write', 'autoplay', 'fullscreen']) {
      expect(headersFor(rules, '/')['permissions-policy']).not.toContain(used);
    }
  });
  it('let nothing inline run, and only Analytics, the conversion service and the two clouds come from another address', () => {
    for (const path of paths) for (const sources of Object.values(policy(path))) expect(sources).not.toContain("'unsafe-inline'");
    // (item L29: but the page's own first script, whose hash the build puts there)
    expect(policy('/')['script-src']).toEqual(["'self'", "'sha256-guard'", 'blob:', "'unsafe-eval'", 'https://www.googletagmanager.com/gtag/js', 'https://accounts.google.com/gsi/client', 'https://apis.google.com']);
    // (item L23c: File > Convert file… talks to the service of item L23b, and to nothing else)
    expect(policy('/')['connect-src'].filter((source) => source !== "'self'")).toEqual([
      'https://*.google-analytics.com',
      'https://www.google.com/g/collect',
      'https://convert.melodraft.com',
      'https://converter.melodraft.com',
      // (item L84c: Google Drive and OneDrive, after the person chooses one of them)
      'https://accounts.google.com/gsi/',
      'https://www.googleapis.com',
      'https://login.microsoftonline.com',
      'https://graph.microsoft.com',
      'https://*.1drv.com',
      'https://api.onedrive.com',
      'https://my.microsoftpersonalcontent.com',
      'https://*.sharepoint.com',
    ]);
    expect(policy('/assets/engineStart.worker-x.js')['script-src']).toEqual(["'self'", "'unsafe-eval'"]);
    // (item L23a4: the app frames only its own page, the converter's; and item L84c: Google's, for its leave and its Picker)
    expect(policy('/')['frame-src']).toEqual(["'self'", 'https://accounts.google.com/gsi/', 'https://docs.google.com']);
  });
  it('leave the page Microsoft comes back to with nothing but its script, and tied to no other window (item L84c)', () => {
    for (const path of ['/cloud/', '/cloud/index.html']) {
      expect(policy(path)).toEqual({ 'default-src': ["'none'"], 'script-src': ["'self'"], 'base-uri': ["'none'"], 'form-action': ["'none'"], 'frame-ancestors': ["'none'"] });
      expect(headersFor(rules, path)['cross-origin-opener-policy']).toBeUndefined();
      expect(headersFor(rules, path)['referrer-policy']).toBe('no-referrer');
    }
    expect(headersFor(rules, '/')['cross-origin-opener-policy']).toBeUndefined();
  });
  it('make the converter\'s page cross-origin isolated on its own, framed only by the app (item L23a4)', () => {
    const page = headersFor(rules, '/homr.html');
    expect(page['x-frame-options']).toBe('SAMEORIGIN');
    expect(policy('/homr.html')['frame-ancestors']).toEqual(["'self'"]);
    expect(policy('/homr.html')['script-src']).toEqual(["'self'"]);
    expect(page['content-security-policy']).not.toContain('google');
    expect(page['document-isolation-policy']).toBe('isolate-and-require-corp');
    expect(page['cross-origin-opener-policy']).toBe('same-origin');
    expect(page['cross-origin-embedder-policy']).toBe('require-corp');
    // the address without .html, where Cloudflare Pages sends the browser on to (308): the same, or the frame is refused
    expect(headersFor(rules, '/homr')).toEqual(page);
    // its worker, and what it downloads (with the threads of onnxruntime-web)
    const worker = headersFor(rules, '/assets/homr.worker-x.js');
    expect(worker['cross-origin-embedder-policy']).toBe('require-corp');
    expect(policy('/assets/homr.worker-x.js')['connect-src']).toEqual(["'self'"]);
    expect(policy('/assets/homr.worker-x.js')['script-src']).toEqual(["'self'", "'unsafe-eval'"]);
    expect(headersFor(rules, '/homr/ort/ort-wasm-simd-threaded.mjs')['cross-origin-embedder-policy']).toBe('require-corp');
    // nothing else of the app gets them
    for (const path of ['/', '/index.html', '/assets/main-x.js', '/assets/engineStart.worker-x.js']) {
      expect(headersFor(rules, path)['cross-origin-embedder-policy'], path).toBeUndefined();
      expect(headersFor(rules, path)['document-isolation-policy'], path).toBeUndefined();
    }
  });
  it('fit the pages, which have no inline script, style or event of their own', () => {
    for (const file of ['leve/index.html', 'leve/homr.html', 'leve/cloud/index.html', 'leve/public/404.html']) {
      const html = read(file).replace(/<!--[\s\S]*?-->/g, '');
      expect(html, file).not.toMatch(/<style|\sstyle=|\son[a-z]+=|javascript:/i);
      expect([...html.matchAll(/<script\b([^>]*)>/g)].every((tag) => /\ssrc=/.test(tag[1])), file).toBe(true);
    }
  });
});
