// File > Export > MP4 video (item L6g of docs/LEVE.md), downloaded the first time a video is exported. The steps of
// MuseScore Studio 4.7.6's VideoWriter (src/importexport/videoexport/internal/videowriter.cpp):
//   - the engine lays the score out as the video shows it (prepareScore) and says what each frame shows: the page
//     under the playback position and the playback cursor on it (leve_video_begin);
//   - this page draws the title (generateLeadingFrames) and each page of the video with the screen's own drawing
//     (draw.ts), at the painter's resolution, black around it; the encoder's worker (video.worker.ts) puts the
//     cursor on each frame and encodes it with FFmpeg and x264, the desktop's options;
//   - meanwhile the audio engine writes the AAC with 3 s of silence before and after (startAudioExport, the path of
//     the audio export);
//   - then "Made with Melodraft" from the project's clip, and the AAC put into the MP4 (addAudio).
import { drawPage, loadImages, qimageDpi, type DrawPage } from './draw';
import { fetchAgain } from './fetchAgain';
import { pieceMissing } from './pieces';
import type { VideoOptions, VideoPlan, VideoResolution } from './protocol';

/** The sizes VideoWriter::makeConfig gives the resolutions. */
const SIZES: Record<VideoResolution, [number, number]> = { '2160p': [3840, 2160], '1440p': [2560, 1440], '1080p': [1920, 1080] };
/** VideoExportConfiguration: 24 frames per second, 3 s of title and 3 s of "Made with Melodraft". */
const FPS = 24;
const LEADING_SEC = 3;
const TRAILING_SEC = 3;
const DPI = 1200;

/** VideoWriter::makeConfig: the bit rate from Google's recommended settings, by height and frame rate. */
function bitrateOf(height: number, fps: number): number {
  let br = 8;
  if (height === 2160) br = fps < 35 ? 40 : 60;
  else if (height === 1440) br = fps < 35 ? 16 : 24;
  else if (height === 1080) br = fps < 35 ? 10 : 15;
  else if (height === 720) br = fps < 35 ? 5 : 7.5;
  else if (height === 480) br = fps < 35 ? 2.5 : 4;
  else if (height === 360) br = fps < 35 ? 1 : 1.5;
  return Math.trunc(br * 1000000);
}

/** C's lrint: to the nearest whole number, halves to the even one. */
function lrint(value: number): number {
  const floor = Math.floor(value);
  const rest = value - floor;
  if (rest > 0.5) return floor + 1;
  if (rest < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

export type VideoWorkerRequest =
  | { type: 'open'; base: string; hash: string; width: number; height: number; fps: number; bitrate: number; gop: number }
  /** A picture and its frames: `count` without a cursor, or one per cursor ([x, y, w, h] in the frame's pixels). */
  | { type: 'frames'; picture: ImageBitmap; count: number; cursors: Float64Array | null }
  /** generateTrailingFrames and finishEncode; then the AAC into the MP4 (addAudio) and the file back. */
  | { type: 'end'; trailing: number }
  | { type: 'audio'; audio: Uint8Array };
export type VideoWorkerReply =
  | { type: 'opened' }
  | { type: 'progress'; done: number }
  | { type: 'framesDone'; done: number }
  | { type: 'ended'; done: number }
  | { type: 'written'; bytes: Uint8Array; done: number }
  | { type: 'failed'; error: string };

export interface VideoHost {
  /** Where the site is, and the hash of its video/ folder (res/manifest.json). */
  base: string;
  hash: string;
  /** leve_video_begin, leve_video_end, and a page of the video drawn with its fonts registered (leve_page_json). */
  begin(flexible: boolean, width: number, height: number, fps: number, leading: number, trailing: number): Promise<VideoPlan>;
  /** `dpi`: the logical dpi of the frames' image (item L4t6). */
  page(index: number, dpi: number): Promise<DrawPage>;
  end(): Promise<void>;
  /** Starts the AAC (with seconds of silence before and after); resolves with its bytes. */
  audio(leading: number, trailing: number): Promise<Uint8Array>;
  /** Stops the AAC (Cancel). */
  abortAudio(): void;
}

export interface VideoProgress {
  update(fraction: number | null, text?: string): void;
  readonly cancelled: boolean;
  onCancel: (() => void) | null;
}

/** A canvas of the page's own, where the fonts the screen registered are (as png.ts). */
const newCanvas = (width: number, height: number): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  // Read back by draw.ts for each text (item L2h), and once per page.
  return canvas.getContext('2d', { willReadFrequently: true })!;
};

let titleFont: Promise<void> | null = null;
/** The title's font: Muse Sans Medium, from the video writer's resources, under the family it asks for. */
function loadTitleFont(base: string, hash: string): Promise<void> {
  titleFont ??= (async () => {
    const bytes = await fetchAgain(`${base}v/${hash}/video/MuseSans-Medium.ttf`, (response) => response.arrayBuffer());
    const face = await new FontFace('Muse Sans', bytes, { weight: '500' }).load();
    document.fonts.add(face);
  })();
  titleFont.catch(() => (titleFont = null));
  return titleFont;
}

/** generateLeadingFrames: the title in white on black, Muse Sans Medium at 128 pixels for 1080 lines, centred and
 *  wrapped to 90% of the width (Qt's AlignCenter | TextWordWrap), around the middle of the frame. */
function drawTitle(ctx: CanvasRenderingContext2D, title: string, width: number, height: number): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  if (!title) return;
  ctx.font = `500 ${(128 * height) / 1080}px "Muse Sans"`;
  ctx.fillStyle = '#fff';
  ctx.textBaseline = 'alphabetic';
  const maxTextWidth = width * 0.9;
  const textLeft = (width - maxTextWidth) / 2;
  const metrics = ctx.measureText(title);
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  const lineSpacing = ascent + descent;
  // The rectangle: as many lines as the width needs (lineCount), centred on the frame's middle.
  const lineCount = Math.max(1, Math.ceil(metrics.width / maxTextWidth));
  const titleTop = height / 2 - (lineCount * lineSpacing) / 2;
  // The lines: words as long as they fit (a longer word stands alone), the block centred in the rectangle.
  const lines: string[] = [];
  let line = '';
  for (const word of title.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxTextWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  const top = titleTop + (lineCount * lineSpacing - lines.length * lineSpacing) / 2;
  lines.forEach((text, n) => {
    const x = textLeft + (maxTextWidth - ctx.measureText(text).width) / 2;
    ctx.fillText(text, x, top + n * lineSpacing + ascent);
  });
}

/** Exports the open score as an MP4 video; resolves with its bytes, or null when cancelled. */
export async function writeVideo(host: VideoHost, options: VideoOptions, progress: VideoProgress): Promise<Uint8Array | null> {
  const [width, height] = SIZES[options.resolution];
  const fps = FPS;
  const worker = new Worker(new URL('./video.worker.ts', import.meta.url), { type: 'module' });
  let began = false;
  let audioRunning = false;
  let stop: ((error: Error) => void) | null = null;
  const replies: VideoWorkerReply[] = [];
  let wake: (() => void) | null = null;
  worker.onmessage = ({ data }: MessageEvent<VideoWorkerReply>) => {
    if (data.type === 'progress') {
      onProgress(data.done);
      return;
    }
    replies.push(data);
    wake?.();
  };
  worker.onerror = (event) => {
    // (with nothing to say, its script did not come: item L29)
    if (!event.message) pieceMissing();
    stop?.(new Error(event.message || 'the video encoder stopped'));
  };
  const stopped = new Promise<never>((_, reject) => (stop = reject));
  stopped.catch(() => {});
  /** The worker's next answer of this type (a failure stops the export). */
  const next = async <T extends VideoWorkerReply['type']>(type: T): Promise<Extract<VideoWorkerReply, { type: T }>> => {
    for (;;) {
      const at = replies.findIndex((reply) => reply.type === type || reply.type === 'failed');
      if (at >= 0) {
        const [reply] = replies.splice(at, 1);
        if (reply.type === 'failed') throw new Error(reply.error);
        return reply as Extract<VideoWorkerReply, { type: T }>;
      }
      await Promise.race([new Promise<void>((resolve) => (wake = resolve)), stopped]);
    }
  };
  let total = 1;
  const onProgress = (done: number) => progress.update(Math.min(1, done / total));
  let isCancelled = false;
  const cancelled = new Promise<null>((resolve) => {
    progress.onCancel = () => {
      isCancelled = true;
      stop?.(new Error('cancelled'));
      resolve(null);
    };
  });
  /** Stops the steps after a Cancel, wherever they were waiting. */
  const alive = () => {
    if (isCancelled) throw new Error('cancelled');
  };
  let beginning: Promise<VideoPlan> | null = null;

  const run = async (): Promise<Uint8Array> => {
    const opened = next('opened');
    worker.postMessage({ type: 'open', base: host.base, hash: host.hash, width, height, fps, bitrate: bitrateOf(height, fps), gop: fps / 2 } satisfies VideoWorkerRequest);
    beginning = host.begin(options.flexible, width, height, fps, LEADING_SEC, TRAILING_SEC);
    const plan = await beginning;
    began = true;
    alive();
    total = plan.leadingFrames + plan.frames.length + plan.trailingFrames;
    // As write(): the audio at the same time as the frames.
    audioRunning = true;
    const audio = host.audio(LEADING_SEC, TRAILING_SEC).finally(() => (audioRunning = false));
    audio.catch(() => {});
    await Promise.all([opened, plan.leadingFrames > 0 ? loadTitleFont(host.base, host.hash) : null]);
    alive();

    const ctx = newCanvas(width, height);
    const send = async (count: number, cursors: Float64Array | null) => {
      const picture = await createImageBitmap(ctx.canvas);
      const done = next('framesDone');
      worker.postMessage({ type: 'frames', picture, count, cursors } satisfies VideoWorkerRequest, [picture]);
      return done;
    };
    if (plan.leadingFrames > 0) {
      drawTitle(ctx, plan.title, width, height);
      await send(plan.leadingFrames, null);
    }

    // The painter's scale (Paint::paintScore): the viewport is the page in whole pixels at a whole number of dpi,
    // the window the page in whole score units; the page is moved by moveToCenter before.
    const dpi = Math.trunc(plan.canvasDpi);
    const [pageWidth, pageHeight] = plan.page;
    const sx = lrint((pageWidth / DPI) * dpi) / lrint(pageWidth);
    const sy = lrint((pageHeight / DPI) * dpi) / lrint(pageHeight);
    // The draw commands are at 360 dpi, with the same rounding.
    const kx = lrint((pageWidth / DPI) * dpi) / lrint((pageWidth / DPI) * 360);
    const ky = lrint((pageHeight / DPI) * dpi) / lrint((pageHeight / DPI) * 360);
    const [mx, my] = plan.moveToCenter;
    let previous: Promise<unknown> = Promise.resolve();
    for (let first = 0; first < plan.frames.length; ) {
      const pageIndex = plan.frames[first][0];
      let last = first;
      while (last + 1 < plan.frames.length && plan.frames[last + 1][0] === pageIndex) last += 1;
      // (for the frame's QImage, whose dots per meter are of canvasDpi: item L4t6)
      const page = await host.page(pageIndex, qimageDpi(plan.canvasDpi));
      await loadImages(page, kx, ky, -mx * sx, -my * sy);
      alive();
      // The frame: black, the page sheet in white (paintPageSheet), the page.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#fff';
      ctx.fillRect(mx * sx, my * sy, pageWidth * sx, pageHeight * sy);
      drawPage(ctx, page, kx, -mx * sx, -my * sy, ky, true);
      const cursors = new Float64Array((last - first + 1) * 4);
      for (let f = first; f <= last; f += 1) {
        const [, x, y, w, h] = plan.frames[f];
        cursors.set([(x + mx) * sx, (y + my) * sy, w * sx, h * sy], (f - first) * 4);
      }
      // The worker encodes one page while the next is drawn.
      await previous;
      previous = send(0, cursors);
      first = last + 1;
    }
    await previous;
    // As doGenerate's end: the score as it was.
    began = false;
    await host.end();
    const ended = next('ended');
    worker.postMessage({ type: 'end', trailing: plan.trailingFrames } satisfies VideoWorkerRequest);
    const [sound] = await Promise.all([audio, ended]);
    const written = next('written');
    worker.postMessage({ type: 'audio', audio: sound } satisfies VideoWorkerRequest, [sound.buffer]);
    return (await written).bytes;
  };

  try {
    return await Promise.race([run(), cancelled]);
  } catch (error) {
    if (progress.cancelled || (error instanceof Error && error.message === 'cancelled')) return null;
    throw error;
  } finally {
    progress.onCancel = null;
    worker.terminate();
    if (audioRunning) host.abortAudio();
    // A layout asked for and not yet given back: the score goes back as it was once it comes.
    await (beginning as Promise<VideoPlan> | null)?.catch(() => {});
    if (began) {
      began = false;
      await host.end().catch(() => {});
    }
  }
}
