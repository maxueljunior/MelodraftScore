// "What do you want to do?" (item L45): the catalog against the app's menus, the dictionary, and the model's answers with it.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MENUS, type MenuEntry } from '../../leve/src/menuData';
import { buildCatalog, entryOfItem } from '../../leve/src/ask/askCatalog';
import spanish from '../../leve/src/ask/askData.es';
import { THEMES } from '../../leve/src/ask/askData';
import { HINTS } from '../../leve/src/ask/askOpen';
import { mix, type Guess } from '../../leve/src/ask/askMix';
import { mayComeAhead } from '../../leve/src/ask/askAhead';
import { AskModel } from '../../leve/src/ask/askModel';
import { AskWords } from '../../leve/src/ask/askWords';
import { paletteOf, placeOf } from '../../leve/src/ask/askPlaces';
import { ASK_TEXTS } from '../../leve/src/ask/askTexts';
import { titlesIn } from './askTitles';

const missing: string[] = [];
const catalog = buildCatalog(MENUS, (id) => missing.push(id));
const words = new AskWords(catalog);
const ids = new Set(catalog.map((entry) => entry.id));

describe('the search\'s catalog', () => {
  it('names only actions the menus have, each function once and in a theme', () => {
    expect(missing).toEqual([]);
    expect(ids.size).toBe(catalog.length);
    const themed = new Set<string>(Object.values(THEMES).flat());
    expect([...themed].filter((id) => !ids.has(id))).toEqual([]);
    expect(catalog.filter((entry) => !entry.cannot && !themed.has(entry.id)).map((entry) => entry.id)).toEqual([]);
    for (const entry of catalog.filter((e) => e.cannot)) expect(ids.has(entry.help!), entry.id).toBe(true);
  });

  it('has every action of the menus that works (what is left out, by name)', () => {
    const covered = new Set(catalog.flatMap((entry) => [entry.id, ...(entry.items ?? []).map((item) => item.code)]));
    const all: string[] = [];
    const walk = (list: (MenuEntry | 0)[]) => {
      for (const entry of list) if (entry) Array.isArray(entry.sub) && entry.sub.length ? walk(entry.sub) : all.push(entry.c);
    };
    walk(MENUS);
    expect([...new Set(all)].filter((code) => !covered.has(code))).toMatchSnapshot();
  });
});

describe('the dictionary alone', () => {
  const first = (text: string) => words.search(text).found[0]?.id;
  it('finds a function by its name, by another word and with a typing mistake', () => {
    expect(first('digitação')).toBe('fingering-text');
    expect(first('numero dos dedos')).toBe('fingering-text');
    expect(first('digitaçao')).toBe('fingering-text');
    expect(first('transpose')).toBe('transpose');
    expect(words.search('').kind).toBe('empty');
    expect(words.search('xyzw qqq').kind).toBe('none');
  });
  it('takes the item that was named', () => {
    const entry = catalog.find((e) => e.id === 'g-intervalos')!;
    const item = words.itemSaid(entry, 'quinta acima')!;
    expect(item.name.pt).toBe('Quinta acima');
    expect(entryOfItem(entry, item)).toMatchObject({ whole: true, path: { pt: ['Adicionar', 'Intervalos', 'Quinta acima'] } });
  });
});

describe('the small model', async () => {
  const model = await AskModel.from(new Blob([readFileSync('leve/src/models/ask-small.bin')]));
  const ask = (text: string) => {
    const guess: Guess = model.guess(text);
    return mix(text, words, words.search(text), guess);
  };
  it.each([
    ['tá alto demais pra eu cantar', 'transpose'],
    ['cada músico com a sua folha', 'parts'],
    ['cada dó de uma cor pros alunos', 'pr-cor'],
    ['quero tocar mais devagar pra treinar', 'b-velocidade'],
    ['the piano is louder than the voice', 'toggle-mixer'],
  ])('understands "%s"', (text, id) => {
    const answer = ask(text);
    expect(answer.kind).toBe('sure');
    expect(answer.found[0].id).toBe(id);
  });
  it('answers every example the search itself gives', () => {
    const right = ['transpose', 'toggle-mixer', 'parts', 'pr-cor', 'fingering-text', 'x-compor'];
    for (const { examples } of [ASK_TEXTS.pt, ASK_TEXTS.en]) {
      expect(examples.length).toBe(right.length);
      examples.forEach((text, i) => expect(ask(text).found.map((entry) => entry.id), text).toContain(right[i]));
    }
  });
  it('answers the examples its button gives on a phone', () => {
    for (const list of [HINTS.pt!, HINTS.en!]) {
      expect(list.map((text) => ask(text.replace(/^(Ex\.:|E\.g\.) /, '')).found[0]?.id)).toEqual(['transpose', 'lyrics', 'time-delete']);
    }
  });
  it.each(['fermata', 'fermatta', 'onde fica a fermata', 'como faz a fermata', 'fermata na pausa', 'add a fermata here', 'pause sign over the note'])('the fermata is not an articulation: "%s"', (text) => {
    const [found] = ask(text).found;
    expect(found.id).toBe('p-fermata');
    expect(found.path.pt).toEqual(['Paletas', 'Adicionar paletas', 'Respirações e pausas', 'Fermata']);
  });
  it('says what the app does not do, and what is not about it', () => {
    expect(ask('faz uma música pra mim').kind).toBe('cannot');
    expect(ask('que horas são').kind).toBe('none');
    expect(ask('best phone to buy').kind).toBe('none');
  });
  it('knows every function of the catalog', () => {
    const sums = (model as unknown as { meta: { kinds: string[] } }).meta.kinds;
    expect([...ids].filter((id) => !sums.includes(id))).toEqual([]);
  });
});

describe('in Spanish', async () => {
  const lost: string[] = [];
  const inSpanish = buildCatalog(MENUS, (id) => lost.push(id), spanish, titlesIn('es'));
  const known = new AskWords(inSpanish, spanish.words);
  const model = await AskModel.from(new Blob([readFileSync('leve/src/models/ask-small-es.bin')]));
  const ask = (text: string) => mix(text, known, known.search(text), model.guess(text));

  it('has every function, name, place and explanation, in the same order, and the same items', () => {
    expect(lost).toEqual([]);
    expect(inSpanish.map((entry) => entry.id)).toEqual(catalog.map((entry) => entry.id));
    const rows = spanish.says.trim().split('\n');
    expect(rows.length).toBe(catalog.length);
    inSpanish.forEach((entry, i) => {
      expect(entry.what.own, entry.id).toBeTruthy();
      expect(entry.phrases.length, entry.id).toBeGreaterThan(1);
      expect(entry.path.own!.length, entry.id).toBe(entry.path.pt.length);
      expect({ name: entry.name.pt, path: entry.path.pt, menu: entry.menu, whole: entry.whole }).toEqual({ name: catalog[i].name.pt, path: catalog[i].path.pt, menu: catalog[i].menu, whole: catalog[i].whole });
      for (const text of [entry.name.own!, ...entry.path.own!]) expect(text, entry.id).not.toMatch(/&\w|\(&/);
      expect((entry.items ?? []).map((item) => item.name.pt)).toEqual((catalog[i].items ?? []).map((item) => item.name.pt));
      for (const item of entry.items ?? []) expect(item.name.own, `${entry.id}: ${item.name.en}`).toBeTruthy();
    });
  });
  it('has every text the search shows, and no phrase of it in the other languages', () => {
    expect(Object.keys(spanish.texts)).toEqual(Object.keys(ASK_TEXTS.en));
    expect(Object.keys(spanish.texts.themes).sort()).toEqual(Object.keys(THEMES).sort());
    expect(words.search('pentagramas sin notas').found.map((e) => e.id)).not.toContain('s-pautas-vazias');
  });
  it('finds a function by the words alone, with and without accents, and with a typing mistake', () => {
    const first = (text: string) => known.search(text).found[0]?.id;
    for (const [text, id] of [['digitación', 'fingering-text'], ['digitacion', 'fingering-text'], ['digitacoin', 'fingering-text'], ['calderón', 'p-fermata'], ['guardar como', 'file-save-as'], ['guardar', 'file-save'], ['compases por línea', 'measures-per-system'], ['quitar un compás', 'time-delete'], ['anacrusa', 'd-compasso']]) expect(first(text), text).toBe(id);
    expect(known.search('').kind).toBe('empty');
    expect(known.search('xyzw qqq').kind).toBe('none');
    const intervals = inSpanish.find((e) => e.id === 'g-intervalos')!;
    const item = known.itemSaid(intervals, 'quinta ascendente')!;
    expect(entryOfItem(intervals, item)).toMatchObject({ whole: true, path: { own: ['Añadir', 'Intervalos', 'Quinta ascendente'] } });
  });
  it.each([
    ['está muy alto para mi voz', 'transpose'],
    ['el piano suena más fuerte que la voz', 'toggle-mixer'],
    ['cada músico con su hoja', 'parts'],
    ['cada do de un color para los alumnos', 'pr-cor'],
    ['quiero marcar los dedos', 'fingering-text'],
    ['hazme una canción', 'x-compor'],
    ...HINTS.es!.map((hint, i) => [hint.replace('Ej.: ', ''), ['transpose', 'lyrics', 'time-delete'][i]]),
    ['dónde está el calderón', 'p-fermata'],
    ['fermata', 'p-fermata'],
  ])('understands "%s"', (text, id) => {
    expect(ask(text).found[0]?.id).toBe(id);
  });
  it('gives those examples itself', () => {
    expect(spanish.texts.examples).toEqual(['está muy alto para mi voz', 'el piano suena más fuerte que la voz', 'cada músico con su hoja', 'cada do de un color para los alumnos', 'quiero marcar los dedos', 'hazme una canción']);
  });
  it('says what the app does not do, and what is not about it', () => {
    expect(ask('hazme una canción').kind).toBe('cannot');
    expect(ask('qué hora es').kind).toBe('none');
    expect(ask('receta de tortilla').kind).toBe('none');
  });
  it('its model knows every function of the catalog', () => {
    const { kinds } = (model as unknown as { meta: { kinds: string[] } }).meta;
    expect([...ids].filter((id) => !kinds.includes(id))).toEqual([]);
  });
});

describe('what the search can open', () => {
  it('names commands, panels and palettes the app has', () => {
    const main = readFileSync('leve/src/main.ts', 'utf8');
    const palettes = readFileSync('leve/src/palettes.ts', 'utf8');
    for (const entry of catalog.filter((e) => !e.whole && !e.cannot)) {
      const place = placeOf(entry.id, entry.path.pt);
      if (place && 'command' in place) expect(main.includes(`'${place.command}'`) || main.includes(`  ${place.command}: {`), place.command).toBe(true);
      if (place && 'panel' in place && place.panel === 'palettes' && entry.id !== 'p-adicionar') expect(palettes, entry.id).toContain(`['${paletteOf(entry.path.en)}', `);
    }
  });
});

describe('the AI downloaded ahead (askAhead.ts)', () => {
  it('only where 17 MB cost the person nothing', () => {
    expect(mayComeAhead({ effectiveType: '4g' }, false)).toBe(true);
    expect(mayComeAhead(undefined, false)).toBe(true); // Firefox and Safari on a computer
    expect(mayComeAhead({ effectiveType: '4g', type: 'wifi' }, true)).toBe(true);
    expect(mayComeAhead({ effectiveType: '4g', type: 'cellular' }, true)).toBe(false);
    expect(mayComeAhead(undefined, true)).toBe(false); // an iPhone does not say
    expect(mayComeAhead({ effectiveType: '3g', type: 'wifi' }, true)).toBe(false);
    expect(mayComeAhead({ effectiveType: '4g', saveData: true }, false)).toBe(false);
  });
});
