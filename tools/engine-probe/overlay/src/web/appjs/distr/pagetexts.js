// parity overlay (item 7f2 of docs/PARIDADE.md): the page's own texts, in the app's language.
//
// The page has texts the desktop app doesn't: its bar (Open score, Add SoundFont, the link to the source code),
// its status messages, the notices of a phone held sideways and of the graphics the browser took, and the names of
// the bar's chevrons. The user decided on 2026-11-13 that they are translated into the app's 71 languages, written
// without a review by speakers of each, and shown in the language the app picks: the one set in Preferences >
// General, or the system's (the browser's) by Qt's rule, as LanguagesService::effectiveLanguageCode picks it
// (localefiles.js). As there, the language changes when the page is loaded again, as the app's needs a restart.
//
// The English texts are PAGE_TEXTS, by id. The translations are the site's locale/page_<code>.json, one file per
// language, { id: text }, downloaded only for the language picked, as the app's .qm files are. "%1", "%2"... are
// replaced by the arguments, as QString::arg does. An id a file lacks, or a file that can't be read, is English.
//
// The texts that are the app's own (the names of the file types in the open and save pickers, which the desktop's
// dialogs show) are not here: the page asks the app for them (appText, by _parityTranslate), in the same language.

import { effectiveLanguageCode, iniLanguage, SETTINGS_INI } from "./localefiles.js";
import { STORAGE_PREFIX } from "./keptfiles.js";

export const PAGE_TEXTS = {
    // The bar
    openScore: "Open score",
    addSoundFont: "Add SoundFont",
    loading: "Loading...",
    sourceLink: "Source code and licenses (GPL-3.0). Built from MuseScore Studio; not affiliated with Muse Group.",
    scrollLeft: "Scroll the bar left",
    scrollRight: "Scroll the bar right",
    // Lote N of docs/TABLET.md: the name of the ⋯ button of a touch screen, and of the menu it opens
    moreOptions: "More options",
    // A phone held sideways (item 4e), and the graphics the browser took (item 4d)
    turnUpright: "Turn the phone upright: sideways the score has little room.",
    graphicsGone: "The browser stopped drawing the app.",
    saveTheScore: "Save the score",
    loadPageAgain: "Load the page again",
    // The app's start and end
    ready: "Ready. Open a score, or drop one here.",
    couldNotStart: "The app could not start. See the browser console.",
    appStopped: "The app stopped",
    appStoppedWith: "The app stopped: %1",
    closed: "Closed. To quit, close this tab.",
    // Tabs
    openedTabForOther: "Opened a new tab for the other score.",
    tabHasScore: "This tab already has a score. Open the other one in a new tab.",
    openedTab: "Opened a new tab.",
    tabBlocked: "The browser blocked the new tab. Allow pop-ups for this site.",
    // Opening
    opening: "Opening %1...",
    couldNotOpen: "Could not open %1",
    noLongerThere: "%1 is no longer there",
    openName: "Open %1",
    asksBeforeOpening: "The browser asks before opening this file again.",
    notAllowedOpening: "The browser did not allow opening %1",
    // Uncompressed score folders (item 2g)
    folderAsks: "%1 is part of a folder of files: the browser asks for that folder.",
    openFolderOf: "Open the folder of %1",
    needsFolder: "Not opened: %1 needs its folder",
    notInFolder: "%1 is not in the folder %2",
    chooseFolderPlace: "Choose where the folder %1 goes",
    savedAsFolder: "%1 is saved as a folder of files: the browser asks where it goes.",
    saveName: "Save %1",
    asksBeforeWriting: "The browser asks before the page writes to the folder.",
    downloadedNoFolder: "Downloaded %1: this browser can't write a folder",
    // The folders of Preferences > Folders (item 2e5b1)
    allowFolders: "Allow your folders",
    foldersAsk: "The browser asks before the page reads your chosen folders again.",
    // Saving
    saved: "Saved %1",
    notSaved: "Not saved",
    downloaded: "Downloaded %1",
    couldNotSave: "Could not save %1",
    chooseSavePlace: "Choose where to save %1",
    clickBeforeSave: "The browser asks for a click before it shows where to save.",
    // Exporting and printing
    chooseExportPlace: "Choose where to export %1",
    clickBeforeExport: "The browser asks for a click before it shows where to export.",
    exporting: "Exporting...",
    couldNotExport: "Could not export",
    couldNotExportNames: "Could not export %1",
    downloadedFiles: "Downloaded %1 files",
    nothingExported: "Nothing exported",
    nothingExportedSkipped: "Nothing exported: every file was skipped",
    exported: "Exported %1",
    exportedTo: "Exported %1 to %2",
    exportedFiles: "Exported %1 files",
    exportedFilesTo: "Exported %1 files to %2",
    withSkipped: "%1, skipped %2",
    downloadedPrint: "Downloaded %1: this browser prints a PDF from its own viewer",
};

// The languages written right to left (QLocale::textDirection of each of the 71)
const RIGHT_TO_LEFT = new Set(["ar", "ar_DZ", "ar_EG", "ar_SD", "fa", "he"]);

// The English of the app: no file, the texts above
const ENGLISH = new Set(["en_US", "en_GB", "en@placeholder"]);

// QString::arg: "%1".."%9" by the arguments, in one pass (an argument's own "%2" stays as it is)
export function formatText(template, args = []) {
    return String(template).replace(/%([1-9])/g, (all, digit) => {
        const i = Number(digit) - 1;
        return i < args.length ? String(args[i]) : all;
    });
}

// t(id, ...args): the text of an id in the language of `translations` ({ id: text }), English where it has none
export function createPageTexts(translations = {}) {
    const own = translations && typeof translations === "object" ? translations : {};
    return (id, ...args) => {
        const text = typeof own[id] === "string" && own[id] ? own[id] : PAGE_TEXTS[id];
        return formatText(text ?? id, args);
    };
}

// The English texts, for the modules' defaults
export const englishText = createPageTexts({});

// The file of a language's page texts, or "" for English
export function pageTextsFileName(code) {
    if (!code || ENGLISH.has(code)) {
        return "";
    }
    return "page_" + code + ".json";
}

// The language as the page's lang attribute wants it (BCP 47): pt_BR is pt-BR, ca@valencia ca-valencia, uz@Latn uz-Latn
export function htmlLanguage(code) {
    if (!code || code === "en@placeholder") {
        return "en";
    }
    return code.replace("@", "-").replace(/_/g, "-");
}

export function textDirection(code) {
    return RIGHT_TO_LEFT.has(code) ? "rtl" : "ltr";
}

function readKeptSettings(storage) {
    try {
        return storage ? storage.getItem(STORAGE_PREFIX + SETTINGS_INI) : null;
    } catch (error) {
        return null;
    }
}

async function fetchJson(fetchFn, url) {
    const response = await fetchFn(url);
    if (!response.ok) {
        throw new Error("HTTP " + response.status + " for " + url);
    }
    return JSON.parse(await response.text());
}

// The page's texts in the language the app will pick (localefiles.js makes the same choice for the app's files).
// Never throws: English on any failure. Returns { code, lang, dir, t, errors }.
export async function loadPageTexts({ fetch: fetchFn, storage, systemLanguages, baseUrl = "locale/" }) {
    const result = { code: "", lang: "en", dir: "ltr", t: englishText, errors: [] };
    let languages;
    try {
        languages = new Set(Object.keys(await fetchJson(fetchFn, baseUrl + "languages.json")));
    } catch (error) {
        result.errors.push(String(error));
        return result;
    }
    result.code = effectiveLanguageCode(iniLanguage(readKeptSettings(storage)), languages, systemLanguages);
    result.lang = htmlLanguage(result.code);
    result.dir = textDirection(result.code);
    const name = pageTextsFileName(result.code);
    if (!name) {
        return result;
    }
    try {
        result.t = createPageTexts(await fetchJson(fetchFn, baseUrl + encodeURIComponent(name)));
    } catch (error) {
        result.errors.push(String(error));
    }
    return result;
}

// The texts of the page's own elements, written in English in the HTML: each element with data-text="<id>" gets the
// text of its id, and with data-label="<id>" its accessible name. dir: the language's, on each, so that a text right
// to left keeps its punctuation and names in place (the bar itself is laid out left to right, as the app's QML is).
export function translateElements(doc, t, dir = "ltr") {
    for (const el of doc.querySelectorAll("[data-text]")) {
        el.textContent = t(el.dataset.text);
        if (dir === "rtl") el.dir = "rtl";
    }
    for (const el of doc.querySelectorAll("[data-label]")) {
        el.setAttribute("aria-label", t(el.dataset.label));
    }
}

// A text of the app itself, in the app's language: QCoreApplication::translate(context, text) in the app, through
// _parityTranslate (src/app/webapi_export.cpp). The English text before the app runs, or if it can't be asked.
export function appText(Module, context, text) {
    try {
        if (Module && typeof Module._parityTranslate === "function" && typeof Module.ccall === "function") {
            const translated = Module.ccall("parityTranslate", "string", ["string", "string"], [context, text]);
            if (typeof translated === "string" && translated) {
                return translated;
            }
        }
    } catch (error) {
        // the English text
    }
    return text;
}
