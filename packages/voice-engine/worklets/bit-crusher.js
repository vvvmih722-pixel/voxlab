/**
 * VoxLab bit crusher — original implementation.
 *
 * Runs in AudioWorkletGlobalScope (no DOM, no imports, no module syntax).
 * Two classic degradations, both driven by one 0..1 `crush` parameter:
 *   1. Sample-and-hold decimation (effective sample-rate reduction)
 *   2. Bit-depth quantisation
 *
 * At crush = 0 the processor is a bit-exact passthrough, so it can sit in the
 * chain permanently without colouring the Clean preset.
 */
class VoxLabBitCrusher extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      {
        name: 'crush',
        defaultValue: 0,
        minValue: 0,
        maxValue: 1,
        automationRate: 'k-rate',
      },
    ];
  }

  constructor() {
    super();
    /** Per-channel sample-and-hold state. */
    this.held = [];
    this.counters = [];
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0];
    const output = outputs[0];
    if (!input || input.length === 0 || !output) return true;

    const crushParam = parameters.crush;
    const crush = crushParam && crushParam.length > 0 ? crushParam[0] : 0;
    const frames = output[0].length;

    // Bit-exact bypass.
    if (crush <= 0.0001) {
      for (let c = 0; c < output.length; c++) {
        const src = input[c];
        const dst = output[c];
        if (src) dst.set(src);
        else dst.fill(0);
      }
      return true;
    }

    // 16 bits down to 3 bits; hold 1 sample up to 32 samples.
    const bits = 16 - 13 * crush;
    const levels = Math.pow(2, bits - 1);
    const decimation = 1 + Math.floor(31 * crush);

    for (let c = 0; c < output.length; c++) {
      const src = input[c];
      const dst = output[c];
      if (!src) {
        dst.fill(0);
        continue;
      }
      if (this.held.length <= c) {
        this.held[c] = 0;
        this.counters[c] = 0;
      }
      let held = this.held[c];
      let counter = this.counters[c];

      for (let i = 0; i < frames; i++) {
        if (counter <= 0) {
          const sample = Math.max(-1, Math.min(1, src[i]));
          held = Math.round(sample * levels) / levels;
          counter = decimation;
        }
        dst[i] = held;
        counter--;
      }

      this.held[c] = held;
      this.counters[c] = counter;
    }

    return true;
  }
}

registerProcessor('voxlab-bit-crusher', VoxLabBitCrusher);
