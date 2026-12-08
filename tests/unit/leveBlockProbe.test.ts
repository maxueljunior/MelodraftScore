// Item L5u: the worklet's probe (audio.ts, BLOCK_PROBE, shown by the #medir panel) after a late block. On the iPhone
// the audio clock never caught up after one, and the probe counted every block after it as late (76,316 "in 2 times").
import { describe, expect, it } from 'vitest';
import { BLOCK_PROBE, type BlockFigures } from '../../leve/src/audio';

const RATE = 48000;
const BLOCK_MS = (128 / RATE) * 1000;

/** The probe around a processor that makes sound, with a clock the test moves: `play(ends)` runs one block per end
 *  time (ms), and gives the last figures the probe sent. */
function probe() {
  let frame = 0;
  let now = 0;
  const sent: BlockFigures[] = [];
  class MuseDriverProcessor {
    port = { postMessage: (message: { seen: BlockFigures }) => sent.push(structuredClone(message.seen)) };
    /** A message from the page that takes `cost` ms of the audio thread. */
    onMessageFromMain(event: { data: { type: string; cost: number } }): void {
      now += event.data.cost;
    }
    process(_inputs: unknown, outputs: Float32Array[][]): boolean {
      outputs[0][0].fill(0.1);
      return true;
    }
  }
  const scope = {
    get currentFrame() {
      return frame;
    },
    sampleRate: RATE,
    Date: { now: () => now },
    MuseDriverProcessor,
  };
  // (the worklet's globals, as the AudioWorkletGlobalScope has them)
  new Function('scope', `with (scope) {${BLOCK_PROBE}}`)(scope);
  const processor = new MuseDriverProcessor();
  return {
    message(type: string, cost: number): void {
      processor.onMessageFromMain({ data: { type, cost } });
    },
    play(ends: number[]): BlockFigures {
      for (const end of ends) {
        now = end;
        processor.process([], [[new Float32Array(128)]]);
        frame += 128;
      }
      return sent[sent.length - 1];
    },
  };
}

/** The end times of `count` blocks on time, from `from` ms. */
const onTime = (from: number, count: number) => Array.from({ length: count }, (_, i) => Math.round(from + i * BLOCK_MS));

describe('the block probe (item L5u)', () => {
  it('counts a jump that never catches up once, and measures from there', () => {
    const p = probe();
    p.play(onTime(0, 1000));
    // The audio thread held 427 ms (Safari): the blocks after it keep the delay
    const figures = p.play(onTime(1000 * BLOCK_MS + 427, 2000));
    expect(figures.late).toBe(1);
    expect(figures.lateTimes).toBe(1);
    expect(figures.stops).toBe(0);
    expect(figures.episodes).toHaveLength(1);
    expect(figures.episodes[0].behindMs).toBeGreaterThanOrEqual(426);
    expect(figures.episodes[0].behindMs).toBeLessThanOrEqual(428);
    // (the seconds of audio from the first block with sound, and the clock at the block's end)
    expect(figures.episodes[0].atS).toBeCloseTo(2.7, 1);
    expect(figures.episodes[0].at).toBe(Math.round(1000 * BLOCK_MS + 427));
  });

  it('counts each jump apart', () => {
    const p = probe();
    p.play(onTime(0, 500));
    p.play(onTime(500 * BLOCK_MS + 427, 500));
    const figures = p.play(onTime(1000 * BLOCK_MS + 427 + 644, 500));
    expect(figures.late).toBe(2);
    expect(figures.lateTimes).toBe(2);
    // (the worklet's clock is in whole milliseconds)
    const [first, second] = figures.episodes.map((e) => e.behindMs);
    expect(Math.abs(first - 427)).toBeLessThanOrEqual(1);
    expect(Math.abs(second - 644)).toBeLessThanOrEqual(1);
  });

  it('a browser that catches up after a late block counts it once', () => {
    const p = probe();
    p.play(onTime(0, 500));
    // 30 ms late, then the blocks come closer together until on time again (Chromium)
    const late = Math.round(500 * BLOCK_MS + 30);
    const catchUp = Array.from({ length: 18 }, (_, i) => late + i + 1);
    p.play([late, ...catchUp]);
    const figures = p.play(onTime(519 * BLOCK_MS, 1000));
    expect(figures.late).toBe(1);
    expect(figures.episodes).toHaveLength(1);
  });

  it('keeps the message that held the audio thread before a late block', () => {
    const p = probe();
    p.play(onTime(0, 500));
    // (a quick one is not kept)
    p.message('LEVE_HEAP', 1);
    p.message('SOUND_FONT_DATA', 412);
    const figures = p.play(onTime(500 * BLOCK_MS + 413, 100));
    expect(figures.held).toEqual([{ what: 'SOUND_FONT_DATA', ms: 412, at: expect.any(Number), jumpMs: expect.any(Number) }]);
    // (the audio clock fell behind by all of it: the browser did not skip the frames it missed)
    expect(Math.abs(figures.held[0].jumpMs! - 413)).toBeLessThanOrEqual(1);
    expect(figures.late).toBe(1);
    // The late block says what it waited for
    expect(figures.episodes[0].waited).toEqual([{ what: 'SOUND_FONT_DATA', ms: 412 }]);
    expect(figures.held[0].at).toBeLessThanOrEqual(figures.episodes[0].at);
  });

  it('a message before the first block with sound is kept without a jump', () => {
    const p = probe();
    p.message('SOUND_FONT_DATA', 300);
    const figures = p.play(onTime(300, 200));
    expect(figures.held).toEqual([{ what: 'SOUND_FONT_DATA', ms: 300, at: 300 }]);
    expect(figures.late).toBe(0);
  });

  it('a stop of more than a second is not a late block', () => {
    const p = probe();
    p.play(onTime(0, 500));
    const figures = p.play(onTime(500 * BLOCK_MS + 5000, 500));
    expect(figures.stops).toBe(1);
    expect(figures.late).toBe(0);
    expect(figures.episodes).toEqual([]);
  });

  it('on time, nothing is late', () => {
    const figures = probe().play(onTime(0, 3000));
    expect(figures.late).toBe(0);
    expect(figures.worstBehindMs).toBeLessThan(20);
    expect(figures.blocks).toBe(3000);
  });
});
