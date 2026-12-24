// File > Convert file…: whether the sound of a tab can be recorded here (items L23f and L23u of docs/LEVE.md). Apart from
// the recorder (tabRecorder.ts), which comes with the dialog when it is first opened: Home's band asks only this.

/** Where the sound of a tab can be recorded: here; not in this browser (a computer: Firefox, Safari), which is said; or
 *  not at all (a phone or a tablet without a mouse, where no browser records a tab), where nothing is shown. */
export type TabRecording = 'yes' | 'browser' | 'no';

export function tabRecording(): TabRecording {
  const ua = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  if (ua?.mobile || !matchMedia('(any-pointer: fine)').matches) return 'no';
  const devices = navigator.mediaDevices as MediaDevices | undefined;
  // (the tab's audio comes only where the browser knows its constraint for it: the Chromium browsers; Firefox and
  // Safari share a screen without its sound)
  const supported = devices?.getSupportedConstraints?.() as Record<string, boolean> | undefined;
  return typeof devices?.getDisplayMedia === 'function' && supported?.suppressLocalAudioPlayback && typeof AudioWorkletNode === 'function' ? 'yes' : 'browser';
}
