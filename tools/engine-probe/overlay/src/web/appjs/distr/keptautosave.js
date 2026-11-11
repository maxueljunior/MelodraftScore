// parity overlay (item 2e3 of docs/PARIDADE.md): the app's autosave, kept between visits.
//
// The desktop app writes the open score every few minutes (Preferences > Save & publish, "Autosave every
// 5 minutes") next to its file, as "<file>.autosave", or as "new_project.mscz" in its data folder for a
// score that has no file yet, and removes that file when the score is saved or closed. If the app ends any
// other way, the file is still there at the next start, and the app asks "The previous session quit
// unexpectedly. Do you want to restore the session?".
//
// In the browser the app writes the same file into its in-memory file system, which is gone with the page.
// So the app gives the page each autosave it writes and tells it when it removed one (WebApi in webapi.cpp),
// and the page keeps the file here, in IndexedDB (a score can be several MB, too large for localStorage).
// At the next visit the page gives the file back, and the app asks the same question.
//
// A browser has several tabs where the desktop has several windows, each with its own score. Each tab keeps
// its autosave under its own id, and holds a lock of the browser (Web Locks) named after that id for as long
// as it lives. An autosave whose lock nobody holds was left by a tab that is gone: that is the one a new
// visit offers to restore. The desktop asks only in its first window, for the same reason. Without Web
// Locks (a page not served over HTTPS) every other tab's autosave counts as left behind.

export const DB_NAME = "kept-autosave";
const STORE_NAME = "files";
export const LOCK_PREFIX = "notavia-autosave:";
export const CLAIM_LOCK = "notavia-autosave-claim";

export function newTabId() {
    const random = globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2) + Date.now().toString(36);
    return random.replace(/-/g, "").slice(0, 12);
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

// The kept autosaves: { list(), put(record), delete(id) }, a record being
// { id, path, projectPath, name, data, savedAt }. Calls reject when IndexedDB can't be opened (blocked by
// the browser); nothing is kept then, and an autosave lasts for the visit, as before.
export function openAutoSaveStore(idb = globalThis.indexedDB) {
    let opened = null;
    const db = () => {
        if (!opened) {
            opened = new Promise((resolve, reject) => {
                if (!idb) {
                    reject(new Error("no IndexedDB"));
                    return;
                }
                const request = idb.open(DB_NAME, 1);
                request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: "id" });
                promised(request).then(resolve, reject);
            });
        }
        return opened;
    };
    const store = async (mode) => (await db()).transaction(STORE_NAME, mode).objectStore(STORE_NAME);
    return {
        list: async () => promised((await store("readonly")).getAll()),
        put: async (record) => promised((await store("readwrite")).put(record)),
        delete: async (id) => promised((await store("readwrite")).delete(id)),
    };
}

const isRecord = (r) => r && typeof r.id === "string" && typeof r.path === "string" && typeof r.projectPath === "string" && r.data;

// store: see openAutoSaveStore. locks: navigator.locks, or nothing. tabId: this tab's id.
export function createAutoSaves({ store, locks = null, tabId = newTabId(), now = () => Date.now(), log = console } = {}) {
    // The writes go one after the other, in the order the app asked for them: a "removed" that comes after
    // an autosave must not be overtaken by it.
    let queue = Promise.resolve();
    const inOrder = (work) => {
        queue = queue.then(work).catch((error) => log.warn?.("[js] autosave not kept:", error));
        return queue;
    };

    // Held until the tab is gone: the browser releases it then, however the tab ended
    try {
        locks?.request?.(LOCK_PREFIX + tabId, () => new Promise(() => {}))?.catch?.(() => {});
    } catch (error) {
        log.warn?.("[js] no lock for this tab's autosave:", error);
    }

    // The autosaves of tabs that are gone, the last one written first
    async function leftBehind() {
        const records = (await store.list()).filter(isRecord).filter((r) => r.id !== tabId);
        let held = new Set();
        if (locks?.query) {
            const state = await locks.query();
            held = new Set((state.held ?? []).map((lock) => lock.name));
        }
        return records.filter((r) => !held.has(LOCK_PREFIX + r.id)).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0));
    }

    // One tab at a time looks for what was left behind, so that two tabs opened together (a browser that
    // brings back its tabs after a crash) each take a different score.
    const oneAtATime = (work) => (locks?.request ? locks.request(CLAIM_LOCK, work) : work());

    return {
        tabId,

        // Takes one autosave left by a tab that is gone, and makes it this tab's. Null if there is none.
        claim: () => oneAtATime(async () => {
            let records;
            try {
                records = await leftBehind();
            } catch (error) {
                log.warn?.("[js] no kept autosave:", error);
                return null;
            }
            if (!records.length) {
                return null;
            }
            const record = { ...records[0], id: tabId };
            await store.put(record);
            await store.delete(records[0].id);
            return record;
        }),

        // The app wrote its autosave: the bytes are copied, since the app's memory is reused after the call
        keep(data, path, projectPath, name) {
            const record = { id: tabId, path, projectPath, name, data: new Uint8Array(data), savedAt: now() };
            return inOrder(() => store.put(record));
        },

        // The app removed its autosave: the score was saved or closed
        drop() {
            return inOrder(() => store.delete(tabId));
        },

        // The user answered No: this tab's autosave and the others left behind go, as the desktop removes
        // the unsaved changes of every score of the session (StartupScenario::restoreLastSession).
        discard: () => inOrder(() => oneAtATime(async () => {
            await store.delete(tabId);
            for (const record of await leftBehind()) {
                await store.delete(record.id);
            }
        })),
    };
}
