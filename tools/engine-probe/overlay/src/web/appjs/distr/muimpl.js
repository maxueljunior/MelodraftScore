import config from "./config.js";
import qtLoad from "./qtloader.js";
import AudioDriver from "./audiodriver.js";
import { forgetOldFetchCopies, keepFiles, restoreKeptFiles } from "./keptfiles.js";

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
        Module.main_worker_rpcListen(event.data)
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
async function loadSoundFontForEngine(request)
{
    try {
        const font = await fetchSoundFont(request.url);
        console.log("[js] sound font ready:", request.url, font.buffer.byteLength, "bytes,", font.from);
        AudioDriver.postToEngine({ type: "SOUND_FONT_DATA", requestId: request.requestId, path: request.path, buffer: font.buffer }, [font.buffer]);
    } catch (error) {
        console.error("[js] failed to load the sound font:", request.url, error);
        AudioDriver.postToEngine({ type: "SOUND_FONT_DATA", requestId: request.requestId, path: request.path, buffer: null });
    }
}

// parity overlay: the sound font is asked for on the user's first press or key, when audio starts,
// not as soon as the app starts. A visit with no press downloads none of its 51 MB.
// The app's audio starts only once the engine has read the font. When audio starts, the app asks the
// engine which sounds there are and picks one for each instrument; asked earlier, the engine has none,
// and the instruments stay silent even after the font arrives. The desktop app never sees this: its
// engine reads the sound fonts from disk before it answers. The browser's audio is resumed now,
// during the press, since some browsers allow that only then.
function startAudioAndSoundFont(Module)
{
    if (Module.soundFontAsked) {
        return;
    }
    Module.soundFontAsked = true;
    AudioDriver.resume();
    console.log("[js] add sound font:", Module.soundFont)
    AudioDriver.postToEngine({ type: "ADD_SOUND_FONT", url: Module.soundFont });
}

async function setupDriver(Module)
{
    Module.driver = AudioDriver;

    AudioDriver.onLoadSoundFont = loadSoundFontForEngine;

    AudioDriver.onSoundFontAdded = function(result) {
        console.log("[js] engine has the sound font:", result.ok ? "yes" : "no, playing without it")
        Module._startAudioProcessing()
    }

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
            },

            soundFont: opt.soundFont,

            // called from cpp
            onStartApp: this._onStartApp.bind(this)
        }

        setupRpc(this.Module);
        console.info("STEP 0.1: End setupRpc")
        setupInternalCallbacks(this.Module);
        console.info("STEP 0.2: End setupInternalCallbacks")
        setupKeptFiles(this.Module);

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
