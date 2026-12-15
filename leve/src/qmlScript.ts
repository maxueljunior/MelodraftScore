// Items L10q2 and L10q7: a QML plugin read as a script (pluginRuntime.ts runs it in the engine's worker; item L10q7's
// Tuning and temperaments window also runs it in the page, for what its window does without the score).

/** A block of a QML object read as JavaScript: its declarations and what it names */
interface Block {
  /** The properties as variables and the functions, in the file's order */
  out: string[];
  /** Its Component.onCompleted, as code that calls it */
  completed: string;
  /** Its id, when it has one */
  id: string | null;
  /** Its own properties: name, read-only */
  properties: [string, boolean][];
  /** Its alias properties: name, what they stand for ("commandHistory.index") */
  aliases: [string, string][];
  functions: string[];
  /** Its signals (signal refresh()), and the code of each one's handler (onRefresh: { ... }) */
  signals: string[];
  handlers: Map<string, string>;
}

/**
 * A QML plugin (MuseScore { ... }) as a script: the root object's own properties ("property var x: value") as
 * variables, its functions as they are, its onRun as the function `func`, and its Component.onCompleted called first.
 * Item L10q7: a signal's handler (signal refresh() and onRefresh: { ... }) is a function of the signal's name; a
 * QtObject child (QtObject { id: commandHistory ... }) is an object of its own properties and functions; and the root
 * object's id (id: root) names an object whose properties (also its alias properties, as getters of what they stand
 * for) and functions are the script's, so that root.refresh(), root[name] = value and root.hasOwnProperty(name) work.
 * A property's value is evaluated once, where it is declared (a QML binding is not followed).
 * Item L10q19: the properties in `bound` are declared without their values: their bindings give them (qmlLive.ts).
 * Item L10q20: `guard` names a function that the root object's object is given to (pluginSession.ts).
 * Its other properties (title, version...) and its other child objects (a window's controls) are left out: a plugin
 * with a window gets them from the page (item L10q3: PluginRun.ids). Null when the text has no MuseScore object.
 */
export function qmlScript(qml: string, func: string, withCompleted = true, bound: ReadonlySet<string> = new Set(), guard = ''): string | null {
  // (the root object: a line that starts with it, not a comment that names it)
  const root = /^[ \t]*MuseScore\s*\{/m.exec(qml);
  if (!root) return null;
  const body = qml.slice(root.index + root[0].length);
  // Walks the text as JavaScript: strings, comments, regular expressions and template texts are not brackets
  let i = 0;
  let last = '{';
  const skipString = (quote: string) => {
    for (i++; i < body.length && body[i] !== quote; i++) if (body[i] === '\\') i++;
  };
  const skipRegex = () => {
    let inClass = false;
    for (i++; i < body.length; i++) {
      const c = body[i];
      if (c === '\\') i++;
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) break;
      else if (c === '\n') return;
    }
  };
  /** Moves i past the end of a value or a block starting at i, at depth 0: the matching "}" of a block, or the end of
   *  the line (or of a bracketed expression that goes on); with `closing`, past the bracket that closes the one at i */
  const skipValue = (closing = false): void => {
    let depth = 0;
    for (; i < body.length; i++) {
      const c = body[i];
      if (c === '"' || c === "'" || c === '`') {
        skipString(c);
        last = 'a';
        continue;
      }
      if (c === '/' && body[i + 1] === '/') {
        while (i < body.length && body[i] !== '\n') i++;
        i--;
        continue;
      }
      if (c === '/' && body[i + 1] === '*') {
        i = body.indexOf('*/', i + 2) + 1 || body.length;
        continue;
      }
      if (c === '/' && /[(,=:[!&|?{};+\-*%<>~^]/.test(last)) {
        skipRegex();
        last = 'a';
        continue;
      }
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        depth--;
        if (depth === 0 && (c === '}' || closing)) {
          last = c;
          i++;
          return;
        }
        if (depth < 0) return;
      } else if ((c === '\n' || c === ';') && depth === 0) {
        i++;
        return;
      }
      if (!/\s/.test(c)) last = c;
    }
  };
  /** An object's block, from i (past its "{") to its closing "}" (i stays on it) */
  const block = (outer = false): Block => {
    const b: Block = { out: [], completed: '', id: null, properties: [], aliases: [], functions: [], signals: [], handlers: new Map() };
    while (i < body.length) {
      const rest = body.slice(i);
      const space = /^(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)/.exec(rest);
      if (space) {
        i += space[0].length;
        continue;
      }
      if (rest[0] === '}') break;
      const alias = /^(?:readonly\s+)?property\s+alias\s+(\w+)\s*:\s*([\w.]+)/.exec(rest);
      const property = /^(readonly\s+)?property\s+[\w.<>]+\s+(\w+)\s*(:)?/.exec(rest);
      const fn = /^function\s+(\w+)\s*\(/.exec(rest);
      const handler = /^(onRun|Component\.onCompleted|on[A-Z]\w*)\s*:\s*/.exec(rest);
      const signal = /^signal\s+(\w+)/.exec(rest);
      const id = /^id\s*:\s*(\w+)/.exec(rest);
      const qtObject = /^QtObject\s*\{/.exec(rest);
      const start = i;
      if (alias) {
        i += alias[0].length;
        skipValue();
        b.aliases.push([alias[1], alias[2]]);
      } else if (property) {
        i += property[0].length;
        // (item L10q6: a value may start on the next line, as Lilypond Lyrics' "property var sinalefas:\n [...]")
        while (property[3] && i < body.length && /\s/.test(body[i])) i++;
        const at = i;
        if (property[3]) skipValue();
        const value = body.slice(at, i).trim().replace(/;$/, '');
        b.out.push(`var ${property[2]}${value && !(outer && bound.has(property[2])) ? ` = ${value}` : ''};`);
        b.properties.push([property[2], !!property[1]]);
      } else if (fn) {
        // its parameters, then its body
        i += fn[0].length - 1;
        skipValue(true);
        while (i < body.length && body[i] !== '{') i++;
        skipValue(true);
        b.out.push(body.slice(start, i));
        b.functions.push(fn[1]);
      } else if (handler) {
        i += handler[0].length;
        const at = i;
        skipValue();
        let code = body.slice(at, i).trim();
        if (!code.startsWith('{')) code = `{ ${code} }`;
        if (handler[1] === 'onRun') b.out.push(`function ${func}() ${code}`);
        else if (handler[1] === 'Component.onCompleted') b.completed = `(function () ${code})();`;
        else b.handlers.set(handler[1][2].toLowerCase() + handler[1].slice(3), code);
      } else if (signal) {
        i += signal[0].length;
        skipValue();
        b.signals.push(signal[1]);
      } else if (id) {
        i += id[0].length;
        b.id = id[1];
      } else if (qtObject) {
        i += qtObject[0].length;
        const inner = block();
        i++;
        if (inner.id) b.out.push(`var ${inner.id} = (function () {\n${declarations(inner)}\nreturn ${objectOf(inner)};\n})();`);
      } else {
        // Another property (title: "…"), a handler of a signal it has not, or a child object (Type { … }): left out
        const child = /^[\w.]+\s*\{/.exec(rest);
        if (child) i += child[0].length - 1;
        skipValue();
        if (i === start) i++;
      }
    }
    return b;
  };
  /** A block's declarations, with each of its signals as a function that runs its handler */
  const declarations = (b: Block): string =>
    [...b.out, ...b.signals.map((s) => `function ${s}() ${b.handlers.get(s) ?? '{}'}`)].join('\n');
  /** An object whose properties are the block's variables and whose methods are its functions */
  const objectOf = (b: Block): string => {
    const accessors = [
      ...b.properties.map(([name]) => `${name}: { get: function () { return ${name}; }, set: function (v) { ${name} = v; }, enumerable: true }`),
      ...b.aliases.map(([name, target]) => `${name}: { get: function () { return ${target}; }, set: function (v) { ${target} = v; }, enumerable: true }`),
      ...[...b.functions, ...b.signals].map((name) => `${name}: { value: ${name}, writable: true }`),
    ];
    return `Object.defineProperties({}, {\n${accessors.join(',\n')}\n})`;
  };
  const top = block(true);
  const named = top.id ? `\nvar ${top.id} = ${guard ? `${guard}(${objectOf(top)})` : objectOf(top)};` : '';
  return `${declarations(top)}${named}\n${withCompleted ? top.completed : ''}`;
}

/** The JavaScript files a QML plugin imports (import "lib.js" as Lib, before its MuseScore object), by their path as
 *  written and the name they are imported as. Item L10q4. */
export function qmlImports(qml: string): { path: string; name: string }[] {
  const root = /^[ \t]*MuseScore\s*\{/m.exec(qml);
  const head = root ? qml.slice(0, root.index) : qml;
  return [...head.matchAll(/^[ \t]*import\s+"([^"]+\.js)"\s+as\s+([A-Za-z_$][\w$]*)/gm)].map((m) => ({ path: m[1], name: m[2] }));
}

/** A JavaScript file imported by a QML plugin (a QML JavaScript resource) as one object, `name`, with its top-level
 *  functions and variables as its properties; its ".pragma library" and ".import" lines are left out. Item L10q4. */
export function jsLibrary(name: string, source: string): string {
  const code = source.replace(/^[ \t]*\.(?:pragma|import)\b.*$/gm, '');
  const names = [...new Set([...code.matchAll(/^(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:var|let|const)\s+([A-Za-z_$][\w$]*))/gm)].map((m) => m[1] ?? m[2]))];
  const members = names.map((n) => `${n}: { get: function () { return typeof ${n} === 'undefined' ? undefined : ${n}; }, enumerable: true }`);
  return `var ${name} = (function () {\n${code}\nreturn Object.defineProperties({}, {\n${members.join(',\n')}\n});\n})();`;
}
