// parity overlay (items 2e4a and 2e4b of docs/PARIDADE.md): MIDI input and output from the browser (Web MIDI), for the
// app's MIDI ports.
//
// On the desktop, the app's MIDI input port (WinMidiInPort, CoreMidiInPort, AlsaMidiInPort) lists the system's MIDI
// inputs, connects to the one chosen in Preferences > Audio & MIDI > "MIDI input" (or the first one), and hands each
// message to the app (MidiInputOutputController: note input, sound preview). On the web the port is WebMidiInPort
// (overlay/src/framework/midi/internal/platform/web), and this file is its other half: it lists the browser's MIDI
// inputs (navigator.requestMIDIAccess), listens to the chosen one, and calls the app with each channel message as the
// desktop's driver gives it (WinMM's packed message: status | data1 << 8 | data2 << 16).
//
// MIDI output (item 2e4b): on the desktop, the app's MIDI output port (WinMidiOutPort...) lists the system's MIDI
// outputs without the software synthesizers (WinMM's MOD_SWSYNTH, the "Microsoft GS Wavetable Synth"), connects to the
// one chosen in Preferences > Audio & MIDI > "MIDI output" ("No device" by default), and the audio engine sends it each
// event it plays (FluidSynth::handleEvent). On the web the port is WebMidiOutPort, which opens the output here
// (connectOutput); the engine runs in the page's audio worklet, which has no Web MIDI, so its events come to the page
// (audiodriver.js, onMidiOut) and are sent here (sendOutput) to the open output, as they come.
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

// The connected ports of a map of a MIDIAccess (inputs or outputs), as { id, name }, in the browser's order
function listPorts(ports, keep = () => true) {
    const list = [];
    if (!ports) {
        return list;
    }
    ports.forEach((port) => {
        if (port && port.state !== "disconnected" && keep(port)) {
            list.push({ id: String(port.id), name: String(port.name || port.id) });
        }
    });
    return list;
}

// The connected inputs of a MIDIAccess, as { id, name }, in the browser's order
export function listInputs(access) {
    return listPorts(access && access.inputs);
}

// A software synthesizer of the system, which WinMidiOutPort leaves out of the list (WinMM's MOD_SWSYNTH: on Windows,
// the "Microsoft GS Wavetable Synth", "...SW Synth" in old versions). Web MIDI doesn't say what a port is, so it is
// known by its name; Chrome's own Windows backend already leaves it out.
export function isSoftwareSynth(name) {
    return /^Microsoft GS Wavetable (SW )?Synth$/i.test(String(name || "").trim());
}

// The connected outputs of a MIDIAccess, as { id, name }, in the browser's order, without the software synthesizers
export function listOutputs(access) {
    return listPorts(access && access.outputs, (port) => !isSoftwareSynth(port.name));
}

// The bytes of a packed MIDI 1.0 channel message (status | data1 << 8 | data2 << 16, as the app's ports give it to
// WinMM's midiOutShortMsg); null for what isn't one
export function unpackChannelMessage(packed) {
    const status = packed & 0xFF;
    const length = channelMessageLength(status);
    if (!length) {
        return null;
    }
    const bytes = [status, (packed >>> 8) & 0x7F, (packed >>> 16) & 0x7F];
    return bytes.slice(0, length);
}

const sameList = (a, b) => a.length === b.length && a.every((d, i) => d.id === b[i].id && d.name === b[i].name);

// navigator: the browser's (requestMIDIAccess, permissions); app(): the app's exports once it has started (null
// before): _parityMidiDevicesChanged(first), _parityMidiOutputsChanged(first) and _parityMidiMessage(packed, ms);
// onOutputConnected(open): when an output is opened or closed (the page tells the audio engine); log: console.log
export function createWebMidi({ navigator: nav, app, log = () => {}, now = () => performance.now(), onOutputConnected = () => {} }) {
    let access = null;
    let requesting = null;
    let inputs = [];
    let outputs = [];
    let connected = null; // the MIDIInput listened to
    let connectedAt = 0;
    let output = null; // the MIDIOutput sent to
    let sentCount = 0;
    let state = "none"; // none, unsupported, prompt, denied, granted, error

    const supported = () => Boolean(nav && typeof nav.requestMIDIAccess === "function");

    // first: the first list after the browser gave access (the app then connects as at start)
    const tellApp = (first) => {
        const a = app();
        if (a && a._parityMidiDevicesChanged) {
            a._parityMidiDevicesChanged(first ? 1 : 0);
        }
    };
    const tellAppOutputs = (first) => {
        const a = app();
        if (a && a._parityMidiOutputsChanged) {
            a._parityMidiOutputsChanged(first ? 1 : 0);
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
        let changed = false;
        if (first || !sameList(list, inputs)) {
            inputs = list;
            log("[js] MIDI inputs: " + (list.length ? list.map((d) => d.name).join(", ") : "none"));
            tellApp(first);
            changed = true;
        }
        const outList = listOutputs(access);
        if (first || !sameList(outList, outputs)) {
            outputs = outList;
            log("[js] MIDI outputs: " + (outList.length ? outList.map((d) => d.name).join(", ") : "none"));
            tellAppOutputs(first);
            changed = true;
        }
        return changed;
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
        outputs: () => outputs.slice(),
        connectOutput(id) {
            this.disconnectOutput();
            if (!access || !access.outputs) {
                return false;
            }
            let port = null;
            access.outputs.forEach((p) => {
                if (String(p.id) === String(id) && p.state !== "disconnected" && !isSoftwareSynth(p.name)) {
                    port = p;
                }
            });
            if (!port) {
                return false;
            }
            output = port;
            sentCount = 0;
            if (typeof port.open === "function") {
                Promise.resolve(port.open()).catch(() => {});
            }
            log("[js] MIDI output connected: " + port.name);
            onOutputConnected(true);
            return true;
        },
        disconnectOutput() {
            if (!output) {
                return;
            }
            const port = output;
            output = null;
            onOutputConnected(false);
            if (typeof port.close === "function") {
                Promise.resolve(port.close()).catch(() => {});
            }
            log("[js] MIDI output disconnected: " + port.name + " (" + sentCount + " messages sent)");
        },
        connectedOutput: () => (output ? String(output.id) : ""),
        // One packed MIDI 1.0 message, or a list of them, to the open output, at once (the desktop's port sends each
        // event when the engine plays it: midiOutShortMsg); false when no output is open
        sendOutput(messages) {
            if (!output) {
                return false;
            }
            const list = Array.isArray(messages) ? messages : [messages];
            for (const packed of list) {
                const bytes = unpackChannelMessage(packed);
                if (!bytes) {
                    continue;
                }
                try {
                    output.send(bytes);
                    sentCount++;
                } catch (error) {
                    log("[js] MIDI output send failed: " + (error && (error.name || error.message)));
                    return false;
                }
            }
            return true;
        },
        sentCount: () => sentCount,
        state: () => state,
    };
}
