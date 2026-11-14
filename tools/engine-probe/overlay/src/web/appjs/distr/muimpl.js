import config from "./config.js";
import qtLoad from "./qtloader.js";
import AudioDriver from "./audiodriver.js";
import { STORAGE_PREFIX, forgetOldFetchCopies, keepFiles, restoreKeptFiles } from "./keptfiles.js";
import { createPickedFiles, openPickedStore, writePicked } from "./keptpicks.js";
import { createUserSoundFonts, openIndexedDbStore, userSoundFontName, userSoundFontUrl } from "./usersoundfonts.js";
import { fetchLocaleFiles, writeLocaleFiles } from "./localefiles.js";
import { createBrailleTables } from "./brailletables.js";
import { createAppTemplates } from "./apptemplates.js";
import { createLearnPlaylists } from "./learnplaylists.js";
import { createAppShareFiles } from "./appsharefiles.js";
import { createWebMidi } from "./webmidi.js";
import { createAudioOutputs } from "./audiooutputs.js";
import { createLanguageUpdates, openLanguageStore, writeKeptLanguageFiles } from "./languageupdates.js";
import { createComputerFolders, openFolderStore } from "./computerfolders.js";

// parity overlay: the settings file (MuseScore4.ini) is kept between visits (keptfiles.js).
// It is put back before the app's main() runs, and kept again each time the app writes it.
function setupKeptFiles(Module)
{
    let storage = null;
    try {
        storage = globalThis.localStorage ?? null;
    } catch (error) {
        storage = null; // blocked by the browser: the settings last for this visit only
    }

    forgetOldFetchCopies().then((result) => console.log("[js] old sound font copy in IndexedDB:", result));

    Module.preRun = [function(instance) {
        if (!storage) {
            console.warn("[js] no localStorage: settings are not kept after this visit");
            return;
        }
        try {
            const restored = restoreKeptFiles(instance.FS, storage);
            console.log("[js] kept files restored:", restored.length ? restored.join(", ") : "none");
            const kept = keepFiles(instance.FS, storage);
            window.addEventListener("pagehide", () => kept.flush());
        } catch (error) {
            console.error("[js] could not restore the kept files:", error);
        }
    }];
}

// parity overlay: the translation of the user's language (localefiles.js). Its files are downloaded
// before the app is loaded, as Qt's own "preload" files are, and written into the file system before
// main(), where the app's LanguagesService reads them as the desktop app reads its locale folder.
async function setupLocaleFiles(Module, languageUpdates)
{
    let storage = null;
    try {
        storage = globalThis.localStorage ?? null;
    } catch (error) {
        storage = null;
    }
    const systemLanguages = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language];
    const [locale, downloaded] = await Promise.all([
        fetchLocaleFiles({ fetch: (url) => fetch(url), storage: storage, systemLanguages: systemLanguages }),
        languageUpdates.restore(), // item 7f3: the files "Check for language updates" downloaded at an earlier visit
    ]);
    console.log("[js] language:", locale.code || "none", "from", systemLanguages.join(","),
                locale.errors.length ? "(" + locale.errors.join("; ") + ")" : "");

    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(instance) {
        try {
            const written = writeLocaleFiles(instance.FS, locale.files);
            console.log("[js] locale files:", written.length ? written.join(", ") : "none");
            const kept = writeKeptLanguageFiles(instance.FS, downloaded);
            console.log("[js] downloaded language files put back:", kept.length ? kept.join(", ") : "none");
        } catch (error) {
            console.error("[js] could not write the locale files:", error);
        }
    });
}

// parity overlay (item 2e2b2): the files the user picked for a field of the app (keptpicks.js), such as the image
// of the page in Preferences > Appearance. Read from IndexedDB before the app is loaded, and written into the file
// system before main(), where the path kept in MuseScore4.ini finds them, as on the desktop.
const SETTINGS_FILE = "/home/web_user/.config/MuseScore/MuseScore4.ini";

async function setupPickedFiles(Module)
{
    let store;
    try {
        store = openPickedStore();
    } catch (error) {
        store = { list: async () => [], put: async () => { throw error; }, delete: async () => {} };
    }
    const picked = createPickedFiles({
        store: store,
        settingsText: () => {
            try {
                return globalThis.localStorage?.getItem(STORAGE_PREFIX + SETTINGS_FILE) ?? "";
            } catch (error) {
                return "";
            }
        },
    });
    Module.parityPickedFiles = picked;
    const files = await picked.load();

    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(instance) {
        const written = writePicked(instance.FS, files);
        console.log("[js] picked files put back:", written.length ? written.join(", ") : "none");
    });
}

// parity overlay (item 2e5b1): the folders of the computer chosen in Preferences > Folders (computerfolders.js). The
// kept ones the settings name are read before the app is loaded and written into the file system before main(), where
// the app reads them at the paths its settings keep; those the browser asks the user for first wait for the page's
// button (Module.parityComputerFolders.allow(), then _parityComputerFoldersRead). A folder button of the app asks for a
// folder with Module.pickFolderForApp, and gets the path by _parityFolderPicked.
async function setupComputerFolders(Module)
{
    let instance = null;
    let store;
    try {
        store = openFolderStore();
    } catch (error) {
        store = { list: async () => [], put: async () => { throw error; }, delete: async () => {} };
    }
    const folders = createComputerFolders({
        store: store,
        win: window,
        fs: () => (instance ? instance.FS : null),
        settingsText: () => {
            try {
                return globalThis.localStorage?.getItem(STORAGE_PREFIX + SETTINGS_FILE) ?? "";
            } catch (error) {
                return "";
            }
        },
    });
    Module.parityComputerFolders = folders;
    Module.pickFolderForApp = function(requestId, kind, dir, title) {
        console.log("[js] folder button:", kind || "(no kind)", dir);
        folders.pick(String(kind || "")).catch((error) => {
            console.error("[js] folder pick:", error);
            return "";
        }).then((path) => {
            if (instance && instance._parityFolderPicked) {
                instance.ccall("parityFolderPicked", null, ["number", "string"], [requestId, path]);
            }
        });
    };
    // When the page comes back to the front (the user may have changed a folder in the system's file manager), the
    // folders that changed are read again, as the desktop app finds them as they are on the disk
    const refresh = () => {
        folders.refresh().then((changed) => {
            if (changed.length) {
                console.log("[js] folders read again:", changed.join(", "));
            }
        }, (error) => console.warn("[js] folders not read again:", error));
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
            refresh();
        }
    });
    const state = await folders.load();
    console.log("[js] kept folders read:", state.loaded.length ? state.loaded.join(", ") : "none",
                state.pending.length ? "; waiting for the user: " + state.pending.join(", ") : "");

    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
        const written = folders.writeLoaded(i.FS);
        console.log("[js] kept folders put back:", written.length ? written.join(", ") : "none");
    });
}

// parity overlay (item 2e3e): a braille table the build doesn't embed, downloaded when the app asks for it
// (brailletables.js; NotationBraille::updateTableForLyricsFromPreferences), then the app is told
function setupBrailleTables(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    const tables = createBrailleTables({ fetch: (url) => fetch(url), fs: () => (instance ? instance.FS : null) });
    Module.loadBrailleTable = function(name) {
        return tables.load(String(name)).then((result) => {
            console.log("[js] braille table", name + ":", result.ok ? "ready" : "not loaded",
                        result.written.length ? "(" + result.written.length + " files written)" : "", result.error || "");
            if (result.ok && instance && instance._parityBrailleTableLoaded) {
                instance._parityBrailleTableLoaded();
            }
            return result.ok;
        });
    };
}

// parity overlay (item 2j): the app's score templates, downloaded when the app first asks for them (apptemplates.js;
// TemplatesRepository::requestAppTemplates), then the app is told
function setupAppTemplates(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    const templates = createAppTemplates({ fetch: (url) => fetch(url), fs: () => (instance ? instance.FS : null) });
    Module.loadAppTemplates = function() {
        const started = performance.now();
        return templates.load().then((result) => {
            console.log("[js] app templates:", result.ok ? "ready" : "not loaded",
                        result.written.length ? "(" + result.written.length + " files written)" : "",
                        Math.round(performance.now() - started) + " ms", result.error || "");
            if (instance && instance._parityAppTemplatesLoaded) {
                instance._parityAppTemplatesLoaded(result.ok ? 1 : 0);
            }
            return result.ok;
        });
    };
}

// parity overlay (item 2i3): the playlists of the Home page's Learn section, downloaded through the site when the app
// asks (learnplaylists.js; LearnService::downloadPlaylist), then the app is told
function setupLearnPlaylists(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    const playlists = createLearnPlaylists({ fetch: (url, init) => fetch(url, init), fs: () => (instance ? instance.FS : null) });
    Module.loadLearnPlaylist = function(requestId, url, path) {
        return playlists.load(String(url), String(path)).then((result) => {
            console.log("[js] learn playlist", url + ":", result.ok ? result.bytes + " bytes" : "not loaded", result.error || "");
            if (instance && instance._parityLearnPlaylistLoaded) {
                instance._parityLearnPlaylistLoaded(requestId, result.ok ? 1 : 0);
            }
            return result.ok;
        });
    };
    // The videos' thumbnails, for the app's image provider (learnpagemodel.cpp); only failures are logged
    Module.loadLearnThumbnail = function(requestId, url, path) {
        return playlists.loadThumbnail(String(url), String(path)).then((result) => {
            if (!result.ok) {
                console.log("[js] learn thumbnail", url + ": not loaded", result.error);
            }
            if (instance && instance._parityLearnThumbnailLoaded) {
                instance._parityLearnThumbnailLoaded(requestId, result.ok ? 1 : 0);
            }
            return result.ok;
        });
    };
}

// parity overlay (item 7f3): "Check for language updates" (languageupdates.js; LanguagesService on the web): the files the
// app asks for, downloaded through the site, and the ones it writes into its user folder, kept between visits
function setupLanguageUpdates(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    let store;
    try {
        store = openLanguageStore();
    } catch (error) {
        store = { list: async () => [], put: async () => { throw error; } };
    }
    const updates = createLanguageUpdates({ fetch: (url, init) => fetch(url, init), fs: () => (instance ? instance.FS : null), store: store });
    Module.loadLanguageFile = function(requestId, url, path) {
        const onProgress = (current, total) => {
            if (instance && instance._parityLanguageFileProgress) {
                instance._parityLanguageFileProgress(requestId, current, total);
            }
        };
        return updates.load(String(url), String(path), onProgress).then((result) => {
            console.log("[js] language file", (url || path) + ":", result.ok ? result.bytes + " bytes" : "not loaded", result.error || "");
            if (instance && instance._parityLanguageFileLoaded) {
                instance._parityLanguageFileLoaded(requestId, result.ok ? 1 : 0);
            }
            return result.ok;
        });
    };
    Module.keepLanguageFiles = function(paths) {
        const list = Array.from(paths || [], String);
        return updates.keep(list).then((kept) => {
            console.log("[js] downloaded language files kept:", kept.length ? kept.join(", ") : "none");
            return kept;
        });
    };
    return updates;
}

// parity overlay (item 2i4): the plugins' pictures, downloaded from the site when the Home page's Plugins section shows
// them (appsharefiles.js; the thumbnail provider of extensionslistmodel.cpp), then the app is told
function setupAppShareFiles(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    const files = createAppShareFiles({ fetch: (url, init) => fetch(url, init), fs: () => (instance ? instance.FS : null) });
    Module.loadAppShareFile = function(requestId, path) {
        return files.load(String(path)).then((result) => {
            console.log("[js] app data file", path + ":", result.ok ? result.bytes + " bytes" : "not loaded", result.error || "");
            if (instance && instance._parityAppShareFileLoaded) {
                instance._parityAppShareFileLoaded(requestId, result.ok ? 1 : 0);
            }
            return result.ok;
        });
    };
}

// parity overlay (item 2e4a): MIDI input from the browser (webmidi.js), for the app's WebMidiInPort
// (src/framework/midi/internal/platform/web), which reads Module.parityMidi; the devices are asked for at start only
// if the site already has the permission, and otherwise when Preferences > Audio & MIDI opens (request())
function setupWebMidi(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    // item 2e4b: MIDI output. The app's WebMidiOutPort opens an output here; the audio engine, in the worklet, then
    // sends the notes it plays (FluidSynth, as on the desktop), which come through the driver to the open output
    const midi = createWebMidi({
        navigator: navigator,
        app: () => instance,
        log: (text) => console.log(text),
        onOutputConnected: (open) => AudioDriver.setMidiOutputConnected(open),
    });
    AudioDriver.onMidiOut = (messages) => midi.sendOutput(messages);
    Module.parityMidi = midi;
    midi.start();
}

// parity overlay (item 2e4d): the browser's audio outputs (audiooutputs.js), for Preferences > Audio & MIDI > "Audio
// device"; the app's WebAudioDriver reads them through the driver (Module.driver.outputDevices) and is told when they
// change (_parityAudioOutputsChanged)
function setupAudioOutputs(Module)
{
    let instance = null;
    Module.preRun = Module.preRun || [];
    Module.preRun.push(function(i) {
        instance = i;
    });
    const outputs = createAudioOutputs({
        navigator: navigator,
        app: () => instance,
        log: (text) => console.log(text),
    });
    AudioDriver.outputs = outputs;
    outputs.start();
}

function setupInternalCallbacks(Module) {

    // Interactive
    Module.openFileDialog = function(callback) {
        console.log("[js] openFileDialog")
        const input = document.createElement('input');
        input.type = 'file';
        input.onchange = (e) => {
            const file = e.target.files[0];
            const fileName = file.name
            const reader = new FileReader();
            reader.onload = (e) => {
                const contents = e.target.result;
                const uint8View = new Uint8Array(contents);
                console.log("[js] openFileDialog fileName: ", fileName, ", contents: ", uint8View.length, ", [0]=", uint8View[0])
                callback(fileName, uint8View);
            };
            reader.readAsArrayBuffer(file); 
        };
        input.click();
    }
}

function setupRpc(Module)
{
    // Main <=> Worker 
    // port1 - main
    // port2 - worker
    Module.main_worker_rpcChannel = new MessageChannel();

    Module.main_worker_rpcSend = function(data) {
        Module.main_worker_rpcChannel.port1.postMessage(data)
    }

    Module.main_worker_rpcListen = function(data) {} // will be overridden

    Module.main_worker_rpcChannel.port1.onmessage = function(event) {
        // parity overlay: File > Export of audio. The engine sends the file it wrote on this same port,
        // just before its answer, so the app has the file when it hears the export is done
        // (engineplayback.cpp, abstractaudiowriter.cpp). The RPC messages themselves are Uint8Arrays.
        const data = event.data;
        if (data && data.type === "PARITY_EXPORTED_AUDIO") {
            console.log("[js] exported audio from the engine:", data.path, data.buffer ? data.buffer.byteLength : 0, "bytes")
            Module.parityExportedAudioFile(data.path, !!data.ok, new Uint8Array(data.buffer || new ArrayBuffer(0)));
            return;
        }
        Module.main_worker_rpcListen(data)
    };

    // Worker <=> Driver (processor)
    // port1 - driver
    // port2 - worker
    Module.driver_worker_rpcChannel = new MessageChannel();
}

// parity overlay: where the sound font is kept between visits. The page asks the server each time
// whether its copy is still current (one small request and a 304), and uses the copy without asking
// when the server can't be reached. Cache Storage exists only on HTTPS and localhost; elsewhere the
// browser's own HTTP cache keeps the font.
const SOUND_FONT_CACHE = "sound-fonts-v1";

async function fetchSoundFont(url)
{
    let cache = null;
    try {
        cache = globalThis.caches ? await caches.open(SOUND_FONT_CACHE) : null;
    } catch (error) {
        cache = null;
    }

    if (!cache) {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error("HTTP " + response.status);
        }
        return { buffer: await response.arrayBuffer(), from: "network" };
    }

    const kept = await cache.match(url).catch(() => undefined);
    const headers = {};
    if (kept && kept.headers.get("ETag")) {
        headers["If-None-Match"] = kept.headers.get("ETag");
    } else if (kept && kept.headers.get("Last-Modified")) {
        headers["If-Modified-Since"] = kept.headers.get("Last-Modified");
    }

    let response;
    try {
        // "no-store": the copy in Cache Storage is the only one, not a second one in the HTTP cache
        response = await fetch(url, { cache: "no-store", headers: headers });
    } catch (error) {
        if (kept) {
            return { buffer: await kept.arrayBuffer(), from: "kept copy, server not reachable" };
        }
        throw error;
    }

    if (response.status === 304 && kept) {
        return { buffer: await kept.arrayBuffer(), from: "kept copy" };
    }
    if (!response.ok) {
        if (kept) {
            return { buffer: await kept.arrayBuffer(), from: "kept copy, HTTP " + response.status };
        }
        throw new Error("HTTP " + response.status);
    }

    try {
        await cache.put(url, response.clone());
    } catch (error) {
        // No room to keep it: it is downloaded again on the next visit
        console.warn("[js] could not keep the sound font:", error);
    }
    return { buffer: await response.arrayBuffer(), from: "network" };
}

// parity overlay: the engine asks for the sound font (soundfontrepository.cpp); the bytes go to it
// directly, transferred and not copied. Upstream had the app download it and send it to the engine
// as one RPC message, which left the app's WebAssembly memory 360 MB larger for good.
// A SoundFont the user added is read from where the page keeps it (usersoundfonts.js), not downloaded.
async function readSoundFont(Module, url)
{
    const userName = userSoundFontName(url);
    if (userName === null) {
        return fetchSoundFont(url);
    }
    const buffer = await Module.parityUserSoundFonts.load(userName);
    if (!buffer) {
        throw new Error("not kept: " + userName);
    }
    return { buffer: buffer, from: "kept user SoundFont" };
}

async function loadSoundFontForEngine(Module, request)
{
    try {
        const font = await readSoundFont(Module, request.url);
        console.log("[js] sound font ready:", request.url, font.buffer.byteLength, "bytes,", font.from);
        AudioDriver.postToEngine({ type: "SOUND_FONT_DATA", requestId: request.requestId, url: request.url, path: request.path, buffer: font.buffer }, [font.buffer]);
    } catch (error) {
        console.error("[js] failed to load the sound font:", request.url, error);
        AudioDriver.postToEngine({ type: "SOUND_FONT_DATA", requestId: request.requestId, url: request.url, path: request.path, buffer: null });
    }
}

// parity overlay: the user's SoundFonts (usersoundfonts.js). One added while audio runs goes to the
// engine at once; one added before that goes with the others when audio starts.
function setupUserSoundFonts(Module)
{
    let store;
    try {
        store = openIndexedDbStore();
    } catch (error) {
        store = { list: async () => [], get: async () => null, put: async () => { throw error; } };
    }
    Module.parityUserSoundFonts = createUserSoundFonts({
        store: store,
        onInstalled: (name) => {
            if (Module.soundFontAsked) {
                addSoundFontToEngine(userSoundFontUrl(name));
            }
        },
    });
}

function addSoundFontToEngine(url)
{
    console.log("[js] add sound font:", url)
    AudioDriver.postToEngine({ type: "ADD_SOUND_FONT", url: url });
}

// parity overlay: the sound font is asked for on the user's first press or key, when audio starts,
// not as soon as the app starts. A visit with no press downloads none of its 51 MB.
// The app's audio starts only once the engine has read the font. When audio starts, the app asks the
// engine which sounds there are and picks one for each instrument; asked earlier, the engine has none,
// and the instruments stay silent even after the font arrives. The desktop app never sees this: its
// engine reads the sound fonts from disk before it answers. The browser's audio is resumed now,
// during the press, since some browsers allow that only then.
// The user's kept SoundFonts go with the default one, and the app's audio starts once the engine has
// read them all, so a score whose instruments use one of them gets it, as in the desktop app.
async function startAudioAndSoundFont(Module)
{
    if (Module.soundFontAsked) {
        return;
    }
    Module.soundFontAsked = true;
    AudioDriver.resume();

    const userNames = await Module.parityUserSoundFonts.ready;
    const urls = [Module.soundFont, ...userNames.map(userSoundFontUrl)];
    Module.soundFontsAtStart = new Set(urls);
    for (const url of urls) {
        addSoundFontToEngine(url);
    }
}

function onSoundFontAdded(Module, result)
{
    console.log("[js] engine has the sound font:", result.url, result.ok ? "yes" : "no, playing without it")
    const waiting = Module.soundFontsAtStart;
    if (!waiting || !waiting.delete(result.url) || waiting.size > 0 || Module.audioProcessingStarted) {
        return;
    }
    Module.audioProcessingStarted = true;
    Module._startAudioProcessing()
}

async function setupDriver(Module)
{
    Module.driver = AudioDriver;

    AudioDriver.onLoadSoundFont = (request) => loadSoundFontForEngine(Module, request);

    AudioDriver.onSoundFontAdded = (result) => onSoundFontAdded(Module, result);

    AudioDriver.onInited = function() {
        console.log("driver on inited")

        if (Module.isNeedStartAudio) {
            startAudioAndSoundFont(Module)
        }
    }

    if (config.MUSE_MODULE_AUDIO_WORKER == "ON") {
        await AudioDriver.setup(Module.config, Module.driver_worker_rpcChannel.port1);
    } else {
        await AudioDriver.setup(Module.config, Module.main_worker_rpcChannel.port2);
    }

}

async function setupWorker(Module)
{
    // Initialize the worker.
    Module.worker = new Worker("distr/audioworker.js")

    var museAudioUrl = new URL("MuseAudio.js", window.location) + "";

    Module.worker.onmessage = function(event) {
        if (event.data.type == "WORKER_INITED") {
            Module.ccall('addSoundFont', '', ['string'], [Module.soundFont]);
        }
    }

    Module.worker.postMessage({
    type: 'INITIALIZE_WORKER',
    mainPort: Module.main_worker_rpcChannel.port2,
    driverPort: Module.driver_worker_rpcChannel.port2,
    options: {
        museAudioUrl: museAudioUrl
    }
    }, [Module.main_worker_rpcChannel.port2, Module.driver_worker_rpcChannel.port2]);
}

const MuImpl = {

    Module: {},

    loadModule: async function(opt) {

        console.info("STEP 0: Begin load main module")

        this.Module = {
            config: config, // static configuration

            qt: {
                onLoaded: opt.onLoaded,
                onExit: opt.onExit,
                entryFunction: window.MuseScoreStudio_entry, // from MuseScoreStudio.js
                containerElements: [opt.screen],
                // parity overlay (item 2f4): environment variables for Qt, such as QT_SCALE_FACTOR (touchinput.js)
                environment: opt.environment,
            },

            soundFont: opt.soundFont,

            // parity overlay: whether the page can still read a file the app no longer has in memory, for
            // File > Open recent (keptscores.js). Asked by the app from the start, so it is set here.
            hasKeptScore: opt.hasKeptScore,

            // parity overlay (item 2i1, the Home page): what the page keeps of a recent file, its size and time of
            // change ({ size, modified }) and its thumbnail (a PNG's bytes), asked by the Home page's Scores
            keptScoreInfo: opt.keptScoreInfo,
            keptScoreThumbnail: opt.keptScoreThumbnail,

            // called from cpp
            onStartApp: this._onStartApp.bind(this)
        }

        setupRpc(this.Module);
        console.info("STEP 0.1: End setupRpc")
        setupInternalCallbacks(this.Module);
        console.info("STEP 0.2: End setupInternalCallbacks")
        setupKeptFiles(this.Module);
        setupUserSoundFonts(this.Module);
        setupBrailleTables(this.Module);
        setupAppTemplates(this.Module);
setupLearnPlaylists(this.Module);
        setupAppShareFiles(this.Module);
        setupWebMidi(this.Module);
        setupAudioOutputs(this.Module);
        const languageUpdates = setupLanguageUpdates(this.Module);
        await setupLocaleFiles(this.Module, languageUpdates);
        await setupPickedFiles(this.Module);
        await setupComputerFolders(this.Module);

        this.Module = await qtLoad(this.Module);
        console.info("STEP 0.3: End load main module")

        return this.Module;
    },

    _onStartApp: async function() {
        console.info("STEP 1: Begin on onStartApp")
        await setupDriver(this.Module);
        console.info("STEP 1.1: End setupDriver")

        if (config.MUSE_MODULE_AUDIO_WORKER == "ON") {
            await setupWorker(this.Module);
            console.info("STEP 1.2: End setupWorker")
        }
    },

    loadScoreFile: async function(file) {
        if (!file) {
            return
        }

        const buffer = await file.arrayBuffer();
        this.loadScoreData(new Uint8Array(buffer), file.name)
    },

    loadScoreData: function(data, fileName = "score.mscz") {
        const ptr = this.Module._malloc(data.length);
        this.Module.HEAPU8.set(data, ptr);
        this.Module.ccall('loadNamed', null, ['number', 'number', 'string'], [ptr, data.length, fileName]);
        this.Module._free(ptr);
    },

    // parity overlay: a .sf2 or .sf3 file the user dropped or picked. The app asks whether to add it,
    // as the desktop app does for one dropped on its window (WebSoundFontController::addSoundFont).
    addSoundFontFile: function(file) {
        const uri = this.Module.parityUserSoundFonts.offer(file);
        this.Module.ccall('addSoundFont', null, ['string'], [uri]);
    },

    startAudioProcessing: async function() {
        if (this.Module.driver.inited) {
            startAudioAndSoundFont(this.Module)
        } else {
            console.log("driver not inited, start audio will be later")
            this.Module.isNeedStartAudio = true;
        }
    }
}

export default MuImpl;
