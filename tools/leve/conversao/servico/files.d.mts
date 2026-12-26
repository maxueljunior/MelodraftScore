// Types for files.mjs, for the unit tests (tests/unit/conversaoServico.test.ts).
export class ServiceError extends Error {
  constructor(status: number, code: string, message: string, extra?: Record<string, unknown>);
  status: number;
  code: string;
  extra: Record<string, unknown>;
}
export interface Part { name: string; filename?: string; data: Buffer }
export function broken(message: string, why: string): ServiceError & { why: string };
export function checkSizes(parts: Part[]): void;
export function parseMultipart(body: Buffer, contentType: string | undefined, maxParts?: number): Part[];
export function fileType(data: Buffer): 'pdf' | 'png' | 'jpeg' | 'wav' | 'flac' | 'mp3' | null;
export function categoryOf(type: string | null): 'pdf' | 'image' | 'audio' | null;
export function checkFiles(parts: Part[], limits: Record<string, number>): { category: string; files: { type: string; data: Buffer; filename?: string }[] };
export function chooseEngine(category: string, asked?: string): string;
export function resultName(filename: string | undefined, ext: string): string;
export function contentDisposition(name: string): string;
