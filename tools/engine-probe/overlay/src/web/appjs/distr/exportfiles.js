// parity overlay: File > Export, written to the user's computer.
//
// The desktop's Export dialog asks for a place with a save dialog (ExportProjectScenario::askExportPath):
// for one file, its name; for several (each page, or each part, to a separate file), one name, and the
// files go next to it with the part's name or the page's number added (completeExportPath). Then the
// dialog closes and the app writes the files there. If a file of an export of several is already there,
// it asks "File already exists" with Replace, Replace all, Skip and Skip all.
//
// Here the app asks the page for the place (pickExportLocation, from exportdialogmodel.cpp), writes the
// files into its in-memory file system, and gives them to the page (writeExportedFiles), which writes them
// where the user picked: one file through the browser's save picker, several into a folder from the
// browser's folder picker, with the desktop's names. A browser without pickers downloads them.

import { englishText } from './pagetexts.js';

export const EXPORT_PICKER_ID = 'export-score';

// The answers of the desktop's "File already exists" question (exportprojectscenario.cpp)
export const REPLACE = 1;
export const REPLACE_ALL = 2;
export const SKIP = 3;
export const SKIP_ALL = 4;

const isCancel = (error) => error?.name === 'AbortError';
// Chrome refuses a picker once the user's click or key press is too long ago
const isNoGesture = (error) => error?.name === 'SecurityError' || error?.name === 'NotAllowedError';

// The format's file types, as the desktop's save dialog filter (ExportType::filter): "PDF files (*.pdf)".
export function exportPickerTypes(typeName, suffixes) {
    return [{
        description: typeName,
        accept: { 'application/octet-stream': (suffixes ?? []).map((suffix) => '.' + suffix) },
    }];
}

async function exists(dir, name) {
    try {
        await dir.getFileHandle(name);
        return true;
    } catch (error) {
        return false;
    }
}

async function writeHandle(fileHandle, data) {
    const writable = await fileHandle.createWritable();
    await writable.write(data);
    await writable.close();
}

// win: where the pickers are (window). download(data, name): saves a file without a picker.
// startIn(): where a picker starts the first time (the opened score's file handle, or 'documents').
// askReplace(name): the app's "File already exists" question, resolves to REPLACE...SKIP_ALL.
// needsClick(name, retry): the browser refused the picker without a fresh click; the page shows a
// button that calls retry() from its click.
export function createExporter({ win = globalThis, download, startIn = () => 'documents', askReplace = async () => SKIP, needsClick } = {}) {
    let target = null;
    // The desktop's Export dialog starts in the folder of the last export (ExportDialogModel::m_exportPath),
    // and the first time next to the score
    let lastPlace = null;

    async function showPicker(request) {
        const where = lastPlace ?? startIn();
        if (request.oneFile) {
            const handle = await win.showSaveFilePicker({
                suggestedName: request.suggestedName,
                types: exportPickerTypes(request.typeName, request.suffixes),
                excludeAcceptAllOption: true,
                id: EXPORT_PICKER_ID,
                startIn: where,
            });
            target = { kind: 'file', handle };
            lastPlace = handle;
            return handle.name;
        }
        const handle = await win.showDirectoryPicker({ id: EXPORT_PICKER_ID, mode: 'readwrite', startIn: where });
        target = { kind: 'folder', handle };
        lastPlace = handle;
        return request.suggestedName;
    }

    // Resolves to the name to export to, or '' if the user cancelled.
    function pick(request) {
        target = null;
        const hasPicker = request.oneFile ? typeof win.showSaveFilePicker === 'function' : typeof win.showDirectoryPicker === 'function';
        if (!hasPicker) {
            target = { kind: 'download' };
            return Promise.resolve(request.suggestedName);
        }
        return new Promise((resolve) => {
            const attempt = () => {
                showPicker(request).then(resolve, (error) => {
                    if (isCancel(error)) {
                        resolve('');
                    } else if (isNoGesture(error) && needsClick) {
                        needsClick(request.suggestedName, attempt, () => resolve(''));
                    } else {
                        console.error('[js] export picker', error);
                        resolve('');
                    }
                });
            };
            attempt();
        });
    }

    // files: [{ name, data }] as the app wrote them. Resolves to what was done with each.
    async function write(files) {
        const result = { written: [], skipped: [], downloaded: [], failed: [], folder: null };
        const current = target;
        target = null;
        if (!current || !files?.length) {
            return result;
        }

        if (current.kind === 'download') {
            for (const file of files) {
                download(file.data, file.name);
                result.downloaded.push(file.name);
            }
            return result;
        }

        if (current.kind === 'file') {
            // One file: the save picker has already asked about replacing it, as the desktop's dialog does
            try {
                await writeHandle(current.handle, files[0].data);
                result.written.push(current.handle.name);
            } catch (error) {
                console.error('[js] export write', error);
                result.failed.push(current.handle.name);
            }
            return result;
        }

        result.folder = current.handle.name;
        let policy = null;
        for (const file of files) {
            if (policy !== REPLACE_ALL && await exists(current.handle, file.name)) {
                const answer = policy === SKIP_ALL ? SKIP : await askReplace(file.name);
                if (answer === REPLACE_ALL || answer === SKIP_ALL) {
                    policy = answer;
                }
                if (answer === SKIP || answer === SKIP_ALL) {
                    result.skipped.push(file.name);
                    continue;
                }
            }
            try {
                await writeHandle(await current.handle.getFileHandle(file.name, { create: true }), file.data);
                result.written.push(file.name);
            } catch (error) {
                console.error('[js] export write', file.name, error);
                result.failed.push(file.name);
            }
        }
        return result;
    }

    // The export was cancelled after the place was picked (Cancel in the audio export's progress
    // dialog). The desktop removes the file it had started (ExportProjectScenario::doExportLoop); here
    // the save picker has made an empty file, which goes, unless it has something in it. Resolves to
    // the name of the file removed, or null.
    async function abandon() {
        const current = target;
        target = null;
        if (current?.kind !== 'file' || typeof current.handle.remove !== 'function') {
            return null;
        }
        try {
            if ((await current.handle.getFile()).size > 0) {
                return null;
            }
            await current.handle.remove();
            return current.handle.name;
        } catch (error) {
            console.warn('[js] could not remove the empty export file', error);
            return null;
        }
    }

    return { pick, write, abandon };
}

// Item 2e5a: a file the app hands over to be saved where the user picks (Preferences > Shortcuts > Export). The
// desktop asks first, with the system's save dialog (selectSavingFileSync: its title, its filter, no name, in the home
// folder), and then writes there; here the app has already written the bytes, and the page asks with the browser's
// save picker (the same filter, no name) and writes them. A browser without the picker downloads them, under
// request.downloadName. request: { title, filters (Qt's name filters, "Name (*.xml)"), downloadName, data }.
// typesOf(filters): the picker's types and whether "All" is offered (keptpicks.js pickerTypesOf).
// startIn(request): where the picker starts (item 2e5b2: request.dir is the folder the desktop's dialog starts in, as
// the Styles folder of Format > Save style; the page starts there when it is a folder of the computer it keeps).
// Resolves to { written }, { downloaded }, { cancelled: true } or { failed }.
export const APP_FILE_SAVE_ID = 'app-file-save';

export function createAppFileSaver({ win = globalThis, download, typesOf, startIn = () => 'documents', needsClick } = {}) {
    function save(request) {
        const name = request.downloadName || 'file';
        if (typeof win.showSaveFilePicker !== 'function') {
            download(request.data, name);
            return Promise.resolve({ downloaded: name });
        }
        const { types, all } = typesOf(request.filters ?? []);
        return new Promise((resolve) => {
            const attempt = () => {
                win.showSaveFilePicker({
                    types,
                    excludeAcceptAllOption: !all && types.length > 0,
                    id: APP_FILE_SAVE_ID,
                    startIn: startIn(request),
                }).then(async (handle) => {
                    try {
                        await writeHandle(handle, request.data);
                        resolve({ written: handle.name });
                    } catch (error) {
                        console.error('[js] app file write', error);
                        resolve({ failed: handle.name });
                    }
                }, (error) => {
                    if (isCancel(error)) {
                        resolve({ cancelled: true });
                    } else if (isNoGesture(error) && needsClick) {
                        needsClick(name, attempt, () => resolve({ cancelled: true }));
                    } else {
                        console.error('[js] app file picker', error);
                        resolve({ failed: name });
                    }
                });
            };
            attempt();
        });
    }
    return { save };
}

// The page's status line after a file of the app was saved. t: the page's texts (pagetexts.js), English by default
export function appFileStatus(result, t = englishText) {
    if (result.written) {
        return t('saved', result.written);
    }
    if (result.downloaded) {
        return t('downloaded', result.downloaded);
    }
    if (result.failed) {
        return t('couldNotSave', result.failed);
    }
    return '';
}

// The page's status line after an export
export function exportStatus(result, t = englishText) {
    if (result.failed.length) {
        return t('couldNotExportNames', result.failed.join(', '));
    }
    if (result.downloaded.length) {
        return result.downloaded.length === 1 ? t('downloaded', result.downloaded[0]) : t('downloadedFiles', result.downloaded.length);
    }
    if (!result.written.length) {
        return result.skipped.length ? t('nothingExportedSkipped') : t('nothingExported');
    }
    const one = result.written.length === 1;
    const what = one ? result.written[0] : result.written.length;
    const done = result.folder
        ? t(one ? 'exportedTo' : 'exportedFilesTo', what, result.folder)
        : t(one ? 'exported' : 'exportedFiles', what);
    return result.skipped.length ? t('withSkipped', done, result.skipped.length) : done;
}
