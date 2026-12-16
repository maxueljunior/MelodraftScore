// Item L16: the app moved from its first address to app.melodraft.com. The same build answers at both (one Cloudflare
// Pages project), and a browser keeps a site's data by its address, so the old one offers to bring the scores, plugins
// and settings to the new one (moveOut.ts there, moveIn.ts here). Each side checks the other's exact address: these
// two, never a pattern and never "*". The browser test serves the build at these same addresses (Playwright's routes),
// so nothing here is loosened for a test.
export const OLD_ORIGIN = 'https://notavia.pages.dev';
export const NEW_ORIGIN = 'https://app.melodraft.com';
/** The new address's page that takes them in (boot.ts runs it before the app, so the app reads them as its own) */
export const MOVE_HASH = '#move';

/** The first line of the file the old address downloads (move.ts): the app's Open takes that file by it, whatever its name */
export const MOVE_FILE_HEAD = 'MELODRAFT-MOVE 1\n';
export const isMoveFile = async (file: Blob): Promise<boolean> =>
  file.size > MOVE_FILE_HEAD.length && (await file.slice(0, MOVE_FILE_HEAD.length).text()) === MOVE_FILE_HEAD;
