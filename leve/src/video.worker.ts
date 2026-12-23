/// <reference lib="webworker" />
// File > Export > MP4 video (item L6g of docs/LEVE.md): the encoder's worker. It runs MuseScore's VideoEncoder for
// FFmpeg 8 (tools/leve/video/levevideo.cpp, with FFmpeg 8.1.3 and x264 in WebAssembly), downloaded only to export a
// video. The page sends each picture it drew (the title, then each page of the video) with the frames that show it,
// and this worker puts the playback cursor on each frame, as VideoWriter::generateScoreFrames paints it, and encodes
// it, off the page's thread. Then "Made with Melodraft", decoded from the project's clip, and the AAC the
// audio engine wrote, as VideoWriter::write does.
import { fetchAgain, fetchFirst } from './fetchAgain';
import type { VideoWorkerReply, VideoWorkerRequest } from './video';

interface VideoModule {
  _lv_open(path: number, width: number, height: number, fps: number, bitrate: number, gop: number): number;
  _lv_frame(rgba: number): number;
  _lv_clip(data: number, size: number, maxFrames: number): number;
  _lv_finish(): void;
  _lv_add_audio(path: number): number;
  _lv_close(): void;
  _malloc(size: number): number;
  _free(pointer: number): void;
  HEAPU8: Uint8Array;
  FS: { writeFile(path: string, data: Uint8Array): void; readFile(path: string): Uint8Array; unlink(path: string): void; mkdirTree(path: string): void };
  ccall(name: string, returnType: string | null, argTypes: string[], args: unknown[]): number;
}
type CreateVideo = (options: { locateFile(path: string): string; print(text: string): void; printErr(text: string): void }) => Promise<VideoModule>;

/** The playback cursor's colour (VideoWriter::generateScoreFrames: Color(2, 109, 203, 127)). */
const CURSOR_COLOR = `rgba(2, 109, 203, ${127 / 255})`;
const PATH = '/video/out.mp4';
const AUDIO_PATH = `${PATH}.tmp_audio.aac`;

const scope = self as unknown as DedicatedWorkerGlobalScope;
let video: VideoModule | null = null;
let clip: Uint8Array | null = null;
let ctx: OffscreenCanvasRenderingContext2D | null = null;
/** A small canvas for the piece of the frame under the cursor. */
let patch: OffscreenCanvasRenderingContext2D | null = null;
/** The picture's pixels, read once per picture. */
let pixels: Uint8ClampedArray | null = null;
let rgba = 0;
let size = 0;
let done = 0;
const errors: string[] = [];

const reply = (message: VideoWorkerReply, transfer: Transferable[] = []) => scope.postMessage(message, transfer);

function fail(text: string): never {
  throw new Error(errors.length ? `${text}: ${errors.join('; ')}` : text);
}

/** One frame: the picture, the cursor on it (in the frame's pixels; none when its width is 0), then the encoder.
 *  The picture's pixels are read once (a whole frame read each time is 8 MB at 1080p, which the browser frees too
 *  late: gigabytes over a long score); the cursor is drawn by the canvas on the piece of the picture under it. */
function encode(picture: ImageBitmap, cursor: ArrayLike<number> | null, at: number): void {
  const { width, height } = ctx!.canvas;
  const heap = video!.HEAPU8;
  heap.set(pixels!, rgba);
  if (cursor && cursor[at + 2] > 0) {
    const [x, y, w, h] = [cursor[at], cursor[at + 1], cursor[at + 2], cursor[at + 3]];
    const x0 = Math.max(0, Math.floor(x));
    const y0 = Math.max(0, Math.floor(y));
    const x1 = Math.min(width, Math.ceil(x + w));
    const y1 = Math.min(height, Math.ceil(y + h));
    if (x1 > x0 && y1 > y0) {
      const pw = x1 - x0;
      const ph = y1 - y0;
      if (!patch || patch.canvas.width < pw || patch.canvas.height < ph) {
        patch = new OffscreenCanvas(Math.max(pw, patch?.canvas.width ?? 0), Math.max(ph, patch?.canvas.height ?? 0)).getContext('2d', { willReadFrequently: true })!;
      }
      patch.drawImage(picture, x0, y0, pw, ph, 0, 0, pw, ph);
      patch.fillStyle = CURSOR_COLOR;
      patch.fillRect(x - x0, y - y0, w, h);
      const piece = patch.getImageData(0, 0, pw, ph).data;
      for (let row = 0; row < ph; row += 1) heap.set(piece.subarray(row * pw * 4, (row + 1) * pw * 4), rgba + ((y0 + row) * width + x0) * 4);
    }
  }
  if (!video!._lv_frame(rgba)) fail('the encoder refused a frame');
  done += 1;
}

async function handle(data: VideoWorkerRequest): Promise<void> {
  switch (data.type) {
    case 'open': {
      const at = (path: string) => `${data.base}v/${data.hash}/video/${path}`;
      const [create, clipBytes] = await Promise.all([
        // (its script and its WebAssembly are asked for only once: item L29)
        fetchFirst([at('leve_video.mjs'), at('leve_video.wasm')])
          .then(() => import(/* @vite-ignore */ at('leve_video.mjs')))
          .then((m: { default: CreateVideo }) => m.default),
        fetchAgain(at('video_made_with.mp4'), async (response) => new Uint8Array(await response.arrayBuffer())),
      ]);
      video = await create({ locateFile: (path) => at(path), print: () => {}, printErr: (line) => errors.push(line) });
      clip = clipBytes;
      video.FS.mkdirTree('/video');
      if (!video.ccall('lv_open', 'number', ['string', 'number', 'number', 'number', 'number', 'number'], [PATH, data.width, data.height, data.fps, data.bitrate, data.gop])) {
        fail('the encoder did not open');
      }
      size = data.width * data.height * 4;
      rgba = video._malloc(size);
      ctx = new OffscreenCanvas(data.width, data.height).getContext('2d', { willReadFrequently: true })!;
      reply({ type: 'opened' });
      break;
    }
    case 'frames': {
      // A picture and the frames that show it: `count` of them without a cursor (the title), or one per cursor.
      const count = data.cursors ? data.cursors.length / 4 : data.count;
      ctx!.drawImage(data.picture, 0, 0);
      pixels = ctx!.getImageData(0, 0, ctx!.canvas.width, ctx!.canvas.height).data;
      for (let n = 0; n < count; n += 1) {
        encode(data.picture, data.cursors, n * 4);
        if (n % 4 === 3 || n === count - 1) reply({ type: 'progress', done });
      }
      data.picture.close();
      pixels = null;
      reply({ type: 'framesDone', done });
      break;
    }
    case 'end': {
      // generateTrailingFrames, then as write(): finishEncode, and the audio in (addAudio)
      video!._free(rgba);
      rgba = 0;
      if (data.trailing > 0 && clip) {
        const pointer = video!._malloc(clip.length);
        video!.HEAPU8.set(clip, pointer);
        const encoded = video!._lv_clip(pointer, clip.length, data.trailing);
        video!._free(pointer);
        if (encoded < 0) fail('the end of the video could not be made');
        done += encoded;
      }
      clip = null;
      video!._lv_finish();
      reply({ type: 'ended', done });
      break;
    }
    case 'audio': {
      video!.FS.writeFile(AUDIO_PATH, data.audio);
      const added = video!.ccall('lv_add_audio', 'number', ['string'], [AUDIO_PATH]);
      video!.FS.unlink(AUDIO_PATH);
      if (!added) fail('the sound could not be put into the video');
      video!._lv_close();
      const bytes = video!.FS.readFile(PATH).slice();
      video!.FS.unlink(PATH);
      reply({ type: 'written', bytes, done }, [bytes.buffer]);
      break;
    }
  }
}

// One message at a time, in order.
let queue = Promise.resolve();
scope.onmessage = ({ data }: MessageEvent<VideoWorkerRequest>) => {
  queue = queue.then(() =>
    handle(data).catch((error: unknown) => reply({ type: 'failed', error: error instanceof Error ? error.message : String(error) })),
  );
};
