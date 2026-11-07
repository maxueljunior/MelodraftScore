export interface Component { name: string; version: string; license: string; where: string; files: string[]; note?: string; header?: string; tail?: boolean }
export interface RuntimePart { name: string; version: string; license: string; file: string }
export interface SbomPackage { name: string; versionInfo?: string; licenseConcluded?: string; licenseDeclared?: string; copyrightText?: string }
export interface Sbom { name: string; packages?: SbomPackage[] }
export interface QtRow { name: string; version?: string; license?: string; copyright: string; module: string }
export const COMPONENTS: Component[];
export const QT_PACKAGES: string[];
export const EMSCRIPTEN: RuntimePart[];
export function licenseIds(expression: string): string[];
export function qtRows(sboms: Sbom[]): QtRow[];
export function qtLicenseIds(rows: QtRow[]): string[];
export function noticeFromSource(text: string, tail?: boolean): string | null;
export function buildNotices(options: {
  components?: Component[];
  emscripten?: RuntimePart[];
  sboms: Sbom[];
  readTree: (path: string) => string | null;
  readEmscripten: (path: string) => string | null;
  licenseText: (id: string) => string | null;
  headerNotice: (path: string, tail?: boolean) => string | null;
}): string;
