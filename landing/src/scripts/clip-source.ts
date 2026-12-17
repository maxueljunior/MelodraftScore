// Where the cover's clip is played from. Safari on an iPhone or iPad plays a file only when the server answers its request
// for the first bytes with just those (206; WebKit bugs 211323 and 284443), and Cloudflare Pages always answers with the
// whole file (200). So the page makes that same request first, once: if the whole file comes, the clip plays from that copy,
// in memory; if not, from its own address, as always. Every browser goes the same way, so what is tested in one is what
// runs in the others. The clip is under 600 KB.
const asked = new WeakMap<HTMLVideoElement, Promise<void>>();
const settled = new WeakSet<HTMLVideoElement>();

/** Whether setClipSource is still to run, or running. When it is not, play() can be called straight from a press. */
export const needsClipSource = (video: HTMLVideoElement) => !settled.has(video);

export function setClipSource(video: HTMLVideoElement): Promise<void> {
  const running = asked.get(video) ?? choose(video).finally(() => settled.add(video));
  asked.set(video, running);
  return running;
}

async function choose(video: HTMLVideoElement) {
  // The <source> the browser itself would take.
  const source = [...video.querySelectorAll('source')].find(({ media }) => !media || window.matchMedia(media).matches);
  if (!source) return;
  try {
    const response = await fetch(source.src, { headers: { Range: 'bytes=0-1' } });
    if (response.status === 200) video.src = URL.createObjectURL(await response.blob());
  } catch {
    // Offline, say: the clip's own address fails in its own way.
  }
}
