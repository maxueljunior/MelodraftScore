/**
 * Port of mu::notation::SearchCommandsParser
 * (MuseScore Studio v4.7.6, src/notation/internal/searchcommandsparser.cpp).
 *
 * The tests in tests/unit/oracle.test.ts pin it against the real application. The
 * one intentional change is the rehearsal mark fallback described below.
 */

export type SearchData =
  | { type: 'invalid' }
  | { type: 'rehearsalMark'; name: string; literalName?: string }
  | { type: 'measure'; index: number }
  | { type: 'measureRange'; start: number; end: number }
  | { type: 'page'; index: number };

const INVALID: SearchData = { type: 'invalid' };
const REHEARSAL_MARK_CODE = 'r';
const PAGE_CODE = 'p';
const UINT_MAX = 0xffffffff;

/**
 * QString::toUInt(&ok) in base 10. Observed in the real app: ' 5', '5 ', '+5'
 * and '05' are all accepted; '-5', '0x10' and non-ASCII digits are not.
 */
export function qtToUInt(text: string): number | null {
  const match = /^\s*\+?([0-9]+)\s*$/.exec(text);
  if (!match) return null;
  const value = Number(match[1]);
  return value <= UINT_MAX ? value : null;
}

/** QStringList::split('-', Qt::SkipEmptyParts). */
function splitSkipEmpty(text: string, separator: string): string[] {
  return text.split(separator).filter((part) => part.length > 0);
}

function parseMeasureCommand(command: string): SearchData {
  const parts = splitSkipEmpty(command, '-');

  if (parts.length === 2) {
    const start = qtToUInt(parts[0]);
    const end = qtToUInt(parts[1]);
    if (start !== null && end !== null && start <= end) {
      return { type: 'measureRange', start, end };
    }
    return INVALID;
  }

  // Note this reads the whole command, not parts[0]: '2-' is not measure 2.
  const index = qtToUInt(command);
  return index !== null ? { type: 'measure', index } : INVALID;
}

function parsePageCommand(command: string): SearchData {
  const lower = command.toLowerCase();
  if (!lower.startsWith(PAGE_CODE) || lower.length <= PAGE_CODE.length) return INVALID;

  // QChar::isNumber() covers every Unicode number, but toUInt below is ASCII only.
  if (!/^\p{N}/u.test(lower.slice(PAGE_CODE.length))) return INVALID;

  const index = qtToUInt(lower.slice(PAGE_CODE.length));
  return index !== null ? { type: 'page', index } : INVALID;
}

function parseRehearsalMarkCommand(command: string): SearchData {
  const lower = command.toLowerCase();

  // Upstream always takes a leading 'r' as the prefix, so 'refrain' only ever looks
  // for 'efrain' and the mark can't be found by name. Here the full text is tried
  // when the prefix reading finds nothing, so every query that worked upstream
  // still gives the same result.
  if (lower.startsWith(REHEARSAL_MARK_CODE) && lower.length > REHEARSAL_MARK_CODE.length) {
    return { type: 'rehearsalMark', name: lower.slice(REHEARSAL_MARK_CODE.length), literalName: lower };
  }
  return { type: 'rehearsalMark', name: lower };
}

export function parseSearchCommand(command: string): SearchData {
  if (command.length === 0) return INVALID;

  const measure = parseMeasureCommand(command);
  if (measure.type !== 'invalid') return measure;

  const page = parsePageCommand(command);
  if (page.type !== 'invalid') return page;

  return parseRehearsalMarkCommand(command);
}
