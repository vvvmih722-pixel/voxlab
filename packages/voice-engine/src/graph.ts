/**
 * Web Audio graph construction. Original implementation — every effect below
 * is built from native Web Audio nodes plus the two VoxLab worklets, so the
 * only third-party runtime dependency in the whole engine is the pitch/formant
 * processor.
 *
 *   source ─► input ─┬─► dry ────────────────────────────────────┐
 *                    │                                           │
 *                    └─► stretch ─► ring ─► crush ─► drive ─►     │
 *                        wobble ─► shelf ─► lowpass ─┬─► wet ────┤
 *                                                    │           ▼
 *                                                    └─► echo ─► sum ─►
 *                        limiter ─► output ─► recorder ─┬─► stream out
 *                                                       ├─► analyser
 *                                                       └─► monitor ─► speakers
 */
import type { ParamValues, PresetFile } from './types.js';

export interface AudioGraph {
  /** Connect a MediaStreamAudioSourceNode here. */
  readonly input: GainNode;
  /** Post-limiter signal, before the recorder tap. */
  readonly output: GainNode;
  readonly recorder: AudioWorkletNode;
  readonly analyser: AnalyserNode;
  readonly streamDestination: MediaStreamAudioDestinationNode;
  readonly monitor: GainNode;
  /** Push a full parameter set onto the graph. */
  apply(values: ParamValues): void;
  /** Route around the pitch/formant stage, removing its lookahead latency. */
  setStretchBypass(bypassed: boolean): void;
  /** Stop oscillators and disconnect everything. */
  dispose(): void;
}

const MAX_WOBBLE_SECONDS = 0.0025;
const WOBBLE_BASE_SECONDS = 0.003;

/** Soft-clip curve. Identity at drive 0 so the Clean preset stays untouched. */
function makeDriveCurve(drive: number, size = 2048) {
  const curve = new Float32Array(size);
  if (drive < 0.001) {
    for (let i = 0; i < size; i++) curve[i] = (i / (size - 1)) * 2 - 1;
    return curve;
  }
  const k = 1 + drive * 30;
  const norm = Math.tanh(k);
  for (let i = 0; i < size; i++) {
    const x = (i / (size - 1)) * 2 - 1;
    curve[i] = Math.tanh(k * x) / norm;
  }
  return curve;
}

export interface StretchLike extends AudioNode {
  schedule(params: Record<string, unknown>): Promise<unknown>;
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  latency(): Promise<number>;
  configure(config: Record<string, unknown>): Promise<unknown>;
}

export function buildGraph(
  ctx: AudioContext,
  stretch: StretchLike,
  crusher: AudioWorkletNode,
  recorder: AudioWorkletNode,
  engineConfig: PresetFile['engine'],
): AudioGraph {
  const gain = (value: number) => {
    const node = ctx.createGain();
    node.gain.value = value;
    return node;
  };

  const input = gain(1);
  const dry = gain(0);
  const wet = gain(1);
  const sum = gain(1);

  // --- Ring modulation -------------------------------------------------
  const ringInput = gain(1);
  const ringDry = gain(1);
  const ringWet = gain(0);
  const ringOut = gain(1);
  // gain.value stays 0; the oscillator drives it, giving true multiplication.
  const ringMultiply = gain(0);
  const ringOsc = ctx.createOscillator();
  ringOsc.type = 'sine';
  ringOsc.frequency.value = 90;
  const ringDepth = gain(1);

  ringOsc.connect(ringDepth).connect(ringMultiply.gain);
  ringInput.connect(ringDry).connect(ringOut);
  ringInput.connect(ringMultiply).connect(ringWet).connect(ringOut);

  // --- Saturation ------------------------------------------------------
  const drive = ctx.createWaveShaper();
  drive.curve = makeDriveCurve(0);
  drive.oversample = '4x';

  // --- Wobble (delay-line vibrato) -------------------------------------
  const wobble = ctx.createDelay(0.05);
  wobble.delayTime.value = WOBBLE_BASE_SECONDS;
  const wobbleLfo = ctx.createOscillator();
  wobbleLfo.type = 'sine';
  wobbleLfo.frequency.value = 5;
  const wobbleDepth = gain(0);
  wobbleLfo.connect(wobbleDepth).connect(wobble.delayTime);

  // --- Tone ------------------------------------------------------------
  const shelf = ctx.createBiquadFilter();
  shelf.type = 'lowshelf';
  shelf.frequency.value = 220;
  shelf.gain.value = 0;

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 18000;
  lowpass.Q.value = 0.707;

  // --- Echo ------------------------------------------------------------
  const echoDelay = ctx.createDelay(1);
  echoDelay.delayTime.value = 0.22;
  const echoDamp = ctx.createBiquadFilter();
  echoDamp.type = 'lowpass';
  echoDamp.frequency.value = 3500;
  const echoFeedback = gain(0);
  const echoWet = gain(0);

  echoDelay.connect(echoDamp);
  echoDamp.connect(echoFeedback).connect(echoDelay); // legal cycle: contains a DelayNode
  echoDamp.connect(echoWet).connect(wet);

  // --- Output stage ----------------------------------------------------
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = engineConfig.limiter.thresholdDb;
  limiter.knee.value = engineConfig.limiter.kneeDb;
  limiter.ratio.value = engineConfig.limiter.ratio;
  limiter.attack.value = engineConfig.limiter.attackSeconds;
  limiter.release.value = engineConfig.limiter.releaseSeconds;

  const output = gain(1);
  const monitor = gain(0); // headphones off by default — feedback risk
  const streamDestination = ctx.createMediaStreamDestination();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;

  // Pitch/formant bypass path. When neither pitch nor formant is shifted the
  // stretch stage is sonically transparent but still costs its full lookahead
  // (~90 ms). Routing around it removes that latency entirely.
  const stretchWet = gain(1);
  const stretchBypass = gain(0);

  // --- Wiring ----------------------------------------------------------
  input.connect(dry).connect(sum);
  input.connect(stretch);
  stretch.connect(stretchWet).connect(ringInput);
  input.connect(stretchBypass).connect(ringInput);
  ringOut.connect(crusher);
  crusher.connect(drive);
  drive.connect(wobble);
  wobble.connect(shelf).connect(lowpass);
  lowpass.connect(wet);
  lowpass.connect(echoDelay);
  wet.connect(sum);

  sum.connect(limiter).connect(output);
  output.connect(recorder);
  output.connect(analyser);
  recorder.connect(streamDestination);
  recorder.connect(monitor).connect(ctx.destination);

  ringOsc.start();
  wobbleLfo.start();

  let lastDrive = -1;

  function apply(values: ParamValues): void {
    const now = ctx.currentTime;
    // Small ramp instead of .value writes: avoids zipper noise while dragging.
    const ramp = (param: AudioParam, target: number) => {
      param.setTargetAtTime(target, now, 0.015);
    };

    ramp(dry.gain, 1 - values.amount);
    ramp(wet.gain, values.amount);

    ramp(ringDry.gain, 1 - values.ringMix);
    ramp(ringWet.gain, values.ringMix);
    ramp(ringOsc.frequency, values.ringFreq);

    const crushParam = crusher.parameters.get('crush');
    if (crushParam) ramp(crushParam, values.crush);

    // Rebuilding a 2048-point curve on every drag tick is wasteful; only do it
    // when drive actually moved.
    if (Math.abs(values.drive - lastDrive) > 0.001) {
      drive.curve = makeDriveCurve(values.drive);
      lastDrive = values.drive;
    }

    ramp(wobbleLfo.frequency, values.vibratoRate);
    ramp(wobbleDepth.gain, values.vibratoDepth * MAX_WOBBLE_SECONDS);

    ramp(shelf.gain, values.warmth * 7);
    ramp(lowpass.frequency, 18000 * Math.pow(4000 / 18000, values.warmth));

    ramp(echoDelay.delayTime, values.echoTime / 1000);
    // Hard ceiling below unity, independent of the UI, so a bad value from any
    // caller cannot make the delay loop self-oscillate.
    ramp(echoFeedback.gain, Math.min(0.85, Math.max(0, values.echoFeedback)));
    ramp(echoWet.gain, values.echoMix);

    ramp(output.gain, values.outputGain);
  }

  let stretchBypassed = false;

  function setStretchBypass(bypassed: boolean): void {
    if (bypassed === stretchBypassed) return;
    stretchBypassed = bypassed;
    const now = ctx.currentTime;
    // Short crossfade rather than a hard switch, to avoid a click.
    stretchWet.gain.setTargetAtTime(bypassed ? 0 : 1, now, 0.008);
    stretchBypass.gain.setTargetAtTime(bypassed ? 1 : 0, now, 0.008);
  }

  function dispose(): void {
    try {
      ringOsc.stop();
      wobbleLfo.stop();
    } catch {
      /* already stopped */
    }
    for (const node of [
      input, dry, wet, sum, ringInput, ringDry, ringWet, ringOut, ringMultiply,
      ringDepth, drive, wobble, wobbleDepth, shelf, lowpass, echoDelay, echoDamp,
      echoFeedback, echoWet, limiter, output, monitor, analyser, recorder,
      crusher, streamDestination, stretchWet, stretchBypass,
    ]) {
      try {
        node.disconnect();
      } catch {
        /* node may already be detached */
      }
    }
  }

  return {
    input, output, recorder, analyser, streamDestination, monitor,
    apply, setStretchBypass, dispose,
  };
}
