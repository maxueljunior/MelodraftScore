// Item L29 of docs/LEVE.md: what the light version does with a file that does not come, while a new version is being
// published or with no network (leve/src/fetchAgain.ts, pieces.ts), and what the page's own first script needs to say so
// (languages.ts, theme.ts, guardTexts.ts). In the browser: tests/e2e/levePublish.spec.ts.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { again, fetchAgain, fetchFirst, NotArrived, TELL_AFTER_MS, TRY_AGAIN_MS } from '../../leve/src/fetchAgain';
import { TEXTS } from '../../leve/src/guardTexts';
import { CODES, languageOf, type Lang } from '../../leve/src/languages';
import { themeCode } from '../../leve/src/theme';

/** The answers of the site, one for each time it is asked. */
type Answer = number | 'none' | 'cut' | string;
const asked: string[] = [];
function site(...answers: Answer[]): void {
  asked.length = 0;
  vi.stubGlobal('fetch', async (url: string) => {
    const answer = answers[Math.min(asked.length, answers.length - 1)];
    asked.push(url);
    if (answer === 'none') throw new TypeError('Failed to fetch');
    if (answer === 'cut') return { ok: true, status: 200, text: async () => { throw new TypeError('network error'); }, arrayBuffer: async () => { throw new TypeError('network error'); } };
    if (typeof answer === 'number') return { ok: false, status: answer, text: async () => '<html>' };
    return { ok: true, status: 200, text: async () => answer, json: async () => JSON.parse(answer), arrayBuffer: async () => new ArrayBuffer(answer.length) };
  });
}
const text = (response: Response) => response.text();
/** What `work` gives, or the error, with every wait gone through. */
async function settled<T>(work: Promise<T>): Promise<T | Error> {
  const end = work.catch((error: Error) => error);
  await vi.runAllTimersAsync();
  return end;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('navigator', { onLine: true, languages: ['pt-BR'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('a download asked for again', () => {
  it('gives the file at once when it is there', async () => {
    site('here');
    expect(await fetchAgain('https://a.b/x', text)).toBe('here');
    expect(asked).toHaveLength(1);
  });

  it('comes at a later try, whatever stopped the ones before, and says once that it waits', async () => {
    site(404, 'none', 'cut', 'here');
    const waiting = vi.fn();
    expect(await settled(fetchAgain('https://a.b/x', text, undefined, waiting))).toBe('here');
    expect(asked).toHaveLength(4);
    expect(waiting).toHaveBeenCalledTimes(1);
  });

  it('says nothing when it comes at once after the first miss', async () => {
    site(404, 'here');
    const waiting = vi.fn();
    expect(await settled(fetchAgain('https://a.b/x', text, undefined, waiting))).toBe('here');
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS * 10);
    expect(waiting).not.toHaveBeenCalled();
  });

  it('is neither asked for again nor said to be missing while the page is being left', async () => {
    let stay = () => {};
    vi.stubGlobal('window', { leveGuard: { staying: () => new Promise<void>((resolve) => (stay = resolve)) } });
    site('none', 'here');
    const waiting = vi.fn();
    const end = vi.fn();
    void fetchAgain('https://a.b/x', text, undefined, waiting).then(end, end);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(asked).toHaveLength(1);
    expect(waiting).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
    // (it was not left after all)
    stay();
    await vi.runAllTimersAsync();
    expect(end).toHaveBeenCalledWith('here');
    expect(waiting).not.toHaveBeenCalled();
  });

  it('waits longer each time, and stops', async () => {
    site(404);
    let end: unknown;
    void fetchAgain('https://a.b/assets/x.js', text).catch((error: unknown) => (end = error));
    let count = 1;
    for (const wait of TRY_AGAIN_MS) {
      await vi.advanceTimersByTimeAsync(wait - 1);
      expect(asked).toHaveLength(count);
      await vi.advanceTimersByTimeAsync(1);
      expect(asked).toHaveLength((count += 1));
    }
    expect([...TRY_AGAIN_MS]).toEqual([...TRY_AGAIN_MS].sort((a, b) => a - b));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(asked).toHaveLength(TRY_AGAIN_MS.length + 1);
    expect(end).toBeInstanceOf(NotArrived);
    expect(end).toMatchObject({ status: 404, message: 'could not download assets/x.js (404)' });
  });

  it('is not asked for again with no network, nor when what came is wrong', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    site('none');
    expect(await settled(fetchAgain('https://a.b/x', text))).toMatchObject({ status: 0, message: 'could not download x (no answer)' });
    expect(asked).toHaveLength(1);
    vi.stubGlobal('navigator', { onLine: true });
    site('not JSON');
    expect(await settled(fetchAgain('https://a.b/x', (response) => response.json()))).toBeInstanceOf(SyntaxError);
    expect(asked).toHaveLength(1);
    const wrong = vi.fn(async () => { throw new Error('refused'); });
    await settled(again(wrong));
    expect(wrong).toHaveBeenCalledTimes(1);
  });

  it('takes several files together, each at its own pace', async () => {
    site(404, 'a', 'b');
    await settled(fetchFirst(['https://a.b/1', 'https://a.b/2']));
    expect(asked).toEqual(['https://a.b/1', 'https://a.b/2', 'https://a.b/1']);
  });
});

describe('a piece of the app (what the build puts around every import)', () => {
  const FILES = ['./x.js', './y.js'];
  const FROM = 'https://a.b/assets/main.js';
  async function fresh() {
    vi.stubGlobal('document', { querySelectorAll: () => [], baseURI: 'https://a.b/' });
    return import('../../leve/src/pieces');
  }

  it('is only imported until the app runs, and says which files it needed when it fails', async () => {
    const { __vitePreload: load, filesOf } = await fresh();
    site(404);
    expect(await load(async () => 'piece', FILES, FROM)).toBe('piece');
    const error = await load(async () => { throw new TypeError('failed'); }, FILES, FROM).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TypeError);
    expect(filesOf(error)).toEqual(['https://a.b/assets/x.js', 'https://a.b/assets/y.js']);
    expect(filesOf(new Error('another'))).toEqual([]);
    expect(filesOf(undefined)).toEqual([]);
    expect(asked).toEqual([]);
  });

  it('is imported once its files are here, each asked for once, and the app is told when one is late', async () => {
    const { __vitePreload: load, piecesTold } = await fresh();
    const news: string[] = [];
    piecesTold((what) => news.push(what));
    site('a');
    await settled(load(async () => 'piece', FILES, FROM));
    await settled(load(async () => 'piece', ['./y.js', './z.js'], FROM));
    expect(asked).toEqual(['https://a.b/assets/x.js', 'https://a.b/assets/y.js', 'https://a.b/assets/z.js']);
    expect(news).toEqual([]);
    site(404, 404, 'a');
    expect(await settled(load(async () => 'piece', ['./p.js', './q.js'], FROM))).toBe('piece');
    expect(asked).toHaveLength(4);
    expect(news).toEqual([]);
    site(404, 404, 404, 404, 'a');
    expect(await settled(load(async () => 'piece', ['./r.js', './s.js'], FROM))).toBe('piece');
    expect(news).toEqual(['waiting', 'here']);
  });

  it('is never imported when a file does not come, and is asked for again the next time', async () => {
    const { __vitePreload: load, piecesTold } = await fresh();
    const news: string[] = [];
    piecesTold((what) => news.push(what));
    site(404);
    const taken = vi.fn(async () => 'piece');
    expect(await settled(load(taken, ['./x.js'], FROM))).toMatchObject({ status: 404, files: ['https://a.b/assets/x.js'] });
    expect(taken).not.toHaveBeenCalled();
    expect(news).toEqual(['waiting', 'missing']);
    site('a');
    expect(await settled(load(taken, ['./x.js'], FROM))).toBe('piece');
    expect(asked).toHaveLength(1);
  });

  it('that came and does not run is said to be missing too, but not in a page being left', async () => {
    const { __vitePreload: load, piecesTold } = await fresh();
    const news: string[] = [];
    piecesTold((what) => news.push(what));
    site('a');
    const broken = async () => { throw new TypeError('Importing a module script failed.'); };
    expect(await settled(load(broken, ['./x.js'], FROM))).toMatchObject({ message: 'Importing a module script failed.', files: ['https://a.b/assets/x.js'] });
    expect(news).toEqual(['missing']);
    vi.stubGlobal('window', { leveGuard: { staying: () => new Promise(() => {}) } });
    const end = vi.fn();
    void load(broken, ['./x.js'], FROM).then(end, end);
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(end).not.toHaveBeenCalled();
    expect(news).toEqual(['missing']);
  });

  it('taken ahead of its use, is asked for in silence and for longer than a publishing takes', async () => {
    const { __vitePreload: load, ahead, piecesTold } = await fresh();
    const news: string[] = [];
    piecesTold((what) => news.push(what));
    site(404);
    const began = Date.now();
    expect(await settled(ahead(() => load(async () => 'piece', ['./x.js'], FROM)))).toMatchObject({ status: 404 });
    expect(Date.now() - began).toBeGreaterThan(180_000);
    expect(asked.length).toBeLessThan(30);
    expect(news).toEqual([]);
    // (what is asked for next by someone is told again)
    await settled(load(async () => 'piece', ['./x.js'], FROM));
    expect(news).toEqual(['waiting', 'missing']);
  });

  it('taken in silence, is late for whoever needs it meanwhile', async () => {
    const { __vitePreload: load, ahead, piecesTold } = await fresh();
    const news: string[] = [];
    piecesTold((what) => news.push(what));
    site(404, 404, 'a');
    const silent = ahead(() => load(async () => 'piece', ['./x.js'], FROM));
    await vi.advanceTimersByTimeAsync(TELL_AFTER_MS + 100);
    expect(news).toEqual([]);
    const needed = load(async () => 'piece', ['./x.js'], FROM);
    await vi.advanceTimersByTimeAsync(0);
    expect(news).toEqual(['waiting']);
    expect(await settled(needed)).toBe('piece');
    expect(await settled(silent)).toBe('piece');
    expect(asked).toHaveLength(3);
    expect(news).toEqual(['waiting', 'here']);
    // (and never again, once it is here)
    await settled(load(async () => 'piece', ['./x.js'], FROM));
    expect(asked).toHaveLength(3);
    expect(news).toEqual(['waiting', 'here']);
  });

  it('makes a panel one at a time, and again after a failure', async () => {
    const { first } = await fresh();
    let fails = true;
    const make = vi.fn(async () => {
      if (fails) throw new Error('did not come');
      return 'panel';
    });
    const [a, b] = await Promise.allSettled([first('mixer', make), first('mixer', make)]);
    expect([a.status, b.status]).toEqual(['rejected', 'rejected']);
    expect(make).toHaveBeenCalledTimes(1);
    fails = false;
    expect(await first('mixer', make)).toBe('panel');
    expect(make).toHaveBeenCalledTimes(2);
  });

  it('knows whether the site has another version of the app than this page', async () => {
    const { appChanged } = await fresh();
    const page = (entry: string) => `<script type="module" crossorigin src="./assets/${entry}"></script>`;
    vi.stubGlobal('document', { baseURI: 'https://a.b/', querySelector: (selector: string) => (selector === 'script[src$="assets/index-AAA.js"]' ? {} : null) });
    for (const [answer, changed] of [[page('index-AAA.js'), null], [page('index-BBB.js'), 'assets/index-BBB.js'], ['<h1>another page</h1>', null], [404, null], ['none', null]] as const) {
      site(answer);
      expect(await appChanged(), String(answer)).toBe(changed);
    }
  });
});

describe("the page's own first script", () => {
  it('chooses the language as the app does', () => {
    expect(languageOf('ja')).toBe('ja');
    for (const [languages, wanted] of [[['pt-PT'], 'pt'], [['es-MX', 'en'], 'es'], [['zh-TW'], 'zh'], [['ko', 'de-AT'], 'de'], [['ko'], 'en'], [[], 'en']] as [string[], Lang][]) {
      vi.stubGlobal('navigator', { languages, language: languages[0] });
      expect(languageOf(undefined), languages.join()).toBe(wanted);
      expect(languageOf('system'), languages.join()).toBe(wanted);
    }
  });

  it('chooses the theme as the app does', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(themeCode({})).toBe('light');
    expect(themeCode({ theme: 'dark' })).toBe('dark');
    expect(themeCode({ follow: true })).toBe('dark');
    expect(themeCode({ follow: true, contrast: true })).toBe('hc-black');
    expect(themeCode({ contrast: true, theme: 'dark' })).toBe('hc-white');
    expect(themeCode({ contrast: true, contrastTheme: 'black' })).toBe('hc-black');
  });

  it('says the same, whole, in each language of the app', () => {
    expect(Object.keys(TEXTS)).toEqual(Object.keys(CODES));
    for (const [lang, texts] of Object.entries(TEXTS)) {
      expect(texts, lang).toHaveLength(6);
      for (const said of texts) expect(said.trim().length, `${lang}: ${said}`).toBeGreaterThan(1);
      expect(new Set(texts).size, lang).toBe(6);
      // (the name of the app where it did not open, and the button's words as the app has them)
      expect(texts[2], lang).toContain('Melodraft');
      const words = readFileSync(lang === 'en' || lang === 'pt' ? 'leve/src/i18n.ts' : `leve/src/locales/${lang}.ts`, 'utf8');
      expect(words, lang).toContain(`tryAgain: '${texts[4]}'`);
    }
  });
});
