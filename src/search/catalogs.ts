/**
 * Searchable catalogs. Names come from MuseScore Studio v4.7.6 through
 * tools/generate-data.mjs. The matching rules are ported from PaletteCellFilterProxyModel,
 * InstrumentListModel and TemplatesModel.
 */
import instrumentsData from '../data/instruments.json';
import names from '../data/palette-names.json';
import templatesData from '../data/templates.json';
import {
  addArticulation,
  addDynamic,
  addRehearsalMark,
  addSlur,
  addStaffText,
  addSystemText,
  addTempo,
  setBarlineType,
  setClef,
  setKeySignature,
  type EditRange,
  type InstrumentToAdd,
} from '../edit/musicxmlEdit';
import { matchesContains } from './filter';

export interface PaletteCell {
  name: string;
  apply: (doc: Document, range: EditRange) => boolean;
}

export interface Palette {
  name: string;
  cells: PaletteCell[];
}

export interface Instrument extends InstrumentToAdd {
  group: string;
  trait?: string;
  percussion?: boolean;
}

export interface ScoreTemplate {
  title: string;
  category: string;
  file: string;
}

export const INSTRUMENTS = instrumentsData as Instrument[];
export const TEMPLATES = templatesData as ScoreTemplate[];

const dynamics = names.dynamics as Record<string, string>;
const clefs = names.clefs as Record<string, string>;
const articulations = names.articulations as Record<string, string>;

const DEFAULT_DYNAMICS = ['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff', 'fp', 'pf', 'sf', 'sfz', 'sff', 'sffz', 'sfp', 'rfz', 'rf', 'fz'];
const DEFAULT_CLEFS = ['G', 'G8va', 'G15ma', 'G8vb', 'C3', 'C4', 'F', 'F8va', 'F8vb', 'PERC'];

const ARTICULATION_MUSICXML: [string, 'articulations' | 'technical', string[]][] = [
  ['articAccentAbove', 'articulations', ['accent']],
  ['articStaccatoAbove', 'articulations', ['staccato']],
  ['articStaccatissimoAbove', 'articulations', ['staccatissimo']],
  ['articTenutoAbove', 'articulations', ['tenuto']],
  ['articTenutoStaccatoAbove', 'articulations', ['detached-legato']],
  ['articMarcatoAbove', 'articulations', ['strong-accent']],
  ['articAccentStaccatoAbove', 'articulations', ['accent', 'staccato']],
  ['articMarcatoStaccatoAbove', 'articulations', ['strong-accent', 'staccato']],
  ['articMarcatoTenutoAbove', 'articulations', ['strong-accent', 'tenuto']],
  ['articStaccatissimoStrokeAbove', 'articulations', ['spiccato']],
  ['articStressAbove', 'articulations', ['stress']],
  ['articTenutoAccentAbove', 'articulations', ['tenuto', 'accent']],
  ['articUnstressAbove', 'articulations', ['unstress']],
  ['brassMuteOpen', 'technical', ['open']],
  ['brassMuteClosed', 'technical', ['stopped']],
  ['stringsHarmonic', 'technical', ['harmonic']],
  ['stringsUpBow', 'technical', ['up-bow']],
  ['stringsDownBow', 'technical', ['down-bow']],
];

/** Staff text cells: the palette name, then the text they insert. */
const PLAYING_TECHNIQUES: [string, string][] = [
  ['Legato', 'legato'], ['Pizzicato', 'pizz.'], ['Arco', 'arco'], ['Tremolo', 'tremolo'], ['Mute', 'mute'],
  ['Open', 'open'], ['Distortion', 'distort'], ['Overdrive', 'overdrive'], ['Harmonics', 'harmonics'],
];

/** The order newKeySigPalette appends them: sharps, flats, then no accidentals. */
const KEY_ORDER = [1, 2, 3, 4, 5, 6, 7, -7, -6, -5, -4, -3, -2, -1, 0];

export const PALETTES: Palette[] = [
  {
    name: 'Clefs',
    cells: DEFAULT_CLEFS.map((code) => ({ name: clefs[code], apply: (doc, range) => setClef(doc, range, code) })),
  },
  {
    name: 'Key signatures',
    cells: KEY_ORDER.map((fifths) => ({
      name: names.keyNames[fifths + 7],
      apply: (doc, range) => setKeySignature(doc, range, fifths),
    })),
  },
  {
    name: 'Tempo',
    cells: names.tempos.map((tempo) => ({
      name: tempo.name,
      apply: (doc, range) => addTempo(doc, range, tempo.words, tempo.bpm),
    })),
  },
  {
    name: 'Dynamics',
    cells: DEFAULT_DYNAMICS.map((subtype) => ({
      name: dynamics[subtype],
      apply: (doc, range) => addDynamic(doc, range, subtype),
    })),
  },
  {
    name: 'Articulations',
    cells: [
      { name: 'Slur', apply: addSlur },
      ...ARTICULATION_MUSICXML.map(([id, group, tags]) => ({
        name: articulations[id],
        apply: (doc: Document, range: EditRange) => addArticulation(doc, range, group, tags),
      })),
    ],
  },
  {
    name: 'Text',
    cells: [
      { name: 'Staff text', apply: (doc, range) => addStaffText(doc, range, 'Staff text') },
      { name: 'System text', apply: (doc, range) => addSystemText(doc, range, 'System text') },
      { name: 'Expression text', apply: (doc, range) => addStaffText(doc, range, 'expression', 'below') },
      { name: 'Rehearsal mark', apply: addRehearsalMark },
      ...PLAYING_TECHNIQUES.map(([name, text]) => ({
        name,
        apply: (doc: Document, range: EditRange) => addStaffText(doc, range, text),
      })),
    ],
  },
  {
    name: 'Barlines',
    cells: names.barlines.map((barline) => ({
      name: barline.name,
      apply: (doc, range) => setBarlineType(doc, range, barline.type),
    })),
  },
];

/**
 * PaletteCellFilterProxyModel::filterAcceptsRow: a cell matches on its own name or
 * its palette's name, so typing "dynamics" lists the whole palette. Palettes with
 * no matching cell disappear.
 */
export function filterPalettes(palettes: readonly Palette[], query: string): Palette[] {
  return palettes
    .map((palette) => ({
      name: palette.name,
      cells: matchesContains(palette.name, query)
        ? palette.cells
        : palette.cells.filter((cell) => matchesContains(cell.name, query)),
    }))
    .filter((palette) => palette.cells.length > 0);
}

/**
 * InstrumentListModel: matches trackName only, ignoring case. Earlier matches sort
 * first (so "bass" puts Bass before Contrabass), and ties keep file order.
 */
export function searchInstruments<T extends { name: string }>(instruments: readonly T[], query: string): T[] {
  const wanted = query.toLowerCase();
  return instruments
    .map((instrument, order) => ({ instrument, order, position: instrument.name.toLowerCase().indexOf(wanted) }))
    .filter((entry) => entry.position >= 0)
    .sort((a, b) => a.position - b.position || a.order - b.order)
    .map((entry) => entry.instrument);
}

/** TemplatesModel: matches the template's title or its category's. */
export function searchTemplates<T extends { title: string; category: string }>(templates: readonly T[], query: string): T[] {
  return templates.filter((item) => matchesContains(item.title, query) || matchesContains(item.category, query));
}
