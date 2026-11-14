// parity overlay (item 7f3 of docs/PARIDADE.md): Edit > Preferences > General > "Check for language updates".
//
// The desktop's button downloads, from the address of its languages.cfg (http://extensions.musescore.org/4.7/languages/,
// Muse Group's server), the list of the newest translations, details.json, and, when the SHA-1 of the language's
// musescore_ or instruments_ file differs from the list's, the language's zip, locale_<code>.zip, whose .qm files it
// writes into the user's folder (%LOCALAPPDATA%/MuseScore/MuseScore4/locale); at the next start, a file there newer than
// the installed one is loaded instead (LanguagesService). That server answers on plain http only and without CORS
// headers, so a page of another site can't read it: the page asks its own server for the same file (languages/<name>,
// languagesproxy.mjs in serve.mjs, which fetches it from the same address), writes the answer into Emscripten's file
// system at the path the app gives, and tells the app (Module.loadLanguageFile, LanguagesService on the web).
//
// The files the app then writes into its user folder (userAppDataPath() + "/locale", /files/data/locale on the web) are
// kept here, in IndexedDB (a language is about 1 MB, more than localStorage holds), with the time they were written, and
// put back before the next start with that time, so the app's rule (the newer file wins) picks them as on the desktop.
// The app's own files get the time of the site's copy (its Last-Modified), as the installed files have the time of the
// installation: a site published later than a download brings its own files back, as a newer installation does.

import { LOCALE_DIR, lastModifiedOf } from "./localefiles.js";

// languages.cfg's server_url, and the site's path for it (serve.mjs)
export const LANGUAGES_UPSTREAM = "http://extensions.musescore.org/4.7/languages/";
export const LANGUAGES_SITE_DIR = "languages/";

// The two kinds of file of that folder the app asks for: the list, and a language's zip ("ca@valencia", "uz@Latn",
// "sr_RS", "zh_HK"...)
export const LANGUAGE_FILE_NAME = /^(details\.json|locale_[A-Za-z]{2,3}(_[A-Za-z]{2,4})?(@[A-Za-z]+)?\.zip)$/;

// Where the app writes the downloaded files: LanguagesConfiguration::languagesUserAppDataPath()
export const USER_LOCALE_DIR = "/files/data/locale";

const QM_NAME = /^[A-Za-z0-9_@]+\.qm$/;

// The address the page fetches for one of the app's: the site's copy for that folder's files, null otherwise
export function siteUrlOf(url) {
    if (typeof url !== "string" || !url.startsWith(LANGUAGES_UPSTREAM)) {
        return null;
    }
    const name = url.slice(LANGUAGES_UPSTREAM.length);
    return LANGUAGE_FILE_NAME.test(name) ? LANGUAGES_SITE_DIR + name : null;
}

// The site's copy of one of the app's own .qm files, for a path of the app's locale folder; null for any other path
export function appFileUrlOf(path) {
    if (typeof path !== "string" || !path.startsWith(LOCALE_DIR + "/")) {
        return null;
    }
    const name = path.slice(LOCALE_DIR.length + 1);
    return QM_NAME.test(name) ? "locale/" + encodeURIComponent(name) : null;
}

// The file's size, for the progress the app shows: the site's server says it in X-File-Size, which a proxy that
// compresses the answer leaves (it drops Content-Length then)
function totalOf(response) {
    const headers = response?.headers;
    const size = Number(headers?.get?.("X-File-Size") || headers?.get?.("Content-Length") || 0);
    return Number.isFinite(size) && size > 0 ? size : 0;
}

// The body's bytes, with onProgress(current, total) as they come
async function readBody(response, onProgress) {
    const total = totalOf(response);
    const reader = response.body?.getReader?.();
    if (!reader) {
        const bytes = new Uint8Array(await response.arrayBuffer());
        onProgress?.(bytes.length, total || bytes.length);
        return bytes;
    }
    const chunks = [];
    let current = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done) {
            break;
        }
        chunks.push(value);
        current += value.length;
        onProgress?.(current, Math.max(total, current));
    }
    const bytes = new Uint8Array(current);
    let at = 0;
    for (const chunk of chunks) {
        bytes.set(chunk, at);
        at += chunk.length;
    }
    return bytes;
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

// Sets a file's time of change (QFileInfo::lastModified), in milliseconds
export function setModified(FS, path, modified) {
    if (typeof FS.utime === "function" && Number.isFinite(modified)) {
        FS.utime(path, modified, modified);
    }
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

export const DB_NAME = "kept-language-files";
const STORE_NAME = "files";

// The kept files: { list(), put(record) }, a record being { path, data (Uint8Array), modified (ms) }. Calls reject when
// IndexedDB can't be opened (blocked by the browser); a downloaded language then lasts for the visit only.
export function openLanguageStore(idb = globalThis.indexedDB) {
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
    };
}

// fetch: the browser's fetch; fs(): Emscripten's FS once the app has one (null before); store: openLanguageStore()
export function createLanguageUpdates({ fetch: fetchFn, fs, store, log = console }) {
    // One file the app asks for. url: an address of languages.cfg's folder (written at a path under /tmp), or "" for
    // the site's copy of the app's own file at path (in the app's locale folder, with the site's time of change).
    // Resolves to { ok, bytes, error }.
    const load = async (url, path, onProgress) => {
        let siteUrl;
        let appFile = false;
        if (url) {
            siteUrl = siteUrlOf(url);
            if (!siteUrl) {
                return { ok: false, bytes: 0, error: "not a file of languages.cfg's folder: " + url };
            }
            if (typeof path !== "string" || !path.startsWith("/tmp/")) {
                return { ok: false, bytes: 0, error: "not a path for a downloaded file: " + path };
            }
        } else {
            siteUrl = appFileUrlOf(path);
            appFile = true;
            if (!siteUrl) {
                return { ok: false, bytes: 0, error: "not a file of the app's locale folder: " + path };
            }
        }
        const FS = fs();
        if (!FS) {
            return { ok: false, bytes: 0, error: "no file system yet" };
        }
        let bytes;
        let modified = 0;
        try {
            const response = await fetchFn(siteUrl, { cache: "no-cache" });
            if (!response.ok) {
                throw new Error("HTTP " + response.status + " for " + siteUrl);
            }
            modified = lastModifiedOf(response);
            bytes = await readBody(response, appFile ? null : onProgress);
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
        try {
            makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
            FS.writeFile(path, bytes);
            if (appFile) {
                setModified(FS, path, modified);
            }
            return { ok: true, bytes: bytes.length, error: "" };
        } catch (error) {
            return { ok: false, bytes: 0, error: String(error) };
        }
    };

    // The files the app wrote into its user folder (unpackAndWriteLanguage): kept, with their time of change
    const keep = async (paths) => {
        const FS = fs();
        const kept = [];
        for (const path of paths ?? []) {
            if (typeof path !== "string" || !path.startsWith(USER_LOCALE_DIR + "/") || !FS) {
                continue;
            }
            try {
                const data = FS.readFile(path);
                const modified = FS.stat(path).mtime;
                const time = modified instanceof Date ? modified.getTime() : Number(modified);
                await store.put({ path, data, modified: Number.isFinite(time) ? time : Date.now() });
                kept.push(path);
            } catch (error) {
                log.warn?.("[js] the downloaded language file is not kept after this visit:", path, error);
            }
        }
        if (kept.length) {
            try {
                // Asks the browser not to clear the kept files under storage pressure. It may refuse.
                await globalThis.navigator?.storage?.persist?.();
            } catch (error) {
                // not available
            }
        }
        return kept;
    };

    // The kept files, to put back before the app starts: [{ path, data, modified }]
    const restore = async () => {
        let records = [];
        try {
            records = await store.list();
        } catch (error) {
            log.warn?.("[js] the downloaded language files can't be read:", error);
            return [];
        }
        return records.filter((r) => r && typeof r.path === "string" && r.path.startsWith(USER_LOCALE_DIR + "/") && r.data)
            .map((r) => ({ path: r.path, data: r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data), modified: r.modified }));
    };

    return { load, keep, restore };
}

// Writes the kept files into the file system, with their time of change. Called before the app's main().
export function writeKeptLanguageFiles(FS, files) {
    const written = [];
    for (const { path, data, modified } of files) {
        try {
            makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
            FS.writeFile(path, data);
            setModified(FS, path, modified);
            written.push(path);
        } catch (error) {
            console.warn("[js] could not put back the downloaded language file", path, error);
        }
    }
    return written;
}
