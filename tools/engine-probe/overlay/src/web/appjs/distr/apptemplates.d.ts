// parity overlay (item 2j): types for apptemplates.js, for the unit tests (tests/unit/appTemplates.test.ts)
export const TEMPLATES_DIR: string;
export const TEMPLATES_URL: string;
export const READY_FILE: string;
export interface TemplateEntry { path: string; text?: string; base64?: string }
export function isTemplatePath(path: unknown): boolean;
export function entryBytes(entry: TemplateEntry): Uint8Array;
export function writeTemplates(FS: any, files: TemplateEntry[], dir?: string): string[];
export interface AppTemplatesLoad { ok: boolean; written: string[]; error: string }
export function createAppTemplates(options: {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; json: () => Promise<any> }>;
  fs: () => any;
  url?: string;
  dir?: string;
}): { load: () => Promise<AppTemplatesLoad> };
