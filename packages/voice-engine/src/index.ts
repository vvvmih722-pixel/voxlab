/**
 * VoxLab voice engine.
 *
 * MediaStream in → MediaStream out. No DOM, no framework, no network. All
 * processing happens on-device; no audio ever leaves the machine.
 */
import createStretch from 'signalsmith-stretch';
import { buildGraph, type AudioGraph, type StretchLike } from './graph.js';
import { PRESETS, clampParam, defaultValues, resolvePreset, validatePresetFile } from './presets.js';
import { encodeWav, peakLevel } from './wav.js';
import type {
  EngineState,
  InputProcessing,
  LatencyReport,
  ParamKey,
  ParamValues,
  RecordingResult,
  VoiceEngineOptions,
} from './types.js';

export * from './types.js';
export { PRESETS, PARAM_KEYS, clampParam, defaultValues, getPreset, resolvePreset, validatePresetFile } from './presets.js';
export { encodeWav, peakLevel } from './wav.js';

const DEFAULT_PROCESSING: InputProcessing = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
};

interface RecorderBlock {
  buffer: Float32Array;
  frames: number;
}

export class VoiceEngine {
  readonly ctx: AudioContext;
  private readonly graph: AudioGraph;
  private readonly stretch: StretchLike;
  private readonly crusher: AudioWorkletNode;

  private source: MediaStreamAudioSourceNode | null = null;
  private inputStream: MediaStream | null = null;

  private values: ParamValues = defaultValues();
  private presetId = 'clean';
  private processing: InputProcessing = { ...DEFAULT_PROCESSING };
  private monitorEnabled = false;

  private recording = false;
  private blocks: RecorderBlock[] = [];
  private recordedFrames = 0;
  private clippedFrames = 0;
  private startResolve: (() => void) | null = null;
  private stopResolve: ((frames: number) => void) | null = null;

  private stretchLatencySeconds = 0;
  private disposed = false;

  private constructor(
    ctx: AudioContext,
    graph: AudioGraph,
    stretch: StretchLike,
    crusher: AudioWorkletNode,
  ) {
    this.ctx = ctx;
    this.graph = graph;
    this.stretch = stretch;
    this.crusher = crusher;

    graph.recorder.port.onmessage = (event: MessageEvent) => {
      const message = event.data as
        | { type: 'started' }
        | { type: 'block'; buffer: Float32Array; frames: number }
        | { type: 'stopped'; frames: number; clippedFrames: number };

      if (message.type === 'started') {
        this.startResolve?.();
        this.startResolve = null;
      } else if (message.type === 'block') {
        if (this.recording) {
          this.blocks.push({ buffer: message.buffer, frames: message.frames });
          this.recordedFrames += message.frames;
        }
      } else if (message.type === 'stopped') {
        this.clippedFrames = message.clippedFrames;
        this.stopResolve?.(message.frames);
        this.stopResolve = null;
      }
    };
  }

  /**
   * Build the engine. Must be called from a user gesture in the browser so the
   * AudioContext is allowed to start.
   */
  static async create(options: VoiceEngineOptions): Promise<VoiceEngine> {
    const errors = validatePresetFile();
    if (errors.length > 0) {
      throw new Error(`presets.json is invalid:\n- ${errors.join('\n- ')}`);
    }

    const ctx =
      options.audioContext ??
      new AudioContext({ latencyHint: 'interactive' });

    if (ctx.state === 'suspended') await ctx.resume();

    await Promise.all([
      ctx.audioWorklet.addModule(options.worklets.bitCrusher),
      ctx.audioWorklet.addModule(options.worklets.recorder),
    ]);

    if (options.stretchModuleUrl) {
      (createStretch as unknown as { moduleUrl?: string }).moduleUrl =
        options.stretchModuleUrl;
    }

    const stretchNode = (await createStretch(ctx, {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    })) as StretchLike;

    await stretchNode.configure({ blockMs: PRESETS.engine.blockMs });

    const crusher = new AudioWorkletNode(ctx, 'voxlab-bit-crusher', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
    });
    const recorder = new AudioWorkletNode(ctx, 'voxlab-recorder', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { blockSize: 4096 },
    });

    const graph = buildGraph(ctx, stretchNode, crusher, recorder, PRESETS.engine);
    const engine = new VoiceEngine(ctx, graph, stretchNode, crusher);

    await stretchNode.start();
    engine.stretchLatencySeconds = await stretchNode.latency();

    engine.setPreset('natural');
    return engine;
  }

  /** The processed stream. Feed this to a peer connection or a recorder. */
  get outputStream(): MediaStream {
    return this.graph.streamDestination.stream;
  }

  get isRunning(): boolean {
    return this.source !== null;
  }

  get isRecording(): boolean {
    return this.recording;
  }

  /** Enumerate microphones. Labels are only populated after permission. */
  static async listInputDevices(): Promise<MediaDeviceInfo[]> {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices.filter((device) => device.kind === 'audioinput');
  }

  async startMicrophone(deviceId?: string): Promise<void> {
    this.assertAlive();
    this.stopMicrophone();

    const audio: MediaTrackConstraints = {
      echoCancellation: this.processing.echoCancellation,
      noiseSuppression: this.processing.noiseSuppression,
      autoGainControl: this.processing.autoGainControl,
      channelCount: 1,
    };
    if (deviceId) audio.deviceId = { exact: deviceId };

    const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    this.inputStream = stream;
    this.source = this.ctx.createMediaStreamSource(stream);
    this.source.connect(this.graph.input);
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  stopMicrophone(): void {
    if (this.source) {
      this.source.disconnect();
      this.source = null;
    }
    if (this.inputStream) {
      for (const track of this.inputStream.getTracks()) track.stop();
      this.inputStream = null;
    }
  }

  /**
   * Toggle the browser's own microphone processing. These run BEFORE our
   * graph, so they change what the pitch tracker receives.
   */
  async setInputProcessing(processing: Partial<InputProcessing>): Promise<void> {
    this.processing = { ...this.processing, ...processing };
    const track = this.inputStream?.getAudioTracks()[0];
    if (!track) return;

    const wanted = {
      echoCancellation: this.processing.echoCancellation,
      noiseSuppression: this.processing.noiseSuppression,
      autoGainControl: this.processing.autoGainControl,
    };

    try {
      await track.applyConstraints(wanted);
    } catch {
      // Some devices reject live constraint changes outright.
    }

    // applyConstraints can resolve successfully and still be ignored by the
    // device or driver. Verify, and fall back to re-acquiring the stream with
    // the constraints baked in — that path is honoured more often.
    if (this.processingMismatches().length > 0) {
      const deviceId = track.getSettings().deviceId;
      try {
        await this.startMicrophone(deviceId);
      } catch {
        // Re-acquisition failed (device busy, permission revoked). Keep the
        // existing stream rather than leaving the user with no audio; the
        // mismatch is surfaced in the UI instead.
      }
    }
  }

  /**
   * Requested processing flags that the browser is not actually applying.
   * Non-empty means a toggle had no effect on this device.
   */
  processingMismatches(): (keyof InputProcessing)[] {
    const track = this.inputStream?.getAudioTracks()[0];
    if (!track) return [];
    const settings = track.getSettings();
    const keys: (keyof InputProcessing)[] = [
      'echoCancellation',
      'noiseSuppression',
      'autoGainControl',
    ];
    return keys.filter((key) => {
      const actual = settings[key];
      // Only report a mismatch when the browser reports a definite boolean.
      return typeof actual === 'boolean' && actual !== this.processing[key];
    });
  }

  setPreset(id: string): void {
    this.assertAlive();
    this.presetId = id;
    this.values = resolvePreset(id);
    this.pushValues();
  }

  setParam(key: ParamKey, value: number): void {
    this.assertAlive();
    this.values[key] = clampParam(key, value);
    // Moving a slider means the sound is no longer exactly the stored preset.
    this.presetId = 'custom';
    this.pushValues();
  }

  setParams(values: Partial<ParamValues>): void {
    this.assertAlive();
    for (const [key, value] of Object.entries(values)) {
      if (value !== undefined) this.values[key as ParamKey] = clampParam(key as ParamKey, value);
    }
    this.presetId = 'custom';
    this.pushValues();
  }

  private pushValues(): void {
    this.graph.apply(this.values);
    void this.stretch.schedule({
      semitones: this.values.pitch,
      formantSemitones: this.values.formant,
      formantCompensation: PRESETS.engine.formantCompensation,
      formantBaseHz: this.values.formantBaseHz,
      tonalityHz: PRESETS.engine.tonalityHz,
    });
  }

  /** Headphone monitor. Off by default: speakers will feed back into the mic. */
  setMonitor(enabled: boolean): void {
    this.assertAlive();
    this.monitorEnabled = enabled;
    this.graph.monitor.gain.setTargetAtTime(enabled ? 1 : 0, this.ctx.currentTime, 0.02);
  }

  async startRecording(): Promise<void> {
    this.assertAlive();
    if (this.recording) return;
    this.blocks = [];
    this.recordedFrames = 0;
    this.clippedFrames = 0;
    this.recording = true;
    const started = new Promise<void>((resolve) => {
      this.startResolve = resolve;
    });
    this.graph.recorder.port.postMessage({ type: 'start' });
    await started;
  }

  async stopRecording(): Promise<RecordingResult> {
    this.assertAlive();
    if (!this.recording) throw new Error('Not recording');

    const stopped = new Promise<number>((resolve) => {
      this.stopResolve = resolve;
    });
    this.graph.recorder.port.postMessage({ type: 'stop' });
    const frames = await stopped;
    this.recording = false;

    const samples = new Float32Array(frames);
    let offset = 0;
    for (const block of this.blocks) {
      samples.set(block.buffer.subarray(0, block.frames), offset);
      offset += block.frames;
    }
    this.blocks = [];

    const bytes = encodeWav([samples], { sampleRate: this.ctx.sampleRate, channels: 1 });
    const blob = new Blob([bytes], { type: 'audio/wav' });

    return {
      blob,
      durationSeconds: frames / this.ctx.sampleRate,
      sampleRate: this.ctx.sampleRate,
      channels: 1,
      bytes: blob.size,
    };
  }

  /** Frames that hit full scale during the last recording. */
  get lastRecordingClippedFrames(): number {
    return this.clippedFrames;
  }

  /** Peak of the last recording, for a "this is silent" hint. */
  get recordedFramesCount(): number {
    return this.recordedFrames;
  }

  async getLatency(): Promise<LatencyReport> {
    this.stretchLatencySeconds = await this.stretch.latency();
    const baseMs = (this.ctx.baseLatency ?? 0) * 1000;
    const outputMs = ((this.ctx as AudioContext & { outputLatency?: number }).outputLatency ?? 0) * 1000;
    const stretchMs = this.stretchLatencySeconds * 1000;
    const quantumMs = (128 / this.ctx.sampleRate) * 1000;
    return {
      baseMs,
      outputMs,
      stretchMs,
      quantumMs,
      estimatedTotalMs: baseMs + outputMs + stretchMs + quantumMs,
      sampleRate: this.ctx.sampleRate,
    };
  }

  /** RMS level 0..1 of the processed signal, for a meter. */
  getLevel(): number {
    const buffer = new Float32Array(this.graph.analyser.fftSize);
    this.graph.analyser.getFloatTimeDomainData(buffer);
    let sum = 0;
    for (let i = 0; i < buffer.length; i++) sum += buffer[i]! * buffer[i]!;
    return Math.sqrt(sum / buffer.length);
  }

  /** Peak of an arbitrary buffer — re-exported for shell convenience. */
  static peak(channelData: Float32Array[]): number {
    return peakLevel(channelData);
  }

  getState(): EngineState {
    const track = this.inputStream?.getAudioTracks()[0];
    return {
      running: this.isRunning,
      recording: this.recording,
      monitorEnabled: this.monitorEnabled,
      presetId: this.presetId,
      values: { ...this.values },
      inputProcessing: { ...this.processing },
      appliedInputSettings: track ? (track.getSettings() as Record<string, unknown>) : null,
      deviceLabel: track?.label ?? null,
    };
  }

  private assertAlive(): void {
    if (this.disposed) throw new Error('VoiceEngine has been disposed');
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.stopMicrophone();
    try {
      await this.stretch.stop();
    } catch {
      /* worklet may already be gone */
    }
    try {
      this.stretch.disconnect();
    } catch {
      /* already detached */
    }
    this.graph.dispose();
    await this.ctx.close();
  }
}
