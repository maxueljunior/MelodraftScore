import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  READY_FILE,
  TEMPLATES_DIR,
  TEMPLATES_URL,
  createAppTemplates,
  entryBytes,
  isTemplatePath,
  writeTemplates,
} from '../../tools/engine-probe/overlay/src/web/appjs/distr/apptemplates.js';
import { installedEntries, isUtf8Text, packEntry } from '../../tools/engine-probe/make-templates.mjs';

// The app's score templates in the WebAssembly version (item 2j): the site has them in one file, which the page
// downloads when the app first needs them, and writes where the app looks (appTemplatesPath(), /files/share/templates).

describe('make-templates.mjs', () => {
  it("reads the installed files and folders of share/templates/CMakeLists.txt, with CMake's escapes taken out", () => {
    const cmake = [
      '# adding or renaming templates here should also',
      'install(FILES',
      '      My_First_Score.mscx',
      '      categories.json',
      '      DESTINATION ${Mscore_SHARE_NAME}${Mscore_INSTALL_NAME}templates',
      '      )',
      'install(DIRECTORY',
      '      02-Choral/01-SATB',
      '      02-Choral/08-Barbershop_Quartet_\\(Men\\)',
      '      DESTINATION ${Mscore_SHARE_NAME}${Mscore_INSTALL_NAME}templates/02-Choral',
      '      )',
    ].join('\n');
    expect(installedEntries(cmake)).toEqual({
      files: ['My_First_Score.mscx', 'categories.json'],
      dirs: ['02-Choral/01-SATB', '02-Choral/08-Barbershop_Quartet_(Men)'],
    });
  });

  it('keeps a UTF-8 file as text and anything else (a PNG) as base64, and the page gets the same bytes back', () => {
    const text = new TextEncoder().encode('<metaTag name="workTitle">Ave Maria — ç</metaTag>\n');
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff, 0xfe]);
    expect(isUtf8Text(text)).toBe(true);
    expect(isUtf8Text(png)).toBe(false);
    const a = packEntry('x.mscx', text);
    const b = packEntry('Thumbnails/thumbnail.png', png);
    expect(a.text).toBeDefined();
    expect(b.base64).toBeDefined();
    expect(entryBytes(a)).toEqual(text);
    expect(entryBytes(b)).toEqual(png);
  });
});

describe('isTemplatePath', () => {
  it('takes a relative path inside the folder, and nothing that leaves it', () => {
    expect(isTemplatePath('02-Choral/08-Barbershop_Quartet_(Men)/META-INF/container.xml')).toBe(true);
    expect(isTemplatePath('categories.json')).toBe(true);
    expect(isTemplatePath('../MuseScoreStudio.wasm')).toBe(false);
    expect(isTemplatePath('a/../../b')).toBe(false);
    expect(isTemplatePath('/files/share/x')).toBe(false);
    expect(isTemplatePath('a//b')).toBe(false);
    expect(isTemplatePath('a\\b')).toBe(false);
    expect(isTemplatePath('')).toBe(false);
    expect(isTemplatePath(3)).toBe(false);
  });
});

// A stand-in for Emscripten's FS: the files written in order, and analyzePath
function memoryFs(existing: string[] = []) {
  const files = new Map<string, Uint8Array>(existing.map((p) => [p, new Uint8Array()]));
  const dirs = new Set<string>();
  const order: string[] = [];
  return {
    files,
    dirs,
    order,
    mkdir: (p: string) => {
      if (dirs.has(p)) throw new Error('EEXIST');
      dirs.add(p);
    },
    writeFile: (p: string, d: Uint8Array) => {
      order.push(p);
      files.set(p, d);
    },
    analyzePath: (p: string) => ({ exists: files.has(p) || dirs.has(p) }),
  };
}

const PACK = {
  files: [
    { path: READY_FILE, text: '[{"title":"General","files":["01-General/01-Treble_Clef/01-Treble_Clef.mscx"]}]' },
    { path: '01-General/01-Treble_Clef/01-Treble_Clef.mscx', text: '<museScore version="4.70"/>' },
    { path: '01-General/01-Treble_Clef/Thumbnails/thumbnail.png', base64: 'iVBORw0KGgo=' },
    { path: '../escape.txt', text: 'no' },
  ],
};

function site(pack: unknown) {
  const asked: string[] = [];
  const fetch = async (url: string) => {
    asked.push(url);
    return { ok: true, status: 200, json: async () => pack };
  };
  return { asked, fetch };
}

describe('writeTemplates', () => {
  it('writes every template in the folder, makes the folders, leaves out a path outside it, and writes categories.json last', () => {
    const fs = memoryFs();
    const written = writeTemplates(fs, PACK.files);
    expect(written).toEqual([
      `${TEMPLATES_DIR}/01-General/01-Treble_Clef/01-Treble_Clef.mscx`,
      `${TEMPLATES_DIR}/01-General/01-Treble_Clef/Thumbnails/thumbnail.png`,
      `${TEMPLATES_DIR}/${READY_FILE}`,
    ]);
    expect(fs.order.at(-1)).toBe(`${TEMPLATES_DIR}/${READY_FILE}`);
    expect(fs.dirs.has(`${TEMPLATES_DIR}/01-General/01-Treble_Clef/Thumbnails`)).toBe(true);
    expect([...fs.files.get(`${TEMPLATES_DIR}/01-General/01-Treble_Clef/Thumbnails/thumbnail.png`)!]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect([...fs.files.keys()].some((p) => p.includes('escape'))).toBe(false);
  });
});

describe('createAppTemplates', () => {
  it('downloads the templates once per visit, also for two requests at the same time', async () => {
    const fs = memoryFs();
    const s = site(PACK);
    const templates = createAppTemplates({ fetch: s.fetch, fs: () => fs });
    const [a, b] = await Promise.all([templates.load(), templates.load()]);
    expect(a.ok && b.ok).toBe(true);
    expect(a.written).toHaveLength(3);
    expect(await templates.load()).toEqual(a);
    expect(s.asked).toEqual([TEMPLATES_URL]);
  });

  it('downloads nothing when they are already there', async () => {
    const fs = memoryFs([`${TEMPLATES_DIR}/${READY_FILE}`]);
    const s = site(PACK);
    const templates = createAppTemplates({ fetch: s.fetch, fs: () => fs });
    expect(await templates.load()).toEqual({ ok: true, written: [], error: '' });
    expect(s.asked).toEqual([]);
  });

  it('writes nothing after a failure, or a file without categories.json, or before there is a file system, and tries again', async () => {
    const fs = memoryFs();
    let fail = true;
    const s = site(PACK);
    const fetch = async (url: string) => {
      if (fail) {
        fail = false;
        return { ok: false, status: 503, json: async () => null };
      }
      return s.fetch(url);
    };
    const templates = createAppTemplates({ fetch, fs: () => fs });
    const first = await templates.load();
    expect(first.ok).toBe(false);
    expect(first.error).toMatch(/503/);
    expect(fs.files.size).toBe(0);
    expect((await templates.load()).ok).toBe(true);

    const bad = createAppTemplates({ fetch: site({ files: [{ path: 'x.mscx', text: '' }] }).fetch, fs: () => memoryFs() });
    expect((await bad.load()).error).toMatch(/no categories.json/);
    const none = createAppTemplates({ fetch: site(PACK).fetch, fs: () => null });
    expect((await none.load()).error).toMatch(/no file system/);
  });
});

describe('the build', () => {
  it('copies apptemplates.js to the site, and lets the page tell the app', () => {
    expect(readFileSync('tools/engine-probe/overlay/src/web/appjs/install.js', 'utf8')).toContain('/distr/apptemplates.js');
    expect(readFileSync('tools/engine-probe/overlay/src/app/exported_functions.cmake', 'utf8')).toContain('_parityAppTemplatesLoaded');
    expect(readFileSync('tools/engine-probe/build-app-web.sh', 'utf8')).toContain('make-templates.mjs');
  });
});
