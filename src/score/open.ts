import { unzipSync, strFromU8 } from 'fflate';
import type { LoadInput } from '../engine/protocol';
import { mscxToMusicXml } from './mscx';

export interface PreparedScore {
  input: LoadInput;
  warnings: string[];
}

/** Both zipped formats name their main file in META-INF/container.xml. */
function rootFile(files: Record<string, Uint8Array>, extensions: string[]): Uint8Array | null {
  const matches = (name: string): boolean => extensions.some((extension) => name.toLowerCase().endsWith(extension));
  const container = files['META-INF/container.xml'];
  if (container) {
    const doc = new DOMParser().parseFromString(strFromU8(container), 'application/xml');
    const paths = Array.from(doc.getElementsByTagName('rootfile')).map((node) => node.getAttribute('full-path') ?? '');
    const path = paths.find((candidate) => matches(candidate) && files[candidate]);
    if (path) return files[path];
  }
  const fallback = Object.keys(files).find((name) => matches(name) && !name.includes('/'));
  return fallback ? files[fallback] : null;
}

/** Turns a file into something the renderer can load. */
export function prepareScore(name: string, bytes: Uint8Array): PreparedScore {
  const extension = name.toLowerCase().split('.').pop();

  if (extension === 'mscz' || extension === 'mscx') {
    const root = extension === 'mscz' ? rootFile(unzipSync(bytes), ['.mscx']) : bytes;
    if (!root) throw new Error('This .mscz file does not contain a score.');
    const result = mscxToMusicXml(strFromU8(root));
    return { input: { kind: 'text', data: result.musicxml }, warnings: result.warnings };
  }
  if (extension === 'mxl') {
    const root = rootFile(unzipSync(bytes), ['.musicxml', '.xml']);
    if (!root) throw new Error('This .mxl file does not contain a score.');
    return { input: { kind: 'text', data: strFromU8(root) }, warnings: [] };
  }
  return { input: { kind: 'text', data: strFromU8(bytes) }, warnings: [] };
}
