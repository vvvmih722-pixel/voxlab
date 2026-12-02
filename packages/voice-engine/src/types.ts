/**
 * Public types for the VoxLab voice engine.
 *
 * The engine is framework-agnostic: it takes a MediaStream and produces a
 * MediaStream. It knows nothing about the DOM, React, or Chrome extensions.
 */

/** Every adjustable parameter. Keys match `params` in presets.json. */
export type ParamKey =
  | 'pitch'
  | 'formant'
  | 'amount'
  | 'warmth'
  | 'ringMix'
  | 'ringFreq'
  | 'crush'
  | 'drive'
  | 'vibratoRate'
  | 'vibratoDepth'
  | 'echoMix'
  | 'echoTime'
  | 'echoFeedback'
  | 'formantBaseHz'
  | 'outputGain';

export type ParamGroup = 'core' | 'tone' | 'character' | 'space' | 'advanced';

export interface ParamSpec {
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  default: number;
  group: ParamGroup;
  help?: string;
}

export interface Preset {
  id: string;
  name: string;
  tagline: string;
  description: string;
  /** Sparse: anything omitted falls back to the parameter default. */
  values: Partial<Record<ParamKey, number>>;
}

export interface PresetFile {
  schemaVersion: number;
  note: string;
  engine: {
    formantCompensation: boolean;
    tonalityHz: number;
    blockMs: number;
    limiter: {
      thresholdDb: number;
      kneeDb: number;
      ratio: number;
      attackSeconds: number;
      releaseSeconds: number;
    };
  };
  params: Record<ParamKey, ParamSpec>;
  presets: Preset[];
}

export type ParamValues = Record<ParamKey, number>;

/** Browser-side microphone processing flags (getUserMedia constraints). */
export interface InputProcessing {
  echoCancellation: boolean;
  noiseSuppression: boolean;
  autoGainControl: boolean;
}

export interface WorkletUrls {
  /** URL of worklets/bit-crusher.js */
  bitCrusher: string;
  /** URL of worklets/recorder.js */
  recorder: string;
}

export interface VoiceEngineOptions {
  /**
   * URLs for the engine's AudioWorklet modules. Supplied by the shell so the
   * engine never guesses a path: the web app serves them from /worklets/, an
   * extension would use chrome.runtime.getURL(). Deliberately avoids blob:
   * URLs so a strict Content-Security-Policy can still load them.
   */
  worklets: WorkletUrls;
  /** Reuse an existing context, or let the engine create one. */
  audioContext?: AudioContext;
  /**
   * Optional explicit URL for the Signalsmith Stretch worklet module. When
   * omitted the library builds a blob: URL itself, which is fine for a normal
   * web page but may be blocked by a strict CSP.
   */
  stretchModuleUrl?: string;
}

/**
 * Pitch/formant processing mode.
 * - `quality`: 90 ms block. Stable formants, best pitch tracking.
 * - `low`: 40 ms block. Shorter lookahead; formants wobble more on
 *   sustained vowels and very low pitches may track less reliably.
 */
export type LatencyMode = 'quality' | 'low';

export interface LatencyReport {
  /** AudioContext.baseLatency in milliseconds. */
  baseMs: number;
  /** AudioContext.outputLatency in milliseconds (0 if unsupported). */
  outputMs: number;
  /** Pitch/formant lookahead in ms. 0 when the stage is bypassed. */
  stretchMs: number;
  /** One AudioWorklet render quantum in milliseconds. */
  quantumMs: number;
  /** Sum of the above: an estimate, NOT a measurement. */
  estimatedTotalMs: number;
  sampleRate: number;
  mode: LatencyMode;
  /** True when audio routes around the pitch/formant stage entirely. */
  stretchBypassed: boolean;
}

/** Result of an actual loopback measurement, as opposed to a summed estimate. */
export interface LoopbackResult {
  /** Median round-trip time across the emitted clicks, in milliseconds. */
  medianMs: number;
  minMs: number;
  maxMs: number;
  /** How many clicks were successfully detected. */
  detected: number;
  attempted: number;
  /** Standard deviation, a rough jitter indicator. */
  jitterMs: number;
  mode: LatencyMode;
  stretchBypassed: boolean;
}

export interface RecordingResult {
  blob: Blob;
  durationSeconds: number;
  sampleRate: number;
  channels: number;
  bytes: number;
}

export interface EngineState {
  running: boolean;
  recording: boolean;
  monitorEnabled: boolean;
  presetId: string;
  values: ParamValues;
  inputProcessing: InputProcessing;
  /** What the browser actually granted, which can differ from what we asked. */
  appliedInputSettings: Record<string, unknown> | null;
  deviceLabel: string | null;
}
