// File > Project properties (item L10o): what MuseScore's ProjectPropertiesModel (projectpropertiesmodel.cpp) and
// NotationProject::metaInfo and setMetaInfo do with the score's tags, without the dialog (projectProperties.ts): the rows
// the dialog shows, and the tags OK gives the engine, only when the project's information changed.
import type { MessageKey } from './i18n';

/** What the engine gives (levedialogs.cpp's projectPropertiesJson): the score's tags in their order, and the version,
 *  revision and API level of the file. */
export interface ProjectData {
  tags: [string, string][];
  version: string;
  revision: number;
  mscVersion: number;
}

/** A row of the dialog: a standard property (`key` its tag, `label` its name), or one of the user's own (`key` '',
 *  `name` its tag, edited too). */
export interface PropertyRow {
  key: string;
  label?: MessageKey;
  name: string;
  value: string;
  multiLine?: boolean;
}

/** ProjectPropertiesModel::load's standard properties, in its order: the tag, its name, and Copyright's several lines */
const STANDARD: [key: string, label: MessageKey, multiLine?: boolean][] = [
  ['workTitle', 'ppWorkTitle'],
  ['subtitle', 'ppSubtitle'],
  ['composer', 'ppComposer'],
  ['arranger', 'ppArranger'],
  ['lyricist', 'ppLyricist'],
  ['translator', 'ppTranslator'],
  ['copyright', 'ppCopyright', true],
  ['workNumber', 'ppWorkNumber'],
  ['movementTitle', 'ppMovementTitle'],
  ['movementNumber', 'ppMovementNumber'],
  ['creationDate', 'ppCreationDate'],
  ['platform', 'ppPlatform'],
  ['source', 'ppSource'],
  ['audioComUrl', 'ppAudioComUrl'],
];
/** projectmeta.h's isStandardTag: shown as standard properties (and sourceRevisionId, not shown) */
const STANDARD_TAGS = new Set([...STANDARD.map(([key]) => key), 'sourceRevisionId']);
/** isRepresentedInProjectMeta: the tags ProjectMeta has a field for, in setMetaInfo's order */
const REPRESENTED = ['workTitle', 'subtitle', 'composer', 'arranger', 'lyricist', 'translator', 'copyright', 'creationDate', 'source', 'audioComUrl', 'platform'];

// --- QDate, as the model reads and writes the creation date: the tag is ISO ("2026-12-13"), the field Qt::TextDate
// ("Sun Dec 13 2026", the C locale's names), in the proleptic Gregorian calendar without a year 0.

type Ymd = [year: number, month: number, day: number];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const leap = (year: number): boolean => {
  const y = year < 0 ? year + 1 : year;
  return y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
};
/** QDate(year, month, day): null when it is not a date */
function dateOf(year: number, month: number, day: number): Ymd | null {
  if (!year || month < 1 || month > 12 || day < 1) return null;
  const days = [31, leap(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
  return day <= days ? [year, month, day] : null;
}

/** QDate::fromString(text, Qt::ISODate): four digits, a punctuation mark, two, another, two, and no digit after them */
export function fromIsoDate(text: string): Ymd | null {
  if (text.length < 10 || !/\p{P}/u.test(text[4]) || !/\p{P}/u.test(text[7]) || (text.length > 10 && /\p{Nd}/u.test(text[10]))) return null;
  const parts = [text.slice(0, 4), text.slice(5, 7), text.slice(8, 10)];
  if (!parts.every((part) => /^[0-9]+$/.test(part))) return null;
  const [year, month, day] = parts.map(Number);
  return year > 0 && year <= 9999 ? dateOf(year, month, day) : null;
}

/** QDate::toString(Qt::ISODate): empty for no date, and for a year past 0 to 9999 */
export function toIsoDate(date: Ymd | null): string {
  if (!date || date[0] < 0 || date[0] > 9999) return '';
  const [year, month, day] = date;
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** QDate::fromString(text, Qt::TextDate): four words split at spaces, the second an English month's short name (as
 *  written), the third the day and the fourth the year (the first, the day's name, is not read) */
export function fromTextDate(text: string): Ymd | null {
  const words = text.split(' ').filter(Boolean);
  if (words.length !== 4) return null;
  const number = (word: string): number => (/^\s*[+-]?[0-9]+\s*$/.test(word) ? Number(word) : NaN);
  const year = number(words[3]);
  const day = number(words[2]);
  const month = MONTHS.indexOf(words[1]) + 1;
  if (!Number.isSafeInteger(year) || !Number.isSafeInteger(day) || !day || !month) return null;
  return dateOf(year, month, day);
}

/** QDate::toString(Qt::TextDate): "Sun Dec 13 2026", empty for no date */
export function toTextDate(date: Ymd | null): string {
  if (!date) return '';
  const [year, month, day] = date;
  const at = new Date(Date.UTC(2000, month - 1, day));
  at.setUTCFullYear(year < 0 ? year + 1 : year);
  const shownYear = year < 0 ? `-${String(-year).padStart(4, '0')}` : String(year).padStart(4, '0');
  return `${DAYS[at.getUTCDay()]} ${MONTHS[month - 1]} ${day} ${shownYear}`;
}

// --- ProjectPropertiesModel and NotationProject::metaInfo and setMetaInfo

/** ProjectMeta's fields the dialog can change: the represented tags (the date as ISO, '' for none) and the others */
interface Meta {
  fields: Map<string, string>;
  other: Map<string, string>;
}

/** NotationProject::metaInfo: a represented tag the score has not is empty */
function metaOf(tags: [string, string][]): Meta {
  const all = new Map(tags);
  const fields = new Map(REPRESENTED.map((key) => [key, key === 'creationDate' ? toIsoDate(fromIsoDate(all.get(key) ?? '')) : (all.get(key) ?? '')]));
  return { fields, other: new Map(tags.filter(([name]) => !REPRESENTED.includes(name))) };
}

const sameMap = (a: Map<string, string>, b: Map<string, string>): boolean =>
  a.size === b.size && [...a].every(([key, value]) => b.has(key) && b.get(key) === value);

/** ProjectPropertiesModel::load: the standard properties with the score's values (the date as Qt::TextDate), then the
 *  score's other tags in their order. */
export function rowsOf(tags: [string, string][]): PropertyRow[] {
  const all = new Map(tags);
  return [
    ...STANDARD.map(([key, label, multiLine]): PropertyRow => ({
      key,
      label,
      name: key,
      value: key === 'creationDate' ? toTextDate(fromIsoDate(all.get(key) ?? '')) : (all.get(key) ?? ''),
      ...(multiLine ? { multiLine } : {}),
    })),
    ...tags.filter(([name]) => !STANDARD_TAGS.has(name)).map(([name, value]): PropertyRow => ({ key: '', name, value })),
  ];
}

/** ProjectPropertiesModel::saveProperties and NotationProject::setMetaInfo: the tags the score gets from the rows, or
 *  null when the project's information is the same (no change, no undo). A property of the user's own with no name or no
 *  value is dropped; one named as a standard tag takes that tag's place (setMetaInfo puts the others after). A tag the
 *  dialog does not show (sourceRevisionId) is dropped, as the desktop's saveProperties drops it. */
export function tagsFromRows(tags: [string, string][], rows: PropertyRow[]): [string, string][] | null {
  const before = metaOf(tags);
  const fields = new Map(before.fields);
  const other = new Map<string, string>();
  for (const { key, name, value } of rows) {
    if (REPRESENTED.includes(key)) fields.set(key, key === 'creationDate' ? toIsoDate(fromTextDate(value)) : value);
    else if (key) other.set(key, value);
    else if (name && value) other.set(name, value);
  }
  if (sameMap(fields, before.fields) && sameMap(other, before.other)) return null;
  const result = new Map(fields);
  for (const [name, value] of other) result.set(name, value);
  return [...result];
}

/** The tags as the action "project-properties" takes them: "name=value" a line, with "\\n" for a line break and "\\\\"
 *  for a backslash, and "\\=" for an equals sign in the name */
export function tagsArgs(tags: [string, string][]): string {
  const escape = (text: string, name: boolean) => {
    const escaped = text.replace(/\\/g, '\\\\').replace(/\n/g, '\\n');
    return name ? escaped.replace(/=/g, '\\=') : escaped;
  };
  return tags.map(([name, value]) => `${escape(name, true)}=${escape(value, false)}`).join('\n');
}

/** ProjectPropertiesModel::revision: hexadecimal past 99999 (MuseScore 2 and later keep a 7-digit hex SHA), else decimal */
export const revisionText = (revision: number): string => revision.toString(revision > 99999 ? 16 : 10);
