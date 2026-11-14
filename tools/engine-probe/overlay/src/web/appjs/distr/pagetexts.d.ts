export type PageText = (id: string, ...args: unknown[]) => string;
export const PAGE_TEXTS: Record<string, string>;
export function formatText(template: string, args?: unknown[]): string;
export function createPageTexts(translations?: Record<string, string> | null): PageText;
export const englishText: PageText;
export function pageTextsFileName(code: string): string;
export function htmlLanguage(code: string): string;
export function textDirection(code: string): 'ltr' | 'rtl';
export function loadPageTexts(options: {
  fetch: (url: string) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;
  storage: { getItem(key: string): string | null } | null;
  systemLanguages: readonly string[];
  baseUrl?: string;
}): Promise<{ code: string; lang: string; dir: 'ltr' | 'rtl'; t: PageText; errors: string[] }>;
export function translateElements(doc: any, t: PageText, dir?: string): void;
export function appText(Module: any, context: string, text: string): string;
