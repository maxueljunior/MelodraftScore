// parity overlay (item 2e4d of docs/PARIDADE.md): the browser's audio outputs, for Preferences > Audio & MIDI >
// "Audio device".
//
// The real app (WasapiAudioDriver on Windows) lists "System default" and then every active output endpoint by its
// friendly name; the chosen one is kept in [io] outputDevice, and the driver is opened again on it. On the web, the
// app's WebAudioDriver (src/framework/audio/driver/platform/web) asks this page for the list, and the page plays to
// the chosen one with AudioContext.setSinkId (Chrome and Edge 110 and later; Firefox and Safari have no setSinkId, and
// then the list is only "System default").
//
// A browser names the outputs only to a page that may use the microphone (navigator.mediaDevices.enumerateDevices():
// without that permission, one output with no id and no name). The page doesn't ask for it: the list has the outputs
// only if the site already has the permission, and is "System default" alone otherwise (a question for the user,
// docs/PARIDADE.md, "Exceções a confirmar"). Chrome also lists, on Windows, "Default - <name>" and "Communications -
// <name>" (ids "default" and "communications"), which are not devices: they are left out, as WASAPI lists only the
// endpoints.

// The outputs of enumerateDevices(), as the app lists them: real devices only, with a name
export function listOutputs(devices) {
    const out = [];
    for (const d of devices || []) {
        if (!d || d.kind !== "audiooutput") {
            continue;
        }
        const id = String(d.deviceId || "");
        const name = String(d.label || "");
        if (!id || !name || id === "default" || id === "communications") {
            continue;
        }
        out.push({ id, name });
    }
    return out;
}

const sameList = (a, b) => a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

// navigator: the browser's (mediaDevices, permissions); app(): the app's exports once it has started (null before):
// _parityAudioOutputsChanged(); log: console.log
export function createAudioOutputs({ navigator: nav, app, log = () => {} }) {
    let outputs = [];
    let refreshing = null;
    let again = false;

    const media = () => (nav && nav.mediaDevices && typeof nav.mediaDevices.enumerateDevices === "function" ? nav.mediaDevices : null);

    const tellApp = () => {
        const a = app();
        if (a && a._parityAudioOutputsChanged) {
            a._parityAudioOutputsChanged();
        }
    };

    // Reads the list again; tells the app when it changed. Calls that come while a read is running read once more
    // after it, so the last change is never missed.
    const refresh = () => {
        const m = media();
        if (!m) {
            return Promise.resolve(false);
        }
        if (refreshing) {
            again = true;
            return refreshing;
        }
        refreshing = Promise.resolve().then(() => m.enumerateDevices()).then((devices) => {
            const list = listOutputs(devices);
            if (sameList(list, outputs)) {
                return false;
            }
            outputs = list;
            log("[js] audio outputs: " + (list.length ? list.map((d) => d.name).join(", ") : "none named (the browser names them only with the microphone permission)"));
            tellApp();
            return true;
        }, (error) => {
            log("[js] audio outputs not listed: " + (error && (error.name || error.message)));
            return false;
        }).then((changed) => {
            refreshing = null;
            if (again) {
                again = false;
                return refresh().then((c) => changed || c);
            }
            return changed;
        });
        return refreshing;
    };

    return {
        // At start: the list, and a new one when a device is plugged in or out, or when the site is given (or loses)
        // the microphone permission; nothing is asked
        start() {
            const m = media();
            if (!m) {
                log("[js] no audio output devices in this browser (mediaDevices)");
                return Promise.resolve(false);
            }
            if (typeof m.addEventListener === "function") {
                m.addEventListener("devicechange", () => { refresh(); });
            }
            if (nav.permissions && typeof nav.permissions.query === "function") {
                Promise.resolve().then(() => nav.permissions.query({ name: "microphone" })).then((status) => {
                    if (status) {
                        status.onchange = () => { refresh(); };
                    }
                }, () => {});
            }
            return refresh();
        },
        refresh,
        outputs: () => outputs.slice(),
        has: (id) => outputs.some((d) => d.id === String(id)),
    };
}
