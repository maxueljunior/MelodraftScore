// Types for progress.mjs: the service, the app (convertRules.ts, homr.worker.ts) and the unit tests.
export interface Told {
  /** start: the program is opening; staffs: homr looks for them; read: it reads them; listen and beat: audio */
  step: 'start' | 'staffs' | 'read' | 'listen' | 'beat' | 'write';
  left_s?: number;
  /** audio: how much of it was heard, in the program's own pieces */
  done?: number;
  total?: number;
  page?: number;
  pages?: number;
  /** item L60: which of the pages on the sheet, when there are two */
  part?: number;
  parts?: number;
  /** the quarters, counterclockwise, the page was turned to be read */
  turn?: number;
  /** the staffs each reading counts for (a grand staff, 2), and where each is: x, y, x, y... in parts of the page */
  count?: number[];
  at?: number[][];
  /** the ones read, and the one being read, by their place in `count` */
  read?: number[];
  staff?: number;
}
export class Progress {
  /** items L40b and L41: who wrote down the voice, or the other instruments, and why the better program is not in it */
  by: { by: 'game' | 'basicpitch' | 'both' | 'mt3'; why?: string } | null;
  /** item L34: whether the notes are on the beats Beat This! found, and why not */
  beats: { by: 'beat_this' | 'before'; why?: string } | null;
  /** item L41b: whether the notes went to the instruments chosen, and how many had no place in them */
  choice: { used: boolean; left_out?: number } | null;
  constructor(options?: { pageS?: number; seconds?: number; now?: () => number });
  take(text: string, changed?: () => void): string;
  line(line: string): boolean;
  left(): number | null;
  tell(): Told;
}
