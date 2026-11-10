import { describe, expect, it, vi } from 'vitest';
import { GONE_AFTER_MS, installWebGLContexts } from '../../tools/engine-probe/overlay/src/web/appjs/distr/glcontexts.js';

// A window with canvases as Qt for WebAssembly uses them: one WebGL context each, the same object at every asking
function fakeWin() {
  class Canvas {
    isConnected = true;
    context: any = null;
    listeners: Record<string, ((e: any) => void)[]> = {};
    addEventListener(type: string, fn: (e: any) => void) { (this.listeners[type] ??= []).push(fn); }
    fire(type: string) {
      const event = { prevented: false, preventDefault() { this.prevented = true; } };
      for (const fn of this.listeners[type] ?? []) fn.call(this, event);
      return event;
    }
    getContext(type: string) {
      if (type === '2d') return { is2d: true };
      this.context ??= {
        canvas: this,
        lost: false,
        released: false,
        isContextLost() { return this.lost; },
        getExtension() { return { loseContext: () => { this.released = true; } }; },
      };
      return this.context;
    }
  }
  return { HTMLCanvasElement: Canvas, setTimeout: (fn: () => void, ms: number) => setTimeout(fn, ms) };
}

describe('the WebGL contexts of Qt\'s windows (item 4d)', () => {
  it('releases the contexts of canvases that have left the page when a new one is made', () => {
    const win = fakeWin();
    const contexts = installWebGLContexts(win, { log: () => {} });
    const main = new win.HTMLCanvasElement();
    const menu = new win.HTMLCanvasElement();
    const a = main.getContext('webgl2');
    const b = menu.getContext('webgl2');
    expect(contexts.count()).toBe(2);
    menu.isConnected = false;
    const dialog = new win.HTMLCanvasElement();
    dialog.getContext('webgl2');
    expect(b.released).toBe(true);
    expect(a.released).toBe(false);
    expect(contexts.count()).toBe(2);
    // A released context's "lost" event is not asked back
    expect(menu.fire('webglcontextlost').prevented).toBe(false);
    expect(contexts.stale()).toBe(0);
    // Another kind of context is left alone
    expect(main.getContext('2d')).toEqual({ is2d: true });
  });

  it('asks a lost context back, and has it say "lost" until Qt has seen that and starts the window anew', () => {
    const win = fakeWin();
    const states: string[] = [];
    const contexts = installWebGLContexts(win, { log: () => {}, onChange: (state) => states.push(state) });
    const main = new win.HTMLCanvasElement();
    const context = main.getContext('webgl2');
    expect(context.isContextLost()).toBe(false);
    // The browser loses it (the GPU process ended) and, asked, gives it back at once
    context.lost = true;
    expect(main.fire('webglcontextlost').prevented).toBe(true);
    context.lost = false;
    main.fire('webglcontextrestored');
    expect(states).toEqual(['lost', 'restored']);
    // Asking for the context before Qt has seen the loss (nothing does, but it must not hide the loss)
    expect(main.getContext('webgl2')).toBe(context);
    expect(contexts.stale()).toBe(1);
    // Qt asks before its next frame: still lost, so it lets go of what it drew with
    expect(context.isContextLost()).toBe(true);
    expect(context.isContextLost()).toBe(true);
    // and asks for the canvas's context again, to make its graphics anew: from then on the truth
    expect(main.getContext('webgl2')).toBe(context);
    expect(context.isContextLost()).toBe(false);
    expect(contexts.stale()).toBe(0);
  });

  it('gives Qt no context while the browser has not given it back, and says "gone" after a while', () => {
    vi.useFakeTimers();
    try {
      const win = fakeWin();
      const states: string[] = [];
      installWebGLContexts(win, { log: () => {}, onChange: (state) => states.push(state) });
      const main = new win.HTMLCanvasElement();
      const context = main.getContext('webgl2');
      context.lost = true;
      main.fire('webglcontextlost');
      expect(context.isContextLost()).toBe(true);
      // Qt tries to start anew: nothing to draw on yet (the lost context made Emscripten throw)
      expect(main.getContext('webgl2')).toBe(null);
      vi.advanceTimersByTime(GONE_AFTER_MS - 1);
      expect(states).toEqual(['lost']);
      vi.advanceTimersByTime(1);
      expect(states).toEqual(['lost', 'gone']);
      // Given back much later (Chrome does after the page is loaded again; here, for the rule): drawn again
      context.lost = false;
      main.fire('webglcontextrestored');
      expect(states).toEqual(['lost', 'gone', 'restored']);
      expect(main.getContext('webgl2')).toBe(context);
      expect(context.isContextLost()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not say "gone" for a context given back in time', () => {
    vi.useFakeTimers();
    try {
      const win = fakeWin();
      const states: string[] = [];
      installWebGLContexts(win, { log: () => {}, onChange: (state) => states.push(state) });
      const main = new win.HTMLCanvasElement();
      const context = main.getContext('webgl2');
      context.lost = true;
      main.fire('webglcontextlost');
      context.lost = false;
      main.fire('webglcontextrestored');
      vi.advanceTimersByTime(GONE_AFTER_MS * 2);
      expect(states).toEqual(['lost', 'restored']);
    } finally {
      vi.useRealTimers();
    }
  });

  it('starts every window anew when all were lost at once, though Qt asked only one of them', () => {
    const win = fakeWin();
    const states: string[] = [];
    const contexts = installWebGLContexts(win, { log: () => {}, onChange: (state) => states.push(state) });
    const main = new win.HTMLCanvasElement();
    const dialog = new win.HTMLCanvasElement();
    const a = main.getContext('webgl2');
    const b = dialog.getContext('webgl2');
    for (const [canvas, context] of [[main, a], [dialog, b]] as const) {
      context.lost = true;
      canvas.fire('webglcontextlost');
    }
    for (const [canvas, context] of [[main, a], [dialog, b]] as const) {
      context.lost = false;
      canvas.fire('webglcontextrestored');
    }
    // "restored" once, when the last one is back
    expect(states).toEqual(['lost', 'lost', 'restored']);
    expect(contexts.stale()).toBe(2);
    // Qt asks the main window's, and lets go of both windows' graphics
    expect(a.isContextLost()).toBe(true);
    expect(dialog.getContext('webgl2')).toBe(b);
    expect(b.isContextLost()).toBe(false);
    expect(a.isContextLost()).toBe(true);
    expect(main.getContext('webgl2')).toBe(a);
    expect(a.isContextLost()).toBe(false);
    expect(contexts.stale()).toBe(0);
  });
});
