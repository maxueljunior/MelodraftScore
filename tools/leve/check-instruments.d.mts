export interface Engine {
  /** An answer of the engine in JSON (leve_instruments, leve_play_dump) */
  json(name: string): any;
  musicXml(): string | null;
  openContent(name: string, content: string | Uint8Array): boolean;
}
export interface State {
  id: string;
  drums: Record<string, { name: string }>;
}
export const engineDir: string;
export function engineIn(language?: string, dir?: string): Promise<Engine>;
export function scoreOf(engine: Engine, ids: string[]): void;
export function stateOf(engine: Engine): State;
export function differences(before: State, after: State): Record<string, unknown>;
