/**
 * VoxLab recorder tap — original implementation.
 *
 * An inline passthrough node: audio flows through untouched while a copy is
 * accumulated and shipped to the main thread in transferable blocks. Sitting
 * permanently in the graph means starting a recording never re-wires nodes
 * and therefore never clicks or drops audio.
 *
 * Captures mono (input channels are averaged). Voice is mono at the source and
 * the whole engine runs a single channel, so this loses nothing.
 */
class VoxLabRecorder extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const opts = (options && options.processorOptions) || {};
    this.blockSize = opts.blockSize || 4096;
    this.active = false;
    this.pending = new Float32Array(this.blockSize);
    this.pendingFill = 0;
    this.totalFrames = 0;
    this.clippedFrames = 0;

    this.port.onmessage = (event) => {
      const message = event.data || {};
      if (message.type === 'start') {
        this.pendingFill = 0;
        this.totalFrames = 0;
        this.clippedFrames = 0;
        this.active = true;
        this.port.postMessage({ type: 'started', sampleRate: sampleRate });
      } else if (message.type === 'stop') {
        this.flush();
        this.active = false;
        this.port.postMessage({
          type: 'stopped',
          frames: this.totalFrames,
          clippedFrames: this.clippedFrames,
          sampleRate: sampleRate,
        });
      }
    };
  }

  /** Ship whatever is buffered, zero-padded to a whole block. */
  flush() {
    if (this.pendingFill === 0) return;
    const block = this.pending.slice(0, this.pendingFill);
    this.port.postMessage({ type: 'block', buffer: block, frames: block.length }, [
      block.buffer,
    ]);
    this.pendingFill = 0;
  }

  process(inputs, outputs) {
    const input = inputs[0];
    const output = outputs[0];

    // Passthrough first, so recording state can never affect live audio.
    if (output) {
      for (let c = 0; c < output.length; c++) {
        const src = input && input[c];
        if (src) output[c].set(src);
        else output[c].fill(0);
      }
    }

    if (!this.active || !input || input.length === 0 || !input[0]) return true;

    const frames = input[0].length;
    const channelCount = input.length;

    for (let i = 0; i < frames; i++) {
      let sample = 0;
      for (let c = 0; c < channelCount; c++) {
        const channel = input[c];
        if (channel) sample += channel[i];
      }
      sample /= channelCount;

      if (sample > 1 || sample < -1) this.clippedFrames++;

      this.pending[this.pendingFill++] = sample;
      this.totalFrames++;

      if (this.pendingFill === this.blockSize) {
        const block = this.pending;
        this.port.postMessage({ type: 'block', buffer: block, frames: block.length }, [
          block.buffer,
        ]);
        // The old buffer was transferred away; allocate a fresh one.
        this.pending = new Float32Array(this.blockSize);
        this.pendingFill = 0;
      }
    }

    return true;
  }
}

registerProcessor('voxlab-recorder', VoxLabRecorder);
