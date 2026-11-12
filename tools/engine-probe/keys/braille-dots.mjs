// Item 2e3e: reads the braille text of the Braille panel from a screenshot, dot by dot.
//
// The real app's panel can't be copied (its keys go to braille input, Ctrl+A and Ctrl+C too, and it has no context
// menu) and doesn't show its text to UI Automation, so it is read from the picture: braille cells are dots on a grid,
// two columns and three rows a cell (six-dot braille), in a font whose braille glyphs all have the same width. The dots
// are found as blobs that differ from the panel's background; their rows give the text lines (three dot rows a line);
// the cell width and the distance between a cell's two columns are the ones that put the most dots on the grid. Then
// each line is written as Unicode braille (U+2800 + the dots' bits), blank cells as U+2800, with the leading blank
// cells common to all lines and the trailing ones left out. The same is done with the web's screenshot, whose text is
// also known exactly (globalThis.parityBraille), to show that the reading is right.
//
// decodeBrailleDots({ width, height, data }) -> { lines: [string], dots, cell, column, rowGap, lineGap, onGrid }

// The background: the commonest colour
function background(img) {
  const counts = new Map();
  for (let i = 0; i < img.data.length; i += 4) {
    const key = (img.data[i] << 16) | (img.data[i + 1] << 8) | img.data[i + 2];
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  let best = 0;
  let bestCount = -1;
  for (const [k, c] of counts) if (c > bestCount) { best = k; bestCount = c; }
  return [best >> 16, (best >> 8) & 255, best & 255];
}

// Blobs of pixels that differ from the background, as centroids
function blobs(img, threshold) {
  const [br, bg, bb] = background(img);
  const { width: w, height: h, data } = img;
  const on = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) {
    const d = Math.abs(data[p * 4] - br) + Math.abs(data[p * 4 + 1] - bg) + Math.abs(data[p * 4 + 2] - bb);
    on[p] = d > threshold ? 1 : 0;
  }
  const seen = new Uint8Array(w * h);
  const out = [];
  for (let p = 0; p < w * h; p++) {
    if (!on[p] || seen[p]) continue;
    const stack = [p];
    seen[p] = 1;
    let n = 0;
    let sx = 0;
    let sy = 0;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    while (stack.length) {
      const q = stack.pop();
      const x = q % w;
      const y = (q - x) / w;
      n++;
      sx += x;
      sy += y;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const r = ny * w + nx;
        if (on[r] && !seen[r]) { seen[r] = 1; stack.push(r); }
      }
    }
    out.push({ x: sx / n, y: sy / n, n, w: maxX - minX + 1, h: maxY - minY + 1 });
  }
  return out;
}

// Values closer than `gap` to each other in one group; the groups' means, in order
function groups(values, gap) {
  const sorted = [...values].sort((a, b) => a - b);
  const out = [];
  for (const v of sorted) {
    const last = out[out.length - 1];
    if (last && v - last.max <= gap) { last.sum += v; last.n++; last.max = v; } else out.push({ sum: v, n: 1, max: v });
  }
  return out.map((g) => g.sum / g.n);
}

export function decodeBrailleDots(img, { threshold = 25 } = {}) {
  // A dot is small and about as wide as high; a text cursor, a border or a letter is not
  let dots = blobs(img, threshold);
  const sizes = dots.map((d) => d.n).sort((a, b) => a - b);
  const median = sizes[sizes.length >> 1] ?? 0;
  dots = dots.filter((d) => d.n >= median / 3 && d.n <= median * 3 && d.w <= d.h * 2.5 && d.h <= d.w * 2.5);
  if (dots.length < 2) return { lines: [], dots: dots.length };

  // Dot rows, then the rows' step inside a line (the smallest gap) and the lines (three rows each)
  const rows = groups(dots.map((d) => d.y), 1.5);
  const gaps = rows.slice(1).map((r, i) => r - rows[i]).sort((a, b) => a - b);
  const rowGap = gaps[0] ?? 1;
  const lineStarts = [];
  for (const r of rows) {
    const line = lineStarts.find((s) => r - s < 2.5 * rowGap + 1.5 && r >= s - 0.5);
    if (!line && line !== 0) lineStarts.push(r);
  }
  // A line whose top row has no dot starts lower: the line step, from lines with their top rows, puts it back
  const steps = lineStarts.slice(1).map((s, i) => s - lineStarts[i]).filter((s) => s > 3 * rowGap);
  const lineGap = steps.length ? Math.min(...steps) : 0;
  const top = lineStarts[0];
  const lineOf = (y) => (lineGap ? Math.round((y - top) / lineGap - 0.1) : 0);
  const rowOf = (y, line) => Math.round((y - top - line * lineGap) / rowGap);

  // The cell width and the columns: the grid that puts the most dots within a pixel of a column
  const xs = dots.map((d) => d.x);
  // A cell's two columns: the commonest short distance between neighbouring dots of one row (two dots side by side in a
  // cell are closer than two cells); the cell is between 2.2 and 4 times that wide in braille fonts
  const near = [];
  for (const r of rows) {
    const inRow = dots.filter((d) => Math.abs(d.y - r) <= 1.5).map((d) => d.x).sort((a, b) => a - b);
    for (let i = 1; i < inRow.length; i++) near.push(inRow[i] - inRow[i - 1]);
  }
  const shortest = groups(near.filter((v) => v > 1.5), 0.6)[0] ?? 3;
  let best = { score: -1 };
  for (let cell = shortest * 2.2; cell <= shortest * 4; cell += 0.02) {
    const hist = new Float64Array(Math.ceil(cell * 10));
    for (const x of xs) hist[Math.floor(((x % cell) / cell) * hist.length) % hist.length]++;
    // the two columns: the best pair of peaks, a column's step apart (smoothed over ±0.7 px)
    const smooth = (i) => {
      let s = 0;
      for (let k = -7; k <= 7; k++) s += hist[(i + k + hist.length) % hist.length];
      return s;
    };
    const sm = Array.from(hist, (_, i) => smooth(i));
    for (let column = shortest - 0.6; column <= shortest + 0.6; column += 0.1) {
      const off = Math.round(column * 10);
      for (let i = 0; i < hist.length; i++) {
        const score = sm[i] + sm[(i + off) % hist.length];
        if (score > best.score + 1e-9) best = { score, cell, column, x0: i / 10 };
      }
    }
  }
  const { cell, column, x0 } = best;
  // Words: the grid holds inside a run of cells, but not always across blanks (a blank or a space may be narrower than
  // a cell in the font, as in the real app's), so each line is cut where a blank cell is (columns more than a cell
  // and a column apart), and each word is put on its own grid: the phase that fits its dots best, its first dot on the
  // left column when both fit (a word whose first cells have only right-column dots can be misread)
  const lineWords = new Map();
  let onWordGrid = 0;
  for (const d of dots) {
    const line = lineOf(d.y);
    const row = rowOf(d.y, line);
    if (row < 0 || row > 3) continue;
    if (!lineWords.has(line)) lineWords.set(line, []);
    lineWords.get(line).push({ x: d.x, row });
  }
  const wordLines = [];
  for (const [line, ds] of [...lineWords].sort((a, b) => a[0] - b[0])) {
    const cols = groups(ds.map((d) => d.x), 1.2);
    const words = [];
    let cur = [];
    cols.forEach((c, i) => {
      if (i && c - cols[i - 1] > cell + column + 1.2) { words.push(cur); cur = []; }
      cur.push(c);
    });
    if (cur.length) words.push(cur);
    const texts = words.map((wcols) => {
      const fit = (start) => {
        let err = 0;
        const place = wcols.map((c) => {
          const kl = Math.round((c - start) / cell);
          const kr = Math.round((c - start - column) / cell);
          const el = Math.abs(c - start - kl * cell);
          const er = Math.abs(c - start - column - kr * cell);
          err += Math.min(el, er);
          return el <= er ? { k: kl, left: true } : { k: kr, left: false };
        });
        return { err, place };
      };
      const a = fit(wcols[0]);
      const b = fit(wcols[0] - column);
      const { place } = b.err < a.err - 0.5 ? b : a;
      const cellsOf = new Map();
      wcols.forEach((c, i) => {
        const { k, left } = place[i];
        for (const d of ds.filter((d) => Math.abs(d.x - c) <= 1.2)) {
          onWordGrid++;
          const bit = d.row === 3 ? (left ? 0x40 : 0x80) : (left ? 1 << d.row : 1 << (d.row + 3));
          cellsOf.set(k, (cellsOf.get(k) ?? 0) | bit);
        }
      });
      const ks = [...cellsOf.keys()];
      let s = '';
      for (let k = Math.min(...ks); k <= Math.max(...ks); k++) s += String.fromCodePoint(0x2800 + (cellsOf.get(k) ?? 0));
      return s;
    });
    wordLines[line] = texts;
  }
  const words = Array.from({ length: wordLines.length }, (_, i) => wordLines[i] ?? []);

  const cells = new Map();
  let onGrid = 0;
  for (const d of dots) {
    const k = Math.round((d.x - x0) / cell);
    const left = x0 + k * cell;
    const isLeft = Math.abs(d.x - left) <= 1.2;
    const k2 = Math.round((d.x - x0 - column) / cell);
    const isRight = Math.abs(d.x - (x0 + column + k2 * cell)) <= 1.2;
    if (!isLeft && !isRight) {
      if (globalThis.process?.env?.BRAILLE_DOTS_DEBUG) console.log('off', d.x.toFixed(1), d.y.toFixed(1), d.n, ((d.x - x0) / cell).toFixed(2));
      continue;
    }
    onGrid++;
    const line = lineOf(d.y);
    const row = rowOf(d.y, line);
    if (row < 0 || row > 3) continue;
    const index = isLeft ? k : k2;
    // dots 1 2 3 on the left, 4 5 6 on the right (7 and 8 under them, for eight-dot braille)
    const bit = row === 3 ? (isLeft ? 0x40 : 0x80) : (isLeft ? 1 << row : 1 << (row + 3));
    const key = `${line},${index}`;
    cells.set(key, (cells.get(key) ?? 0) | bit);
  }
  const lineCount = Math.max(...[...cells.keys()].map((k) => Number(k.split(',')[0]))) + 1;
  const minIndex = Math.min(...[...cells.keys()].map((k) => Number(k.split(',')[1])));
  const lines = [];
  for (let line = 0; line < lineCount; line++) {
    const indexes = [...cells.keys()].filter((k) => Number(k.split(',')[0]) === line).map((k) => Number(k.split(',')[1]));
    if (!indexes.length) { lines.push(''); continue; }
    let s = '';
    for (let i = minIndex; i <= Math.max(...indexes); i++) s += String.fromCodePoint(0x2800 + (cells.get(`${line},${i}`) ?? 0));
    lines.push(s);
  }
  return { lines, words, dots: dots.length, onGrid, onWordGrid, cell, column, rowGap, lineGap };
}

// Does the picture show this text? Reading the cells blind fails where the text has an ASCII space (narrower than a
// cell in these fonts, so the grid shifts by a fraction of a cell between two words), so the text is checked instead:
// each word of the expected lines is laid on the dots, at the place of its first dot, with the cell and column widths
// measured on the picture (decodeBrailleDots), and every dot it should have must be there, in its row, with no other
// dot between; the space between words is free. A line's top is the one, among the dot rows, where its words fit.
// Returns { ok, lines: [{ ok, top, why }] } for the first `lineCount` lines of the text.
export function verifyBrailleDots(img, text, lineCount, { threshold = 25 } = {}) {
  const decoded = decodeBrailleDots(img, { threshold });
  const { cell, column, rowGap } = decoded;
  let dots = blobs(img, threshold);
  const sizes = dots.map((d) => d.n).sort((a, b) => a - b);
  const median = sizes[sizes.length >> 1] ?? 0;
  dots = dots.filter((d) => d.n >= median / 3 && d.n <= median * 3 && d.w <= d.h * 2.5 && d.h <= d.w * 2.5);
  const tol = 1.4;
  const expected = String(text).split('\n').slice(0, lineCount);
  const rowYs = groups(dots.map((d) => d.y), 1.5);
  const out = [];
  let minTop = -Infinity;
  for (const line of expected) {
    // The expected columns of each word: offset from the word's first cell, and the rows with a dot
    const words = line.split(/[⠀ ]+/).filter(Boolean).map((w) => {
      const cols = [];
      [...w].forEach((ch, k) => {
        const bits = ch.codePointAt(0) - 0x2800;
        const left = [0, 1, 2, 6].filter((b) => bits & (1 << b)).map((b) => (b === 6 ? 3 : b));
        const right = [3, 4, 5, 7].filter((b) => bits & (1 << b)).map((b) => (b === 7 ? 3 : b - 3));
        if (left.length) cols.push({ off: k * cell, rows: left.sort().join('') });
        if (right.length) cols.push({ off: k * cell + column, rows: right.sort().join('') });
      });
      return cols;
    });
    const tryTop = (top) => {
      const own = dots.filter((d) => d.y >= top - rowGap / 2 && d.y <= top + 3.5 * rowGap);
      const actual = groups(own.map((d) => d.x), 1.2).map((x) => ({
        x,
        rows: own.filter((d) => Math.abs(d.x - x) <= 1.2).map((d) => Math.round((d.y - top) / rowGap)).sort().join(''),
      }));
      let p = 0;
      for (const [wi, cols] of words.entries()) {
        if (!cols.length) continue;
        if (p >= actual.length) return { ok: false, why: `word ${wi + 1}: no dots left` };
        // each dot found puts the next one: no drift over a long word from a cell width measured a little off
        let anchor = actual[p].x - cols[0].off;
        for (const c of cols) {
          const a = actual[p];
          if (!a || Math.abs(a.x - (anchor + c.off)) > tol || a.rows !== c.rows) {
            return { ok: false, why: `word ${wi + 1}: at ${(anchor + c.off).toFixed(1)} rows ${c.rows}, found ${a ? `${a.x.toFixed(1)} rows ${a.rows}` : 'nothing'}` };
          }
          anchor = a.x - c.off;
          p++;
        }
      }
      return p === actual.length ? { ok: true } : { ok: false, why: `${actual.length - p} dot columns more than the text has` };
    };
    let best = null;
    const candidates = [...new Set(rowYs.flatMap((y) => [0, 1, 2, 3].map((r) => Math.round((y - r * rowGap) * 2) / 2)))]
      .filter((t) => t > minTop).sort((a, b) => a - b);
    for (const top of candidates) {
      const r = tryTop(top);
      if (globalThis.process?.env?.BRAILLE_DOTS_DEBUG) console.log('top', top, r.ok ? 'ok' : r.why);
      if (r.ok) { best = { ok: true, top }; break; }
      if (!best) best = { ok: false, top, why: r.why };
    }
    if (!best) best = { ok: false, why: 'no dots' };
    out.push(best);
    if (best.ok) minTop = best.top + 3 * rowGap;
  }
  return { ok: out.length === lineCount && out.every((l) => l.ok), lines: out, cell, column, rowGap };
}

// A text's lines as words of braille cells, cut at blank cells and spaces, as decodeBrailleDots's "words"
export function brailleWords(text, lineCount = Infinity) {
  return String(text).split('\n').slice(0, lineCount).map((l) => l.split(/[⠀ ]+/).filter(Boolean));
}

// The text as the panel would show it, in the same form: braille cells only, the leading blank cells common to all lines
// and every line's trailing ones left out (ASCII spaces count as blank cells)
export function normalizeBraille(text, lineCount = Infinity) {
  const lines = String(text).split('\n').slice(0, lineCount).map((l) => l.replace(/ /g, '⠀').replace(/⠀+$/, ''));
  const lead = Math.min(...lines.filter((l) => l).map((l) => l.match(/^⠀*/)[0].length));
  return lines.map((l) => (l ? l.slice(Number.isFinite(lead) ? lead : 0) : ''));
}
