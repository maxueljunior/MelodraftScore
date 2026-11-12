// parity overlay (item 2e4a of docs/PARIDADE.md): MIDI input from the browser (Web MIDI), for the app's MIDI port.
//
// On the desktop, the app's MIDI input port (WinMidiInPort, CoreMidiInPort, AlsaMidiInPort) lists the system's MIDI
// inputs, connects to the one chosen in Preferences > Audio & MIDI > "MIDI input" (or the first one), and hands each
// message to the app (MidiInputOutputController: note input, sound preview). On the web the port is WebMidiInPort
// (overlay/src/framework/midi/internal/platform/web), and this file is its other half: it lists the browser's MIDI
// inputs (navigator.requestMIDIAccess), listens to the chosen one, and calls the app with each channel message as the
// desktop's driver gives it (WinMM's packed message: status | data1 << 8 | data2 << 16).
//
// A browser asks the user before a page may see MIDI devices. The page doesn't ask at start: when the site already
// has the permission, the devices are there from the start, as on the desktop; otherwise the request is made when the
// user opens Preferences > Audio & MIDI, where the MIDI input box is (request()). Browsers without Web MIDI (Safari,
// on the iPad too) have no device, and the box shows only "No device".

// The bytes of a channel message of this status byte, the status included (MIDI 1.0); 0 for what isn't one
export function channelMessageLength(status) {
    if (status < 0x80 || status >= 0xF0) {
        return 0;
    }
    const kind = status & 0xF0;
    return kind === 0xC0 || kind === 0xD0 ? 2 : 3;
}

// The channel messages of a Web MIDI message's data, packed as WinMM gives them to WinMidiInPort::doProcess
// (status | data1 << 8 | data2 << 16). System messages (sysex, clock, active sensing...) are left out, as
// Event::fromMidi10Package leaves them out on the desktop. A browser gives one message per event; more are split.
export function packChannelMessages(data) {
    const bytes = Array.from(data ?? []);
    const out = [];
    let i = 0;
    while (i < bytes.length) {
        const status = bytes[i];
        if (status === 0xF0) {
            // a system exclusive message: up to its end (0xF7)
            const end = bytes.indexOf(0xF7, i + 1);
            i = end < 0 ? bytes.length : end + 1;
            continue;
        }
        const length = channelMessageLength(status);
        if (!length) {
            i += status >= 0xF0 ? (status === 0xF2 ? 3 : status === 0xF1 || status === 0xF3 ? 2 : 1) : 1;
            continue;
        }
        const d1 = length > 1 ? (bytes[i + 1] ?? 0) & 0x7F : 0;
        const d2 = length > 2 ? (bytes[i + 2] ?? 0) & 0x7F : 0;
        out.push((status | (d1 << 8) | (d2 << 16)) >>> 0);
        i += length;
    }
    return out;
}

// The connected inputs of a MIDIAccess, as { id, name }, in the browser's order
export function listInputs(access) {
    const list = [];
    if (!access || !access.inputs) {
        return list;
    }
    access.inputs.forEach((port) => {
        if (port && port.state !== "disconnected") {
            list.push({ id: String(port.id), name: String(port.name || port.id) });
        }
    });
    return list;
}

const sameList = (a, b) => a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

// navigator: the browser's (requestMIDIAccess, permissions); app(): the app's exports once it has started (null
// before): _parityMidiDevicesChanged() and _parityMidiMessage(packed, ms); log: console.log
export function createWebMidi({ navigator: nav, app, log = () => {}, now = () => performance.now() }) {
    let access = null;
    let requesting = null;
    let inputs = [];
    let connected = null; // the MIDIInput listened to
    let connectedAt = 0;
    let state = "none"; // none, unsupported, prompt, denied, granted, error

    const supported = () => Boolean(nav && typeof nav.requestMIDIAccess === "function");

    // first: the first list after the browser gave access (the app then connects as at start)
    const tellApp = (first) => {
        const a = app();
        if (a && a._parityMidiDevicesChanged) {
            a._parityMidiDevicesChanged(first ? 1 : 0);
        }
    };

    const onMessage = (event) => {
        const a = app();
        if (!a || !a._parityMidiMessage) {
            return;
        }
        // the time since the port was opened, in ms, as WinMM's dwParam2 (the app doesn't use it)
        const ms = Math.max(0, Math.round((event.timeStamp ?? now()) - connectedAt)) >>> 0;
        for (const packed of packChannelMessages(event.data)) {
            a._parityMidiMessage(packed, ms);
        }
    };

    const refresh = (first = false) => {
        const list = listInputs(access);
        if (!first && sameList(list, inputs)) {
            return false;
        }
        inputs = list;
        log("[js] MIDI inputs: " + (list.length ? list.map((d) => d.name).join(", ") : "none"));
        tellApp(first);
        return true;
    };

    const open = (prompted) => {
        if (access) {
            return Promise.resolve(true);
        }
        if (!requesting) {
            requesting = nav.requestMIDIAccess({ sysex: false }).then((a) => {
                access = a;
                state = "granted";
                log("[js] MIDI access granted" + (prompted ? " (asked)" : ""));
                access.onstatechange = () => { refresh(); };
                refresh(true);
                return true;
            }, (error) => {
                requesting = null;
                state = error && error.name === "NotAllowedError" ? "denied" : "error";
                log("[js] MIDI access not given: " + (error && (error.name || error.message)));
                return false;
            });
        }
        return requesting;
    };

    return {
        // At start: the devices, without asking the user (only if the site already has the permission)
        async start() {
            if (!supported()) {
                state = "unsupported";
                log("[js] no Web MIDI in this browser");
                return false;
            }
            let permission = "prompt";
            try {
                permission = (await nav.permissions.query({ name: "midi", sysex: false })).state;
            } catch (error) {
                permission = "prompt";
            }
            state = permission;
            if (permission !== "granted") {
                log("[js] MIDI permission: " + permission + " (asked when Preferences > Audio & MIDI opens)");
                return false;
            }
            return open(false);
        },
        // When the user opens the page with the MIDI boxes: asks, if the site doesn't have the permission yet
        request() {
            if (!supported()) {
                return Promise.resolve(false);
            }
            return open(true);
        },
        inputs: () => inputs.slice(),
        connectInput(id) {
            this.disconnectInput();
            if (!access) {
                return false;
            }
            let port = null;
            access.inputs.forEach((p) => {
                if (String(p.id) === String(id) && p.state !== "disconnected") {
                    port = p;
                }
            });
            if (!port) {
                return false;
            }
            connected = port;
            connectedAt = now();
            port.onmidimessage = onMessage;
            if (typeof port.open === "function") {
                Promise.resolve(port.open()).catch(() => {});
            }
            log("[js] MIDI input connected: " + port.name);
            return true;
        },
        disconnectInput() {
            if (!connected) {
                return;
            }
            const port = connected;
            connected = null;
            port.onmidimessage = null;
            if (typeof port.close === "function") {
                Promise.resolve(port.close()).catch(() => {});
            }
            log("[js] MIDI input disconnected: " + port.name);
        },
        connectedInput: () => (connected ? String(connected.id) : ""),
        state: () => state,
    };
}
