// Draws one page of the engine's draw commands on a canvas.
// The format is MuseScore's own "draw data" (src/framework/draw/utils/drawdatajson.cpp):
// a tree of items, each with batches of paths, polygons and texts that share a numbered state
// (pen, brush, font, transform). Coordinates are multiplied by 1000 and are in units of 1/360 inch.

export const CANVAS_DPI = 360;
const UNIT = 1 / 1000;
const PX_PER_POINT = CANVAS_DPI / 72;

const PEN_NONE = 0;
const DASHES = { 2: [4, 2], 3: [1, 2], 4: [4, 2, 1, 2], 5: [4, 2, 1, 2, 1, 2] };
const CAPS = { 0: 'butt', 16: 'square', 32: 'round' };
const JOINS = { 0: 'miter', 64: 'bevel', 128: 'round' };
const WEIGHTS = { 0: 100, 12: 200, 25: 300, 50: 400, 57: 500, 63: 600, 75: 700, 81: 800, 87: 900 };

const MOVE = 0;
const LINE = 1;
const CURVE = 2;

const FILL = 1;
const STROKE = 0;

const POLYLINE = 3;

/** The engine writes colours as #RRGGBB or #RRGGBBAA, which the canvas reads as they are. */
function applyPen(ctx, pen) {
  if (pen.style === PEN_NONE) return false;
  ctx.strokeStyle = pen.color;
  // Qt draws a pen of width 0 one device pixel wide.
  ctx.lineWidth = pen.width > 0 ? pen.width : 1;
  ctx.lineCap = CAPS[pen.capStyle] ?? 'butt';
  ctx.lineJoin = JOINS[pen.joinStyle] ?? 'miter';
  const pattern = pen.dashPattern?.length ? pen.dashPattern.map((v) => v * UNIT) : DASHES[pen.style];
  // Qt gives dash lengths in pen widths.
  ctx.setLineDash(pattern ? pattern.map((v) => v * ctx.lineWidth) : []);
  return true;
}

function applyBrush(ctx, brush) {
  if (brush.style === 0) return false;
  ctx.fillStyle = brush.color;
  return true;
}

function tracePath(ctx, elements) {
  ctx.beginPath();
  for (let i = 0; i < elements.length; i += 1) {
    const [type, x, y] = elements[i];
    if (type === MOVE) {
      ctx.moveTo(x * UNIT, y * UNIT);
    } else if (type === LINE) {
      ctx.lineTo(x * UNIT, y * UNIT);
    } else if (type === CURVE) {
      const [, x2, y2] = elements[i + 1];
      const [, x3, y3] = elements[i + 2];
      ctx.bezierCurveTo(x * UNIT, y * UNIT, x2 * UNIT, y2 * UNIT, x3 * UNIT, y3 * UNIT);
      i += 2;
    }
  }
}

function fontOf(font) {
  const style = font.italic ? 'italic ' : '';
  const weight = WEIGHTS[font.weight] ?? 400;
  return `${style}${weight} ${font.pointSize * PX_PER_POINT}px "${font.family}"`;
}

function drawData(ctx, data, states, base) {
  const state = states[data.state];
  if (!state) return;
  const t = state.transform.map((v) => v * UNIT);
  ctx.setTransform(base);
  ctx.transform(t[0], t[1], t[3], t[4], t[6], t[7]);

  for (const item of data.paths ?? []) {
    tracePath(ctx, item.path.elements);
    const rule = item.path.fillRule === 0 ? 'evenodd' : 'nonzero';
    if (item.mode !== STROKE && applyBrush(ctx, item.brush)) ctx.fill(rule);
    if (item.mode !== FILL && applyPen(ctx, item.pen)) ctx.stroke();
  }

  for (const item of data.polygons ?? []) {
    ctx.beginPath();
    item.polygon.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x * UNIT, y * UNIT) : ctx.lineTo(x * UNIT, y * UNIT)));
    if (item.mode !== POLYLINE) {
      ctx.closePath();
      if (applyBrush(ctx, state.brush)) ctx.fill(item.mode === 0 ? 'evenodd' : 'nonzero');
    }
    if (applyPen(ctx, state.pen)) ctx.stroke();
  }

  for (const item of data.texts ?? []) {
    ctx.font = fontOf(state.font);
    ctx.fillStyle = state.pen.color;
    ctx.textBaseline = 'alphabetic';
    const [x, y] = item.point ?? item.rect;
    ctx.fillText(item.text, x * UNIT, y * UNIT);
  }
}

function drawItem(ctx, item, states, base) {
  for (const data of item.datas ?? []) drawData(ctx, data, states, base);
  for (const child of item.children ?? []) drawItem(ctx, child, states, base);
}

/** Draws the page with `scale` canvas pixels per engine unit (1 gives 360 dpi). */
export function drawPage(ctx, page, scale = 1) {
  ctx.save();
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  const base = ctx.getTransform();
  drawItem(ctx, page.item, page.states, base);
  ctx.restore();
}

const BOLD = 75;

/**
 * Family and style of every font a page uses, for loading them before drawing.
 * @returns {{ family: string, bold: boolean, italic: boolean, type: number }[]}
 */
export function fontStylesOf(page) {
  const styles = new Map();
  for (const { font } of Object.values(page.states)) {
    const style = { family: font.family, bold: font.weight >= BOLD, italic: Boolean(font.italic), type: font.type ?? 0 };
    styles.set(JSON.stringify(style), style);
  }
  return [...styles.values()];
}
