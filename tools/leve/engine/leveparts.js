/*
 * SPDX-License-Identifier: GPL-3.0-only
 *
 * The engine in parts (item L4d), joined to the engine's JavaScript with --pre-js.
 *
 * tools/leve/split-engine.mjs moves the code of each importer, exporter and of playback out of leve_engine.wasm
 * into a file of its own, leve_engine.<part>.wasm, with binaryen's wasm-split: the same linked program, with one
 * memory and the same static data, only its functions in more than one file. The static data that only a part's code
 * reaches is in the part's file (item L4h), as active data segments at the addresses the linker gave it: instantiating
 * the part writes it into the engine's memory, before any of its functions can run. The engine reaches a part's functions
 * through a function table of the part's own, which the engine exports as "<part>.table" (wasm-split's: the engine's
 * own function table keeps, at a moved function's place, a function of the engine that calls on through it). Until
 * the part is loaded, that table holds placeholders, imported from "leve-part:<part>" and named by their index in
 * it. Calling one loads the part then and there (synchronously: the engine runs in a worker or in Node, which can),
 * whose functions take their places in the table, and goes on into the real function, so nothing ever runs without
 * its code. The page loads a part before it needs it
 * (Module.leveParts.load, while other things download), so the placeholders are only a safety net.
 * An engine that was not split has no such imports, and all of this does nothing.
 */
var leveParts = {
  /** The engine's own exports (its memory, and what wasm-split exported for the parts). */
  exports: null,
  /** Each loaded part's instance, by name. */
  loaded: {},
  /** A part being downloaded by load(), by name. */
  pending: {},
  /** Each part a placeholder had to load, with the placeholder's index in the table: what nothing loaded before. */
  late: [],
  url(name) {
    var file = 'leve_engine.' + name + '.wasm';
    return Module['locateFile'] ? locateFile(file) : new URL(file, import.meta.url).href;
  },
  /** Makes the part's instance from its compiled module, once: its functions take their places in the table. */
  instantiate(name, module) {
    if (!leveParts.loaded[name]) {
      leveParts.loaded[name] = new WebAssembly.Instance(module, { primary: leveParts.exports });
    }
  },
  /** A placeholder was called: the part comes now, while the engine waits. */
  loadNow(name, index) {
    if (leveParts.loaded[name]) return;
    leveParts.late.push(name + ':' + index);
    leveParts.instantiate(name, new WebAssembly.Module(readBinary(leveParts.url(name))));
  },
  /** Downloads and compiles a part without stopping the engine, and puts it in place. Resolves when it is there. */
  load(name) {
    if (leveParts.loaded[name]) return Promise.resolve();
    return (leveParts.pending[name] ??= (async () => {
      var url = leveParts.url(name);
      var module;
      if (typeof WebAssembly.compileStreaming == 'function' && !ENVIRONMENT_IS_NODE) {
        try {
          module = await WebAssembly.compileStreaming(fetch(url, { credentials: 'same-origin' }));
        } catch (e) {
          // a server that does not say application/wasm: as Emscripten does, the bytes then
        }
      }
      module ??= await WebAssembly.compile(await readAsync(url));
      leveParts.instantiate(name, module);
    })().finally(() => delete leveParts.pending[name]));
  },
};
Module['leveParts'] = leveParts;

Module['instantiateWasm'] ??= (imports, done) => {
  var PREFIX = 'leve-part:';
  var withParts = new Proxy(imports, {
    get(target, space) {
      if (typeof space != 'string' || !space.startsWith(PREFIX)) return target[space];
      var name = space.slice(PREFIX.length);
      // Each placeholder is named by its index in the part's table, where the part puts the real function.
      return new Proxy({}, {
        get: (_, index) => (...args) => {
          leveParts.loadNow(name, index);
          return leveParts.exports[name + '.table'].get(Number(index))(...args);
        },
      });
    },
  });
  // As Emscripten's own path does (createWasm), so that Module.wasmBinary, when given, is the one used.
  wasmBinaryFile ??= findWasmBinary();
  instantiateAsync(wasmBinary, wasmBinaryFile, withParts).then((result) => {
    leveParts.exports = result.instance.exports;
    done(result.instance, result.module);
  }, (e) => abort(e));
  return {};
};
