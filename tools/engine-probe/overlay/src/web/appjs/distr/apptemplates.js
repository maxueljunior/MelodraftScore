// parity overlay (item 2j of docs/PARIDADE.md): the app's score templates, downloaded when the app first needs them.
//
// The desktop installs its templates next to the app (C:\Program Files\MuseScore 4\templates: categories.json, the 41
// templates of File > New > Create from template, each an uncompressed score folder, My_First_Score.mscx and six
// drumset files; 254 files, 6 MB) and reads them from appTemplatesPath(). The web build doesn't embed them: they are
// on the site in one file, templates/templates.json (make-templates.mjs, about 420 KB with Brotli), and when the app
// first needs them (the New score dialog opens, or a score of that folder is opened) it asks the page
// (Module.loadAppTemplates, TemplatesRepository::requestAppTemplates); the page downloads the file, writes every
// template where the app looks (TEMPLATES_DIR, categories.json last: the app takes it as the sign that they are
// there) and tells the app, which reads them as the desktop does.

// ProjectConfiguration::appTemplatesPath(): appDataPath() + "/templates", and on the web appDataPath() is "/files/share"
export const TEMPLATES_DIR = "/files/share/templates";
export const TEMPLATES_URL = "templates/templates.json";
// Written last (TemplatesRepository::appTemplatesReady looks for it)
export const READY_FILE = "categories.json";

// A path the page may write: relative, inside the folder, made of plain names
export function isTemplatePath(path) {
    if (typeof path !== "string" || !path || path.startsWith("/") || path.includes("\\")) {
        return false;
    }
    return path.split("/").every((part) => part && part !== "." && part !== ".." && !/[\u0000-\u001f]/.test(part));
}

// The bytes of an entry of templates.json: { path, text } (UTF-8) or { path, base64 }
export function entryBytes(entry) {
    if (typeof entry.text === "string") {
        return new TextEncoder().encode(entry.text);
    }
    if (typeof entry.base64 === "string") {
        const binary = atob(entry.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
            bytes[i] = binary.charCodeAt(i);
        }
        return bytes;
    }
    throw new Error("an entry with no content: " + entry.path);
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

function exists(FS, path) {
    try {
        return FS.analyzePath(path).exists;
    } catch (error) {
        return false;
    }
}

// Writes the templates of templates.json into dir, READY_FILE last; returns the paths written
export function writeTemplates(FS, files, dir = TEMPLATES_DIR) {
    const entries = files.filter((entry) => entry && isTemplatePath(entry.path));
    entries.sort((a, b) => (a.path === READY_FILE) - (b.path === READY_FILE));
    const written = [];
    for (const entry of entries) {
        const path = dir + "/" + entry.path;
        makeDirs(FS, path.slice(0, path.lastIndexOf("/")));
        FS.writeFile(path, entryBytes(entry));
        written.push(path);
    }
    return written;
}

// fetch: the browser's fetch; fs(): Emscripten's FS once the app has one (null before). load() downloads and writes
// the templates once per visit (again after a failure) and resolves to { ok, written: [paths], error }
export function createAppTemplates({ fetch: fetchFn, fs, url = TEMPLATES_URL, dir = TEMPLATES_DIR }) {
    let pending = null;

    const doLoad = async () => {
        const FS = fs();
        if (!FS) {
            return { ok: false, written: [], error: "no file system yet" };
        }
        if (exists(FS, dir + "/" + READY_FILE)) {
            return { ok: true, written: [], error: "" };
        }
        let files;
        try {
            const response = await fetchFn(url);
            if (!response.ok) {
                throw new Error("HTTP " + response.status + " for " + url);
            }
            files = (await response.json()).files;
            if (!Array.isArray(files) || !files.some((entry) => entry && entry.path === READY_FILE)) {
                throw new Error("no " + READY_FILE + " in " + url);
            }
        } catch (error) {
            return { ok: false, written: [], error: String(error) };
        }
        if (exists(FS, dir + "/" + READY_FILE)) {
            return { ok: true, written: [], error: "" };
        }
        try {
            return { ok: true, written: writeTemplates(FS, files, dir), error: "" };
        } catch (error) {
            return { ok: false, written: [], error: String(error) };
        }
    };

    const load = () => {
        if (!pending) {
            pending = doLoad().then((result) => {
                if (!result.ok) {
                    pending = null; // the next request tries again
                }
                return result;
            });
        }
        return pending;
    };

    return { load };
}
