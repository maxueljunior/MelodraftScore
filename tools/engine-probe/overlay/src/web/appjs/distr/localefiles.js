// parity overlay: the app's translations, for the user's language.
//
// The desktop app shows its texts through the translation of the language set in Preferences, or of
// the system's language ("system", the default): on an English (United States) system it loads
// locale/musescore_en_US.qm and locale/instruments_en_US.qm, which turn source texts such as
// "32 measure(s)" into "32 measures" (LanguagesService, src/framework/languages). The web app runs
// the same LanguagesService, which reads languages.json and the .qm files of one language from
// /files/share/locale when it starts. They are downloaded here, before the app's main(), and only
// for the language the app will pick, so a visit downloads one language and not all of them.
//
// The choice is the one LanguagesService::effectiveLanguageCode makes; the system's languages are
// the browser's (navigator.languages), as Qt for WebAssembly gives them to QLocale::system(), with the
// forms that QLocale::uiLanguages() adds to them (qtlocale.js, item 7f: Safari's ["de-DE"] is German).

import { KEPT_DIRS, STORAGE_PREFIX } from "./keptfiles.js";
import { systemUiLanguages } from "./qtlocale.js";

export const LOCALE_DIR = "/files/share/locale";
export const LANGUAGE_RESOURCE_NAMES = ["musescore", "instruments"];
export const SYSTEM_LANGUAGE_CODE = "system";
export const PLACEHOLDER_LANGUAGE_CODE = "en@placeholder";
export const SETTINGS_INI = KEPT_DIRS[0] + "/MuseScore4.ini";

const SPECIAL_CASES = {
    ca_valencia: "ca@valencia",
    ca_ES_valencia: "ca@valencia",
    en_AU: "en_GB",
    en_NZ: "en_GB",
    en: "en_US",
    hi: "hi_IN",
    mn: "mn_MN",
    zh: "zh_CN",
};

// The "language" key of MuseScore4.ini (LanguagesConfiguration's Settings::Key("languages", "language")),
// or "system" when it is not there. The first part of a Settings::Key is the module's name, not a section:
// Settings writes QSettings key "language", which has no "/", so QSettings puts it in "[General]"
// (item 2e; item 5f looked for a "[languages]" section, which the app never writes).
export function iniLanguage(iniText) {
    if (typeof iniText !== "string") {
        return SYSTEM_LANGUAGE_CODE;
    }
    let section = "";
    for (const rawLine of iniText.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (line.startsWith("[") && line.endsWith("]")) {
            section = line.slice(1, -1).trim();
            continue;
        }
        if (section !== "General") {
            continue;
        }
        const eq = line.indexOf("=");
        if (eq < 0 || line.slice(0, eq).trim() !== "language") {
            continue;
        }
        let value = line.slice(eq + 1).trim();
        if (value.length >= 2 && value.startsWith("\"") && value.endsWith("\"")) {
            value = value.slice(1, -1);
        }
        return value || SYSTEM_LANGUAGE_CODE;
    }
    return SYSTEM_LANGUAGE_CODE;
}

// LanguagesService::effectiveLanguageCode: the language whose files the app loads, or "" for none.
// `languages` is the set of codes in languages.json.
export function effectiveLanguageCode(languageCode, languages, systemLanguages) {
    const code = String(languageCode ?? "").replace(/-/g, "_");

    const tryCode = (c) => {
        if (languages.has(c)) {
            return c;
        }
        return Object.prototype.hasOwnProperty.call(SPECIAL_CASES, c) ? SPECIAL_CASES[c] : "";
    };

    if (code === "" || code === SYSTEM_LANGUAGE_CODE) {
        // QLocale::system().uiLanguages(): the browser's languages, with the forms Qt adds to each (item 7f)
        for (const system of systemUiLanguages(systemLanguages ?? [])) {
            let c = String(system).replace(/-/g, "_");
            if (c === "sv_SE") {
                c = "sv"; // Swedish (Modern) over Swedish (Traditional), as the app prefers
            }
            c = tryCode(c);
            if (c) {
                return c;
            }
        }
        return "";
    }

    if (code === PLACEHOLDER_LANGUAGE_CODE) {
        return code;
    }

    return tryCode(code);
}

function readKeptSettings(storage) {
    try {
        return storage ? storage.getItem(STORAGE_PREFIX + SETTINGS_INI) : null;
    } catch (error) {
        return null;
    }
}

async function fetchFile(fetchFn, url) {
    const response = await fetchFn(url);
    if (!response.ok) {
        throw new Error("HTTP " + response.status + " for " + url);
    }
    return { data: new Uint8Array(await response.arrayBuffer()), modified: lastModifiedOf(response) };
}

async function fetchBytes(fetchFn, url) {
    return (await fetchFile(fetchFn, url)).data;
}

// A response's Last-Modified as milliseconds, or 0 when it has none. Item 7f3: the app's .qm files get the time of the
// site's copy, as the desktop's installed files have the time of the installation; LanguagesService loads a file the
// user downloaded ("Check for language updates", languageupdates.js) instead, when that one is newer.
export function lastModifiedOf(response) {
    const value = response?.headers?.get?.("Last-Modified");
    const time = value ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? time : 0;
}

// The .qm files of one language, as LanguagesService::loadLanguage finds them: every file of the
// folder whose name ends with "_<code>.qm" (musescore_, instruments_, and Qt's qt_ and qtbase_).
// `folderFiles` is files.json, the list of the folder's .qm files that the build writes (item 2e);
// without it, the two resources the app needs.
export function languageFileNames(code, folderFiles) {
    const suffix = "_" + code + ".qm";
    if (Array.isArray(folderFiles)) {
        return folderFiles.filter((name) => typeof name === "string" && name.endsWith(suffix));
    }
    return LANGUAGE_RESOURCE_NAMES.map((resource) => resource + suffix);
}

async function fetchFolderFiles(fetchFn, baseUrl) {
    try {
        const list = JSON.parse(new TextDecoder().decode(await fetchBytes(fetchFn, baseUrl + "files.json")));
        return Array.isArray(list) ? list : null;
    } catch (error) {
        return null;
    }
}

// Downloads languages.json and the .qm files of the language the app will pick. Never throws: on any
// failure the app starts with what was downloaded, and shows its source texts without a language.
// Returns { code, files: [{ path, data }], errors: [string] }.
export async function fetchLocaleFiles({ fetch: fetchFn, storage, systemLanguages, baseUrl = "locale/" }) {
    const result = { code: "", files: [], errors: [] };

    const folderFilesPromise = fetchFolderFiles(fetchFn, baseUrl);
    let languagesJson;
    try {
        languagesJson = await fetchBytes(fetchFn, baseUrl + "languages.json");
    } catch (error) {
        result.errors.push(String(error));
        return result;
    }
    result.files.push({ path: LOCALE_DIR + "/languages.json", data: languagesJson });

    let languages;
    try {
        languages = new Set(Object.keys(JSON.parse(new TextDecoder().decode(languagesJson))));
    } catch (error) {
        result.errors.push("languages.json: " + error);
        return result;
    }

    const setting = iniLanguage(readKeptSettings(storage));
    result.code = effectiveLanguageCode(setting, languages, systemLanguages);
    if (!result.code) {
        return result;
    }

    const names = languageFileNames(result.code, await folderFilesPromise);
    const downloads = await Promise.allSettled(names.map((name) => fetchFile(fetchFn, baseUrl + encodeURIComponent(name))));
    downloads.forEach((download, i) => {
        if (download.status === "fulfilled") {
            result.files.push({ path: LOCALE_DIR + "/" + names[i], data: download.value.data, modified: download.value.modified });
        } else {
            result.errors.push(String(download.reason));
        }
    });
    return result;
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

// Writes the downloaded files into Emscripten's file system, before the app's main(); a .qm file with the site's time
// of change (item 7f3)
export function writeLocaleFiles(FS, files) {
    const written = [];
    for (const file of files) {
        makeDirs(FS, file.path.slice(0, file.path.lastIndexOf("/")));
        FS.writeFile(file.path, file.data);
        if (Number.isFinite(file.modified) && typeof FS.utime === "function") {
            FS.utime(file.path, file.modified, file.modified);
        }
        written.push(file.path);
    }
    return written;
}
