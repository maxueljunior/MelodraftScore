// parity overlay: the app's settings, kept between visits.
//
// The desktop app keeps its settings in MuseScore4.ini (QSettings, IniFormat), and they are there on
// the next start. In the browser the app writes the same file, at the same place under its home
// directory, but into Emscripten's in-memory file system, which is gone when the page is reloaded.
// So the files of that directory are copied to the browser's localStorage whenever the app changes
// them, and written back into the file system before the app starts.
//
// localStorage, and not IndexedDB, because it is synchronous: a copy made just before the page
// closes is not lost half way, and the file is small (a few KB). Qt offers the same storage for
// settings (QSettings::WebLocalStorageFormat), but the file stays an INI file here, as on the desktop.

import { RECENT_FILES_JSON } from "./keptscores.js";

// Where the app keeps its workspaces in the browser (item 2f6): userAppDataPath() + "/workspaces", as on the
// desktop (%LOCALAPPDATA%/MuseScore/MuseScore4/workspaces); the app writes them there with Qt's file
// classes (src/framework/workspace/internal/webworkspacefiles.h).
export const WORKSPACES_DIR = "/files/data/workspaces";

// The MIDI mappings of Preferences > MIDI mappings (item 2e4c): userAppDataPath() + "/midi_mappings.xml", as on the
// desktop (%LOCALAPPDATA%/MuseScore/MuseScore4/midi_mappings.xml); the app writes it there with Qt's file classes
// (src/framework/midiremote/internal/midiremote.cpp).
export const MIDI_MAPPINGS_XML = "/files/data/midi_mappings.xml";

// The shortcuts of Preferences > Shortcuts (item 2e5a): userAppDataPath() + "/shortcuts.xml", as on the desktop
// (%LOCALAPPDATA%/MuseScore/MuseScore4/shortcuts.xml); the app writes it there with Qt's file classes on OK and on
// Import, and removes it on Reset preferences (src/framework/shortcuts/internal/shortcutsregister.cpp).
export const SHORTCUTS_XML = "/files/data/shortcuts.xml";

// The plugins enabled on the Home page's Plugins section (item 2i4): userAppDataPath() + "/extensions/config.json", as
// on the desktop (%LOCALAPPDATA%/MuseScore/MuseScore4/extensions/config.json); the app writes it there with Qt's file
// classes when a plugin is enabled or disabled (src/framework/extensions/internal/extensionsconfiguration.cpp).
export const EXTENSIONS_CONFIG_JSON = "/files/data/extensions/config.json";

// The settings directory, the list of recent files (File > Open recent; see keptscores.js), the
// workspaces (the open panels, the palettes and the toolbars), the MIDI mappings, the shortcuts and the plugins'
// configuration. A path here is a directory, whose files are all kept, or one file.
export const KEPT_DIRS = ["/home/web_user/.config/MuseScore", RECENT_FILES_JSON, WORKSPACES_DIR, MIDI_MAPPINGS_XML, SHORTCUTS_XML,
    EXTENSIONS_CONFIG_JSON];
export const STORAGE_PREFIX = "kept-file:";

// QSettings locks the file while it writes it (MuseScore4.ini.lock); that one is not a setting.
const isKeptName = (name) => !name.endsWith(".lock");

// A workspace (.mws) is a zip file, not text. localStorage keeps only text, so its bytes are kept in base64,
// after a mark that no text file kept here starts with (an INI or a JSON file).
export const BINARY_MARK = "\u0000base64:";
const isBinaryPath = (path) => path.endsWith(".mws");

function toBase64(bytes) {
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
}

function fromBase64(text) {
    const binary = atob(text);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; ++i) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

// What is kept of a file, and the file again from what is kept
export function keptText(FS, path) {
    if (isBinaryPath(path)) {
        return BINARY_MARK + toBase64(FS.readFile(path));
    }
    return FS.readFile(path, { encoding: "utf8" });
}

export function fileContent(text) {
    return text.startsWith(BINARY_MARK) ? fromBase64(text.slice(BINARY_MARK.length)) : text;
}

const isUnder = (path, dir) => typeof path === "string" && (path === dir || path.startsWith(dir + "/"));

export function keptPaths(storage) {
    const paths = [];
    try {
        for (let i = 0; i < storage.length; ++i) {
            const key = storage.key(i);
            if (key && key.startsWith(STORAGE_PREFIX)) {
                paths.push(key.slice(STORAGE_PREFIX.length));
            }
        }
    } catch (error) {
        // No storage (blocked by the browser): nothing is kept
    }
    return paths;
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

// Writes the kept files into the file system. Called before the app's main(), so the app reads them
// as the desktop app reads its files at start.
export function restoreKeptFiles(FS, storage, dirs = KEPT_DIRS) {
    const restored = [];
    for (const path of keptPaths(storage)) {
        if (!dirs.some((dir) => isUnder(path, dir))) {
            continue;
        }
        let text = null;
        try {
            text = storage.getItem(STORAGE_PREFIX + path);
        } catch (error) {
            text = null;
        }
        if (text === null) {
            continue;
        }
        makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
        FS.writeFile(path, fileContent(text));
        restored.push(path);
    }
    return restored;
}

function listFiles(FS, dir) {
    const files = [];
    try {
        const own = FS.stat(dir);
        if (FS.isFile(own.mode)) {
            return isKeptName(dir) ? [dir] : files;
        }
    } catch (error) {
        return files;
    }
    let names;
    try {
        names = FS.readdir(dir);
    } catch (error) {
        return files;
    }
    for (const name of names) {
        if (name === "." || name === "..") {
            continue;
        }
        const path = dir + "/" + name;
        let stat;
        try {
            stat = FS.stat(path);
        } catch (error) {
            continue;
        }
        if (FS.isDir(stat.mode)) {
            files.push(...listFiles(FS, path));
        } else if (FS.isFile(stat.mode) && isKeptName(name)) {
            files.push(path);
        }
    }
    return files;
}

// Copies the files of the kept directories to storage, and forgets the ones the app removed.
// Returns the paths written and removed.
export function saveKeptFiles(FS, storage, dirs = KEPT_DIRS) {
    const written = [];
    const removed = [];
    const present = new Set();
    for (const dir of dirs) {
        for (const path of listFiles(FS, dir)) {
            present.add(path);
            const text = keptText(FS, path);
            try {
                if (storage.getItem(STORAGE_PREFIX + path) !== text) {
                    storage.setItem(STORAGE_PREFIX + path, text);
                    written.push(path);
                }
            } catch (error) {
                console.warn("[js] could not keep", path, error);
            }
        }
    }
    for (const path of keptPaths(storage)) {
        if (dirs.some((dir) => isUnder(path, dir)) && !present.has(path)) {
            try {
                storage.removeItem(STORAGE_PREFIX + path);
                removed.push(path);
            } catch (error) {
                // nothing to do
            }
        }
    }
    return { written, removed };
}

// Watches the file system calls the app makes on the kept directories (QSettings writes a temporary
// file, closes it and renames it over MuseScore4.ini) and copies the files once that call is over.
// Another tab of the same site changes the same storage: its copy is written into this tab's file
// system, so that this tab's next write, which QSettings merges with what is on disk, keeps it.
export function keepFiles(FS, storage, { dirs = KEPT_DIRS, schedule = (fn) => setTimeout(fn, 0), win = globalThis } = {}) {
    let pending = false;
    let quiet = false;
    const touches = (path) => !quiet && dirs.some((dir) => isUnder(path, dir));
    const changed = () => {
        if (pending) {
            return;
        }
        pending = true;
        schedule(() => {
            pending = false;
            saveKeptFiles(FS, storage, dirs);
        });
    };

    const close = FS.close;
    FS.close = function(stream) {
        const result = close.apply(this, arguments);
        if (stream && touches(stream.path)) {
            changed();
        }
        return result;
    };
    const rename = FS.rename;
    FS.rename = function(oldPath, newPath) {
        const result = rename.apply(this, arguments);
        if (touches(oldPath) || touches(newPath)) {
            changed();
        }
        return result;
    };
    const unlink = FS.unlink;
    FS.unlink = function(path) {
        const result = unlink.apply(this, arguments);
        if (touches(path)) {
            changed();
        }
        return result;
    };

    win?.addEventListener?.("storage", (event) => {
        if (!event.key || !event.key.startsWith(STORAGE_PREFIX)) {
            return;
        }
        const path = event.key.slice(STORAGE_PREFIX.length);
        if (!dirs.some((dir) => isUnder(path, dir))) {
            return;
        }
        quiet = true;
        try {
            if (event.newValue === null) {
                FS.unlink(path);
            } else {
                makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
                FS.writeFile(path, fileContent(event.newValue));
            }
        } catch (error) {
            // the file was not there
        } finally {
            quiet = false;
        }
    });

    return { flush: () => saveKeptFiles(FS, storage, dirs) };
}

// Before item 1e the app downloaded the sound font with Emscripten's fetch, which kept a 51 MB copy
// in the IndexedDB database "emscripten_filesystem". Nothing reads it any more (only that download
// used the database), so its files are cleared. The database itself is left, because the app's
// Emscripten runtime opens it at every start; opening it here when it doesn't exist would create it
// without its object store, so that case is cancelled.
export function forgetOldFetchCopies(idb = globalThis.indexedDB) {
    return new Promise((resolve) => {
        if (!idb) {
            resolve("no IndexedDB");
            return;
        }
        let request;
        try {
            request = idb.open("emscripten_filesystem");
        } catch (error) {
            resolve("not opened");
            return;
        }
        request.onupgradeneeded = () => request.transaction.abort();
        request.onerror = (event) => {
            event?.preventDefault?.();
            resolve("none");
        };
        request.onsuccess = () => {
            const db = request.result;
            if (!db.objectStoreNames.contains("FILES")) {
                db.close();
                resolve("no files");
                return;
            }
            const tx = db.transaction("FILES", "readwrite");
            tx.objectStore("FILES").clear();
            tx.oncomplete = () => {
                db.close();
                resolve("cleared");
            };
            tx.onerror = tx.onabort = () => {
                db.close();
                resolve("not cleared");
            };
        };
    });
}
