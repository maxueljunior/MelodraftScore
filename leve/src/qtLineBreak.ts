// Where Qt 6.10.2 may break a text into lines, and where its graphemes and white space are: QUnicodeTools's
// getLineBreaks, getGraphemeBreaks and getWhiteSpaces (src/corelib/text/qunicodetools.cpp), with the options
// QTextEngine::attributes passes (HangulLineBreakTailoring), ported for the textArea of an SVG image (item L4z of
// docs/LEVE.md; svgImage.ts). The properties are Qt's own (qtLineBreakData.ts, Unicode 16.0). Downloaded only with a
// textArea. GPL-3.0 (Qt: LGPL-3.0-only OR GPL-2.0-only OR GPL-3.0-only).
import { KEYS, RUNS } from './qtLineBreakData.ts';

// QUnicodeTables::LineBreakClass, in its order.
const OP = 0, CL = 1, CP = 2, QU = 3, QU_PI = 4, QU_PF = 5, QU_19 = 6, GL = 7, EX = 9, SY = 10, IS = 11;
const PR = 12, PO = 13, NU = 14, AL = 15, HL = 16, ID = 17, HY = 19, WS_HY = 20, BA = 21, WS_BA = 22, HYBA = 23;
const ZW = 26, CM = 27, WJ = 28, H2 = 29, JT = 33, RI = 34, CB = 35, EM = 37, AK = 38, AP = 39, AS = 40, VI = 41;
const VF = 42, ZWJ = 43, SA = 44, SG = 45, SP = 46, CR = 47, LF = 48, BK = 49;
// QUnicodeTables::GraphemeBreakClass.
const G_ANY = 0, G_LF = 2, G_EXTEND = 4, G_ZWJ = 5, G_RI = 6, G_PREPEND = 7, G_SPACING = 8, G_L = 9;
const G_V = 10, G_T = 11, G_LV = 12, G_LVT = 13, G_EXT_PICT = 14;
// The categories the data keeps (qt-linebreak.mjs).
const C_PI = 1, C_PF = 2, C_MARK = 3, C_CN = 4, C_SPACE = 5;

/** The data, read once: each run's first code point and its key. */
let starts: Int32Array | null = null;
let runKeys: Uint16Array | null = null;
function load(): void {
  const first: number[] = [];
  const keys: number[] = [];
  let at = 0;
  let c = 0;
  const number = (): number => {
    let n = 0;
    for (;;) {
      const ch = RUNS.charCodeAt(at++);
      // '0'-'9' and 'a'-'v' end a number; any other character is a high group of 5 bits.
      if (ch >= 48 && ch <= 57) return n * 32 + ch - 48;
      if (ch >= 97 && ch <= 118) return n * 32 + ch - 87;
      n = n * 32 + HIGH.indexOf(String.fromCharCode(ch));
    }
  };
  while (at < RUNS.length) {
    const length = number() + 1;
    first.push(c);
    keys.push(KEYS[number()]);
    c += length;
  }
  starts = Int32Array.from(first);
  runKeys = Uint16Array.from(keys);
}
const HIGH = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ!#$%&*';

/** A code point's key (QUnicodeTables::properties, as far as these functions read it). */
function keyOf(c: number): number {
  if (!starts || !runKeys) load();
  const s = starts as Int32Array;
  let lo = 0;
  let hi = s.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (s[mid] <= c) lo = mid;
    else hi = mid - 1;
  }
  return (runKeys as Uint16Array)[lo];
}
const lbOf = (key: number) => key & 63;
const gbOf = (key: number) => (key >> 6) & 15;
const eastAsian = (key: number) => (key & 1024) !== 0;
const catOf = (key: number) => (key >> 11) & 7;
const lineBreakClass = (c: number) => lbOf(keyOf(c));

// LB::breakTable (rows and columns OP to VF): P ProhibitedBreak, D DirectBreak, I IndirectBreak, C
// CombiningIndirectBreak, X CombiningProhibitedBreak, H ProhibitedBreakAfterHebrewPlusHyphen, N IndirectBreakIfNarrow,
// U DirectBreakOutsideNumericSequence.
const BREAK_TABLE = [
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPXPPPPPPPPPPPPPPP', // OP
  'DPPIIPIIPPPPDDDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // CL
  'DPPIIPIIPPPPDDIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // CP
  'IPPIIPIIIPPPIIIIIDIIIIIIIIPCPIIIIIIIIIIIIII', // QU
  'PPPPPPPPPPPPPPPPPPPPPPPPPPPXPPPPPPPPPPPPPPP', // QU_Pi
  'IPPIIPIIIPPPIIIIIIIIIIIIIIPCPIIIIIIIIIIIIII', // QU_Pf
  'IPPIIPIIIPPPIIIIIIIIIIIIIIPCPIIIIIIIIIIIIII', // QU_19
  'IPPIIPIIIPPPIIIIIIIIIIIIIIPCPIIIIIIIIIIIIII', // GL
  'DPPDIPIIIPPPDDDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // NS
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // EX
  'DPPIIPIIIPPPDDDDIDIIIIIIDDPCPDDDDDDDDDDDDDD', // SY
  'DPPIIPIIIPPPUDIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // IS
  'DPPIIPIIIPPPDDIIIIIIIIIIDDPCPIIIIIDDIIDDDDD', // PR
  'DPPIIPIIIPPPDDIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // PO
  'NPPIIPIIIPPPIIIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // NU
  'NPPIIPIIIPPPIIIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // AL
  'NPPIIPIIIPPPIIIIIDIICCCCDDPCPDDDDDDDDDDDDDD', // HL
  'DPPDIPIIIPPPDIDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // ID
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // IN
  'HPPIIPIHIPPPHHIHHHIIIIIIHHPCPHHHHHHDDDHHHHH', // HY
  'HPPIIPIHIPPPHHIIHHIIIIIIHHPCPHHHHHHDDDHHHHH', // WS_HY
  'HPPIIPIHIPPPHHHHHHIIIIIIHHPCPHHHHHHDDDHHHHH', // BA
  'HPPIIPIHIPPPHHHIHHIIIIIIHHPCPHHHHHHDDDHHHHH', // WS_BA
  'PPPPPPPPPPPPPPPPDPPPPPPPPPPPPPPPPPPPPPPPPPP', // HYBA
  'IPPIIPIIIPPPIIIIIIIIIIIIIIPCPIIIIIIDIIIIIII', // BB
  'DPPIIPIIIPPPDDDDDDIIIIIIDPPCPDDDDDDDDDDDDDD', // B2
  'DDDDDDDDDDDDDDDDDDDDDDDDDDPDDDDDDDDDDDDDDDD', // ZW
  'IPPIIPIIIPPPDDIIIDIIIIIIDDPCPDDDDDDDDDDDDDD', // CM
  'IPPIIPIIIPPPIIIIIIIIIIIIIIPCPIIIIIIIIIIIIII', // WJ
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDIIDDDDDDDDD', // H2
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDDIDDDDDDDDD', // H3
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPIIIIDDDDDDDDDD', // JL
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDIIDDDDDDDDD', // JV
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDDIDDDDDDDDD', // JT
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPCPDDDDDIDDDDDDDD', // RI
  'DPPIIPIIDPPPDDDDDDDDDDDDDDPCPDDDDDDDDDDDDDD', // CB
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDDDDDDIDDDDD', // EB
  'DPPIIPIIIPPPDIDDDDIIIIIIDDPCPDDDDDDDDDDDDDD', // EM
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPDPDDDDDDDDDDDDII', // AK
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPDPDDDDDDDDDIDIDD', // AP
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPDPDDDDDDDDDDDDII', // AS
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPDPDDDDDDDDDDDDDD', // VI
  'DPPIIPIIIPPPDDDDDDIIIIIIDDPDPDDDDDDDDDDDDDD', // VF
];

// LB25 (LB::NS): the classes, the actions and their table.
const N_XX = 0, N_PRPO = 1, N_OP = 2, N_HY = 3, N_NU = 4, N_SY = 5, N_IS = 6, N_CLCP = 7;
const A_NONE = 0, A_START = 1, A_CONTINUE = 2, A_BREAK = 3, A_NEED_OPNU = 4, A_C_NEED_NU = 5, A_C_NEED_ISNU = 6;
const NS_ACTIONS = [
  [A_NONE, A_NEED_OPNU, A_START, A_NONE, A_START, A_NONE, A_NONE, A_NONE], // XX
  [A_NONE, A_NEED_OPNU, A_CONTINUE, A_BREAK, A_START, A_NONE, A_NONE, A_NONE], // PRPO
  [A_NONE, A_START, A_START, A_BREAK, A_CONTINUE, A_NONE, A_CONTINUE, A_NONE], // OP
  [A_NONE, A_NONE, A_NONE, A_START, A_CONTINUE, A_NONE, A_NONE, A_NONE], // HY
  [A_BREAK, A_BREAK, A_BREAK, A_BREAK, A_CONTINUE, A_CONTINUE, A_CONTINUE, A_CONTINUE], // NU
  [A_BREAK, A_BREAK, A_BREAK, A_BREAK, A_CONTINUE, A_CONTINUE, A_CONTINUE, A_CONTINUE], // SY
  [A_BREAK, A_BREAK, A_BREAK, A_BREAK, A_CONTINUE, A_CONTINUE, A_CONTINUE, A_CONTINUE], // IS
  [A_BREAK, A_CONTINUE, A_BREAK, A_BREAK, A_BREAK, A_BREAK, A_BREAK, A_BREAK], // CLCP
];
const nsClass = (lbc: number): number =>
  lbc === PR || lbc === PO ? N_PRPO : lbc === OP ? N_OP : lbc === HY ? N_HY : lbc === NU ? N_NU : lbc === SY ? N_SY : lbc === IS ? N_IS : lbc === CL || lbc === CP ? N_CLCP : N_XX;

// LB28a (LB::BRS).
const DOTTED_CIRCLE = 0x25cc;
const B_NONE = 0, B_START = 1, B_2VF = 2, B_2VI = 3, B_3VIAK = 4, B_4 = 5, B_4VF = 6, B_RESTART = 7;
function brsUpdate(state: number, lbc: number, ucs4: number): number {
  if (lbc === CM) return state;
  switch (state) {
    case B_START:
      if (lbc === VF) return B_2VF;
      if (lbc === VI) return B_2VI;
      if (ucs4 === DOTTED_CIRCLE || lbc === AK || lbc === AS) return B_4;
      break;
    case B_2VI:
      if (ucs4 === DOTTED_CIRCLE || lbc === AK) return B_3VIAK;
      break;
    case B_4:
      if (lbc === VF) return B_4VF;
      return B_RESTART;
    case B_NONE:
      if (ucs4 === DOTTED_CIRCLE || lbc === AK || lbc === AS) return B_START;
      break;
  }
  return B_NONE;
}

/** The code point at a UTF-16 index and its length (QStringIterator::nextOrRawCodeUnit). */
function codePointAt(text: string, i: number): [number, number] {
  const c = text.charCodeAt(i);
  if (c >= 0xd800 && c < 0xdc00 && i + 1 < text.length) {
    const low = text.charCodeAt(i + 1);
    if (low >= 0xdc00 && low < 0xe000) return [((c - 0xd800) << 10) + (low - 0xdc00) + 0x10000, 2];
  }
  return [c, 1];
}

/** QCharAttributes for each UTF-16 index of a text and the one after it. */
export interface CharAttributes {
  lineBreak: Uint8Array;
  mandatoryBreak: Uint8Array;
  graphemeBoundary: Uint8Array;
  whiteSpace: Uint8Array;
}

/** QUnicodeTools::initCharAttributes as QTextEngine::attributes calls it: grapheme breaks, line breaks (with the
 *  Hangul tailoring) and white space. The tailoring by each item's script (Tailored::getCharAttributes) is not here:
 *  the Indic one is indicAttributes, which svgImage.ts calls on each item; the others it leaves to the pixels. */
export function charAttributes(text: string): CharAttributes {
  const len = text.length;
  const a: CharAttributes = {
    lineBreak: new Uint8Array(len + 1),
    mandatoryBreak: new Uint8Array(len + 1),
    graphemeBoundary: new Uint8Array(len + 1),
    whiteSpace: new Uint8Array(len + 1),
  };
  if (len === 0) return a;
  graphemeBreaks(text, a);
  lineBreaks(text, a);
  for (let i = 0; i < len; ) {
    const [c, n] = codePointAt(text, i);
    // QChar::isSpace.
    if (c === 0x20 || (c >= 0x09 && c <= 0x0d) || c === 0x85 || c === 0xa0 || (c > 127 && catOf(keyOf(c)) === C_SPACE)) a.whiteSpace[i] = 1;
    i += n;
  }
  return a;
}

// GB::breakTable: for each class, the classes after it with no grapheme break before them (GB6 to GB9b).
const EXTEND_SPACING_ZWJ = (1 << G_EXTEND) | (1 << G_SPACING) | (1 << G_ZWJ);
const GB_TABLE = [
  EXTEND_SPACING_ZWJ, // Any
  1 << G_LF, // CR
  0, // LF
  0, // Control
  EXTEND_SPACING_ZWJ, // Extend
  EXTEND_SPACING_ZWJ, // ZWJ
  EXTEND_SPACING_ZWJ, // RegionalIndicator
  EXTEND_SPACING_ZWJ | (1 << G_ANY) | (1 << G_PREPEND) | (1 << G_L) | (1 << G_V) | (1 << G_T) | (1 << G_LV) | (1 << G_LVT) | (1 << G_RI) | (1 << G_EXT_PICT), // Prepend
  EXTEND_SPACING_ZWJ, // SpacingMark
  EXTEND_SPACING_ZWJ | (1 << G_L) | (1 << G_V) | (1 << G_LV) | (1 << G_LVT), // L
  EXTEND_SPACING_ZWJ | (1 << G_V) | (1 << G_T), // V
  EXTEND_SPACING_ZWJ | (1 << G_T), // T
  EXTEND_SPACING_ZWJ | (1 << G_V) | (1 << G_T), // LV
  EXTEND_SPACING_ZWJ | (1 << G_T), // LVT
  EXTEND_SPACING_ZWJ, // Extended_Pictographic
];

function graphemeBreaks(text: string, a: CharAttributes): void {
  const NORMAL = 0, EXT_PIC_EXT = 1, EXT_PIC_EXT_ZWJ = 2, RI_STATE = 3;
  let lcls = G_LF;
  let state = NORMAL;
  for (let pos = 0; pos < text.length; ) {
    const [c, n] = codePointAt(text, pos);
    const cls = gbOf(keyOf(c));
    let shouldBreak = (GB_TABLE[lcls] & (1 << cls)) === 0;
    let handled = false;
    if (state === EXT_PIC_EXT) {
      if (cls === G_EXTEND) handled = true;
      else if (cls === G_ZWJ) {
        state = EXT_PIC_EXT_ZWJ;
        handled = true;
      } else state = NORMAL;
    } else if (state === EXT_PIC_EXT_ZWJ) {
      if (cls === G_EXT_PICT) {
        shouldBreak = false;
        handled = true;
      }
      state = NORMAL;
    } else if (state === RI_STATE) {
      if (cls === G_RI) {
        shouldBreak = false;
        handled = true;
      }
      state = NORMAL;
    }
    if (!handled) {
      if (lcls === G_EXT_PICT) {
        if (cls === G_EXTEND) state = EXT_PIC_EXT;
        else if (cls === G_ZWJ) state = EXT_PIC_EXT_ZWJ;
      } else if (cls === G_RI) state = RI_STATE;
    }
    if (shouldBreak) a.graphemeBoundary[pos] = 1;
    lcls = cls;
    pos += n;
  }
  a.graphemeBoundary[text.length] = 1;
}

const LB15A = [BK, CR, LF, OP, QU, QU_PI, QU_PF, GL, SP, ZW];
const LB15B = [SP, GL, WJ, CL, QU, QU_PI, QU_PF, CP, EX, IS, SY, BK, CR, LF, ZW];
const KEY_A = () => keyOf(0x41);

/** getLineBreaks, line by line. */
function lineBreaks(text: string, a: CharAttributes): void {
  const len = text.length;
  const { lineBreak, mandatoryBreak } = a;
  // The class of the code point at a UTF-16 index, as getLineBreaks reads the next one (a lone high surrogate: SG).
  const classAfter = (j: number): number | null => {
    if (j >= len) return null;
    let c = text.charCodeAt(j);
    if (c >= 0xd800 && c < 0xdc00 && j + 1 < len) {
      const low = text.charCodeAt(j + 1);
      if (low >= 0xdc00 && low < 0xe000) c = ((c - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
      else return SG;
    }
    return lineBreakClass(c);
  };
  let nestart = 0;
  let nelast = N_XX;
  let neactlast = A_NONE;
  let brsState = B_NONE;
  let brsStart = 0;
  let lcls = LF;
  let cls = lcls;
  let lastProp = keyOf(0x0a);
  for (let i = 0; i !== len; i += 1) {
    const pos = i;
    let ucs4 = text.charCodeAt(i);
    if (ucs4 >= 0xd800 && ucs4 < 0xdc00 && i + 1 !== len) {
      const low = text.charCodeAt(i + 1);
      if (low >= 0xdc00 && low < 0xe000) {
        ucs4 = ((ucs4 - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
        i += 1;
      }
    }
    let prop = keyOf(ucs4);
    let ncls = lbOf(prop);
    let updateCls = true;
    step: {
      // HangulLineBreakTailoring (LB27: Korean breaks at spaces), and LB1 for SA.
      if ((ncls >= H2 && ncls <= JT) || (ucs4 >= 0x3130 && ucs4 <= 0x318f && ncls === ID)) ncls = AL;
      if (ncls === SA && catOf(prop) === C_MARK) ncls = CM;

      if (ncls === QU) {
        if (catOf(prop) === C_PI) {
          // LB15a
          if (LB15A.includes(lcls)) ncls = QU_PI;
        } else if (catOf(prop) === C_PF) {
          // LB15b
          const nncls = classAfter(i + 1) ?? LF;
          if (LB15B.includes(nncls)) ncls = QU_PF;
        }
      }

      if ((lcls >= SP || lcls === ZW || lcls === GL || lcls === CB) && (ncls === HY || ucs4 === 0x2010)) {
        // LB20a
        ncls = ucs4 === 0x2010 ? WS_BA : WS_HY;
      }

      // LB28a
      if (cls === AP && ucs4 === DOTTED_CIRCLE) break step;
      let brsDone = false;
      for (;;) {
        const old = brsState;
        brsState = brsUpdate(brsState, ncls, ucs4);
        if (brsState === old) break;
        if (brsState === B_START) {
          brsStart = i;
        } else if (brsState === B_2VI) {
          for (let j = brsStart + 1; j < i; j += 1) lineBreak[j] = 0;
          brsStart = i;
          brsDone = true;
        } else if (brsState === B_RESTART) {
          brsState = B_START;
          brsStart = pos - 1;
          continue;
        } else if (brsState === B_2VF || brsState === B_4VF || brsState === B_3VIAK) {
          for (let j = brsStart + 1; j < i; j += 1) lineBreak[j] = 0;
          if (brsState === B_3VIAK) {
            brsState = B_START;
            brsStart = i;
          } else brsState = B_NONE;
          brsDone = true;
        }
        break;
      }
      if (brsDone) break step;

      // LB15c
      if (ncls === IS && lcls === SP && i + 1 < len) {
        let ch = text.charCodeAt(i + 1);
        let valid = true;
        if (ch >= 0xd800 && ch < 0xdc00 && i + 2 < len) {
          const low = text.charCodeAt(i + 2);
          if (low >= 0xdc00 && low < 0xe000) ch = ((ch - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
          else valid = false;
        }
        if (valid && lineBreakClass(ch) === NU) {
          lineBreak[pos] = 1;
          break step;
        }
      }

      // LB21a
      if (lcls === HL) {
        if ((ncls === BA && !eastAsian(prop)) || ncls === HY) {
          ncls = HYBA;
          break step;
        }
      }

      // LB25
      {
        const necur = nsClass(ncls);
        let neact = NS_ACTIONS[nelast][necur];
        if (neactlast === A_C_NEED_NU && necur !== N_NU) neact = A_NONE;
        else if (neactlast === A_NEED_OPNU) neact = necur === N_OP ? A_C_NEED_ISNU : necur === N_NU ? A_CONTINUE : A_NONE;
        else if (neactlast === A_C_NEED_ISNU) neact = necur === N_IS ? A_C_NEED_NU : necur === N_NU ? A_CONTINUE : A_NONE;
        switch (neact) {
          case A_BREAK:
            for (let j = nestart + 1; j < pos; j += 1) lineBreak[j] = 0;
            nelast = N_XX;
            break;
          case A_NONE:
            nelast = N_XX;
            break;
          case A_NEED_OPNU:
          case A_START:
            if (neactlast === A_START || neactlast === A_CONTINUE) for (let j = nestart + 1; j < pos; j += 1) lineBreak[j] = 0;
            nestart = i;
            nelast = necur;
            break;
          default:
            nelast = necur;
        }
        neactlast = neact;
      }

      // LB19a
      if (ncls === QU && lcls !== SP && lcls !== ZW) {
        const nextNonEastAsian = (): boolean => {
          if (i + 1 >= len) return true;
          let nch = text.charCodeAt(i + 1);
          if (nch >= 0xd800 && nch < 0xdc00 && i + 2 < len) {
            const low = text.charCodeAt(i + 2);
            if (low >= 0xdc00 && low < 0xe000) nch = ((nch - 0xd800) << 10) + (low - 0xdc00) + 0x10000;
          }
          const next = keyOf(nch);
          return lbOf(next) !== CM && lbOf(next) <= SP && !eastAsian(next);
        };
        if (!eastAsian(lastProp) || nextNonEastAsian()) ncls = QU_19;
      }

      if (lcls >= CR) {
        // LB4, LB5
        if (lcls > CR || ncls !== LF) lineBreak[pos] = mandatoryBreak[pos] = 1;
        break step;
      }

      if (ncls >= SP) {
        if (ncls > SP) break step; // LB6
        updateCls = false; // LB7
        break step;
      }

      // LB19
      if (((ncls === QU || ncls === QU_19) && catOf(prop) !== C_PI) || (cls === QU && catOf(lastProp) !== C_PF)) {
        if (lcls !== SP && lcls !== ZW && ncls !== CM) break step;
      }

      if (ncls === CM || ncls === ZWJ) {
        // LB9
        if (lcls !== ZW && lcls < SP) {
          updateCls = false;
          break step;
        }
      }

      if (lcls === ZWJ) break step; // LB8a

      if (ncls === RI && lcls === RI) {
        // LB30a
        ncls = SP;
        break step;
      }

      // LB30b
      if (ncls === EM && catOf(lastProp) === C_CN && gbOf(lastProp) === G_EXT_PICT) break step;

      if (cls >= SA) cls = AL;
      let tcls = cls;
      // LB10
      if (tcls === CM || tcls === ZWJ) {
        tcls = AL;
        lastProp = KEY_A();
      }
      if (ncls === CM || ncls === ZWJ) {
        ncls = AL;
        prop = KEY_A();
      }

      switch (BREAK_TABLE[tcls][ncls < ZWJ ? ncls : AL]) {
        case 'D':
          lineBreak[pos] = 1;
          break;
        case 'I':
          if (lcls === SP) lineBreak[pos] = 1;
          break;
        case 'C':
          if (lcls !== SP) {
            updateCls = false;
            break step;
          }
          lineBreak[pos] = 1;
          break;
        case 'X':
          if (lcls !== SP) {
            updateCls = false;
            break step;
          }
          break;
        case 'H':
          if (lcls !== HL) lineBreak[pos] = 1;
          break;
        case 'N':
          if (eastAsian(prop) || lcls === SP) lineBreak[pos] = 1;
          break;
        case 'U':
          if (neactlast === A_NONE || neactlast > A_BREAK) lineBreak[pos] = 1;
          break;
      }
    }
    // next:
    if (updateCls && ncls !== CM && ncls !== ZWJ) {
      cls = ncls;
      lastProp = prop;
    }
    // next_no_cls_update:
    lcls = ncls;
  }
  if (NS_ACTIONS[nelast][N_XX] === A_BREAK) for (let j = nestart + 1; j < len; j += 1) lineBreak[j] = 0;
  lineBreak[0] = mandatoryBreak[0] = 0;
  lineBreak[len] = mandatoryBreak[len] = 1;
}

// --- Tailored::indicAttributes (item L4z4)

// Tailored::Form.
const F_INVALID = 0, F_CONSONANT = 1, F_NUKTA = 2, F_HALANT = 3, F_MATRA = 4, F_VOWEL_MARK = 5, F_STRESS_MARK = 6;
const F_INDEPENDENT_VOWEL = 7, F_LENGTH_MARK = 8, F_CONTROL = 9, F_OTHER = 10;
const ZWJ_CHAR = 0x200d;

/** Tailored::form of a UTF-16 code unit, from indicForms (qtIndicData.ts). */
function indicForm(forms: string, uc: number): number {
  if (uc < 0x900 || uc > 0xdff) {
    if (uc === DOTTED_CIRCLE) return F_CONSONANT;
    if (uc === 0x200c || uc === ZWJ_CHAR) return F_CONTROL;
    return F_OTHER;
  }
  return forms.charCodeAt(uc - 0x900) - 48;
}

/** indic_nextSyllableBoundary: where the syllable at `start` ends, before `end`. Syllables are
 *  (Consonant Nukta? Halant)* Consonant Matra? VowelMark? StressMark?, (Consonant Nukta? Halant)* Consonant Halant, and
 *  IndependentVowel VowelMark? StressMark?; anything else is a syllable of one code unit. */
function indicNextSyllableBoundary(forms: string, script: string, s: string, start: number, end: number): number {
  const uc = (k: number) => s.charCodeAt(start + k);
  let pos = 0;
  let state = indicForm(forms, uc(pos));
  pos += 1;
  if (state !== F_CONSONANT && state !== F_INDEPENDENT_VOWEL) return pos + start;
  while (pos < end - start) {
    let newState = indicForm(forms, uc(pos));
    let next = false;
    switch (newState) {
      case F_CONTROL:
        newState = state;
        if (state === F_HALANT && uc(pos) === ZWJ_CHAR) break;
        // Bengali and Kannada: a ZWJ after ra (yaphala without reph).
        if (state === F_CONSONANT && script === 'Bengali' && uc(pos - 1) === 0x09b0 && uc(pos) === ZWJ_CHAR) break;
        if (state === F_CONSONANT && script === 'Kannada' && uc(pos - 1) === 0x0cb0 && uc(pos) === ZWJ_CHAR) break;
        // The control character is the last of the syllable.
        return pos + 1 + start;
      case F_CONSONANT:
        if (state === F_HALANT && (script !== 'Sinhala' || uc(pos - 1) === ZWJ_CHAR)) break;
        return pos + start;
      case F_HALANT:
        if (state === F_NUKTA || state === F_CONSONANT) break;
        // Bengali: Vowel A or E, Halant, Ya.
        if (script === 'Bengali' && pos === 1 && (uc(0) === 0x0985 || uc(0) === 0x098f)) break;
        // Sinhala and Malayalam: the Halant of a matra, keeping the state on Matra.
        if ((script === 'Sinhala' && state === F_MATRA) || (script === 'Malayalam' && state === F_MATRA && uc(pos - 1) === 0x0d41)) {
          next = true;
          break;
        }
        return pos + start;
      case F_NUKTA:
        if (state === F_CONSONANT) break;
        return pos + start;
      case F_STRESS_MARK:
      case F_VOWEL_MARK:
      case F_MATRA:
        if (newState === F_STRESS_MARK && state === F_VOWEL_MARK) break;
        if (newState !== F_MATRA && (state === F_MATRA || state === F_LENGTH_MARK || state === F_INDEPENDENT_VOWEL)) break;
        if (state === F_CONSONANT || state === F_NUKTA) break;
        if (state === F_MATRA) break;
        if (script === 'Bengali' && uc(pos) === 0x9be && uc(pos - 1) === 0x985) break;
        if (script === 'Tamil' && state === F_MATRA) {
          if (uc(pos - 1) === 0x0bc6 && (uc(pos) === 0xbbe || uc(pos) === 0xbd7)) break;
          if (uc(pos - 1) === 0x0bc7 && uc(pos) === 0xbbe) break;
        }
        return pos + start;
      case F_LENGTH_MARK:
        if (state === F_MATRA) break;
        return pos + start;
      case F_INDEPENDENT_VOWEL:
      case F_INVALID:
      case F_OTHER:
      default:
        return pos + start;
    }
    if (!next) state = newState;
    pos += 1;
  }
  return pos + start;
}

/** Tailored::indicAttributes on one of QTextEngine's items (`from`, `len`) of an Indic script (its Unicode name:
 *  Devanagari to Sinhala): the grapheme boundaries are the syllables'. `forms` is INDIC_FORMS (qtIndicData.ts). */
export function indicAttributes(forms: string, script: string, text: string, from: number, len: number, a: CharAttributes): void {
  const end = from + len;
  let i = 0;
  while (i < len) {
    let boundary = indicNextSyllableBoundary(forms, script, text, from + i, end) - from;
    a.graphemeBoundary[from + i] = 1;
    if (boundary > len - 1) boundary = len;
    i += 1;
    while (i < boundary) {
      a.graphemeBoundary[from + i] = 0;
      i += 1;
    }
  }
}

/** The scripts Tailored::charAttributeFunction gives indicAttributes. */
export const INDIC_SCRIPTS = new Set(['Devanagari', 'Bengali', 'Gurmukhi', 'Gujarati', 'Oriya', 'Tamil', 'Telugu', 'Kannada', 'Malayalam', 'Sinhala']);
