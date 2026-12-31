// @vitest-environment jsdom
// Item L23u of docs/LEVE.md: every refusal the conversion service can give (the codes read from its own code, so that a new
// one fails here) has words of its own in the app, and none shows the code.
import { readFileSync } from 'node:fs';
import { FAILURES } from '../../tools/leve/conversao/servico/feedback.mjs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

/** What the app never causes, or that nothing can be said of but that it went wrong */
const GENERAL = ['not_found', 'not_through_cloudflare', 'forbidden_origin', 'bad_engine', 'bad_instruments', 'bad_times', 'too_many_parts', 'internal'];
/** Of the written feedback and the file sent with it (item L30), which have their own texts */
const FEEDBACK = ['no_text', 'text_too_long', 'feedback_limit', 'feedback_full', 'feedback_unavailable', 'feedback_files_gone', 'feedback_files_full'];

const codes = new Set(
  ['server', 'queue', 'files', 'feedback', 'feedbackFiles'].flatMap((name) => {
    const code = readFileSync(`tools/leve/conversao/servico/${name}.mjs`, 'utf8');
    return [...code.matchAll(/'([a-z]+(?:_[a-z]+)+|busy|internal)'/g)].map((m) => m[1]);
  }),
);

describe('the refusals of the conversion service', () => {
  let warning: (body: Record<string, unknown>) => { title: string; text: string };
  beforeAll(async () => {
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => {} }));
    ({ serviceWarning: warning } = await import('../../leve/src/convertFile'));
  });
  const body = (error: string) => ({ error, pages: 14, max_pages: 10, seconds: 1200, max_seconds: 600, max_pixels: 60e6, max_bytes: 1e6, max_files: 10, resets_at: '2026-12-23T00:00:00Z' });
  const refusals = [
    'unsupported_format', 'mixed_file_types', 'multiple_pdf_files', 'too_many_audio_files', 'too_many_images', 'file_too_large', 'audio_file_too_large', 'body_too_large',
    'combined_image_too_large', 'too_many_pages', 'too_long', 'image_too_large', 'invalid_file', 'no_file', 'one_at_a_time', 'daily_limit', 'queue_full', 'busy', 'low_disk', 'too_slow', 'bad_request',
  ];

  it.each(refusals)('%s is said in words', (code) => {
    expect(codes, 'still a code of the service').toContain(code);
    const { title, text } = warning(body(code));
    expect(title).not.toBe(warning({ error: 'internal' }).title);
    expect(text).not.toMatch(/%\d|[a-z]+_[a-z]+|NaN|undefined/);
  });

  // Item L43b: why there was no score goes with what the person writes, as the service's own list has it
  it('tells the service no reason it does not know, and none of a choice to be made again', () => {
    const told = refusals.map((code) => (warning(body(code)) as { code?: string }).code);
    expect(told.filter((code) => code && !FAILURES.includes(code))).toEqual([]);
    expect(refusals.filter((_, i) => !told[i])).toEqual(['mixed_file_types', 'multiple_pdf_files', 'too_many_audio_files', 'too_many_images', 'one_at_a_time']);
    const app = readFileSync('leve/src/convertFile.ts', 'utf8');
    const own = [...app.matchAll(/, code: '([a-z_]+)'/g)].map((m) => m[1]);
    expect(own.length).toBeGreaterThan(5);
    expect(own.filter((code) => !FAILURES.includes(code))).toEqual([]);
  });

  it('leaves no new code of the service without words', () => {
    const known = new Set([...refusals, ...GENERAL, ...FEEDBACK]);
    const raised = new Set<string>();
    for (const name of ['server', 'queue', 'files', 'feedback', 'feedbackFiles']) {
      const code = readFileSync(`tools/leve/conversao/servico/${name}.mjs`, 'utf8');
      for (const m of code.matchAll(/(?:Error|error)\w*\(\s*\d{3},\s*'([a-z_]+)'/g)) raised.add(m[1]);
    }
    expect(raised.size).toBeGreaterThan(15);
    expect([...raised].filter((code) => !known.has(code))).toEqual([]);
  });

  it('says what is left today when only this file is too much', () => {
    const some = warning({ ...body('daily_limit'), units: 10, units_left: 3, jobs_left: 5 });
    const none = warning({ ...body('daily_limit'), units: 10, units_left: 0, jobs_left: 5 });
    expect(some.title).not.toBe(none.title);
    expect(some.text).toMatch(/10.*3/);
  });

  it('does not say a person sent too much when it was everybody of the same connection (L28)', () => {
    const all = warning({ ...body('daily_limit'), units_left: 0, jobs_left: 0, scope: 'address' });
    expect(all.text).not.toMatch(/%\d|undefined/);
    expect([all.title, all.text]).not.toContain(warning({ ...body('daily_limit'), scope: 'device' }).title);
    expect(all.text).toMatch(/connection/);
  });
});
