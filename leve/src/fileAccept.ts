/** What a file picker offers, decided here for every picker of the app.
 *
 *  iOS and iPadOS grey out every file whose type they do not know (.mscz, .drm, .mss and most score formats), so there
 *  the picker offers every file and the app checks the file itself.
 *
 *  Android filters by the file's type (MIME), never by its suffix, and Chrome gives it only the types of its own short
 *  list: a .mid (audio/midi) or a .xml (application/xml) is greyed out in a filter of scores, and so may be any file
 *  whose type came from the app that wrote it (item L37 of docs/LEVE.md). There every picker that is not only for
 *  pictures offers every file too. */
interface Device {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  userAgentData?: { platform?: string };
}
const device = navigator as unknown as Device;

const IOS = /iPad|iPhone|iPod/.test(device.userAgent) || (device.platform === 'MacIntel' && device.maxTouchPoints > 1);
/** (Chrome on an Android tablet may ask for the desktop site, with the user agent of a Linux computer: the processor
 *  its platform names still tells it, with a touch screen; a Chromebook says CrOS) */
export const ANDROID =
  /Android/.test(device.userAgent) ||
  device.userAgentData?.platform === 'Android' ||
  (/^Linux (arm|aarch)/.test(device.platform) && device.maxTouchPoints > 0 && !/CrOS/.test(device.userAgent));

/** Sets the files an <input type="file"> offers: suffixes without the dot, or types ("text/xml"). `known`: iOS knows
 *  all of them, so there the filter stays. Not for a picker only of pictures, whose filter works everywhere. */
export function setAccept(input: HTMLInputElement, suffixes: readonly string[], known = false): void {
  if (ANDROID || (IOS && !known)) input.removeAttribute('accept');
  else input.accept = suffixes.map((suffix) => (suffix.includes('/') ? suffix : `.${suffix}`)).join(',');
}

interface PickerType {
  description: string;
  accept: Record<string, string[]>;
}
/** The filter for showOpenFilePicker: these types and no "All files"; on Android, none. */
export const openFilter = (types: PickerType[]): { types?: PickerType[]; excludeAcceptAllOption?: boolean } => (ANDROID ? {} : { types, excludeAcceptAllOption: true });

/** The type to save a file with. Android puts the suffix of the type after a name that ends in another one
 *  (FileUtils.splitFileName): a .mei saved as application/xml would be "score.mei.xml". There a type that belongs to
 *  another suffix gives way to the one of any file, which leaves the name as it is. */
const SUFFIX_OF_TYPE: Record<string, string> = { 'application/xml': 'xml', 'text/xml': 'xml', 'application/json': 'json', 'text/plain': 'txt' };
export function savedType(mime: string, name: string): string {
  const suffix = SUFFIX_OF_TYPE[mime];
  return ANDROID && suffix && !name.toLowerCase().endsWith(`.${suffix}`) ? 'application/octet-stream' : mime;
}
