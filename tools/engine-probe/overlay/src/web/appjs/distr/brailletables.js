// parity overlay (item 2e3e of docs/PARIDADE.md): the braille tables, downloaded when the app needs one.
//
// Preferences > Braille > "Braille table for lyrics" lists 194 tables, and the desktop installs all of them (421
// files with the tables they include, 12 MB) in its tables folder, which liblouis reads with fopen. The web build
// embeds only the 22 files of the default settings (EMBEDDED_TABLES, src/app/exported_functions.cmake); the others
// are on the site, in braille-tables/ (make-braille-tables.mjs), with tables.json, which gives each file's own
// includes. When the app needs a table it doesn't have (NotationBraille::updateTableForLyricsFromPreferences, at
// start and when the choice changes), it asks the page (Module.loadBrailleTable); the page downloads the table and
// what it includes, writes them where the app looks (TABLES_DIR), and tells the app, which then uses it as the
// desktop does when the choice changes.

// NotationBraille::tablesDefaultDirPath(): appDataPath() + "tables", and on the web appDataPath() is "/files/share",
// with no slash at the end
export const TABLES_DIR = "/files/sharetables";
export const TABLES_URL = "braille-tables/";

// The files src/app/exported_functions.cmake embeds in the build (PARITY_BRAILLE_TABLES): already in the file
// system, written by the module's own loader, so never written again here
export const EMBEDDED_TABLES = new Set([
    "ascii-to-unicode.dis", "ascii-us-patterns.cti", "braille-patterns.cti", "en-chardefs.cti", "en-ueb-chardefs.uti",
    "en-ueb-g1.ctb", "en-ueb-math.ctb", "en-us-compbrl.uti", "en-us-emphasis.uti", "en-us-g1.ctb", "en-us-g2.ctb",
    "en-us-symbols.mus", "latinLetterDef6Dots.uti", "latinUppercaseComp6.uti", "litdigits6Dots.uti",
    "loweredDigits6Dots.uti", "smufl-symbols.mus", "spaces.uti", "text_nabcc.dis", "unicode-to-ascii.dis",
    "unicode-without-blank.dis", "unicode.dis",
]);

// The file of an entry of the list, as NotationBraille::updateTableForLyricsFromPreferences reads it: the text
// between "[" and "]" ("Portuguese contracted braille [pt.tbl]" is pt.tbl); "" for none
export function tableFileOf(entry) {
    const text = String(entry ?? "");
    const start = text.indexOf("[");
    const end = text.indexOf("]");
    if (start < 0 || end < 0 || end <= start + 1) {
        return "";
    }
    return text.slice(start + 1, end);
}

// A file name the page may ask the site for: one name in the tables' folder, nothing else
export function isTableName(name) {
    return typeof name === "string" && /^[A-Za-z0-9_][A-Za-z0-9_.+-]*$/.test(name) && !name.includes("..");
}

// The table and every file it includes, the included first and the table last (once each), from tables.json's
// "includes"; a cycle is followed once
export function tableClosure(name, includes) {
    const out = [];
    const seen = new Set();
    const visit = (file) => {
        if (seen.has(file)) {
            return;
        }
        seen.add(file);
        for (const included of (includes && includes[file]) || []) {
            visit(included);
        }
        out.push(file);
    };
    visit(name);
    return out;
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

// fetch: the browser's fetch; fs(): Emscripten's FS once the app has one (null before)
export function createBrailleTables({ fetch: fetchFn, fs, baseUrl = TABLES_URL, dir = TABLES_DIR }) {
    let manifestPromise = null;
    const pending = new Map();

    const manifest = () => {
        if (!manifestPromise) {
            manifestPromise = fetchFn(baseUrl + "tables.json").then((response) => {
                if (!response.ok) {
                    throw new Error("HTTP " + response.status + " for " + baseUrl + "tables.json");
                }
                return response.json();
            });
            // a failure is not kept: the next request tries again
            manifestPromise.catch(() => { manifestPromise = null; });
        }
        return manifestPromise;
    };

    const fetchBytes = async (name) => {
        const response = await fetchFn(baseUrl + encodeURIComponent(name));
        if (!response.ok) {
            throw new Error("HTTP " + response.status + " for " + baseUrl + name);
        }
        return new Uint8Array(await response.arrayBuffer());
    };

    // Downloads and writes the table and what it includes. Resolves to { ok, written: [paths], error }; ok means
    // every file is in the file system now (written: those that were not)
    const doLoad = async (name) => {
        const FS = fs();
        if (!FS) {
            return { ok: false, written: [], error: "no file system yet" };
        }
        if (!isTableName(name)) {
            return { ok: false, written: [], error: "not a table name: " + name };
        }
        let files;
        try {
            const m = await manifest();
            if (!Array.isArray(m.files) || !m.files.includes(name)) {
                return { ok: false, written: [], error: "not on the site: " + name };
            }
            files = tableClosure(name, m.includes).filter((f) => isTableName(f));
        } catch (error) {
            return { ok: false, written: [], error: String(error) };
        }
        const needed = files.filter((f) => !EMBEDDED_TABLES.has(f) && !exists(FS, dir + "/" + f));
        let data;
        try {
            data = await Promise.all(needed.map(fetchBytes));
        } catch (error) {
            return { ok: false, written: [], error: String(error) };
        }
        // The included first and the table last: the app looks for the table's own file
        makeDirs(FS, dir);
        const written = [];
        needed.forEach((f, i) => {
            const path = dir + "/" + f;
            if (!exists(FS, path)) {
                FS.writeFile(path, data[i]);
                written.push(path);
            }
        });
        return { ok: true, written, error: "" };
    };

    const load = (name) => {
        if (!pending.has(name)) {
            const p = doLoad(name).finally(() => pending.delete(name));
            pending.set(name, p);
        }
        return pending.get(name);
    };

    return { manifest, load };
}
