// The picture for a story: 1080 by 1920, drawn here in the browser. Nothing is sent. The person is what one sees: the photo
// whole, in the square they framed it in, and the name under it. Melodraft signs at the top.
const [W, H, SIDE] = [1080, 1920, 80];
const WIDE = W - 2 * SIDE;
const FACE = "'Archivo Variable', 'Hiragino Sans', 'Noto Sans JP', 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";
const [COBALT, INK, SKY, STICKER] = ['#1f3e9e', '#0d1120', '#d2dbf4', '#ff7a33'];

/** The lines of a text in this width, or null when one of its words alone is wider. */
function lines(pen: CanvasRenderingContext2D, text: string, width: number): string[] | null {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    if (pen.measureText(word).width > width) return null;
    const next = line ? `${line} ${word}` : word;
    if (line && pen.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  return [...out, line];
}

/** Sets the largest size at which the text fits in so many lines. At the smallest one, fillText's own width squeezes it. */
function fit(pen: CanvasRenderingContext2D, text: string, face: string, sizes: [number, number], width: number, most: number): { size: number; rows: string[] } {
  for (let size = sizes[0]; ; size -= 4) {
    pen.font = face.replace('SIZE', `${size}px`);
    const rows = lines(pen, text, width);
    if (rows && rows.length <= most) return { size, rows };
    if (size <= sizes[1]) return { size, rows: (rows ?? [text]).slice(0, most) };
  }
}

const load = async (src: string): Promise<HTMLImageElement> => {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  return picture;
};

export async function drawStory(told: { title: string; name: string; line: string; site: string; picture: string }): Promise<Blob> {
  const [title, bold, plain] = [`900 extra-condensed SIZE ${FACE}`, `700 semi-condensed SIZE ${FACE}`, `500 SIZE ${FACE}`];
  const [picture, mark] = await Promise.all([
    load(told.picture),
    load('/favicon.svg'),
    ...[title, bold, plain].map((face) => document.fonts.load(face.replace('SIZE', '40px'), told.name + told.title)),
  ]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const pen = canvas.getContext('2d')!;
  pen.imageSmoothingQuality = 'high';
  // A cobalt drawing on cobalt would have no edge.
  const ground = told.picture.includes('-cobalt.svg') ? INK : COBALT;
  pen.fillStyle = ground;
  pen.fillRect(0, 0, W, H);

  // Everything keeps off the top and the foot, where Instagram and WhatsApp put their own buttons.
  // (on cobalt only the pen of the mark is seen, and it is the pen that lines up with the photo)
  const mark0 = ground === COBALT ? SIDE - 10 : SIDE;
  pen.drawImage(mark, mark0, 196, 84, 84);
  pen.fillStyle = '#fff';
  pen.textBaseline = 'middle';
  const signed = fit(pen, told.title, bold, [54, 30], WIDE - 108, 1);
  pen.fillText(signed.rows[0]!, mark0 + 104, 241, WIDE - 104);

  // The photo is a square, so nothing of it is cut. (A drawing is taller, and loses a little above and below.)
  const top = 312;
  pen.save();
  pen.beginPath();
  pen.roundRect(SIDE, top, WIDE, WIDE, 60);
  pen.clip();
  const scale = WIDE / Math.min(picture.naturalWidth, picture.naturalHeight);
  const [w, h] = [picture.naturalWidth * scale, picture.naturalHeight * scale];
  pen.drawImage(picture, W / 2 - w / 2, top + WIDE / 2 - h / 2, w, h);
  pen.restore();

  // The name: in one line when it can be large there, or else in two.
  pen.textBaseline = 'alphabetic';
  pen.fillStyle = '#fff';
  const alone = fit(pen, told.name, title, [176, 124], WIDE, 1);
  pen.font = title.replace('SIZE', `${alone.size}px`);
  const name = pen.measureText(told.name).width <= WIDE ? alone : fit(pen, told.name, title, [112, 60], WIDE, 2);
  pen.font = title.replace('SIZE', `${name.size}px`);
  // By what the letters really take: a Japanese name is taller and goes lower than a Latin one.
  const [first, last] = [pen.measureText(name.rows[0]!), pen.measureText(name.rows.at(-1)!)];
  let y = top + WIDE + 44 + first.actualBoundingBoxAscent;
  for (const row of name.rows) pen.fillText(row, SIDE, y, WIDE), (y += name.size * 0.98);
  y += -name.size * 0.98 + Math.max(name.size * 0.1, last.actualBoundingBoxDescent) + 64;
  pen.fillStyle = SKY;
  const under = fit(pen, told.line, plain, [46, 30], WIDE, 1);
  pen.fillText(under.rows[0]!, SIDE, y, WIDE);

  // The address people can remember and type: the search there finds the name.
  const site = fit(pen, told.site, bold, [46, 30], WIDE - 88, 1);
  const long = Math.min(WIDE, pen.measureText(site.rows[0]!).width + 88);
  pen.fillStyle = STICKER;
  pen.beginPath();
  pen.roundRect(SIDE, y + 42, long, 92, 46);
  pen.fill();
  pen.fillStyle = INK;
  pen.textBaseline = 'middle';
  pen.fillText(site.rows[0]!, SIDE + 44, y + 90, WIDE - 88);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('story'))), 'image/png'));
}
