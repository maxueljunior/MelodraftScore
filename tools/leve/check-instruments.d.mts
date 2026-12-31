export interface Engine {
  /** An answer of the engine in JSON (leve_instruments, leve_play_dump) */
  json(name: string): any;
  musicXml(): string | null;
  openContent(name: string, content: string | Uint8Array): boolean;
  /** As the page opens a file of another format than MusicXML (item L45b) */
  openAsPage(name: string, content: string | Uint8Array): boolean;
  /** Whether that changed the instruments the engine gave it */
  knownAgain: boolean;
  exported(format: string): Uint8Array;
  mscx(): string;
}
export interface State {
  id: string;
  drums: Record<string, { name: string; line: string }>;
  notes: [number, string][];
  sound: string;
  staves: string[];
}
export const engineDir: string;
export function engineIn(language?: string, dir?: string): Promise<Engine>;
export function scoreOf(engine: Engine, ids: string[], noted?: boolean): void;
export function stateOf(engine: Engine): State;
export function differences(before: State, after: State): Record<string, unknown>;
