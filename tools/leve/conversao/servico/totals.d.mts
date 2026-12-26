// Types for totals.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export const WAITS: number[];
export const FILE_CODES: string[];
export const FORMATS: string[];
export const UPLOADS: string[];
export const AGAIN: string[];
export function formatOf(filename?: string): string;
export function refusal(code?: string): 'cheio' | 'limite' | 'envio' | 'arquivo' | 'erro';
export class Totals {
    constructor(settings: { totals: { file: string; saveS: number; keepDays: number; refusalsPerAddress?: number } }, options?: { now?: () => number; log?: (line: string) => void });
    refused(code?: string, format?: string, how?: string): void;
    again(end: string): void;
    refusedByApp(code: unknown, format: unknown, key: string): void;
    read(): ({ dia: string; aparelhos: number; recusados: Record<string, number> } & Record<'codigos' | 'formatos' | 'app_codigos' | 'app_formatos' | 'envios' | 'reenvios', Record<string, number>>)[];
    close(): Promise<void>;
}
