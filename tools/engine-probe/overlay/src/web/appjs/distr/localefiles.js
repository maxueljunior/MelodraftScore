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
// the browser's (navigator.languages), as Qt for WebAssembly gives them to QLocale::system().

import { KEPT_DIRS, STORAGE_PREFIX } from "./keptfiles.js";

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

// The "language" key of the "[languages]" section of MuseScore4.ini (LanguagesConfiguration), or
// "system" when it is not there.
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
        if (section !== "languages") {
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
        for (const system of systemLanguages ?? []) {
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

async function fetchBytes(fetchFn, url) {
    const response = await fetchFn(url);
    if (!response.ok) {
        throw new Error("HTTP " + response.status + " for " + url);
    }
    return new Uint8Array(await response.arrayBuffer());
}

// Downloads languages.json and the .qm files of the language the app will pick. Never throws: on any
// failure the app starts with what was downloaded, and shows its source texts without a language.
// Returns { code, files: [{ path, data }], errors: [string] }.
export async function fetchLocaleFiles({ fetch: fetchFn, storage, systemLanguages, baseUrl = "locale/" }) {
    const result = { code: "", files: [], errors: [] };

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

    const names = LANGUAGE_RESOURCE_NAMES.map((resource) => resource + "_" + result.code + ".qm");
    const downloads = await Promise.allSettled(names.map((name) => fetchBytes(fetchFn, baseUrl + encodeURIComponent(name))));
    downloads.forEach((download, i) => {
        if (download.status === "fulfilled") {
            result.files.push({ path: LOCALE_DIR + "/" + names[i], data: download.value });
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

// Writes the downloaded files into Emscripten's file system, before the app's main().
export function writeLocaleFiles(FS, files) {
    const written = [];
    for (const file of files) {
        makeDirs(FS, file.path.slice(0, file.path.lastIndexOf("/")));
        FS.writeFile(file.path, file.data);
        written.push(file.path);
    }
    return written;
}
