// The light version's app (docs/LEVE.md). The engine and its data files are built by tools/leve/setup.sh into
// .cache/leve/ (outside Git): in development they are served from there, and the build copies them next to the
// page, with res/manifest.json. None of it goes through the bundler: the worker downloads it at run time.
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin, type Rollup } from 'vite';
import { AUDIO_FILES, HB_FILES, VIDEO_FILES, buildBrailleIndex, buildManifest, engineDir, engineFiles, hbDir, resDir, soundDir, videoDir } from '../tools/leve/manifest.mjs';
import { homrDir } from '../tools/leve/homr-files.mjs';
import { localHeaders } from '../tools/leve/pages-headers.mjs';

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
  let manifest: Promise<unknown> | null = null;
  const check = () => {
    if (!existsSync(join(engineDir, 'leve_engine.wasm')) || !existsSync(resDir)) {
      throw new Error('the engine is not built: run bash tools/leve/setup.sh');
    }
  };
  const getManifest = () => (manifest ??= (check(), buildManifest()));
  return {
    name: 'leve-engine',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = decodeURIComponent((request.url ?? '').split('?')[0]);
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
      mkdirSync(join(out, 'engine'), { recursive: true });
      for (const name of engineFiles()) cpSync(join(engineDir, name), join(out, 'engine', name));
      if (HB_FILES.every((name) => existsSync(join(hbDir, name)))) {
        mkdirSync(join(out, 'export'), { recursive: true });
        for (const name of HB_FILES) cpSync(join(hbDir, name), join(out, 'export', name));
      }
      if (VIDEO_FILES.every((name) => existsSync(join(videoDir, name)))) {
        mkdirSync(join(out, 'video'), { recursive: true });
        for (const name of VIDEO_FILES) cpSync(join(videoDir, name), join(out, 'video', name));
      }
      cpSync(resDir, join(out, 'res'), { recursive: true });
      writeFileSync(join(out, 'res', 'manifest.json'), JSON.stringify(m));
      writeFileSync(join(out, 'res', 'braille.json'), JSON.stringify(buildBrailleIndex()));
      for (const [name, file] of Object.entries(AUDIO_FILES as Record<string, string>)) {
        if (!existsSync(file)) continue;
        mkdirSync(dirname(join(out, name)), { recursive: true });
        cpSync(file, join(out, name));
      }
      if (existsSync(soundDir)) cpSync(soundDir, join(out, 'sound'), { recursive: true });
      // homr in the browser (item L23a4): without it, File > Convert file… sends every PDF and image to the service.
      if (existsSync(join(homrDir, 'files.json'))) cpSync(homrDir, join(out, 'homr'), { recursive: true });
      else if (process.env.CI) throw new Error('no .cache/leve/homr: run node tools/leve/homr-files.mjs');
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
  base: './',
  plugins: [leveEngine(), preloadApp(), publishedHeaders()],
  worker: { format: 'es' },
  server: { port: 5174 },
  preview: { port: 4174 },
  build: {
    // (LEVE_OUT: another folder to build and test in, while dist-leve/ is served to someone)
    outDir: resolve(here, '..', process.env.LEVE_OUT || 'dist-leve'),
    emptyOutDir: true,
    target: 'es2022',
    // homr.html: the page of File > Convert file… that converts on this computer, in a hidden frame (item L23a4)
    rollupOptions: { input: { index: resolve(here, 'index.html'), homr: resolve(here, 'homr.html') } },
  },
});
