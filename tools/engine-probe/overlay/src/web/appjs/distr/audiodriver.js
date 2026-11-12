

async function URLFromFiles(files) {
    const promises = files.map(file =>
        fetch(file).then(response => response.text())
    );

    const texts = await Promise.all(promises);
    const text = texts.join("");
    const blob = new Blob([text], { type: "application/javascript" });
    return URL.createObjectURL(blob);
}

let AudioDriver = (function () {

    let audioContext = null;
    let processor = null;

    var api = {

        inited: false,
        onInited: null,
        // parity overlay: called with { requestId, url, path } when the engine asks for a sound font
        onLoadSoundFont: null,
        // parity overlay: called with { requestId, ok } once the engine has read the sound font
        onSoundFontAdded: null,

        // parity overlay (item 4c): true when the browser has no Web Audio, and the app goes on without sound
        unavailable: false,

        // parity overlay (item 2e4b): called with the MIDI 1.0 messages (packed) the engine played, while the app
        // has a MIDI output open (setMidiOutputConnected)
        onMidiOut: null,
        midiOutputConnected: false,

        setup: async function(config, rpcPort, audio_context) {

            // parity overlay (item 4c): a browser without Web Audio (Playwright's WebKit for Windows has no
            // AudioContext; Safari has it since 14.1, AudioWorklet too) threw here, an error on the page, and
            // the app went on without sound anyway. Now it says so and goes on: the driver stays uninitialised,
            // so the app never opens it, and playback stays off, as with no audio device.
            const Context = window.AudioContext || window.webkitAudioContext
            if (!audio_context && (!Context || typeof AudioWorkletNode === "undefined")) {
                api.unavailable = true
                console.log("[js] no Web Audio in this browser (" + (Context ? "AudioWorklet" : "AudioContext") + "): the app goes on without sound")
                return
            }

            if (audio_context) {
                audioContext = audio_context
            } else {
                audioContext = new Context()
            }

            try {

                const code = await URLFromFiles([
                    './MuseAudio.js',
                    './distr/audio_worklet_processor.js'
                ]);

                await audioContext.audioWorklet.addModule(code)
                processor = new AudioWorkletNode(audioContext, 'musedriver-processor', {
                                numberOfInputs: 0,
                                numberOfOutputs: 1,
                                outputChannelCount: [2],
                                });
                console.log("[processor-main] create AudioWorkletNode for audio_worklet_processor")

            } catch (error) {
                console.error(error)
            }

            // parity overlay (item 4c): the worklet could not be made; as above, no sound instead of a page error
            if (!processor) {
                api.unavailable = true
                console.log("[js] the audio worklet could not start: the app goes on without sound")
                return
            }

            // driver (processor) -> main
            processor.port.onmessage = function(event) {
                // parity overlay (item 2e4b): the notes for the MIDI output, many a second while playing: not logged
                if (event.data && event.data.type == "MIDI_OUT") {
                    if (api.onMidiOut) {
                        api.onMidiOut(event.data.messages);
                    }
                    return;
                }

                console.log("[processor]", event.data)

                if (event.data.type == "DRIVER_INITED") {
                    api.inited = true;
                    if (api.onInited) {
                        api.onInited();
                    }
                } else if (event.data.type == "LOAD_SOUND_FONT") {
                    if (api.onLoadSoundFont) {
                        api.onLoadSoundFont(event.data);
                    }
                } else if (event.data.type == "SOUND_FONT_ADDED") {
                    if (api.onSoundFontAdded) {
                        api.onSoundFontAdded(event.data);
                    }
                }
            }

            processor.port.postMessage({
                type: 'INITIALIZE_DRIVER',
                config: config,
                rpcPort: rpcPort,
                options: {}
            }, [rpcPort]); 

            // parity overlay (item 2e4b): an output the app opened before the worklet existed
            if (api.midiOutputConnected) {
                processor.port.postMessage({ type: "MIDI_OUTPUT_CONNECTED", connected: true });
            }
        },

        // parity overlay: a message to the engine's worklet, with buffers to hand over without copying
        postToEngine: function(message, transfer) {
            if (!processor) return;
            processor.port.postMessage(message, transfer || []);
        },

        // parity overlay (item 2e4b): whether the app's MIDI output port has an output open; the engine sends the
        // notes it plays only then
        setMidiOutputConnected: function(connected) {
            api.midiOutputConnected = Boolean(connected);
            if (!processor) return;
            processor.port.postMessage({ type: "MIDI_OUTPUT_CONNECTED", connected: api.midiOutputConnected });
        },

        outputSpec: function() {
            return {
                sampleRate: audioContext.sampleRate,
                samplesPerChannel: Math.max(Math.round(audioContext.baseLatency * audioContext.sampleRate), 128),
                audioChannelCount: audioContext.destination.channelCount
            }
        },

        open: function() {
            console.log("[driver]", "open")
            if (!processor) return;
            processor.connect(audioContext.destination)
            audioContext.resume()
        },

        resume: function() {
            console.log("[driver]", "resume")
            if (!audioContext) return;
            audioContext.resume()
        },

        suspend: function() {
            console.log("[driver]", "suspend")
            if (!audioContext) return;
            audioContext.suspend();
        },

        close: function() {
            console.log("[driver]", "close")
            if (!processor) return;
            processor.disconnect()
        }
    }

    return api;

})();

export default AudioDriver;