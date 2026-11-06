// parity overlay: the SoundFonts the user adds, kept in the browser between visits.
//
// The desktop app lists in the mixer's Sound menu every .sf2 and .sf3 file of its SoundFonts folders
// (Preferences > Folders), and installs one into the first of them when the user drops it on the
// window (GeneralSoundFontController::addSoundFont: "Do you want to add SoundFont ...?", then
// "SoundFont installed"). In the browser there is no folder to look into. The page takes the file the
// user drops or picks, the app asks the same questions (websoundfontcontroller.cpp), and the file is
// kept here, in IndexedDB, under its file name. Each visit, when audio starts, every kept SoundFont is
// handed to the audio engine with the default one, as the desktop app loads its folders at start.
//
// IndexedDB, not localStorage (text only, a few MB at most) or Cache Storage (only on HTTPS and
// localhost): it keeps the file as a Blob, which Chrome stores on disk, so a large SoundFont is not
// held in memory just to be kept.

// The address the engine is given for a kept SoundFont. The engine asks the page for the bytes of any
// address that is not a file (soundfontrepository.cpp), and names the font after the file name in it.
export const USER_SOUND_FONT_SCHEME = "usersoundfont";

// Where the app is told a dropped or picked file is. Nothing is written there: the page keeps the file
// itself, and the app only takes the name from the address (Uri::toLocalFile decodes the %XX).
export const OFFERED_DIR = "/parity-offered";

export const DB_NAME = "user-sound-fonts";
const STORE_NAME = "files";

export function isSoundFontFileName(name) {
    return typeof name === "string" && /\.(sf2|sf3)$/i.test(name);
}

export function userSoundFontUrl(name) {
    return USER_SOUND_FONT_SCHEME + "://" + encodeURIComponent(name);
}

// The kept SoundFont's name, or null for any other address (the default font's, on the server)
export function userSoundFontName(url) {
    const prefix = USER_SOUND_FONT_SCHEME + "://";
    if (typeof url !== "string" || !url.startsWith(prefix)) {
        return null;
    }
    try {
        return decodeURIComponent(url.slice(prefix.length));
    } catch (error) {
        return null;
    }
}

export function offeredFilePath(name) {
    return OFFERED_DIR + "/" + name;
}

export function offeredFileUri(name) {
    return "file://" + OFFERED_DIR + "/" + encodeURIComponent(name);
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

// The kept files: { list(), get(name), put(name, blob) }. Rejects when IndexedDB can't be opened
// (blocked by the browser); the page then keeps nothing between visits.
export function openIndexedDbStore(idb = globalThis.indexedDB) {
    let opened = null;
    const db = () => {
        if (!opened) {
            opened = new Promise((resolve, reject) => {
                if (!idb) {
                    reject(new Error("no IndexedDB"));
                    return;
                }
                const request = idb.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "name" });
                promised(request).then(resolve, reject);
            });
        }
        return opened;
    };

    // The result once the transaction is complete, so a put is on disk when it resolves. A failed
    // request (a full disk: QuotaExceededError) aborts the transaction.
    const run = async (mode, action) => {
        const tx = (await db()).transaction(STORE_NAME, mode);
        return new Promise((resolve, reject) => {
            const request = action(tx.objectStore(STORE_NAME));
            tx.oncomplete = () => resolve(request.result);
            tx.onabort = () => reject(tx.error ?? request.error);
        });
    };

    return {
        list: () => run("readonly", (store) => store.getAllKeys()),
        get: async (name) => (await run("readonly", (store) => store.get(name)))?.blob ?? null,
        put: (name, blob) => run("readwrite", (store) => store.put({ name: name, blob: blob, size: blob.size, added: Date.now() })),
    };
}

// What the app and the page use. `store` is openIndexedDbStore() or a stand-in; `onInstalled(name)`
// is called once a new SoundFont is kept, to hand it to the engine if audio is already running.
export function createUserSoundFonts({ store, onInstalled = () => {} }) {
    const names = new Set();
    const offered = new Map(); // path the app was told -> the File the user gave

    const ready = (async () => {
        try {
            for (const name of await store.list()) {
                names.add(name);
            }
        } catch (error) {
            console.warn("[js] the kept SoundFonts can't be read:", error);
        }
        return [...names];
    })();

    return {
        ready,

        // Kept names, in the order they were read (the menu sorts them itself)
        names: () => [...names],

        has: (name) => names.has(name),

        // A file the user dropped or picked: returns the address to give the app's addSoundFont
        offer(file) {
            offered.set(offeredFilePath(file.name), file);
            return offeredFileUri(file.name);
        },

        // The app said yes (and yes to overwrite, if asked): keep the file under `name`
        async install(src, name) {
            const file = offered.get(src);
            if (!file) {
                return false;
            }
            offered.delete(src);
            await store.put(name, file);
            names.add(name);
            try {
                // Asks the browser not to clear the kept files under storage pressure. It may refuse.
                await globalThis.navigator?.storage?.persist?.();
            } catch (error) {
                // not available
            }
            onInstalled(name);
            return true;
        },

        // The bytes for the engine, or null if that SoundFont is not kept
        async load(name) {
            const blob = await store.get(name);
            return blob ? await blob.arrayBuffer() : null;
        },
    };
}
