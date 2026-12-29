// Types for manyPages.mjs, for the browser tests (e2e/leveConvert.spec.ts).
export function manyPages(count: number, does?: string | ((page: number) => string)): Buffer<ArrayBuffer>;
export const opened: (text: string) => string;
export const pagesOf: (text: string) => number;
export const numbersIn: (pdf: Buffer) => number[];
