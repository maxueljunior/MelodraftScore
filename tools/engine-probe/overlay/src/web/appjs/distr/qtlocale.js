// parity overlay (item 7f): QLocale::system().uiLanguages() of Qt 6.10.2, in JavaScript, for the page.
//
// The app picks its language from that list (LanguagesService::effectiveLanguageCode, the first entry that is one of
// its languages). On the web, Qt's system locale gives navigator.languages (qlocale_wasm.cpp), and uiLanguages() adds
// the equivalent forms and the truncations of each entry, by CLDR's likely subtags: Safari's ["de-DE"] becomes
// de-Latn-DE, de-DE, de-Latn, de, so the app shows German. The page downloads the translation before the app starts
// (localefiles.js), so it must find the same language: this is QLocale::uiLanguages() (qlocale.cpp), line by line,
// with Qt's own tables (qtlocaledata.js). Checked against the Qt of the build (tests/unit/qtLocale.test.ts, with the
// oracle of tools/engine-probe/make-qt-locale-data.sh).

import { QT_LOCALE_DATA } from "./qtlocaledata.js";

const LANGUAGE_C = 1;
const LEGACY_CODES = { no: "nb", tl: "fil", sh: "sr", mo: "ro", iw: "he", in: "id", ji: "yi" };

const languages = QT_LOCALE_DATA.languages;
const scripts = QT_LOCALE_DATA.scripts;
const territories = QT_LOCALE_DATA.territories;

function triples(flat) {
    const out = [];
    for (let i = 0; i + 2 < flat.length; i += 3) {
        out.push({ language: flat[i], script: flat[i + 1], territory: flat[i + 2] });
    }
    return out;
}

const likelyIds = triples(QT_LOCALE_DATA.likely);
const likelyPairs = [];
for (let i = 0; i + 1 < likelyIds.length; i += 2) {
    likelyPairs.push({ key: likelyIds[i], value: likelyIds[i + 1] });
}
const localeRows = triples(QT_LOCALE_DATA.locales);
const localeIndex = QT_LOCALE_DATA.localeIndex;

function makeId(language, script, territory) {
    return { language: language || 0, script: script || 0, territory: territory || 0 };
}

function sameId(a, b) {
    return a.language === b.language && a.script === b.script && a.territory === b.territory;
}

function isAscii(text) {
    for (let i = 0; i < text.length; ++i) {
        if (text.charCodeAt(i) > 0x7f) {
            return false;
        }
    }
    return true;
}

// QLocalePrivate::codeToLanguage, with every code type (ISO 639-1, 639-2/B, 639-3, then the legacy codes)
function codeToLanguage(code) {
    if (code.length !== 2 && code.length !== 3) {
        return 0;
    }
    const lower = code.toLowerCase();
    if (!isAscii(lower)) {
        return 0;
    }
    const find = (part) => languages.findIndex((entry) => entry[part] === lower);
    if (lower.length === 2) {
        const i = find(0);
        if (i >= 0) {
            return i;
        }
    } else {
        let i = find(1);
        if (i >= 0) {
            return i;
        }
        i = find(3); // Part 3 (Part 2/T is always the same as Part 3)
        if (i >= 0) {
            return i;
        }
    }
    if (lower.length === 2 && Object.prototype.hasOwnProperty.call(LEGACY_CODES, lower)) {
        const target = LEGACY_CODES[lower]; // fil has no ISO 639-1 code
        return languages.findIndex((entry) => entry[0] === target || entry[3] === target);
    }
    return 0;
}

// scriptIndex
function scriptIndex(code, caseSensitive) {
    if (code.length !== 4) {
        return -1;
    }
    const fixed = caseSensitive ? code : code[0].toUpperCase() + code.slice(1).toLowerCase();
    return scripts.indexOf(fixed);
}

function codeToScript(code) {
    const i = scriptIndex(code, false);
    return i < 0 ? 0 : i;
}

// QLocalePrivate::codeToTerritory ("ZZ", the first entry, is AnyTerritory)
function codeToTerritory(code) {
    if (code.length !== 2 && code.length !== 3) {
        return 0;
    }
    const i = territories.indexOf(code.toUpperCase());
    return i < 0 ? 0 : i;
}

function findTag(name) {
    const m = /[_\-.@]/.exec(name);
    return m ? name.slice(0, m.index) : name;
}

function validTag(tag) {
    return tag.length > 0 && /^[A-Za-z0-9]+$/.test(tag);
}

// qt_splitLocaleName
function splitLocaleName(name) {
    const parts = { lang: "", script: "", land: "" };
    let state = "lang";
    while (name.length && state !== "none") {
        const tag = findTag(name);
        if (!validTag(tag)) {
            break;
        }
        name = name.slice(tag.length);
        const sep = name.length > 0;
        if (sep) {
            name = name.slice(1);
        }
        if (state === "lang") {
            if (tag.length !== 2 && tag.length !== 3) {
                return null;
            }
            parts.lang = tag;
            state = sep ? "script" : "none";
        } else if (state === "script" && scriptIndex(tag, true) >= 0) {
            parts.script = tag;
            state = sep ? "territory" : "none";
        } else {
            parts.land = tag;
            state = "none";
        }
    }
    return state !== "lang" ? parts : null;
}

// QLocaleId::fromName
export function idFromName(name) {
    const parts = splitLocaleName(String(name));
    if (!parts || parts.land.toUpperCase() === "POSIX") {
        return makeId(LANGUAGE_C, 0, 0);
    }
    const language = codeToLanguage(parts.lang);
    if (!language) {
        return makeId(LANGUAGE_C, 0, 0);
    }
    return makeId(language, codeToScript(parts.script), codeToTerritory(parts.land));
}

// QLocaleId::name
export function idName(id, separator = "-") {
    if (!id.language) {
        return "";
    }
    if (id.language === LANGUAGE_C) {
        return "C";
    }
    const entry = languages[id.language];
    let name = entry[0] || entry[1] || entry[3];
    if (id.script) {
        name += separator + scripts[id.script];
    }
    if (id.territory) {
        name += separator + territories[id.territory];
    }
    return name;
}

// operator< of LikelyPair: language, territory, script, with 0 after every other value
function likelyLess(a, b) {
    const compare = (l, r) => (l || 0x10000) - (r || 0x10000);
    let c = compare(a.language, b.language);
    if (c) {
        return c < 0;
    }
    c = compare(a.territory, b.territory);
    if (c) {
        return c < 0;
    }
    return compare(a.script, b.script) < 0;
}

function lowerBound(from, sought) {
    let lo = from;
    let hi = likelyPairs.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (likelyLess(likelyPairs[mid].key, sought)) {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }
    return lo;
}

// QLocaleId::withLikelySubtagsAdded
export function withLikelySubtagsAdded(id) {
    let i = 0;
    if (id.language) {
        for (i = lowerBound(0, id); i < likelyPairs.length && likelyPairs[i].key.language === id.language; ++i) {
            const key = likelyPairs[i].key;
            if (key.territory && key.territory !== id.territory) {
                continue;
            }
            if (key.script && key.script !== id.script) {
                continue;
            }
            const value = { ...likelyPairs[i].value };
            if (id.territory && !key.territory) {
                value.territory = id.territory;
            }
            if (id.script && !key.script) {
                value.script = id.script;
            }
            return value;
        }
    }
    if (id.territory) {
        for (i = lowerBound(i, makeId(0, id.script, id.territory)); i < likelyPairs.length && likelyPairs[i].key.territory === id.territory; ++i) {
            const key = likelyPairs[i].key;
            if (key.script && key.script !== id.script) {
                continue;
            }
            const value = { ...likelyPairs[i].value };
            if (id.language) {
                value.language = id.language;
            }
            if (id.script && !key.script) {
                value.script = id.script;
            }
            return value;
        }
    }
    if (id.script) {
        i = lowerBound(i, makeId(0, id.script, 0));
        if (i < likelyPairs.length && likelyPairs[i].key.script === id.script) {
            const value = { ...likelyPairs[i].value };
            if (id.language) {
                value.language = id.language;
            }
            if (id.territory) {
                value.territory = id.territory;
            }
            return value;
        }
    }
    const last = likelyPairs[likelyPairs.length - 1];
    if (last && !last.key.language && !last.key.script && !last.key.territory) {
        const value = { ...last.value };
        if (id.language) {
            value.language = id.language;
        }
        if (id.territory) {
            value.territory = id.territory;
        }
        if (id.script) {
            value.script = id.script;
        }
        return value;
    }
    return { ...id };
}

// QLocaleId::withLikelySubtagsRemoved
export function withLikelySubtagsRemoved(id) {
    const max = withLikelySubtagsAdded(id);
    let candidate = makeId(id.language, 0, 0);
    if (sameId(withLikelySubtagsAdded(candidate), max)) {
        return candidate;
    }
    if (id.territory) {
        candidate = makeId(id.language, 0, id.territory);
        if (sameId(withLikelySubtagsAdded(candidate), max)) {
            return candidate;
        }
    }
    if (id.script) {
        candidate = makeId(id.language, id.script, 0);
        if (sameId(withLikelySubtagsAdded(candidate), max)) {
            return candidate;
        }
    }
    return max;
}

// findLocaleIndexById
function findLocaleIndexById(id) {
    let idx = localeIndex[id.language] ?? 0;
    if (id.language && idx === 0) {
        return idx;
    }
    const acceptLanguage = (lang) => (id.language ? lang === id.language : lang !== 0);
    const rowLanguage = (i) => (i < localeRows.length ? localeRows[i].language : 0);
    do {
        const row = localeRows[idx];
        if (row && (!id.territory || row.territory === id.territory) && (!id.script || row.script === id.script)) {
            return idx;
        }
        ++idx;
    } while (acceptLanguage(rowLanguage(idx)));
    return -1;
}

// QLocaleData::findLocaleIndex
function findLocaleIndex(lid) {
    const likelyId = withLikelySubtagsAdded(lid);
    let index = findLocaleIndexById(likelyId);
    if (index >= 0) {
        return index;
    }
    const tried = [likelyId];
    const check = (id) => {
        if (tried.some((t) => sameId(t, id))) {
            return -1;
        }
        tried.push(id);
        return findLocaleIndexById(id);
    };
    index = check(lid);
    if (index >= 0) {
        return index;
    }
    if (lid.territory && (lid.language || lid.script)) {
        const id = makeId(lid.language, lid.script, 0);
        index = check(withLikelySubtagsAdded(id));
        if (index >= 0) {
            return index;
        }
        index = check(id);
        if (index >= 0) {
            return index;
        }
    }
    if (lid.script && (lid.language || lid.territory)) {
        const id = makeId(lid.language, 0, lid.territory);
        index = check(withLikelySubtagsAdded(id));
        if (index >= 0) {
            return index;
        }
        index = check(id);
        if (index >= 0) {
            return index;
        }
    }
    return localeIndex[likelyId.language] ?? 0;
}

// The id of QLocale(name)'s data (localePrivateByName)
function localeDataId(name) {
    if (name === "C") {
        return makeId(LANGUAGE_C, 0, 0);
    }
    const row = localeRows[findLocaleIndex(idFromName(name))];
    return row ? makeId(row.language, row.script, row.territory) : makeId(LANGUAGE_C, 0, 0);
}

// QLocale::system().uiLanguages(), with the system's languages as Qt for WebAssembly gives them (navigator.languages);
// the system locale's data is that of QLocale(languages[0]) (QSystemLocale::fallbackLocale, qlocale_wasm.cpp)
export function systemUiLanguages(systemLanguages, separator = "-") {
    let uiLanguages = Array.from(systemLanguages ?? [], (s) => String(s));
    if (separator !== "-") {
        uiLanguages = uiLanguages.map((s) => s.split("-").join(separator));
    }
    const localeIds = uiLanguages.map((entry) => idFromName(entry));
    const systemId = localeDataId(uiLanguages.length ? String(systemLanguages[0]) : "en-US");
    if (!localeIds.length) {
        localeIds.push(systemId);
    }

    // The system locale itself, if no entry is equivalent to it
    const name = idName(systemId, separator);
    if (name && systemId.language !== LANGUAGE_C && !uiLanguages.includes(name)) {
        const max = withLikelySubtagsAdded(systemId);
        const mine = withLikelySubtagsRemoved(max);
        let lastAlike = uiLanguages.length - 1;
        let seen = false;
        for (let i = 0; !seen && i < uiLanguages.length; ++i) {
            const its = withLikelySubtagsAdded(idFromName(uiLanguages[i]));
            seen = sameId(withLikelySubtagsRemoved(its), mine);
            if (!seen && its.language === max.language && its.script === max.script) {
                lastAlike = i;
            }
        }
        if (!seen) {
            localeIds.splice(lastAlike + 1, 0, systemId);
            uiLanguages.splice(lastAlike + 1, 0, idName(systemId, separator));
        }
    }

    // The likely-adjusted forms of each entry
    for (let i = localeIds.length; i-- > 0;) {
        const id = localeIds[i];
        if (id.language === LANGUAGE_C) {
            if (!uiLanguages.includes("C")) {
                uiLanguages.push("C");
            }
            continue;
        }
        let j;
        const prior = idName(id, separator);
        let faithful = true;
        if (i < uiLanguages.length) {
            faithful = uiLanguages[i] === prior;
            j = i + 1;
        } else {
            if (!uiLanguages.includes(prior)) {
                uiLanguages.push(prior);
            }
            j = uiLanguages.length;
        }
        const max = withLikelySubtagsAdded(id);
        const addIfEquivalent = (cid) => {
            if (sameId(withLikelySubtagsAdded(cid), max)) {
                const cname = idName(cid, separator);
                if (cname !== prior) {
                    uiLanguages.splice(j, 0, cname);
                } else if (faithful) {
                    --j;
                }
            }
        };
        addIfEquivalent(makeId(max.language, 0, 0));
        if (max.script) {
            addIfEquivalent(makeId(max.language, max.script, 0));
        }
        if (id.script && id.script !== max.script) {
            addIfEquivalent(makeId(id.language, id.script, 0));
        }
        if (max.territory) {
            addIfEquivalent(makeId(max.language, 0, max.territory));
        }
        if (id.territory && id.territory !== max.territory) {
            addIfEquivalent(makeId(id.language, 0, id.territory));
        }
        if (max.territory && max.script) {
            addIfEquivalent(max);
        }
        if (max.territory && id.script && id.script !== max.script) {
            addIfEquivalent(makeId(id.language, id.script, max.territory));
        }
        if (max.script && id.territory && id.territory !== max.territory) {
            addIfEquivalent(makeId(id.language, max.script, id.territory));
        }
        if (id.territory && id.territory !== max.territory && id.script && id.script !== max.script) {
            addIfEquivalent(id);
        }
    }

    // Duplicates go
    const known = new Set();
    uiLanguages = uiLanguages.filter((s) => {
        if (known.has(s)) {
            return false;
        }
        known.add(s);
        return true;
    });

    // The truncations, where they are not there yet
    const hasPrefix = (entry, stem) => entry.startsWith(stem) && (entry.length === stem.length || entry[stem.length] === separator);
    let afterEquivs = 0;
    let afterTruncs = 0;
    for (let i = 0; i < uiLanguages.length;) {
        const entry = uiLanguages[i];
        const max = withLikelySubtagsAdded(idFromName(entry));
        if (i >= afterEquivs) {
            afterEquivs = i + 1;
            while (afterEquivs < uiLanguages.length && sameId(withLikelySubtagsAdded(idFromName(uiLanguages[afterEquivs])), max)) {
                ++afterEquivs;
            }
            afterTruncs = afterEquivs;
        }
        if (!(hasPrefix(entry, "C") || hasPrefix(entry, "und"))) {
            let stopAt = uiLanguages.length;
            let at = entry.length;
            while ((at = entry.lastIndexOf(separator, at - 1)) > 0) {
                const prefix = entry.slice(0, at);
                let found = known.has(prefix);
                let justAfter = withLikelySubtagsAdded(idFromName(prefix)).script === max.script;
                for (let j = afterTruncs; !found && j < stopAt; ++j) {
                    const later = uiLanguages[j];
                    if (!later.startsWith(prefix)) {
                        const laterFull = idName(withLikelySubtagsAdded(idFromName(later.split(separator).join("-"))), separator);
                        if (hasPrefix(laterFull, prefix)) {
                            justAfter = false;
                        }
                        continue;
                    }
                    if (later[prefix.length] === separator) {
                        justAfter = false;
                        let head = later;
                        for (let as = head.lastIndexOf(separator); !found && as > prefix.length; as = head.lastIndexOf(separator)) {
                            head = head.slice(0, as);
                            let seen = false;
                            for (let k = j + 1; !seen && k < uiLanguages.length; ++k) {
                                seen = uiLanguages[k] === head;
                            }
                            if (!seen) {
                                found = true;
                            }
                        }
                    }
                }
                if (found) {
                    continue;
                }
                known.add(prefix);
                if (justAfter) {
                    uiLanguages.splice(afterTruncs++, 0, prefix);
                    ++stopAt;
                } else {
                    uiLanguages.push(prefix);
                }
            }
        }
        // ++i >= afterEquivs && (i = afterTruncs)
        ++i;
        if (i >= afterEquivs) {
            i = afterTruncs;
        }
    }
    return uiLanguages;
}
