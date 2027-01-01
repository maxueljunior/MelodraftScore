// The app's public ids at Google and Microsoft, for opening and saving scores in Google Drive and OneDrive (item L84c of
// docs/LEVE.md). The one place they are written. docs/NUVEM.md says how each one is made and what to put here (item L84b).
// None of them is a secret: an app that runs in the browser has nowhere to keep one, and a path that asks for one is wrong.
// A service that has not got all of its ids is nowhere in the app. And while OPEN is false neither is the other: only whoever
// opens the app with "?cloud" at the end of its address sees them, to test (docs/NUVEM.md); without it the app is as it was
// before. Item L84d turns it on, with the privacy policy that tells of it.

export type CloudName = 'google' | 'microsoft';

interface CloudIds {
  /** The OAuth client of type "Web application", the key of the Google Picker, and the project's number. */
  google: { client: string; key: string; project: string };
  /** The application (client) id of the registration, of type "Single-page application". */
  microsoft: { client: string };
}

const IDS: CloudIds = {
  google: {
    client: '322531889273-uua3kbd3mon1g8sq8bom8nh3a7e4hht3.apps.googleusercontent.com',
    // (not a secret: Google takes it only from the app's own pages, and only for Drive and the Picker)
    key: 'AIzaSyArbKz7Z_yxFGoDZol7cXU6Ju95mcP97Pc',
    project: '322531889273',
  },
  microsoft: { client: 'f5f1dac8-bdbf-44fe-8875-7c7547124004' },
};
/** For everyone (true), or only with "?cloud" in the address (false) */
const OPEN: boolean = false;
const NONE: CloudIds = { google: { client: '', key: '', project: '' }, microsoft: { client: '' } };
const asked = (): boolean => typeof location !== 'undefined' && new URLSearchParams(location.search).has('cloud');

/** The ids in use (the browser tests give their own, before the page starts). */
export const cloudIds = (): CloudIds => (globalThis as { leveCloudIds?: CloudIds }).leveCloudIds ?? (OPEN || asked() ? IDS : NONE);

/** The services that have their ids, in the order they are shown. */
export const cloudNames = (ids: CloudIds = cloudIds()): CloudName[] =>
  (['google', 'microsoft'] as const).filter((name) => Object.values(ids[name]).every((id) => id.trim() !== ''));

/** Which services were used on this device and not turned off: all that is kept of them, with no name of an account. */
const USED = 'leve.cloud';
export function usedClouds(): CloudName[] {
  try {
    const list = (localStorage.getItem(USED) ?? '').split(' ');
    return cloudNames().filter((name) => list.includes(name));
  } catch {
    return [];
  }
}
export function setUsedCloud(service: CloudName, on: boolean): void {
  try {
    const list = new Set(usedClouds());
    if (on) list.add(service);
    else list.delete(service);
    if (list.size) localStorage.setItem(USED, [...list].join(' '));
    else localStorage.removeItem(USED);
  } catch {
    // (no storage here: the explanation comes again at the next visit)
  }
}
