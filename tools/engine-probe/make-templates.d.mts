// Types for make-templates.mjs, for the unit tests (tests/unit/appTemplates.test.ts)
export function installedEntries(cmakeText: string): { files: string[]; dirs: string[] };
export function isUtf8Text(bytes: Uint8Array): boolean;
export function packEntry(path: string, bytes: Uint8Array): { path: string; text?: string; base64?: string };
export function installedPaths(templatesDir: string, entries: { files: string[]; dirs: string[] }): string[];
