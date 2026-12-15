// Item L10q8: a QML file read as its tree of objects (the window of a user's plugin, drawn by qmlWindow.ts from it):
// each object's type, id, properties (as their JavaScript text), handlers, property declarations and children. Only
// reads; nothing is evaluated here.

export interface QmlDeclared {
  name: string;
  /** Its type as written ("var", "string", "date", "alias", "list<>") */
  type: string;
  /** What an alias property stands for ("optNextMeasure.checked"), or null */
  alias: string | null;
  /** Its value as written, or null */
  expr: string | null;
}

export interface QmlNode {
  /** The type as written ("ColumnLayout", "Controls.Button") */
  type: string;
  id: string | null;
  /** Each property set, by its name as written ("text", "Layout.fillWidth", "ButtonGroup.group"), as its text */
  props: Map<string, string>;
  /** A property whose value is an object ("model: ListModel { … }") */
  objects: Map<string, QmlNode>;
  /** Each handler ("onClicked", "Component.onCompleted"), as written: a block, a function or an expression */
  handlers: Map<string, string>;
  /** Item L10q20: its own functions, by their names, as written */
  functions: Map<string, string>;
  /** Its own properties (property bool x: …, property alias y: …) */
  declared: QmlDeclared[];
  children: QmlNode[];
}

export interface QmlFile {
  root: QmlNode;
  /** The modules imported, in order ("QtQuick.Controls", "Muse.UiComponents", "MuseScore") */
  imports: string[];
}

/** The text read from a position: strings, comments and regular expressions are not brackets */
class Reader {
  i = 0;
  readonly s: string;
  constructor(s: string) {
    this.s = s;
  }

  /** Past spaces and comments; `lines`: also past line ends */
  space(lines = true): void {
    const s = this.s;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '\n' && !lines) return;
      if (/\s/.test(c)) this.i++;
      else if (c === '/' && s[this.i + 1] === '/') while (this.i < s.length && s[this.i] !== '\n') this.i++;
      else if (c === '/' && s[this.i + 1] === '*') this.i = s.indexOf('*/', this.i + 2) + 2 || s.length;
      else return;
    }
  }

  word(): string {
    const m = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/.exec(this.s.slice(this.i, this.i + 200));
    if (!m) return '';
    this.i += m[0].length;
    return m[0];
  }

  private skipString(quote: string): void {
    const s = this.s;
    for (this.i++; this.i < s.length && s[this.i] !== quote; this.i++) if (s[this.i] === '\\') this.i++;
    this.i++;
  }

  /** The end of an expression from here: a bracketed whole, or the end of its line (an operator at a line's end or at
   *  the next line's start goes on), or a ";"; `bracket`: only the bracketed whole that starts here (a function's
   *  parameters, then its body) */
  expression(bracket = false): string {
    const s = this.s;
    const start = this.i;
    let depth = 0;
    let last = '';
    // (past its last character that is not a space or a comment)
    let end = start;
    while (this.i < s.length) {
      const c = s[this.i];
      if (c === '"' || c === "'" || c === '`') {
        this.skipString(c);
        last = 'a';
        end = this.i;
        continue;
      }
      if (c === '/' && (s[this.i + 1] === '/' || s[this.i + 1] === '*')) {
        const at = this.i;
        this.space(false);
        if (this.i === at) this.i++;
        continue;
      }
      if (c === '/' && (last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last))) {
        let inClass = false;
        for (this.i++; this.i < s.length && s[this.i] !== '\n'; this.i++) {
          const d = s[this.i];
          if (d === '\\') this.i++;
          else if (d === '[') inClass = true;
          else if (d === ']') inClass = false;
          else if (d === '/' && !inClass) break;
        }
        this.i++;
        last = 'a';
        end = this.i;
        continue;
      }
      if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') {
        if (depth === 0) break;
        depth--;
        this.i++;
        last = c;
        end = this.i;
        if (depth === 0 && (bracket || (c === '}' && /^\s*\{/.test(s.slice(start, start + 50))))) break;
        continue;
      } else if (depth === 0 && c === ';') break;
      else if (depth === 0 && c === '\n') {
        // (goes on when the line ends with an operator or the next one starts with one)
        const next = /^\s*(\S)/.exec(s.slice(this.i, this.i + 200))?.[1] ?? '';
        if (!/[+\-*/%&|?:,=<>!.]/.test(last) && !/[.?:+*/&|]/.test(next)) break;
      }
      this.i++;
      if (!/\s/.test(c)) {
        last = c;
        end = this.i;
      }
    }
    return s.slice(start, end).trim();
  }
}

/** Reads `qml` as its tree; null when it has no object */
export function parseQml(qml: string): QmlFile | null {
  const text = qml.replace(/\r\n/g, '\n');
  const r = new Reader(text);
  const imports: string[] = [];
  for (;;) {
    r.space();
    if (!text.startsWith('import', r.i) && !text.startsWith('pragma', r.i)) break;
    const end = text.indexOf('\n', r.i);
    const line = text.slice(r.i, end < 0 ? text.length : end);
    const m = /^import\s+([\w.]+)/.exec(line);
    if (m) imports.push(m[1]);
    r.i = end < 0 ? text.length : end;
  }
  r.space();
  const type = r.word();
  r.space();
  if (!type || text[r.i] !== '{') return null;
  r.i++;
  return { root: object(r, type), imports };
}

/** An object's members, from past its "{" to past its "}" */
function object(r: Reader, type: string): QmlNode {
  const node: QmlNode = { type, id: null, props: new Map(), objects: new Map(), handlers: new Map(), functions: new Map(), declared: [], children: [] };
  const s = r.s;
  while (r.i < s.length) {
    r.space();
    const c = s[r.i];
    if (c === '}') {
      r.i++;
      break;
    }
    if (c === ';' || c === ',') {
      r.i++;
      continue;
    }
    const start = r.i;
    let name = r.word();
    if (!name) {
      // (something not read: past it)
      r.expression();
      if (r.i === start) r.i++;
      continue;
    }
    if (name === 'readonly' || name === 'default' || name === 'required') {
      r.space();
      name = r.word();
    }
    // ("property: …" in a group, as section { property: "family" }, is a property set, not declared)
    if (name === 'property' && !/^\s*:/.test(s.slice(r.i, r.i + 40))) {
      r.space();
      let propType = r.word();
      if (s[r.i] === '<') {
        r.i = s.indexOf('>', r.i) + 1;
        propType += '<>';
      }
      r.space();
      const propName = r.word();
      r.space(false);
      if (s[r.i] !== ':') {
        node.declared.push({ name: propName, type: propType, alias: null, expr: null });
        continue;
      }
      r.i++;
      r.space();
      if (propType === 'alias') node.declared.push({ name: propName, type: propType, alias: r.expression(), expr: null });
      else {
        const valueType = objectStart(r);
        if (valueType) node.declared.push({ name: propName, type: propType, alias: null, expr: null }), node.objects.set(propName, object(r, valueType));
        else node.declared.push({ name: propName, type: propType, alias: null, expr: r.expression() });
      }
      continue;
    }
    if (name === 'signal' || name === 'enum') {
      r.space();
      r.word();
      r.space(false);
      if (s[r.i] === '(' || s[r.i] === '{') r.expression();
      continue;
    }
    if (name === 'function') {
      // (its parameters, then its body: each one bracketed whole, so that the object after it is read)
      r.space();
      const called = r.word();
      r.space();
      r.expression(true);
      r.space();
      r.expression(true);
      node.functions.set(called, s.slice(start, r.i));
      continue;
    }
    r.space(false);
    if (s[r.i] === '{') {
      // A child object (Type { … }), or a group of properties (anchors { … }, section { … }): item L10q10, read as
      // its dotted names (section.property, section.delegate), as QML reads them
      r.i++;
      const child = object(r, name);
      if (/^[A-Z]|\.[A-Z][\w$]*$/.test(name)) node.children.push(child);
      else {
        for (const [k, v] of child.props) node.props.set(`${name}.${k}`, v);
        for (const [k, v] of child.objects) node.objects.set(`${name}.${k}`, v);
        for (const [k, v] of child.handlers) node.handlers.set(`${name}.${k}`, v);
      }
      continue;
    }
    if (s[r.i] === ':') {
      r.i++;
      r.space();
      if (name === 'id') {
        node.id = r.word() || null;
        continue;
      }
      const last = name.slice(name.lastIndexOf('.') + 1);
      if (/^on[A-Z]/.test(last)) {
        node.handlers.set(name, r.expression());
        continue;
      }
      const valueType = objectStart(r);
      if (valueType) node.objects.set(name, object(r, valueType));
      else node.props.set(name, r.expression());
      continue;
    }
    // (another form, as "Behavior on x { … }": past it)
    r.expression();
    if (r.i === start) r.i++;
  }
  return node;
}

/** When an object starts here ("Type {"): past its "{", its type; else nothing moves */
function objectStart(r: Reader): string {
  const at = r.i;
  const m = /^([A-Z][\w$]*(?:\.[A-Z][\w$]*)*)\s*\{/.exec(r.s.slice(at, at + 200));
  if (!m) return '';
  r.i = at + m[0].length;
  return m[1];
}

/** ButtonBoxModel's standard buttons, then its roles (Muse.UiComponents' buttonboxmodel.h), each by its number */
export const BUTTON_TYPES = ['NoButton', 'Ok', 'Continue', 'RestoreDefaults', 'Reset', 'Apply', 'Help', 'Discard', 'Cancel', 'Close', 'Ignore', 'Retry', 'Abort', 'NoToAll', 'No', 'YesToAll', 'Yes', 'Open', 'DontSave', 'SaveAll', 'Save', 'Next', 'Back', 'Select', 'Clear', 'Done', 'CustomButton'];
const BUTTON_ROLES = ['AcceptRole', 'RejectRole', 'DestructiveRole', 'ResetRole', 'ApplyRole', 'RetryRole', 'HelpRole', 'ContinueRole', 'BackRole', 'CustomRole'];
/** ButtonBoxModel as a QML script names it (ButtonBoxModel.Cancel, ButtonBoxModel.AcceptRole) */
export const buttonBoxModel = (): Record<string, number> =>
  Object.fromEntries([...BUTTON_TYPES.map((n, i) => [n, i]), ...BUTTON_ROLES.map((n, i) => [n, i])]) as Record<string, number>;

/** The node's type without its module ("Controls.Button": "Button") */
export const typeName = (node: QmlNode): string => node.type.slice(node.type.lastIndexOf('.') + 1);
