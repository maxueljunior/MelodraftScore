// The picture for a story: the profile on the jacket's cobalt, 1080 by 1920, drawn here in the browser. Nothing is sent.
const [W, H, SIDE] = [1080, 1920, 90];
const FACE = "'Archivo Variable', 'Hiragino Sans', 'Noto Sans JP', 'PingFang SC', 'Noto Sans SC', 'Microsoft YaHei', sans-serif";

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

export async function drawStory(told: { title: string; name: string; line: string; address: string; picture: string; lang: string }): Promise<Blob> {
  const picture = new Image();
  picture.src = told.picture;
  const [title, bold, plain] = [`900 extra-condensed SIZE ${FACE}`, `700 semi-condensed SIZE ${FACE}`, `500 SIZE ${FACE}`];
  await Promise.all([picture.decode(), ...[title, bold, plain].map((face) => document.fonts.load(face.replace('SIZE', '40px'), told.name + told.title))]);
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const pen = canvas.getContext('2d')!;
  pen.textBaseline = 'alphabetic';
  pen.fillStyle = '#1f3e9e';
  pen.fillRect(0, 0, W, H);

  // The words keep off the top and the foot, where Instagram and WhatsApp put their own buttons.
  pen.fillStyle = '#fff';
  const head = fit(pen, told.title.toLocaleUpperCase(told.lang), title, [168, 72], W - 2 * SIDE, 3);
  let y = 250 + head.size * 0.78;
  for (const row of head.rows) pen.fillText(row, SIDE, y, W - 2 * SIDE), (y += head.size * 0.94);

  const top = Math.round(y - head.size * 0.94 + 70);
  const box = { x: SIDE, y: top, w: W - 2 * SIDE, h: 1540 - top };
  pen.save();
  pen.beginPath();
  pen.roundRect(box.x, box.y, box.w, box.h, 56);
  pen.clip();
  const scale = Math.max(box.w / picture.naturalWidth, box.h / picture.naturalHeight);
  const [w, h] = [picture.naturalWidth * scale, picture.naturalHeight * scale];
  pen.drawImage(picture, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  pen.restore();

  const inner = box.w - 2 * 28 - 2 * 44;
  const name = fit(pen, told.name, bold, [84, 40], inner, 2);
  const under = fit(pen, told.line, plain, [40, 26], inner, 1);
  const tall = 40 + name.rows.length * name.size * 1.08 + 16 + under.size * 1.2 + 36;
  const tag = { x: box.x + 28, y: box.y + box.h - 28 - tall };
  pen.fillStyle = '#fff';
  pen.beginPath();
  pen.roundRect(tag.x, tag.y, box.w - 56, tall, 36);
  pen.fill();
  pen.fillStyle = '#0d1120';
  pen.font = bold.replace('SIZE', `${name.size}px`);
  y = tag.y + 40 + name.size * 0.82;
  for (const row of name.rows) pen.fillText(row, tag.x + 44, y, inner), (y += name.size * 1.08);
  pen.fillStyle = '#3c4256';
  pen.font = plain.replace('SIZE', `${under.size}px`);
  pen.fillText(under.rows[0]!, tag.x + 44, tag.y + tall - 36 - under.size * 0.24, inner);

  pen.fillStyle = '#fff';
  const address = fit(pen, told.address, bold, [44, 24], W - 2 * SIDE, 1);
  pen.fillText(address.rows[0]!, SIDE, 1540 + 96, W - 2 * SIDE);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('story'))), 'image/png'));
}
