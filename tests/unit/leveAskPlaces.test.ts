// "What do you want to do?" (item L48): every place the search shows, step by step, against the names the app itself shows
// (menus, buttons, palettes, Properties, Style, Preferences), in Portuguese and English. A place written by hand once put
// the fermata in Articulations; it is in Breaths & pauses.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIONS, NOTE_INPUT_BAR } from '../../leve/src/actionData';
import { CONTEXT_MENU, MENUS, PLAYBACK_SETTINGS, type MenuEntry } from '../../leve/src/menuData';
import { CLOUD_TEXTS } from '../../leve/src/cloudTexts';
import { PREFERENCE_PAGES, PREFERENCE_TEXTS } from '../../leve/src/preferencesData';
import { PROPERTIES } from '../../leve/src/propertiesData';
import { STYLE_PAGES, STYLE_TEXTS } from '../../leve/src/styleData';
import { buildCatalog, type AskEntry, type Both } from '../../leve/src/ask/askCatalog';
import { fold } from '../../leve/src/ask/askFold';
import { paletteOf, PREFERENCES, placeOf, STYLE_PAGE_OF } from '../../leve/src/ask/askPlaces';
import { LOCALES, OTHERS, titlesIn } from './askTitles';

interface Kept {
  pt: string;
  shown: boolean;
  cells: string[];
  more: string[];
}
const palettes = JSON.parse(readFileSync('tests/fixtures/palettes/cells.json', 'utf8')) as Record<string, Kept>;
const catalog = buildCatalog(MENUS).filter((entry) => !entry.cannot);
const clean = (text: string) => text.replace(/&(.)/g, (_, c: string) => (c === ' ' ? '& ' : c)).replace(/\s*(…|\.\.\.)$/, '').trim();
const pair = (pt: string, en: string) => `${clean(pt)} = ${clean(en)}`;

/** The app's own texts, each with its translation */
const real = new Set<string>();
const add = (text: { pt: string; en: string } | undefined) => text && real.add(pair(text.pt, text.en));
const walk = (list: (MenuEntry | 0)[]) => {
  for (const entry of list) {
    if (!entry) continue;
    add(entry);
    if (Array.isArray(entry.sub)) walk(entry.sub);
  }
};
walk(MENUS);
walk(PLAYBACK_SETTINGS);
for (const list of [ACTIONS, CONTEXT_MENU, PROPERTIES, PREFERENCE_PAGES, PREFERENCE_TEXTS]) for (const text of Object.values(list)) add(text as { pt: string; en: string });
for (const [en, { pt }] of Object.entries(palettes)) add({ pt, en });
STYLE_TEXTS.forEach(add);
// i18n.ts's own messages (English first, then Portuguese) and the converter's
for (const file of ['leve/src/i18n.ts', 'leve/src/convertTexts.ts', 'leve/src/cloudTexts.ts']) {
  const seen = new Map<string, string>();
  for (const [, key, text] of readFileSync(file, 'utf8').matchAll(/^ {2}(\w+): '((?:[^'\\]|\\.)*)',$/gm)) {
    if (!seen.has(key)) seen.set(key, text);
    else if (!seen.get(key)!.includes('\0')) {
      add({ pt: text, en: seen.get(key)! });
      seen.set(key, `${seen.get(key)!}\0`);
    }
  }
}
const paletteTexts = new Map<string, string>();
for (const line of (JSON.parse(readFileSync('leve/src/locales/palette.pt.data.ts', 'utf8').match(/export default ("(?:[^"\\]|\\.)*");/)![1]) as string).split('\n')) {
  const [, en, pt] = line.split('\t');
  if (en && pt) {
    paletteTexts.set(en, pt);
    add({ pt, en });
  }
}

/** Steps that say what to look for, where the app shows a drawing and no name, or what is done with the hand; each was
 *  looked at in the app. After "→", the buttons it stands for. */
const SAID = new Map<string, string[]>(
  Object.entries({
    'Barra de notas = Note bar': [],
    'Barra de cima = Top bar': [],
    'Barra de baixo = Bottom bar': [],
    'Barra de texto = Text bar': [],
    'Barra lateral (embaixo, no celular) = Side bar (at the bottom on a phone)': [],
    'Teclado = Keyboard': [],
    'Duração = Duration': ['pad-note-1', 'pad-note-2', 'pad-note-4', 'pad-note-8', 'pad-note-16', 'pad-note-32', 'pad-note-64'],
    'Sustenido = Sharp': ['sharp'],
    'Bemol = Flat': ['flat'],
    'Bequadro = Natural': ['nat'],
    'Dobrado sustenido e dobrado bemol = Double sharp and double flat': ['sharp2', 'flat2'],
    'Dobrado sustenido = Double sharp': ['sharp2'],
    'Dobrado bemol = Double flat': ['flat2'],
    'Ligadura de prolongamento = Tie': ['tie'],
    'Pausa = Rest': ['pad-rest'],
    'Vozes = Voices': ['voice-1', 'voice-2'],
  }),
);
const SHOWN_BUTTONS = new Set(NOTE_INPUT_BAR.filter(([, shown]) => shown).map(([code]) => code));
/** "Load style… or Save style…": two names, unless it is one ("Adicionar ou remover…") */
const names = (pt: string, en: string): [string, string][] => {
  const many = [pt.split(/ ou | e depois /), en.split(/ or | and then /)];
  return many[0].length === many[1].length && !real.has(pair(pt, en)) ? many[0].map((name, i) => [name, many[1][i]]) : [[pt, en]];
};

describe("the search's places", () => {
  /** Every place: the function's, the one by touch, and its items' */
  const places = catalog.flatMap((entry): [string, Both<string[]>][] => [
    [entry.id, entry.path],
    ...(entry.touch ? [[`${entry.id} (touch)`, entry.touch] as [string, Both<string[]>]] : []),
    ...(entry.items ?? []).map((item): [string, Both<string[]>] => [`${entry.id}:${item.name.en}`, item.path ?? { pt: [...entry.path.pt, item.name.pt], en: [...entry.path.en, item.name.en] }]),
  ]);

  it('are made of names the app shows', () => {
    const unknown: string[] = [];
    for (const [id, path] of places) {
      expect(path.pt.length, id).toBe(path.en.length);
      path.pt.forEach((step, i) => {
        for (const [pt, en] of names(step, path.en[i])) if (!real.has(pair(pt, en)) && !SAID.has(pair(pt, en))) unknown.push(`${id}: ${pair(pt, en)}`);
      });
    }
    // What is left has no name in the app's data: gestures, drawings and names of signs, all looked at in the app
    expect([...new Set(unknown)]).toMatchSnapshot();
  });

  it('on the note bar are buttons it shows at first, and the others are in Customize toolbar', () => {
    const codes = NOTE_INPUT_BAR.map(([code]) => code);
    for (const buttons of SAID.values()) for (const code of buttons) expect(SHOWN_BUTTONS.has(code), code).toBe(true);
    for (const [id, path] of places.filter(([, p]) => p.en[0] === 'Note bar' && p.en[1] !== 'C to B')) {
      const last = clean(path.en.at(-1)!);
      const code = codes.find((c) => c && clean(ACTIONS[c]?.en ?? '') === last);
      if (code) expect(path.en[1] === 'Customize toolbar', `${id}: ${last}`).toBe(!SHOWN_BUTTONS.has(code));
    }
  });

  it('in the menus follow the menus', () => {
    for (const [id, path] of places) {
      let level: MenuEntry['sub'] = MENUS;
      if (!MENUS.some((menu) => clean(menu.pt) === path.pt[0])) continue;
      for (const [i, step] of path.pt.entries()) {
        if (!Array.isArray(level) || !level.length) break;
        const here: (MenuEntry | 0)[] = level;
        const found = names(step, path.en[i]).map(([pt, en]) => here.find((e): e is MenuEntry => !!e && clean(e.pt) === clean(pt) && clean(e.en) === clean(en)));
        // (Help > What's new, Format > Number measures by movement, and File > Open from the cloud…, are put there by the page)
        if (!['a-novidades', 'b-movimentos', 'a-nuvem-abrir', 'a-nuvem-como'].includes(id)) expect(found.every(Boolean), `${id}: ${step}`).toBe(true);
        level = found[0]?.sub;
      }
    }
  });

  it('in Style and in the Preferences are on that page', () => {
    const inside = (node: unknown): number[] => (Array.isArray(node) ? [...(node[0] === 'g' ? [node[1] as number] : []), ...node.flatMap(inside)] : []);
    for (const [id, code] of Object.entries(STYLE_PAGE_OF)) {
      const entry = catalog.find((e) => e.id === id)!;
      const page = STYLE_PAGES.find((p) => p.code === code)!;
      expect(entry.path.pt.slice(0, 2).join(), id).toBe('Formatar,Estilo');
      expect([entry.path.pt[2], entry.path.en[2]], id).toEqual([STYLE_TEXTS[page.title].pt, STYLE_TEXTS[page.title].en]);
      if (entry.path.pt[3]) expect(inside(page.nodes).map((n) => STYLE_TEXTS[n]?.pt), id).toContain(entry.path.pt[3]);
    }
    for (const [id, path] of places.filter(([, p]) => p.pt[1] === 'Preferências…')) {
      const page = PREFERENCE_PAGES.find((p) => p.pt === path.pt[2] && p.en === path.en[2]);
      expect(page?.id, id).toBe(PREFERENCES[id]);
    }
    // (the group's own page: SaveAndPublishPreferencesPage has Auto save)
    expect(readFileSync('leve/src/preferencesPages.ts', 'utf8')).toMatch(/SaveAndPublishPreferencesPage[^\n]*Auto save section/);
  });

  it('in the palettes name a palette, and say Add palettes when it is not in the panel', () => {
    for (const [id, path] of places.filter(([key, p]) => p.pt[0] === 'Paletas' && !key.startsWith('p-adicionar'))) {
      const name = paletteOf(path.en);
      const kept = palettes[name];
      expect(kept, `${id}: ${name}`).toBeTruthy();
      expect(path.pt[1] === 'Adicionar paletas', `${id}: ${name}`).toBe(!kept.shown);
      expect(paletteOf(path.en), id).toBe(name);
    }
  });

  it('have the sign in the palette they name, on its first page or under More', () => {
    const SIGNS: Record<string, string[]> = {
      'p-fermata': ['Fermata above', 'Short fermata above', 'Long fermata above'],
      'p-respiracao': ['Breath mark (comma)', 'Caesura'],
      'p-artic': ['Staccato above', 'Accent above', 'Tenuto above', 'Marcato above', 'Staccatissimo above', 'Up bow', 'Down bow'],
      'p-andamento': ['rit.', 'rall.', 'accel.', 'a tempo', 'tempo primo', 'Metric modulation: half note = quarter note'],
      'p-tecnica': ['Pizzicato', 'Arco', 'Mute'],
      'p-altura': ['15ma alta', '15ma bassa', 'Ambitus'],
      'p-digitacoes': ['String number 1', 'RH guitar fingering p', 'Thumb position'],
      'p-clave': ['Treble clef', 'Bass clef', 'Alto clef'],
      'p-armadura': ['G major / E minor', 'F major / D minor'],
      'p-formula': ['4/4', '3/4', '6/8'],
      'p-repeticao': ['Left (start) repeat sign', 'Coda', 'Da Capo', 'Prima volta', 'Seconda volta'],
      'p-barra': ['Double barline', 'Final barline', 'Right (end) repeat sign'],
      'p-quebra': ['System break', 'Page break', 'Section break'],
      'p-acidentes': ['Sharp', 'Flat', 'Natural'],
      'p-cabecas': ['Cross', 'Diamond', 'Triangle up'],
      'p-ornamentos': ['Trill', 'Mordent', 'Turn'],
      'p-acordeao': ['Push', 'Pull', 'Right hand, 3 ranks, 16\' stop (bassoon)'],
      'p-colchetes': ['Bracket', 'Brace'],
      'p-arpejo': ['Arpeggio', 'Straight glissando', 'Wavy glissando'],
      'p-ornamentais': ['Add grace note: acciaccatura', 'Add grace note: appoggiatura'],
      'p-tremolo': ['Eighth through stem', 'Eighth between notes', 'Buzz roll'],
      'p-harpa': ['Harp pedal diagram'],
      'p-violao': ['Standard bend', 'Barré line', 'Palm mute', 'Whammy bar', 'Hammer-on / pull-off', 'Capo'],
      'p-gaita': ['Grip', 'Double grace'],
      'p-sinos': ['Martellato', 'Thumb damp'],
      'p-barra-ligacao': ['Auto beam', 'No beam', 'Join beams', 'Break beam left'],
      'p-pedal': ['Pedal (with ped and line)', 'Pedal (with ped and asterisk)', 'Pedal (straight hooks)'],
      'p-linhas': ['Trill line', 'Staff text line', 'Let ring', 'Vibrato sawtooth'],
      'd-cordas': ['String tunings'],
    };
    const inPalettes = catalog.filter((e) => e.path.pt[0] === 'Paletas' && e.id !== 'p-adicionar');
    expect(inPalettes.map((e) => e.id).filter((id) => !SIGNS[id])).toEqual([]);
    for (const entry of inPalettes) {
      const kept = palettes[paletteOf(entry.path.en)];
      expect(SIGNS[entry.id].filter((sign) => !kept.cells.includes(sign)), entry.id).toEqual([]);
    }
    // The two an entry sends to More
    expect(palettes.Accidentals.more).toEqual(expect.arrayContaining(['Add parentheses to element', 'Add brackets to accidental', 'Quarter-tone sharp']));
  });

  it('name no sign that is only in another palette', () => {
    // What a palette entry says and answers to, word by word, against the names of the cells of every palette
    const wordsOf = (text: string) => fold(text).split(' ').filter((w) => w.length > 4);
    const cells = new Map(Object.entries(palettes).map(([name, p]) => [name, new Set([name, p.pt, ...p.cells, ...p.more, ...[...p.cells, ...p.more].map((c) => paletteTexts.get(c) ?? '')].flatMap(wordsOf))]));
    const wrong: string[] = [];
    const check = (entry: AskEntry) => {
      const own = cells.get(paletteOf(entry.path.en))!;
      for (const word of new Set([...entry.phrases, entry.what.pt, entry.what.en].flatMap(wordsOf))) {
        const others = [...cells].filter(([, has]) => has.has(word)).map(([name]) => name);
        if (!own.has(word) && others.length) wrong.push(`${entry.id}: ${word} (${others.join(', ')})`);
      }
    };
    catalog.filter((e) => e.path.pt[0] === 'Paletas' && e.id !== 'p-adicionar').forEach(check);
    expect(wrong).toMatchSnapshot();
  });

  it('open where they say', () => {
    for (const entry of catalog) {
      const place = placeOf(entry.id, entry.path.pt);
      if (entry.path.pt[1] === 'Estilo' || STYLE_PAGE_OF[entry.id]) expect(place, entry.id).toMatchObject({ command: 'edit-style' });
      if (entry.path.pt[0] === 'Paletas') expect(place, entry.id).toEqual({ panel: 'palettes' });
    }
    // An item is not its function: it never runs its function's command
    expect(placeOf('b-loop:Set loop marker left', [])).toEqual({ command: 'loop-in' });
    expect(placeOf('b-midi:Written pitch', ['Barra de cima'])).toBeNull();
    expect(placeOf('b-midi:Audio & MIDI', ['Editar'])).toEqual({ preferences: 'audio-midi' });
  });
});

describe.each([['Spanish', 'es'], ['French', 'fr'], ['German', 'de'], ['Japanese', 'ja'], ['Chinese', 'zh']] as const)("the search's places in %s", (_, lang) => {
  it('are the names the app shows', () => {
    const locale = LOCALES[lang];
    const shown = new Map<string, Set<string>>();
    const plain = (text: string) => clean(text.replace(/\s*\(&.\)/, '')).replace(/\s+/g, ' ').trim();
    const know = (en: string, own: string | undefined) => {
      if (!own) return;
      const key = plain(en);
      shown.set(key, (shown.get(key) ?? new Set()).add(plain(own)));
    };
    const title = titlesIn(lang);
    const go = (list: (MenuEntry | 0)[]) => {
      for (const entry of list) {
        if (!entry) continue;
        know(entry.en, title(entry));
        if (Array.isArray(entry.sub)) go(entry.sub);
      }
    };
    go(MENUS);
    go(PLAYBACK_SETTINGS);
    for (const [code, action] of Object.entries(ACTIONS)) know(action.en, locale.actions[code]);
    for (const text of STYLE_TEXTS) know(text.en, text[lang]);
    for (const text of Object.values(PROPERTIES) as Record<string, string>[]) know(text.en, text[lang]);
    for (const page of PREFERENCE_PAGES) know(page.en, locale.prefs.pages[page.id]);
    for (const [key, text] of Object.entries(PREFERENCE_TEXTS)) know(text.en, locale.prefs.texts[key]);
    for (const [en, own] of Object.entries(locale.texts)) know(en, own);
    const seen = new Set<string>();
    for (const [, key, text] of readFileSync('leve/src/i18n.ts', 'utf8').matchAll(/^ {2}(\w+): '((?:[^'\\]|\\.)*)',$/gm)) {
      if (!seen.has(key)) know(text, (locale.messages as Record<string, string>)[key]);
      seen.add(key);
    }
    for (const [key, text] of Object.entries(CLOUD_TEXTS.en)) know(text, CLOUD_TEXTS[lang][key as keyof typeof CLOUD_TEXTS.en]);
    for (const line of (JSON.parse(readFileSync(`leve/src/locales/palette.${lang}.data.ts`, 'utf8').match(/export default ("(?:[^"\\]|\\.)*");/)![1]) as string).split('\n')) {
      const [, en, own] = line.split('\t');
      know(en ?? '', own);
    }
    const lines = OTHERS[lang].names.trim().split('\n').map((line) => line.split('=') as [string, string]);
    expect(new Set(lines.map(([en]) => en)).size).toBe(lines.length);
    const byHand: string[] = [];
    const used = new Set(buildCatalog(MENUS).flatMap((e) => [e.name.en, ...[e.path, ...(e.touch ? [e.touch] : []), ...(e.items ?? []).flatMap((i) => (i.path ? [i.path] : []))].flatMap((p) => p.en), ...(e.items ?? []).map((i) => i.name.en)]));
    for (const [key, own] of lines) {
      // ("Palettes>Layout": that step's name under Palettes)
      const en = key.split('>').at(-1)!;
      expect(used.has(en) || used.has(`${en}…`), `${en}: not used`).toBe(true);
      const [ownParts, enParts] = [own.split(/ o | y después | ou | puis | oder | und dann | または |、次に | 或 |，然后 /), en.split(/ or | and then /)];
      const pairs = shown.has(plain(en)) || ownParts.length !== enParts.length ? [[en, own]] : enParts.map((name, i) => [name, ownParts[i]]);
      for (const [a, b] of pairs) if (!shown.get(plain(a))?.has(plain(b))) byHand.push(`${plain(a)} = ${plain(b)}${shown.has(plain(a)) ? ` (the app: ${[...shown.get(plain(a))!].join(', ')})` : ''}`);
    }
    // What is left has no name in the app's data (gestures, drawings, bars, names of the search's own), or says why it is another
    expect(byHand).toMatchSnapshot();
  });
});
