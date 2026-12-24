// The light version's app (docs/LEVE.md). The engine and its data files are built by tools/leve/setup.sh into
// .cache/leve/ (outside Git): in development they are served from there, and the build copies them next to the
// page, with the list of them (manifest.mjs). None of it goes through the bundler: the worker downloads it at run time.
//
// Item L29: each of those files is at v/<hash of its content>/ (v/<hash>/engine/leve_engine.wasm, v/<hash>/res/fonts/…),
// and the worker's code has the hash of the list, which has all the others: the page, its scripts and what they download
// are always of one version. A hash after "?" did not do: Cloudflare Pages does not look at it, so while a new version was
// being published the new address could be answered with the old file, which the browser then kept for a year.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, defineConfig, type Plugin, type Rollup } from 'vite';
import { AUDIO_FILES, HB_FILES, VIDEO_FILES, buildBrailleIndex, buildManifest, engineDir, engineFiles, hashOf, hbDir, resDir, soundDir, videoDir, voiceDir } from '../tools/leve/manifest.mjs';
import { homrDir } from '../tools/leve/homr-files.mjs';
import { localHeaders } from '../tools/leve/pages-headers.mjs';
import type { ResManifest } from './src/protocol.ts';

const here = dirname(fileURLToPath(import.meta.url));

const TYPES: Record<string, string> = {
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.xml': 'application/xml',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.bin': 'application/octet-stream',
  '.mp4': 'video/mp4',
  '.zip': 'application/zip',
};

function leveEngine(): Plugin {
  let manifest: Promise<ResManifest> | null = null;
  const check = () => {
    if (!existsSync(join(engineDir, 'leve_engine.wasm')) || !existsSync(resDir)) {
      throw new Error('the engine is not built: run bash tools/leve/setup.sh');
    }
  };
  const getManifest = () => (manifest ??= (check(), buildManifest() as Promise<ResManifest>));
  return {
    name: 'leve-engine',
    // The hash of the list, for the worker's code (engine.worker.ts, init); in development any will do (below)
    async config(_, { command }) {
      return { define: { __LEVE_MANIFEST__: JSON.stringify(command === 'build' ? hashOf(JSON.stringify(await getManifest())) : 'dev') } };
    },
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? '').split('?')[0]).replace(/^\/v\/[^/]+\//, '/');
        if (path === '/res/manifest.json') {
          getManifest().then(
            (m) => response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(m)),
            (error: Error) => response.writeHead(500).end(error.message),
          );
          return;
        }
        // The liblouis tables' list (item L3f3), which the Braille panel downloads.
        if (path === '/res/braille.json') {
          response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(buildBrailleIndex()));
          return;
        }
        // The audio engine (what playing downloads).
        const audio = (AUDIO_FILES as Record<string, string>)[path.slice(1)];
        if (audio && existsSync(audio)) {
          response.writeHead(200, { 'content-type': TYPES[extname(audio)] ?? 'application/octet-stream' });
          response.end(readFileSync(audio));
          return;
        }
        const roots: [string, string][] = [
          ['/engine/', engineDir],
          ['/res/', resDir],
          // The sound font cut by instrument (made with the manifest).
          ['/sound/', soundDir],
          // HarfBuzz for exporting a PDF or an SVG.
          ['/export/', hbDir],
          // The video encoder and its resources for exporting an MP4 video.
          ['/video/', videoDir],
          // The model that hears what is dictated.
          ['/voice/', voiceDir],
          // homr in the browser, for File > Convert file… on a computer (item L23a4; tools/leve/homr-files.mjs).
          ['/homr/', homrDir],
        ];
        for (const [prefix, root] of roots) {
          if (!path.startsWith(prefix)) continue;
          const file = resolve(root, path.slice(prefix.length));
          if (!file.startsWith(root + sep) || !existsSync(file)) break;
          response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
          response.end(readFileSync(file));
          return;
        }
        next();
      });
    },
    async writeBundle(options) {
      const out = options.dir!;
      const m = await getManifest();
      const place = (hash: string, path: string) => {
        const to = join(out, 'v', hash, path);
        mkdirSync(dirname(to), { recursive: true });
        return to;
      };
      for (const name of engineFiles()) cpSync(join(engineDir, name), place(m.engine, `engine/${name}`));
      if (m.fonts) for (const name of HB_FILES) cpSync(join(hbDir, name), place(m.fonts, `export/${name}`));
      if (m.video) for (const name of VIDEO_FILES) cpSync(join(videoDir, name), place(m.video, `video/${name}`));
      const braille = buildBrailleIndex() as { files: ResManifest['files'] };
      for (const [file, [, hash]] of Object.entries({ ...m.files, ...braille.files })) cpSync(join(resDir, file), place(hash, `res/${file}`));
      const list = JSON.stringify(m);
      writeFileSync(place(hashOf(list), 'res/manifest.json'), list);
      writeFileSync(place(m.braille!, 'res/braille.json'), JSON.stringify(braille));
      if (m.audio) {
        for (const [name, file] of Object.entries(AUDIO_FILES)) cpSync(file, place(m.audio.engine, name));
        // (the sound font's pieces have their hash in their names; the browser keeps them by their address: item L5d)
        const [index, hash] = m.audio.soundFont;
        cpSync(soundDir, join(out, 'sound'), { recursive: true, filter: (from) => !from.endsWith('index.json') });
        cpSync(join(soundDir, index.slice('sound/'.length)), place(hash, index));
      }
      if (existsSync(voiceDir)) cpSync(voiceDir, join(out, 'voice'), { recursive: true });
      // homr in the browser (item L23a4): without it, File > Convert file… sends every PDF and image to the service.
      if (existsSync(join(homrDir, 'files.json'))) cpSync(homrDir, join(out, 'homr'), { recursive: true });
      else if (process.env.CI) throw new Error('no .cache/leve/homr: run node tools/leve/homr-files.mjs');
    },
  };
}

/** Item L29: the page's own first script (src/guard.ts), which has to be there when the files of a new version are not: built
 *  apart, put inside index.html, and allowed there by its hash in the policy of _headers, which lets nothing else inline
 *  run. */
function pageGuard(): Plugin {
  let script: Promise<string> | null = null;
  const guard = () =>
    (script ??= build({
      configFile: false,
      root: here,
      publicDir: false,
      logLevel: 'warn',
      build: { write: false, target: 'es2020', lib: { entry: resolve(here, 'src/guard.ts'), formats: ['iife'], name: 'guard' } },
    }).then((built) => {
      const [chunk] = (built as Rollup.RollupOutput[])[0].output;
      // (a page's text has no carriage returns by the time the browser hashes it)
      const code = chunk.code.replace(/\r/g, '').trim();
      if (/<\/script|<!--/i.test(code)) throw new Error('src/guard.ts cannot go inside a page');
      return code;
    }));
  return {
    name: 'leve-guard',
    transformIndexHtml: {
      order: 'post',
      async handler(html, ctx) {
        if (!ctx.filename.replace(/\\/g, '/').endsWith('/leve/index.html')) return;
        // Before anything that can fail, after the page's character set
        if (!html.includes('<title>')) throw new Error('no <title> in index.html');
        const code = await guard();
        return html.replace('<title>', () => `<script>${code}</script>\n    <title>`);
      },
    },
    async writeBundle(options) {
      const file = join(options.dir!, '_headers');
      const rules = readFileSync(file, 'utf8');
      if (rules.split("'sha256-guard'").length !== 2) throw new Error("'sha256-guard' has to be once in public/_headers");
      const hash = createHash('sha256').update(await guard()).digest('base64');
      writeFileSync(file, rules.replace("'sha256-guard'", `'sha256-${hash}'`));
    },
  };
}

const PRELOAD_HELPER = '\0vite/preload-helper.js';
/** Item L29: what the build puts around every import() of the page is src/pieces.ts's __vitePreload, in place of Vite's,
 *  which gives a file that did not come up at once, and opens a dialog without its style sheet the second time. */
function pieces(): Plugin {
  const ours = resolve(here, 'src/pieces.ts').replace(/\\/g, '/');
  return {
    name: 'leve-pieces',
    apply: 'build',
    enforce: 'pre',
    load(id) {
      if (id === PRELOAD_HELPER) return `export { __vitePreload } from ${JSON.stringify(ours)};`;
    },
    generateBundle(_, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'chunk' && file.code.includes('vite:preloadError')) throw new Error("Vite's preload helper is no longer where src/pieces.ts takes its place");
      }
    },
  };
}

/** Item L29: the same for the engine's worker, where Vite puts nothing around an import(): the files of the piece are taken
 *  first (engine.worker.ts, levePiece), the piece's own and what it imports. Not in the script the worker starts with, which
 *  the page starts again (src/engineClient.ts). */
function workerPieces(): Plugin {
  return {
    name: 'leve-worker-pieces',
    renderChunk(code, chunk, _options, { chunks }) {
      const engine = Object.values(chunks).some((other) => other.isEntry && other.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/engineStart.worker.ts'));
      if (!engine || chunk.isEntry || !chunk.dynamicImports.length) return null;
      let made = 0;
      const next = code.replace(/\bimport\(\s*(["'`])\.\/([^"'`]+)\1\s*\)/g, (call, _quote, name: string) => {
        const files = new Set<string>();
        const add = (file: string) => {
          if (files.has(file) || !chunks[file]) return;
          files.add(file);
          chunks[file].imports.forEach(add);
        };
        const folder = chunk.fileName.replace(/[^/]*$/, '');
        add(folder + name);
        // (what this script itself needs is here)
        files.delete(chunk.fileName);
        chunk.imports.forEach((file) => files.delete(file));
        if (!files.size) throw new Error(`no chunk ${name} for the worker's import of it`);
        made += 1;
        return `self.levePiece(${JSON.stringify([...files].map((file) => `./${file.slice(folder.length)}`))},import.meta.url).then(()=>${call})`;
      });
      if (made < chunk.dynamicImports.length) throw new Error(`${chunk.fileName}: ${made} of its ${chunk.dynamicImports.length} imports found`);
      return { code: next, map: null };
    },
  };
}

/** The page's entry (src/boot.ts) runs the app (src/main.ts) only once the texts of its language are here (item L3d):
 *  index.html downloads the app and what it imports at the same time as the entry, so it costs no wait. */
function preloadApp(): Plugin {
  return {
    name: 'leve-preload-app',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        // (only the app's page: homr.html, the converter's frame, item L23a4, needs none of it)
        if (!bundle || !ctx.filename.replace(/\\/g, '/').endsWith('/leve/index.html')) return;
        const chunks = Object.values(bundle).filter((file): file is Rollup.OutputChunk => file.type === 'chunk');
        const main = chunks.find((chunk) => chunk.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/main.ts'));
        if (!main) throw new Error('no chunk for src/main.ts');
        const files = new Set<string>();
        const add = (name: string) => {
          if (files.has(name)) return;
          files.add(name);
          for (const imported of (bundle[name] as Rollup.OutputChunk).imports) add(imported);
        };
        add(main.fileName);
        // The entry and what it imports are in the page already.
        for (const entry of chunks.filter((chunk) => chunk.isEntry)) {
          files.delete(entry.fileName);
          for (const imported of entry.imports) files.delete(imported);
        }
        return [...files].map((file) => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `./${file}` }, injectTo: 'head' as const }));
      },
    },
  };
}

/** Item L19: the built app served here (`vite preview`, which the browser tests use) under the headers of the published one:
 *  above all its Content-Security-Policy, so that what it would block fails in the tests. */
function publishedHeaders(): Plugin {
  return {
    name: 'leve-published-headers',
    configurePreviewServer(server) {
      const headers = localHeaders(join(resolve(server.config.root, server.config.build.outDir), '_headers'));
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? '').split('?')[0]);
        for (const [name, value] of Object.entries(headers(path))) response.setHeader(name, value);
        next();
      });
    },
  };
}

export default defineConfig({
  root: here,
  // For landing/src/support.ts too (supportPage.ts), whose own landing/tsconfig.json needs the landing's packages: where they
  // are not installed (GitHub, test:linux), the build stopped at it.
  tsconfig: './tsconfig.json',
  base: './',
  plugins: [pieces(), leveEngine(), preloadApp(), pageGuard(), publishedHeaders()],
  worker: { format: 'es', plugins: () => [workerPieces()] },
  // (the same as in _headers: the recognizer of the voice works in several threads only in a page kept apart)
  server: { port: 5174, headers: { 'Document-Isolation-Policy': 'isolate-and-credentialless' } },
  preview: { port: 4174 },
  build: {
    // (LEVE_OUT: another folder to build and test in, while dist-leve/ is served to someone)
    outDir: resolve(here, '..', process.env.LEVE_OUT || 'dist-leve'),
    emptyOutDir: true,
    target: 'es2022',
    // (a piece is told the file of its own script too, also when it needs no other: src/pieces.ts)
    modulePreload: { resolveDependencies: (file, files, { hostType }) => (hostType === 'js' && !files.includes(file) ? [file, ...files] : files) },
    // homr.html: the page of File > Convert file… that converts on this computer, in a hidden frame (item L23a4)
    rollupOptions: { input: { index: resolve(here, 'index.html'), homr: resolve(here, 'homr.html') } },
  },
});
