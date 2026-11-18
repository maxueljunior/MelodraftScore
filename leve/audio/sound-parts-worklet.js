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
