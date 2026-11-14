// parity overlay: types for exportfiles.js, for the unit tests (tests/unit/exportFiles.test.ts)
export const EXPORT_PICKER_ID: string;
export const REPLACE: 1;
export const REPLACE_ALL: 2;
export const SKIP: 3;
export const SKIP_ALL: 4;
export interface ExportRequest {
  suggestedName: string;
  typeName: string;
  suffixes: string[];
  oneFile: boolean;
}
export interface ExportResult {
  written: string[];
  skipped: string[];
  downloaded: string[];
  failed: string[];
  folder: string | null;
}
export function exportPickerTypes(typeName: string, suffixes: string[]): { description: string; accept: Record<string, string[]> }[];
export function createExporter(options?: {
  win?: any;
  download?: (data: Uint8Array, name: string) => void;
  startIn?: () => unknown;
  askReplace?: (name: string) => Promise<number>;
  needsClick?: (name: string, retry: () => void, cancel: () => void) => void;
}): {
  pick(request: ExportRequest): Promise<string>;
  write(files: { name: string; data: Uint8Array }[]): Promise<ExportResult>;
  abandon(): Promise<string | null>;
};
export function exportStatus(result: ExportResult, t?: (id: string, ...args: unknown[]) => string): string;
export const APP_FILE_SAVE_ID: string;
export interface AppFileRequest {
  title?: string;
  filters?: string[];
  downloadName?: string;
  dir?: string;
  data: Uint8Array;
}
export interface AppFileResult {
  written?: string;
  downloaded?: string;
  cancelled?: boolean;
  failed?: string;
}
export function createAppFileSaver(options: {
  win?: any;
  download: (data: Uint8Array, name: string) => void;
  typesOf: (filters: string[]) => { types: { description: string; accept: Record<string, string[]> }[]; all: boolean };
  startIn?: (request: AppFileRequest) => unknown;
  needsClick?: (name: string, retry: () => void, cancel: () => void) => void;
}): { save(request: AppFileRequest): Promise<AppFileResult> };
export function appFileStatus(result: AppFileResult, t?: (id: string, ...args: unknown[]) => string): string;
