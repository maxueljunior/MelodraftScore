// Item L10q: the plugins' runtime, in the engine's worker. The desktop runs a plugin's script in a QJSEngine
// (ScriptEngine, src/framework/extensions/internal/scriptengine.cpp) whose global object has the plugin API of version 1
// (ExtApiV1 and EngravingApiV1::setup: `api`, `curScore`, `cmd`, `quit`...), with the score's elements wrapped as
// QObjects (src/engraving/api/v1). Here the script runs in this worker and each element is a proxy of a handle that the
// engine answers about (leve_action_plugin, tools/leve/engine/leveplugins.cpp), synchronously, while the engine's action
// "plugin-run" waits for the script (Module.leveRunPlugin). So far: the selection's elements, the properties that are an
// element's property (with undo), the wrappers' parent, type, name, staffIdx, accidental, dots and notes, startCmd and
// endCmd, cmd, quit and api.log; the rest of the API (Cursor, newElement, the score's parts and measures...) is item L10q2.

/** What the page sends the action "plugin-run" (its args), and the engine gives back to the worker to run. */
export interface PluginRun {
  /** The script (an extension's .js: ExtensionRunner evaluates it, then calls the action's function). */
  source: string;
  /** The function to call (Action::func, "main" by default). */
  func: string;
}

/** A handle as the engine gives it: its number, the element's type (ElementType's number, API 1) and type name. */
interface Handle {
  h: number;
  t: number;
  n: string;
}
/** An answer of the engine: {v} the value, {} undefined, {absent} a property the wrapper has not. */
interface Answer {
  v?: unknown;
  absent?: boolean;
}

const isHandle = (value: unknown): value is Handle =>
  typeof value === 'object' && value !== null && 'h' in value && 't' in value && 'n' in value && Object.keys(value).length === 3;

/** The value as the engine takes it in a "set": a boolean, a number, a text or a point (spatium units). */
export function encodeValue(value: unknown): string | null {
  if (typeof value === 'boolean') return `b:${value ? 1 : 0}`;
  if (typeof value === 'number') return Number.isFinite(value) ? `n:${value}` : null;
  if (typeof value === 'string') return `s:${value}`;
  if (typeof value === 'object' && value !== null && 'x' in value && 'y' in value) {
    const { x, y } = value as { x: unknown; y: unknown };
    if (typeof x === 'number' && typeof y === 'number') return `p:${x},${y}`;
  }
  // A wrapper's value (a color read from another element) is its text
  if (typeof value === 'object' && value !== null) return `s:${String(value)}`;
  return null;
}

/**
 * Runs `run` against the engine (`ask`: one request of leve_action_plugin, its JSON answer, or null with no plugin
 * running). Returns 1 when the script ran (also when it threw, as the desktop's runner only logs it), 0 when it could
 * not be evaluated or has not the function.
 */
export function runPlugin(run: PluginRun, ask: (request: string) => string | null, log: Pick<Console, 'log' | 'warn' | 'error'> = console): number {
  const request = (text: string): Answer => {
    const answer = ask(text);
    return answer ? (JSON.parse(answer) as Answer) : {};
  };
  const wrappers = new Map<number, object>();
  const fromEngine = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(fromEngine);
    if (isHandle(value)) return wrap(value);
    return value;
  };
  const wrap = (handle: Handle): object => {
    const known = wrappers.get(handle.h);
    if (known) return known;
    const target = {};
    const proxy = new Proxy(target, {
      get(_, key) {
        if (typeof key !== 'string') return undefined;
        // A wrapper shown as a text (console.log, a + ""): QObject's "Note(0x…)"
        if (key === 'toString') return () => `${handle.n}(${handle.h})`;
        const answer = request(`get\n${handle.h}\n${key}`);
        return 'v' in answer ? fromEngine(answer.v) : undefined;
      },
      set(_, key, value) {
        if (typeof key !== 'string') return false;
        const encoded = encodeValue(value);
        if (encoded !== null) request(`set\n${handle.h}\n${key}\n${encoded}`);
        // (a property the wrapper has not, or a read-only one: the QJSEngine ignores the assignment too)
        return true;
      },
      has(_, key) {
        return typeof key === 'string' && !request(`get\n${handle.h}\n${key}`).absent;
      },
    });
    wrappers.set(handle.h, proxy);
    return proxy;
  };

  // The selection's elements, asked once until something may change the selection (cmd)
  let selection: unknown[] | null = null;
  const selectionElements = (): unknown[] => (selection ??= (fromEngine(request('selection').v ?? []) as unknown[]));
  const curScore = {
    get selection() {
      return { get elements() { return selectionElements(); } };
    },
    /** apiv1::Score::startCmd(actionName) */
    startCmd(name?: string) {
      request(`start\n${typeof name === 'string' ? name.replace(/\n/g, ' ') : ''}`);
    },
    /** apiv1::Score::endCmd(rollback) */
    endCmd(rollback?: boolean) {
      request(`end\n${rollback ? 1 : 0}`);
      selection = null;
    },
  };
  const cmd = (code: string) => {
    request(`cmd\n${String(code)}`);
    selection = null;
  };
  // PluginAPI::quit: the plugin's window closes (a macro has none)
  const quit = () => {};
  // ExtApiV1: api.log (muse::api::LogApi)
  const say = (...args: unknown[]) => log.log('[plugin]', ...args);
  const api = { log: { info: say, debug: say, warn: (...a: unknown[]) => log.warn('[plugin]', ...a), error: (...a: unknown[]) => log.error('[plugin]', ...a) } };

  // (the function's name comes from the plugin's manifest: a name, nothing else)
  if (!/^[A-Za-z_$][\w$]*$/.test(run.func)) return 0;
  let main: () => unknown;
  try {
    // ScriptEngine::evaluate, then call(func): the script's own declarations, and its function called by name
    main = new Function('api', 'curScore', 'cmd', 'quit', `${run.source}\n;return typeof ${run.func} === 'function' ? ${run.func} : null;`)(
      api,
      curScore,
      cmd,
      quit,
    ) as () => unknown;
  } catch (error) {
    log.error('[plugin] failed evaluate js script:', error);
    return 0;
  }
  if (typeof main !== 'function') {
    log.error(`[plugin] no function ${run.func}`);
    return 0;
  }
  try {
    main();
  } catch (error) {
    log.error('[plugin] failed call main function of script:', error);
  }
  return 1;
}
