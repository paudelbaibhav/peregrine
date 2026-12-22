// The browser's audio thread: runs mixer.js, the same code the tests run in Node. Messages in: { state } once a frame.
import { SoundCore } from './mixer.js';

registerProcessor('peregrine-sound', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.core = new SoundCore(sampleRate, o.processorOptions.spec);
    this.port.onmessage = (e) => this.core.set(e.data);
  }
  process(_, [out]) {
    if (out.length > 1) this.core.render(out[0], out[1], out[0].length); else this.core.render(out[0], this.spare ||= new Float32Array(out[0].length), out[0].length);
    return true;
  }
});
