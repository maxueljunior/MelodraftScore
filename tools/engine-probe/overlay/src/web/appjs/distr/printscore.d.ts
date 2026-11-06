// parity overlay: types for printscore.js, for the unit tests (tests/unit/printScore.test.ts)
export function printFileName(docName: string | null | undefined): string;
export function createPrinter(options?: {
  doc?: any;
  win?: any;
  download?: (data: Uint8Array, name: string) => void;
}): {
  print(data: Uint8Array, docName: string): 'dialog' | 'download';
  clear(): void;
  readonly frame: any;
};
