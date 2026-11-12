// parity overlay: types for scorefolders.js, for the unit tests (tests/unit/scoreFolders.test.ts)
export interface FolderFile {
  name: string;
  data: Uint8Array;
}
export const FOLDER_TYPE_NAME: string;
export const MAIN_SUFFIX: string;
export const FOLDER_FILES: string[];
export const FOLDER_DIRS: string[];
export function isScoreFolderName(name: unknown): boolean;
export function folderMainName(folderName: string): string;
export function folderNameOf(fileName: string): string;
export function folderOfAppPath(path: string): string;
export function readScoreFolder(dir: any, mainName: string): Promise<FolderFile[] | null>;
export function readScoreFolderFromInput(fileList: any, mainName: string): Promise<{ folderName: string; files: FolderFile[] } | null>;
export function writeScoreFolder(dir: any, files: FolderFile[]): Promise<number>;
export function crc32(data: Uint8Array): number;
export function zipFolder(files: FolderFile[]): Uint8Array;
export function giveFolderToApp(Module: any, folderPath: string, files: FolderFile[]): void;
