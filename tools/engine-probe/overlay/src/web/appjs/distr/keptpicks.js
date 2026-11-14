// parity overlay (item 2e2b2 of docs/PARIDADE.md): a file the user picks for a field of the app (Preferences >
// Appearance, the image of the page or of the background), through the browser's own picker, and kept between visits.
//
// The desktop app's field has a folder button that opens the system's dialog, with the field's filter
// ("Images (*.jpg *.jpeg *.png *.bmp *.tif *.tiff)", "All (*)"), and keeps the path of the file picked in
// MuseScore4.ini; at the next start it reads the file again from there. A page can't read a file of the computer
// by its path. So the page asks with the browser's picker (the same filter), puts the file into the app's file
// system under a path of its own, and keeps a copy here, in IndexedDB (an image can be larger than what
// localStorage holds). Before the next start the copy is written back to the same path, so the path kept in
// MuseScore4.ini (keptfiles.js) finds the file again, as on the desktop.
//
// A copy the settings no longer name (another image was picked, or Cancel left the dialog, or "Reset appearance
// to default") is let go at a later start, once it is a day old: another tab may have just picked it, and its
// settings are written only when that tab's Preferences are closed with OK.

export const DB_NAME = "kept-picked-files";
const STORE_NAME = "files";

// Where a picked file goes: under the app's data folder (userAppDataPath() is /files/data on the web), one folder
// for each pick, named by an id that MuseScore4.ini keeps as it is (letters and digits), and the file's own name.
export const PICKED_DIR = "/files/data/picked";
export const LET_GO_AFTER_MS = 24 * 60 * 60 * 1000;

export function newPickId(now = Date.now(), random = Math.random) {
    return now.toString(36) + Math.floor(random() * 36 ** 4).toString(36).padStart(4, "0");
}

export function pickedPath(id, name) {
    // A file name from the browser has no "/"; one from elsewhere could
    const safe = String(name || "file").replace(/[/\\]/g, "_");
    return PICKED_DIR + "/" + id + "/" + safe;
}

// The folder of a picked path, which is what the settings are searched for
export function pickedFolder(path) {
    if (typeof path !== "string" || !path.startsWith(PICKED_DIR + "/")) {
        return null;
    }
    const rest = path.slice(PICKED_DIR.length + 1);
    const slash = rest.indexOf("/");
    return slash > 0 ? PICKED_DIR + "/" + rest.slice(0, slash) : null;
}

// File > Open's filter names every format the app opens; any other filter is for a file of a field. Item 2e2c:
// Preferences > General > "Start with score" asks for a MuseScore file only ("MuseScore file (*.mscz)", "All (*)").
const names = (filters, pattern) => filters.some((f) => typeof f === "string" && f.includes(pattern));
export function isScoreFilter(filters) {
    return !Array.isArray(filters) || filters.length === 0 || (names(filters, "*.mscz") && names(filters, "*.mxl"));
}

// A field that asks for a score (Preferences > General > "Start with score"): the page keeps a handle to the file
// itself, as for Open recent (keptscores.js), so that the app opens the file as it is then, at a later start.
export function isScoreFieldFilter(filters) {
    return Array.isArray(filters) && names(filters, "*.mscz") && !isScoreFilter(filters);
}

// Qt's name filters ("Images (*.jpg *.jpeg *.png)", "All (*)") as the browser's pickers take them: the types of
// showOpenFilePicker, whether "All" is one of them (the browser's own "All files" stays offered then), and the
// suffixes for an <input type="file">'s accept. The first type is the one the dialog starts with, as on the desktop.
export function pickerTypesOf(filters) {
    const types = [];
    let all = false;
    for (const filter of Array.isArray(filters) ? filters : []) {
        const match = /^(.*?)\s*\(([^)]*)\)\s*$/.exec(String(filter));
        const description = match ? match[1].trim() : String(filter).trim();
        const patterns = (match ? match[2] : "").split(/\s+/).filter(Boolean);
        const suffixes = [];
        for (const p of patterns) {
            if (p === "*" || p === "*.*") {
                all = true;
            } else if (/^\*\.[A-Za-z0-9+.]+$/.test(p)) {
                suffixes.push(p.slice(1).toLowerCase());
            }
        }
        if (suffixes.length) {
            types.push({ description, accept: { [mimeOf(suffixes)]: suffixes } });
        }
    }
    const accept = [...new Set(types.flatMap((t) => Object.values(t.accept)[0]))];
    return { types, all, accept };
}

// The type a picker group is filed under. Chrome lists a group by its suffixes; the type only has to be valid.
function mimeOf(suffixes) {
    const images = [".jpg", ".jpeg", ".png", ".bmp", ".tif", ".tiff", ".gif", ".svg", ".webp"];
    return suffixes.every((s) => images.includes(s)) ? "image/*" : "application/octet-stream";
}

function promised(request) {
    return new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = (event) => {
            event?.preventDefault?.();
            reject(request.error);
        };
    });
}

// The kept files: { list(), put(record), delete(path) }, a record being { path, blob, name, size, keptAt }. Calls
// reject when IndexedDB can't be opened (blocked by the browser); a picked file then lasts for the visit only.
export function openPickedStore(idb = globalThis.indexedDB) {
    let opened = null;
    const db = () => {
        if (!opened) {
            opened = new Promise((resolve, reject) => {
                if (!idb) {
                    reject(new Error("no IndexedDB"));
                    return;
                }
                const request = idb.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "path" });
                promised(request).then(resolve, reject);
            });
        }
        return opened;
    };
    // Resolves once the transaction is complete, so a put is on disk when it resolves
    const run = async (mode, action) => {
        const tx = (await db()).transaction(STORE_NAME, mode);
        return new Promise((resolve, reject) => {
            const request = action(tx.objectStore(STORE_NAME));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error ?? request.error);
        });
    };
    return {
        list: () => run("readonly", (store) => store.getAll()),
        put: (record) => run("readwrite", (store) => store.put(record)),
        delete: (path) => run("readwrite", (store) => store.delete(path)),
    };
}

// Which kept files go back into the file system at this start, and which are let go: a file stays while the
// settings (the text of MuseScore4.ini) name its folder, or while it is less than a day old.
export function sortKept(records, settingsText, now = Date.now()) {
    const text = typeof settingsText === "string" ? settingsText : "";
    const keep = [];
    const letGo = [];
    for (const r of records ?? []) {
        if (!r || typeof r.path !== "string") {
            continue;
        }
        const folder = pickedFolder(r.path);
        const named = folder !== null && text.includes(folder + "/");
        const recent = typeof r.keptAt === "number" && now - r.keptAt < LET_GO_AFTER_MS;
        (named || recent ? keep : letGo).push(r);
    }
    return { keep, letGo };
}

function makeDirs(FS, dir) {
    let path = "";
    for (const part of dir.split("/")) {
        if (!part) {
            continue;
        }
        path += "/" + part;
        try {
            FS.mkdir(path);
        } catch (error) {
            // already there
        }
    }
}

// Writes the kept files into the app's file system (Emscripten's, where Qt's file classes read: QPixmap reads the
// image from there). Called before the app's main(), with the bytes read before it.
export function writePicked(FS, files) {
    const written = [];
    for (const { path, data } of files) {
        try {
            makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
            FS.writeFile(path, data);
            written.push(path);
        } catch (error) {
            console.warn("[js] could not put back the picked file", path, error);
        }
    }
    return written;
}

// What the page uses. store: openPickedStore() or a stand-in. settingsText(): the kept MuseScore4.ini.
export function createPickedFiles({ store, settingsText = () => "", now = () => Date.now(), log = console } = {}) {
    return {
        // The files to put back at this start, as { path, data }; the ones let go are removed from the store
        async load() {
            let records = [];
            try {
                records = await store.list();
            } catch (error) {
                log.warn?.("[js] the picked files can't be read:", error);
                return [];
            }
            const { keep, letGo } = sortKept(records, settingsText(), now());
            for (const r of letGo) {
                try {
                    await store.delete(r.path);
                } catch (error) {
                    // left for another start
                }
            }
            const files = [];
            for (const r of keep) {
                try {
                    const data = r.blob instanceof Uint8Array ? r.blob : new Uint8Array(await r.blob.arrayBuffer());
                    files.push({ path: r.path, data });
                } catch (error) {
                    log.warn?.("[js] a picked file can't be read:", r.path, error);
                }
            }
            if (letGo.length) {
                log.log?.("[js] picked files let go (the settings no longer name them):", letGo.map((r) => r.path).join(", "));
            }
            return files;
        },

        // A file the user picked (a File or Blob with a name): its path in the app, kept for the next visits
        async keep(file, id = newPickId(now())) {
            const path = pickedPath(id, file.name);
            try {
                await store.put({ path, blob: file, name: file.name, size: file.size, keptAt: now() });
                try {
                    // Asks the browser not to clear the kept files under storage pressure. It may refuse.
                    await globalThis.navigator?.storage?.persist?.();
                } catch (error) {
                    // not available
                }
            } catch (error) {
                log.warn?.("[js] the picked file is not kept after this visit:", path, error);
            }
            return path;
        },
    };
}

// The browser's picker with the app's filter: { file } or null when the user cancelled. Chrome's
// showOpenFilePicker shows the filter as groups; elsewhere an <input type="file"> (pickWithInput) is used.
// Item 2e5b2: startIn, a folder's handle where the picker starts (the dialog's folder is a folder of the computer the
// page keeps: Format > Load style in the Styles folder); without it, Pictures for images and Documents otherwise.
export async function pickFile({ win = globalThis, filters, pickWithInput, id = "app-file", startIn = null }) {
    const { types, all, accept } = pickerTypesOf(filters);
    if (typeof win.showOpenFilePicker !== "function") {
        const file = await pickWithInput(accept);
        return file ? { file } : null;
    }
    const images = types.length > 0 && types.every((t) => Object.keys(t.accept)[0] === "image/*");
    try {
        const [handle] = await win.showOpenFilePicker({
            types, excludeAcceptAllOption: !all && types.length > 0, id, startIn: startIn ?? (images ? "pictures" : "documents"),
        });
        return { file: await handle.getFile() };
    } catch (error) {
        if (error?.name === "AbortError") {
            return null;
        }
        throw error;
    }
}
