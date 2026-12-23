// Item L26b: hands the microphone's sound over to the page, as it comes (ears.ts).
registerProcessor(
  'melodraft-voice',
  class extends AudioWorkletProcessor {
    constructor() {
      super();
      this.kept = new Float32Array(2048);
      this.length = 0;
    }

    process([input]) {
      const sound = input[0];
      if (!sound) return true;
      this.kept.set(sound, this.length);
      this.length += sound.length;
      if (this.length + 128 > this.kept.length) {
        this.port.postMessage(this.kept.slice(0, this.length));
        this.length = 0;
      }
      return true;
    }
  },
);
