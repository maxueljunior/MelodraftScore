// parity overlay: the WebGL contexts of Qt's windows. Qt for WebAssembly gives every window (the main one, each
// menu, popup and dialog) its own canvas and its own WebGL context.
//
// 1. Contexts of windows that are gone. Qt never releases them. Chrome keeps 16 per page (8 on Android) and drops
//    the oldest, which is the main window: after 15 menus the whole app went blank. So when a new context is
//    made, the contexts of canvases that have left the page are released (WEBGL_lose_context). This was a script
//    in the page (index.html) until item 4d.
//
// 2. Contexts the browser loses (item 4d, seen on an emulated Android tablet: Chrome's GPU process ended, and the
//    app's window stayed white for good, with the score in it, while the app itself went on: a menu, a new
//    window, still opened). A browser gives a lost context back only to a page that asked for it (preventDefault
//    on "webglcontextlost"), and nothing asked. Asking is not enough: Chrome restores the context at once, before
//    Qt has drawn a frame, so Qt never sees it lost and goes on drawing with programs, buffers and textures of
//    the context that is gone ("object does not belong to this context"): still a white window. Qt Quick does
//    recover from a lost device when it sees one: it lets go of everything it drew with and makes it again
//    ("Graphics device lost, cleaning up scenegraph and releasing RHIs"). So a context that was lost and restored
//    still says it is lost (isContextLost, which Qt asks before each frame) until Qt has seen that and asks for
//    the canvas's context again, to start anew; from then on it says the truth. While the browser has not given
//    the context back, Qt's asking gets no context (null, which Qt takes as "try again at the next frame";
//    the lost context itself made Emscripten throw "Cannot read properties of null (reading 'alpha')").
//
//    onChange tells the page: "lost" (asked back), "restored" (the page then makes Qt draw a frame: an idle app
//    draws nothing, and would stay white until the next touch), and "gone" when the browser has not given a
//    context back after GONE_AFTER_MS (after a few GPU crashes Chrome gives a page no WebGL at all until it is
//    loaded again): the page then offers to save the score, which the app, still running, can do.
export const GONE_AFTER_MS = 4000;

export function installWebGLContexts(win, { log = (text) => console.log(text), onChange = () => {} } = {}) {
  const proto = win.HTMLCanvasElement.prototype;
  const getContext = proto.getContext;
  // Each context made, with its own isContextLost
  const contexts = new Map();
  // Lost and given back (or about to be), and not yet started anew by Qt
  const stale = new Set();
  // Lost, asked back, and not given back yet
  const waiting = new Set();
  // Qt has asked one of them whether it is lost: it lets go of every window's graphics then, not only that one's
  let noticed = false;
  let gone = false;

  proto.getContext = function (type, ...rest) {
    const context = getContext.call(this, type, ...rest);
    if (!context || !String(type).startsWith('webgl')) return context;
    if (!contexts.has(context)) {
      for (const other of [...contexts.keys()]) {
        if (!other.canvas.isConnected) {
          other.getExtension('WEBGL_lose_context')?.loseContext();
          contexts.delete(other);
          stale.delete(other);
          waiting.delete(other);
        }
      }
      const isContextLost = context.isContextLost.bind(context);
      contexts.set(context, isContextLost);
      context.isContextLost = () => {
        if (!stale.has(context)) return isContextLost();
        noticed = true;
        return true;
      };
      this.addEventListener('webglcontextlost', (event) => {
        // A window that is gone (released above, or closed since): nothing to give back
        if (!this.isConnected) return;
        event.preventDefault();
        stale.add(context);
        waiting.add(context);
        log('[js] WebGL context lost: asked back from the browser');
        onChange('lost');
        win.setTimeout(() => {
          if (gone || ![...waiting].some((c) => c.canvas.isConnected)) return;
          gone = true;
          log('[js] WebGL context: not given back by the browser');
          onChange('gone');
        }, GONE_AFTER_MS);
      });
      this.addEventListener('webglcontextrestored', () => {
        waiting.delete(context);
        log('[js] WebGL context restored');
        if (waiting.size === 0) {
          gone = false;
          onChange('restored');
        }
      });
    } else if (stale.has(context)) {
      // Not given back yet: no context for Qt now, it asks again at its next frame
      if (contexts.get(context)()) return null;
      if (noticed) {
        // Qt starts this window's graphics anew, on the context the browser gave back
        stale.delete(context);
        if (stale.size === 0) noticed = false;
        log('[js] WebGL context: the window draws again');
      }
    }
    return context;
  };

  return { count: () => contexts.size, stale: () => stale.size, waiting: () => waiting.size };
}
