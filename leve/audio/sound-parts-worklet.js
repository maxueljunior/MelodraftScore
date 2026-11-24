// Item L5d of docs/LEVE.md: more of the sound font, for a score opened after the audio engine started.
// This runs in the AudioWorklet, after the web prototype's audio_worklet_processor.js (the page joins the two
// scripts, as it joins MuseAudio.js before them), and teaches its processor one more message. The audio engine
// keeps the sound font as one file of the font's size, in which the page left empty the samples no score asked for
// yet; this puts the pieces the page downloaded since at their places in that same file, before the score's tracks
// are added (FluidSynth reads a preset's samples only when a channel selects it).
{
    const onMessageFromMain = MuseDriverProcessor.prototype.onMessageFromMain;
    MuseDriverProcessor.prototype.onMessageFromMain = function (event) {
        if (event.data.type !== "LEVE_SOUND_FONT_PARTS") {
            onMessageFromMain.call(this, event);
            return;
        }
        let ok = 0;
        try {
            const file = MuseAudio.FS.lookupPath(event.data.path).node.contents;
            for (const { ranges, bytes } of event.data.parts) {
                const data = new Uint8Array(bytes);
                let at = 0;
                for (const [offset, length] of ranges) {
                    file.set(data.subarray(at, at + length), offset);
                    at += length;
                }
            }
            ok = 1;
        } catch (error) {
            this.debugLog("sound font parts ERROR: " + error);
        }
        this.port.postMessage({ type: "LEVE_SOUND_FONT_PARTS_ADDED", requestId: event.data.requestId, ok: ok });
    };
}
// Item L6i: how big the audio engine's memory is, for tools/leve/measure-app.mjs.
{
    const onMessageFromMain = MuseDriverProcessor.prototype.onMessageFromMain;
    MuseDriverProcessor.prototype.onMessageFromMain = function (event) {
        if (event.data.type !== "LEVE_HEAP") {
            onMessageFromMain.call(this, event);
            return;
        }
        this.port.postMessage({ type: "LEVE_HEAP", bytes: MuseAudio.HEAPU8 ? MuseAudio.HEAPU8.length : 0 });
    };
}
// Item L6i: an exported file leaves nothing behind in the AudioWorklet. The encoders write it into Emscripten's file
// system in memory, whose array grows by copying into a new one each time (MEMFS.expandFileStorage), the old ones
// left to the worklet's garbage collector, which hardly ever runs there (104 MB still held after a 57.5 MB WAV); and
// the web prototype's engineplayback.cpp then reads the whole file into the audio engine's memory to send it, which
// grows that memory for good (WebAssembly memory never shrinks: 58 MB). Here the file grows by moving its bytes
// (ArrayBuffer.prototype.transfer, which lets the old array go at once), and when the engine opens it to read it, the
// bytes are taken out of the file (it then reads an empty file) and go to the engine's worker in the message the
// engine sends with them, handed over and not copied. The bytes written and sent are the same.
{
    const init = MuseDriverProcessor.prototype.init;
    MuseDriverProcessor.prototype.init = function (data) {
        init.call(this, data);
        const FS = MuseAudio.FS;
        const port = MuseAudio.mainPort;
        if (this.IS_USED_WORKER || !FS || !port || typeof ArrayBuffer.prototype.transfer !== "function") return;
        const whole = (bytes) => bytes.byteOffset === 0 && bytes.buffer.byteLength === bytes.length;
        const grow = (node, needed) => {
            const contents = node.contents;
            // (the first write makes the array: MEMFS copies the bytes written)
            if (!contents || !node.usedBytes || contents.length >= needed || !whole(contents)) return;
            // MEMFS's own steps: twice as big up to 1 MB, then an eighth more
            const capacity = Math.max(needed, contents.length < 1048576 ? contents.length * 2 : Math.floor(contents.length * 1.125));
            node.contents = new Uint8Array(contents.buffer.transfer(capacity));
        };
        const taken = new Map();
        const open = FS.open;
        FS.open = function (path, flags, mode) {
            const stream = open.call(FS, path, flags, mode);
            if (!stream.path.startsWith("/export/") || !FS.isFile(stream.node.mode)) return stream;
            const node = stream.node;
            if ((stream.flags & 3) === 0) {
                // Opened to be read: only by engineplayback.cpp (giveExportedFileToApp), once the encoder closed it
                const contents = node.contents;
                taken.set(stream.path, !contents ? new ArrayBuffer(0) : whole(contents) ? contents.buffer.transfer(node.usedBytes) : contents.slice(0, node.usedBytes).buffer);
                node.contents = null;
                node.usedBytes = 0;
            } else {
                const ops = stream.stream_ops;
                stream.stream_ops = Object.assign({}, ops, {
                    write(stream, buffer, offset, length, position, canOwn) {
                        grow(stream.node, position + length);
                        return ops.write(stream, buffer, offset, length, position, canOwn);
                    },
                });
            }
            return stream;
        };
        const post = port.postMessage;
        port.postMessage = function (message, transfer) {
            if (message && message.type === "PARITY_EXPORTED_AUDIO" && taken.has(message.path)) {
                const buffer = taken.get(message.path);
                taken.delete(message.path);
                message.buffer = buffer;
                message.ok = buffer.byteLength > 0;
                return post.call(this, message, [buffer]);
            }
            return arguments.length > 1 ? post.call(this, message, transfer) : post.call(this, message);
        };
    };
}
// Item L5v: the audio engine's WebAssembly, which the page took out of MuseAudio.js (leve/src/audio.ts, workletCode:
// the browser keeps something of each worklet script as big as the script, after its AudioContext is closed) and sends
// with INITIALIZE_DRIVER. MuseAudio.js's findWasmBinary gives it, when the init that follows starts the module.
{
    const init = MuseDriverProcessor.prototype.init;
    MuseDriverProcessor.prototype.init = function (data) {
        if (data.leveWasm) {
            globalThis.leveWasmBinary = new Uint8Array(data.leveWasm.buffer, data.leveWasm.byteOffset, data.leveWasm.byteLength);
        }
        init.call(this, data);
    };
}
