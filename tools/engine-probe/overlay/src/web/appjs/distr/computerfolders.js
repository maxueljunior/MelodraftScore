// parity overlay (item 2e5b1 of docs/PARIDADE.md): the folders of the computer chosen in Edit > Preferences > Folders.
//
// On the desktop each row of Preferences > Folders has a folder button that opens the system's folder dialog; the app
// keeps the folder's path in MuseScore4.ini and reads the folder from the disk whenever it needs it: the user's score
// templates (New score > Create from template > "My templates") and the user's plugins (Home > Plugins, the Plugins
// menu) at the start and on "Reload plugins". A page can't read a folder of the computer by its path. The user decided
// on 2026-11-13 that in Chrome and Edge on a computer the folder button opens the browser's folder picker
// (showDirectoryPicker); in the other browsers the page stays as it was, only showing the paths.
//
// So: the folder picked is read, what the app reads of it is written into the app's file system (Emscripten's) under a
// path of the page's own, /computer/<kind>/<the folder's name>, which the app is given and keeps in its settings; the
// folder's handle is kept here, in IndexedDB. At each later visit, before the app starts, every kept folder the
// settings name is read again, so the app finds it at that path as the desktop finds its folder on the disk, with what
// is in it then. The browser may ask the user first (a folder of an earlier visit, unless the user allowed it "on every
// visit"): then the page shows a button, and the folders come once the user allowed them; the app is told, and lists
// the plugins again.
//
// When the page comes back to the front, the folders are read again where they changed (refresh()), as the desktop
// app reads its folders from the disk each time it needs them.
//
// Read in this item: Templates and Plugins.
//
// Item 2e5b3a: Instruments and score orders, and Musical symbol fonts, read the same way. The desktop app reads the
// first (its *.xml: InstrumentsRepository) and scans the second (a folder per font, with its metadata .json and its
// .otf or .ttf: EngravingFontsController) at its start and when the row's path changes; here the folder is in the app's
// file system before the start, and before the path is given to the app when it is picked. The SoundFonts row (several
// folders, a dialog of its own) is item 2e5b3b: its button picks nothing yet.
//
// Item 2e5b2: Scores and Styles. The desktop app doesn't read these folders: they are where its file dialogs start
// (File > Open when no score was opened through it yet, the first save of a new score and its Export; Format > Load
// style and Save style). So the page doesn't read them either: the folder picked is kept as the others are, its path
// given to the app, and when the app asks for a file with that folder as the dialog's folder, the browser's picker
// starts there (startIn with the folder's handle, startInFor()).

export const COMPUTER_DIR = "/computer";
export const DB_NAME = "kept-computer-folders";
const STORE_NAME = "folders";
// A kept folder that is not the newest of its kind and that the settings no longer name goes after a day: another tab
// may have just picked it, and its settings are written only when its Preferences are closed with OK
export const LET_GO_AFTER_MS = 24 * 60 * 60 * 1000;

// The folders whose files the app reads, and that the page reads for it: every file in them, as the app's scans go
// through the whole folder (TemplatesRepository: the .mscz and .mscx, and the files of an uncompressed template; the
// plugins: the QML and JavaScript, pictures, translations, manifests). Item 2e5b3a: the instruments and score orders
// (the *.xml of the folder itself) and the musical symbol fonts (a folder per font: its .json, .otf, .ttf)
export const READ_KINDS = new Set(["templates", "plugins", "instruments", "musicfonts"]);
// Item 2e5b2: the folders where the app's file dialogs start, which the page doesn't read
export const START_KINDS = new Set(["scores", "styles"]);
export const canPickKind = (kind) => READ_KINDS.has(kind) || START_KINDS.has(kind);

// A path as the app gives it, without a slash at its end
const trimmed = (path) => String(path ?? "").replace(/\/+$/, "");

// The value of a key in the text of MuseScore4.ini (Qt's escapes undone), in a section: "" when it isn't there
export function settingOf(settingsText, section, key) {
    let inSection = false;
    for (const raw of String(settingsText ?? "").split(/\r?\n/)) {
        const line = raw.trim();
        if (line.startsWith("[")) {
            inSection = line === "[" + section + "]";
            continue;
        }
        if (inSection && line.startsWith(key + "=")) {
            let value = line.slice(key.length + 1);
            if (value.startsWith("\"") && value.endsWith("\"") && value.length >= 2) {
                value = value.slice(1, -1);
            }
            return unescapeIni(value);
        }
    }
    return "";
}

// Where File > Open starts on the desktop (ProjectConfiguration::defaultOpenProjectsPath): the folder of the last score
// opened through it, else the Scores folder (else the default Scores folder, which the page can't show: "")
export function openProjectsDir(settingsText) {
    return settingOf(settingsText, "application", "paths\\lastOpenedProjectsPath")
        || settingOf(settingsText, "application", "paths\\myScores");
}
// What a folder may hold before the page stops reading it: a templates or plugins folder holds far less; a folder
// picked by mistake (Documents) must not fill the page's memory
export const LIMITS = { files: 4000, bytes: 256 * 1024 * 1024, depth: 12 };

// A folder's name as a path component: no slash, never "." or ".."
export function safeName(name) {
    const s = String(name ?? "").replace(/[/\\]/g, "_").trim();
    return !s || s === "." || s === ".." ? "folder" : s;
}

export function computerFolderPath(kind, name) {
    return COMPUTER_DIR + "/" + kind + "/" + safeName(name);
}

// The kind of a path the page gave, or null
export function kindOfPath(path) {
    if (typeof path !== "string" || !path.startsWith(COMPUTER_DIR + "/")) {
        return null;
    }
    const kind = path.slice(COMPUTER_DIR.length + 1).split("/")[0];
    return kind || null;
}

export function canPickFolders(win) {
    return typeof win?.showDirectoryPicker === "function";
}

// The text of MuseScore4.ini with Qt's escapes undone (QSettings writes a character it can't keep as \xHHHH, a
// backslash as \\ and a quote as \"), so that a folder's path can be looked for in it as the app wrote it
export function unescapeIni(text) {
    return String(text ?? "")
        .replace(/\\x([0-9a-fA-F]{1,4})/g, (all, hex) => String.fromCharCode(parseInt(hex, 16)))
        .replace(/\\"/g, "\"")
        .replace(/\\\\/g, "\\");
}

// Whether the settings name the folder: its path as a value, whole (not the start of a longer path)
export function namedInSettings(path, settingsText) {
    const text = unescapeIni(settingsText);
    let at = text.indexOf(path);
    while (at >= 0) {
        const after = text[at + path.length];
        if (after === undefined || after === "\n" || after === "\r" || after === "\"" || after === ";") {
            return true;
        }
        at = text.indexOf(path, at + 1);
    }
    return false;
}

// Which kept folders stay: the newest of each kind (where the next pick of that kind starts), the ones the settings
// name, and any less than a day old; the others are let go
export function sortKeptFolders(records, settingsText, now = Date.now()) {
    const newest = new Map();
    for (const r of records ?? []) {
        if (r && typeof r.path === "string" && typeof r.kind === "string") {
            const was = newest.get(r.kind);
            if (!was || (r.keptAt ?? 0) > (was.keptAt ?? 0)) {
                newest.set(r.kind, r);
            }
        }
    }
    const keep = [];
    const letGo = [];
    for (const r of records ?? []) {
        if (!r || typeof r.path !== "string") {
            continue;
        }
        const named = namedInSettings(r.path, settingsText);
        const recent = typeof r.keptAt === "number" && now - r.keptAt < LET_GO_AFTER_MS;
        (newest.get(r.kind) === r || named || recent ? keep : letGo).push(r);
    }
    return { keep, letGo };
}

// The files of a folder, as { path (inside it, with "/"), data, size, lastModified }, sorted by path. Hidden entries
// (".git", ".DS_Store") are left out; past the limits the rest is left out and counted. With contents false, only what
// the browser says of each file (no data): enough to know whether the folder changed (signatureOf).
export async function readFolder(handle, limits = LIMITS, { contents = true } = {}) {
    const files = [];
    let bytes = 0;
    let skipped = 0;
    const walk = async (dir, prefix, depth) => {
        for await (const entry of dir.values()) {
            const name = entry.name;
            if (!name || name.startsWith(".")) {
                continue;
            }
            if (entry.kind === "directory") {
                if (depth < limits.depth) {
                    await walk(entry, prefix + name + "/", depth + 1);
                } else {
                    skipped++;
                }
                continue;
            }
            if (files.length >= limits.files) {
                skipped++;
                continue;
            }
            const file = await entry.getFile();
            if (bytes + file.size > limits.bytes) {
                skipped++;
                continue;
            }
            bytes += file.size;
            files.push({
                path: prefix + name,
                data: contents ? new Uint8Array(await file.arrayBuffer()) : null,
                size: file.size,
                lastModified: file.lastModified,
            });
        }
    };
    await walk(handle, "", 0);
    files.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
    return { files, bytes, skipped };
}

// What a folder held when it was read: each file's path, size and time; another one means it changed since
export function signatureOf(files) {
    return (files ?? []).map((f) => f.path + "\t" + f.size + "\t" + (f.lastModified ?? "")).join("\n");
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

function removeTree(FS, path) {
    let stat;
    try {
        stat = FS.stat(path);
    } catch (error) {
        return; // not there
    }
    if (!FS.isDir(stat.mode)) {
        FS.unlink(path);
        return;
    }
    for (const name of FS.readdir(path)) {
        if (name !== "." && name !== "..") {
            removeTree(FS, path + "/" + name);
        }
    }
    FS.rmdir(path);
}

// Writes a folder's files at its path in the app's file system, in place of what was there (a file removed from the
// folder since is gone here too). Returns how many were written.
export function writeFolder(FS, path, files) {
    removeTree(FS, path);
    makeDirs(FS, path);
    let written = 0;
    for (const f of files) {
        const full = path + "/" + f.path;
        makeDirs(FS, full.slice(0, full.lastIndexOf("/")));
        FS.writeFile(full, f.data);
        written++;
    }
    return written;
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

// The kept folders: { list(), put(record), delete(path) }, a record being { path, kind, name, handle, keptAt }. Calls
// reject when IndexedDB can't be opened; a folder picked then lasts for the visit only.
export function openFolderStore(idb = globalThis.indexedDB) {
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

const isCancel = (error) => error?.name === "AbortError";

// What the page uses. store: openFolderStore() or a stand-in; win: the window (its showDirectoryPicker); fs(): the
// app's FS once it runs; settingsText(): the kept MuseScore4.ini.
export function createComputerFolders({ store, win = globalThis, fs = () => null, settingsText = () => "", now = () => Date.now(), log = console, limits = LIMITS } = {}) {
    let records = [];
    let loaded = [];
    let pending = [];
    // The folders in the app's file system this visit: path -> { handle, signature }, read again by refresh()
    const active = new Map();
    let refreshing = null;

    const read = async (record) => {
        const result = await readFolder(record.handle, limits);
        if (result.skipped) {
            log.warn?.("[js] folder " + record.path + ": " + result.skipped + " entries past the limits were not read");
        }
        return result;
    };

    return {
        // Before the app starts: the kept folders the settings name, read again where the browser allows it at once;
        // the others wait for the user (pending()). Never throws.
        async load() {
            try {
                records = await store.list();
            } catch (error) {
                log.warn?.("[js] the kept folders can't be read:", error);
                records = [];
                return { loaded: [], pending: [] };
            }
            const text = settingsText();
            const { keep, letGo } = sortKeptFolders(records, text, now());
            for (const r of letGo) {
                try {
                    await store.delete(r.path);
                } catch (error) {
                    // left for another start
                }
            }
            records = keep;
            for (const r of keep) {
                if (!READ_KINDS.has(r.kind) || !namedInSettings(r.path, text) || !r.handle) {
                    continue;
                }
                let state = "granted";
                try {
                    state = (await r.handle.queryPermission?.({ mode: "read" })) ?? "granted";
                } catch (error) {
                    state = "prompt";
                }
                if (state !== "granted") {
                    pending.push(r);
                    continue;
                }
                try {
                    const result = await read(r);
                    loaded.push({ path: r.path, files: result.files });
                    active.set(r.path, { handle: r.handle, signature: signatureOf(result.files) });
                } catch (error) {
                    // The folder is gone or moved: the app finds an empty folder, as the desktop finds no folder
                    log.warn?.("[js] the folder " + r.path + " can't be read:", error?.name ?? error);
                }
            }
            return { loaded: loaded.map((f) => f.path), pending: pending.map((r) => r.path) };
        },

        // The folders read by load(), written before the app's main(); returns their paths
        writeLoaded(FS) {
            const written = [];
            for (const f of loaded) {
                try {
                    const n = writeFolder(FS, f.path, f.files);
                    written.push(f.path + " (" + n + " files)");
                } catch (error) {
                    log.warn?.("[js] could not write the folder", f.path, error);
                }
            }
            loaded = [];
            return written;
        },

        // The folders waiting for the user to allow them
        pending: () => pending.map((r) => r.path),

        // During a click on the page's button: the browser asks the user for each folder waiting, and each one allowed
        // is read into the app's file system. { read, refused, waiting }: waiting are those the browser didn't ask for
        // (it wants another click).
        async allow() {
            const result = { read: [], refused: [], waiting: [] };
            const asked = pending;
            pending = [];
            for (const r of asked) {
                let state;
                try {
                    state = await r.handle.requestPermission({ mode: "read" });
                } catch (error) {
                    state = error?.name === "SecurityError" ? "waiting" : "denied";
                }
                if (state === "waiting") {
                    pending.push(r);
                    result.waiting.push(r.path);
                    continue;
                }
                if (state !== "granted") {
                    result.refused.push(r.path);
                    continue;
                }
                try {
                    const folder = await read(r);
                    const FS = fs();
                    if (FS) {
                        writeFolder(FS, r.path, folder.files);
                    }
                    active.set(r.path, { handle: r.handle, signature: signatureOf(folder.files) });
                    result.read.push(r.path + " (" + folder.files.length + " files)");
                } catch (error) {
                    log.warn?.("[js] the folder " + r.path + " can't be read:", error?.name ?? error);
                    result.refused.push(r.path);
                }
            }
            return result;
        },

        // The folder button of a row of Preferences > Folders (kind: "templates", "plugins"...): the browser's folder
        // picker, starting where the last folder of that kind is; the folder read into the app's file system and kept.
        // Resolves to its path in the app, or "" (cancelled, a kind not read yet, no folder picker in this browser).
        async pick(kind) {
            if (!canPickKind(kind) || !canPickFolders(win)) {
                return "";
            }
            const previous = records.filter((r) => r.kind === kind).sort((a, b) => (b.keptAt ?? 0) - (a.keptAt ?? 0))[0];
            let handle;
            try {
                handle = await win.showDirectoryPicker({ id: "folders-" + kind, mode: "read", startIn: previous?.handle ?? "documents" });
            } catch (error) {
                if (!isCancel(error)) {
                    log.warn?.("[js] the folder picker failed:", error?.name ?? error);
                }
                return "";
            }
            const path = computerFolderPath(kind, handle.name);
            // Item 2e5b2: a folder where dialogs start is not read (the desktop app doesn't read it either)
            let folder = { files: [], bytes: 0 };
            if (READ_KINDS.has(kind)) {
                try {
                    folder = await read({ path, handle });
                } catch (error) {
                    log.warn?.("[js] the folder picked can't be read:", error?.name ?? error);
                    return "";
                }
                const FS = fs();
                if (FS) {
                    writeFolder(FS, path, folder.files);
                }
                active.set(path, { handle, signature: signatureOf(folder.files) });
            }
            const record = { path, kind, name: handle.name, handle, keptAt: now() };
            records = records.filter((r) => r.path !== path).concat([record]);
            pending = pending.filter((r) => r.path !== path);
            try {
                await store.put(record);
                try {
                    await globalThis.navigator?.storage?.persist?.();
                } catch (error) {
                    // not available
                }
            } catch (error) {
                log.warn?.("[js] the folder is not kept after this visit:", path, error);
            }
            log.log?.("[js] folder picked for " + kind + ": " + path + (READ_KINDS.has(kind)
                ? ", " + folder.files.length + " files, " + folder.bytes + " bytes" : ", where the file dialogs start (not read)"));
            return path;
        },

        // Item 2e5b2: the handle of the folder a dialog of the app starts in, when that folder (dir, as the app gives
        // it) is one of the computer kept here; null otherwise (the page's own place: Documents, or where the browser
        // remembers). A picker's startIn with a handle starts in that folder, before any folder the browser remembers.
        startInFor(dir) {
            const path = trimmed(dir);
            if (!path || kindOfPath(path) === null) {
                return null;
            }
            const record = records.find((r) => r.path === path && r.handle);
            return record ? record.handle : null;
        },

        // Item 2e5b2: where File > Open starts, by the kept MuseScore4.ini (for the page's own Open button, which is
        // File > Open outside the app): the handle, or null
        openStartIn() {
            return this.startInFor(openProjectsDir(settingsText()));
        },

        // When the page comes back (the user may have changed a folder in the system's file manager meanwhile): each
        // folder in the app's file system this visit that changed since it was read is read again, as the desktop app
        // finds the folder as it is on the disk whenever it reads it (New score lists the templates each time it opens;
        // "Reload plugins" lists the plugins again). Only the files change: the app is not told, as the desktop app is
        // not. A folder gone leaves an empty folder. Resolves to the paths read again; one call at a time.
        refresh() {
            if (refreshing) {
                return refreshing;
            }
            refreshing = (async () => {
                const changed = [];
                const FS = fs();
                if (!FS) {
                    return changed;
                }
                for (const [path, a] of [...active]) {
                    let state = "granted";
                    try {
                        state = (await a.handle.queryPermission?.({ mode: "read" })) ?? "granted";
                    } catch (error) {
                        state = "prompt";
                    }
                    if (state !== "granted") {
                        continue;
                    }
                    let files = [];
                    try {
                        const now = await readFolder(a.handle, limits, { contents: false });
                        if (signatureOf(now.files) === a.signature) {
                            continue;
                        }
                        files = (await read({ path, handle: a.handle })).files;
                    } catch (error) {
                        if (a.signature === "") {
                            continue;
                        }
                        log.warn?.("[js] the folder " + path + " can't be read:", error?.name ?? error);
                    }
                    try {
                        writeFolder(FS, path, files);
                        a.signature = signatureOf(files);
                        changed.push(path + " (" + files.length + " files)");
                    } catch (error) {
                        log.warn?.("[js] could not write the folder", path, error);
                    }
                }
                return changed;
            })().finally(() => {
                refreshing = null;
            });
            return refreshing;
        },
    };
}
