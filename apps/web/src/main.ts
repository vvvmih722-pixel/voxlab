/**
 * VoxLab web tuning bench.
 *
 * A thin shell: every preset value and every audio decision comes from
 * @voxlab/voice-engine. This file only wires DOM controls to engine calls.
 */
import {
  VoiceEngine,
  PRESETS,
  PARAM_KEYS,
  getPreset,
  type ParamKey,
  type ParamGroup,
  type LatencyMode,
  type InputProcessing,
  type RecordingResult,
} from '@voxlab/voice-engine';

declare const __BUILD_STAMP__: string;

function $<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`Missing element #${id}`);
  return element as T;
}

const ui = {
  status: $('status'),
  device: $<HTMLSelectElement>('device'),
  start: $<HTMLButtonElement>('start'),
  stop: $<HTMLButtonElement>('stop'),
  deviceHint: $('deviceHint'),
  meter: $('meter'),
  meterValue: $('meterValue'),
  presets: $('presets'),
  currentPreset: $('currentPreset'),
  presetDescription: $('presetDescription'),
  coreSliders: $('coreSliders'),
  advancedSliders: $('advancedSliders'),
  resetPreset: $<HTMLButtonElement>('resetPreset'),
  monitor: $<HTMLInputElement>('monitor'),
  processing: $('processing'),
  applied: $('applied'),
  latBase: $('latBase'),
  latOut: $('latOut'),
  latStretch: $('latStretch'),
  latQuantum: $('latQuantum'),
  latTotal: $('latTotal'),
  latRate: $('latRate'),
  latencyMode: $('latencyMode'),
  stretchState: $('stretchState'),
  loopback: $<HTMLButtonElement>('loopback'),
  loopbackResult: $('loopbackResult'),
  record: $<HTMLButtonElement>('record'),
  stopRecord: $<HTMLButtonElement>('stopRecord'),
  recStatus: $('recStatus'),
  recTimer: $('recTimer'),
  recHint: $('recHint'),
  player: $<HTMLAudioElement>('player'),
  download: $<HTMLAnchorElement>('download'),
  toast: $('toast'),
  buildInfo: $('buildInfo'),
};

let engine: VoiceEngine | null = null;
let selectedPresetId = 'natural';
let recordingUrl: string | null = null;
let lastRecording: RecordingResult | null = null;
let recordStartedAt = 0;
let rafHandle = 0;
let latencyTimer = 0;

const sliderInputs = new Map<ParamKey, HTMLInputElement>();
const sliderValues = new Map<ParamKey, HTMLElement>();

/* ------------------------------------------------------------------ toast */

let toastTimer = 0;
function toast(message: string, isError = false): void {
  ui.toast.textContent = message;
  ui.toast.classList.toggle('error', isError);
  ui.toast.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => ui.toast.classList.remove('show'), 4200);
}

/* ----------------------------------------------------------- formatting */

function formatValue(key: ParamKey, value: number): string {
  const spec = PRESETS.params[key];
  if (spec.unit === '%') return `${Math.round(value * 100)}%`;
  if (spec.unit === 'st') return `${value > 0 ? '+' : ''}${value} st`;
  if (spec.unit === 'ms') return `${Math.round(value)} ms`;
  if (spec.unit === 'Hz') return key === 'formantBaseHz' && value === 0 ? 'auto' : `${Math.round(value)} Hz`;
  if (spec.unit === 'x') return `${value.toFixed(2)}×`;
  return String(value);
}

const ms = (value: number) => `${value.toFixed(1)} ms`;

/* -------------------------------------------------------------- presets */

function renderPresets(): void {
  ui.presets.replaceChildren();
  for (const preset of PRESETS.presets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'preset';
    button.setAttribute('aria-pressed', String(preset.id === selectedPresetId));
    button.dataset.presetId = preset.id;

    const name = document.createElement('span');
    name.className = 'preset-name';
    name.textContent = preset.name;
    const tag = document.createElement('span');
    tag.className = 'preset-tag';
    tag.textContent = preset.tagline;

    button.append(name, tag);
    button.addEventListener('click', () => applyPreset(preset.id));
    ui.presets.append(button);
  }
  updatePresetLabels();
}

function updatePresetLabels(): void {
  for (const button of ui.presets.querySelectorAll<HTMLButtonElement>('.preset')) {
    button.setAttribute('aria-pressed', String(button.dataset.presetId === selectedPresetId));
  }
  if (selectedPresetId === 'custom') {
    ui.currentPreset.textContent = 'Custom';
    ui.presetDescription.textContent =
      'You have moved a slider, so this is no longer a stored preset. Press "Reset to preset" to go back.';
  } else {
    const preset = getPreset(selectedPresetId);
    ui.currentPreset.textContent = preset.name;
    ui.presetDescription.textContent = preset.description;
  }
}

function applyPreset(id: string): void {
  selectedPresetId = id;
  engine?.setPreset(id);
  syncSliders();
  updatePresetLabels();
}

/* -------------------------------------------------------------- sliders */

function buildSlider(key: ParamKey): HTMLElement {
  const spec = PRESETS.params[key];
  const wrap = document.createElement('div');
  wrap.className = 'slider';

  const top = document.createElement('div');
  top.className = 'slider-top';
  const name = document.createElement('label');
  name.className = 'slider-name';
  name.textContent = spec.label;
  name.htmlFor = `slider-${key}`;
  const value = document.createElement('span');
  value.className = 'slider-value';
  top.append(name, value);

  const input = document.createElement('input');
  input.type = 'range';
  input.id = `slider-${key}`;
  input.min = String(spec.min);
  input.max = String(spec.max);
  input.step = String(spec.step);
  input.value = String(spec.default);

  input.addEventListener('input', () => {
    const numeric = Number(input.value);
    engine?.setParam(key, numeric);
    value.textContent = formatValue(key, numeric);
    if (selectedPresetId !== 'custom') {
      selectedPresetId = 'custom';
      updatePresetLabels();
    }
  });

  wrap.append(top, input);
  if (spec.help) {
    const help = document.createElement('p');
    help.className = 'slider-help';
    help.textContent = spec.help;
    wrap.append(help);
  }

  sliderInputs.set(key, input);
  sliderValues.set(key, value);
  return wrap;
}

function renderSliders(): void {
  ui.coreSliders.replaceChildren();
  ui.advancedSliders.replaceChildren();

  for (const key of PARAM_KEYS.filter((k) => PRESETS.params[k].group === 'core')) {
    ui.coreSliders.append(buildSlider(key));
  }

  const groups: { id: ParamGroup; title: string }[] = [
    { id: 'tone', title: 'Tone' },
    { id: 'character', title: 'Character' },
    { id: 'space', title: 'Space' },
    { id: 'advanced', title: 'Advanced' },
  ];

  for (const group of groups) {
    const keys = PARAM_KEYS.filter((k) => PRESETS.params[k].group === group.id);
    if (keys.length === 0) continue;
    const section = document.createElement('div');
    const title = document.createElement('p');
    title.className = 'slider-group-title';
    title.textContent = group.title;
    const list = document.createElement('div');
    list.className = 'sliders';
    for (const key of keys) list.append(buildSlider(key));
    section.append(title, list);
    ui.advancedSliders.append(section);
  }
}

function syncSliders(): void {
  const values = engine
    ? engine.getState().values
    : (getPreset(selectedPresetId === 'custom' ? 'natural' : selectedPresetId).values as Record<string, number>);

  for (const key of PARAM_KEYS) {
    const spec = PRESETS.params[key];
    const value = (values as Record<string, number>)[key] ?? spec.default;
    const input = sliderInputs.get(key);
    const label = sliderValues.get(key);
    if (input) input.value = String(value);
    if (label) label.textContent = formatValue(key, value);
  }
}

/* --------------------------------------------------- input processing */

const PROCESSING_FIELDS: { key: keyof InputProcessing; label: string; help: string }[] = [
  {
    key: 'echoCancellation',
    label: 'Echo cancellation',
    help: 'Removes sound that leaks from your output back into the mic. Can confuse pitch tracking.',
  },
  {
    key: 'noiseSuppression',
    label: 'Noise suppression',
    help: 'Browser denoiser. Useful in an open office, but it can eat quiet consonants.',
  },
  {
    key: 'autoGainControl',
    label: 'Automatic gain control',
    help: 'Continuously rides your input level. Turn off for a consistent recording level.',
  },
];

function renderProcessing(): void {
  ui.processing.replaceChildren();
  for (const field of PROCESSING_FIELDS) {
    const label = document.createElement('label');
    label.className = 'toggle';

    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = true;
    input.dataset.processingKey = field.key;

    const track = document.createElement('span');
    track.className = 'track';
    const thumb = document.createElement('span');
    thumb.className = 'thumb';
    track.append(thumb);

    const text = document.createElement('span');
    text.className = 'toggle-text';
    text.textContent = field.label;
    const help = document.createElement('em');
    help.textContent = field.help;
    text.append(help);

    input.addEventListener('change', async () => {
      if (!engine) return;
      try {
        await engine.setInputProcessing({ [field.key]: input.checked });
        updateApplied();
      } catch (error) {
        toast(`Could not change ${field.label}: ${(error as Error).message}`, true);
        input.checked = !input.checked;
      }
    });

    label.append(input, track, text);
    ui.processing.append(label);
  }
}

function updateApplied(): void {
  if (!engine) return;
  const state = engine.getState();
  const settings = state.appliedInputSettings;
  if (!settings) {
    ui.applied.textContent = 'Microphone is not running.';
    return;
  }
  const keys = ['echoCancellation', 'noiseSuppression', 'autoGainControl', 'channelCount', 'sampleRate', 'deviceId'];
  const lines = keys
    .filter((key) => settings[key] !== undefined)
    .map((key) => `${key.padEnd(18)} ${String(settings[key])}`);

  const mismatches = engine.processingMismatches();
  const header = 'Granted by the browser (may differ from what we asked):';
  const warning =
    mismatches.length > 0
      ? `\n\n⚠ This device ignored: ${mismatches.join(', ')}.\n  The switch above shows your request, not what the driver is doing. Some devices and virtual/synthetic microphones do not support changing these.`
      : '';
  ui.applied.textContent = `${header}\n${lines.join('\n')}${warning}`;
  ui.applied.classList.toggle('applied-warn', mismatches.length > 0);
}

/* ------------------------------------------------------------- devices */

async function refreshDevices(): Promise<void> {
  try {
    const devices = await VoiceEngine.listInputDevices();
    const previous = ui.device.value;
    ui.device.replaceChildren();
    const fallback = document.createElement('option');
    fallback.value = '';
    fallback.textContent = 'System default';
    ui.device.append(fallback);
    for (const device of devices) {
      if (!device.deviceId) continue;
      const option = document.createElement('option');
      option.value = device.deviceId;
      option.textContent = device.label || `Microphone ${ui.device.length}`;
      ui.device.append(option);
    }
    if (previous && devices.some((d) => d.deviceId === previous)) ui.device.value = previous;
  } catch {
    /* enumeration can fail before permission; the default option still works */
  }
}

/* --------------------------------------------------------------- loops */

function startLoops(): void {
  const tick = () => {
    if (engine) {
      const level = engine.getLevel();
      // Perceptual-ish scaling so quiet speech is still visible.
      const percent = Math.min(100, Math.sqrt(level) * 145);
      ui.meter.style.width = `${percent}%`;
      ui.meterValue.textContent = level > 0.0001 ? `${(20 * Math.log10(level)).toFixed(0)} dB` : '—';

      if (engine.isRecording) {
        ui.recTimer.textContent = `${((performance.now() - recordStartedAt) / 1000).toFixed(1)}s`;
      }
    }
    rafHandle = requestAnimationFrame(tick);
  };
  rafHandle = requestAnimationFrame(tick);

  latencyTimer = window.setInterval(() => {
    void refreshLatency();
  }, 1500);
}

function stopLoops(): void {
  cancelAnimationFrame(rafHandle);
  window.clearInterval(latencyTimer);
  ui.meter.style.width = '0%';
  ui.meterValue.textContent = '—';
}

async function refreshLatency(): Promise<void> {
  if (!engine) return;
  const report = await engine.getLatency();
  ui.latBase.textContent = ms(report.baseMs);
  ui.latOut.textContent = report.outputMs > 0 ? ms(report.outputMs) : 'not reported';
  ui.latStretch.textContent = report.stretchBypassed ? '0.0 ms (bypassed)' : ms(report.stretchMs);
  ui.latQuantum.textContent = ms(report.quantumMs);
  ui.latTotal.textContent = ms(report.estimatedTotalMs);
  ui.latRate.textContent = `${(report.sampleRate / 1000).toFixed(1)} kHz`;

  ui.stretchState.textContent = report.stretchBypassed
    ? 'Bypassed — no shift'
    : report.mode === 'low' ? 'Active — low latency' : 'Active — quality';
  ui.stretchState.classList.toggle('pill-bypass', report.stretchBypassed);

  for (const button of ui.latencyMode.querySelectorAll<HTMLButtonElement>('.seg')) {
    button.setAttribute('aria-pressed', String(button.dataset.latencyMode === report.mode));
  }
}

async function setLatencyMode(mode: LatencyMode): Promise<void> {
  if (!engine) {
    toast('Start the microphone first.', true);
    return;
  }
  try {
    await engine.setLatencyMode(mode);
    await refreshLatency();
    toast(
      mode === 'low'
        ? 'Low-latency mode: shorter lookahead, less stable formants.'
        : 'Quality mode: full 90 ms block.',
    );
  } catch (error) {
    toast(`Could not switch mode: ${(error as Error).message}`, true);
  }
}

async function runLoopback(): Promise<void> {
  if (!engine?.isRunning) {
    toast('Start the microphone first.', true);
    return;
  }
  ui.loopback.disabled = true;
  ui.loopbackResult.textContent = 'Measuring… stay quiet for about 2 seconds.';
  try {
    const result = await engine.measureLoopback(6);
    const stage = result.stretchBypassed
      ? 'pitch/formant bypassed'
      : `pitch/formant ${result.mode === 'low' ? 'low-latency' : 'quality'}`;
    ui.loopbackResult.textContent =
      `Measured round trip (median of ${result.detected}/${result.attempted} clicks)\n` +
      `median   ${result.medianMs.toFixed(1)} ms\n` +
      `range    ${result.minMs.toFixed(1)} – ${result.maxMs.toFixed(1)} ms\n` +
      `jitter   ±${result.jitterMs.toFixed(1)} ms\n` +
      `stage    ${stage}\n\n` +
      `Engine processing only. Excludes your physical mic, speakers and room.`;
    toast(`Measured ${result.medianMs.toFixed(1)} ms through the engine.`);
  } catch (error) {
    ui.loopbackResult.textContent = `Measurement failed: ${(error as Error).message}`;
    toast('Click test failed — see the panel for details.', true);
  } finally {
    ui.loopback.disabled = !engine.isRunning;
  }
}

/* ---------------------------------------------------------- lifecycle */

function setStatus(text: string, state: 'idle' | 'live' | 'error'): void {
  ui.status.textContent = text;
  ui.status.dataset.state = state;
}

async function start(): Promise<void> {
  ui.start.disabled = true;
  setStatus('Starting…', 'idle');
  try {
    if (!engine) {
      engine = await VoiceEngine.create({
        worklets: {
          bitCrusher: './worklets/bit-crusher.js',
          recorder: './worklets/recorder.js',
        },
      });
      engine.setPreset(selectedPresetId === 'custom' ? 'natural' : selectedPresetId);
      engine.setMonitor(ui.monitor.checked);
    }
    await engine.startMicrophone(ui.device.value || undefined);
    await refreshDevices();

    setStatus('Live', 'live');
    ui.stop.disabled = false;
    ui.record.disabled = false;
    ui.loopback.disabled = false;
    ui.start.textContent = 'Restart microphone';
    ui.start.disabled = false;
    ui.deviceHint.textContent = `Running on: ${engine.getState().deviceLabel || 'system default'}`;

    syncSliders();
    updateApplied();
    await refreshLatency();
    stopLoops();
    startLoops();
    toast('Microphone live. Monitoring is off — enable it only with headphones.');
  } catch (error) {
    const message = (error as Error).message || String(error);
    setStatus('Error', 'error');
    ui.start.disabled = false;
    toast(`Could not start: ${message}`, true);
    ui.deviceHint.textContent =
      'Microphone access failed. Check the browser permission prompt, and make sure you are on HTTPS or localhost.';
  }
}

async function stop(): Promise<void> {
  if (engine?.isRecording) await finishRecording();
  engine?.stopMicrophone();
  stopLoops();
  setStatus('Stopped', 'idle');
  ui.stop.disabled = true;
  ui.record.disabled = true;
  ui.loopback.disabled = true;
  ui.start.textContent = 'Start microphone';
  updateApplied();
}

/* ---------------------------------------------------------- recording */

async function beginRecording(): Promise<void> {
  if (!engine) return;
  try {
    await engine.startRecording();
    recordStartedAt = performance.now();
    ui.record.disabled = true;
    ui.stopRecord.disabled = false;
    ui.recStatus.textContent = 'Recording';
    ui.recStatus.dataset.state = 'rec';
    ui.download.hidden = true;
    ui.player.hidden = true;
  } catch (error) {
    toast(`Could not record: ${(error as Error).message}`, true);
  }
}

async function finishRecording(): Promise<void> {
  if (!engine?.isRecording) return;
  try {
    const result = await engine.stopRecording();
    lastRecording = result;

    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    recordingUrl = URL.createObjectURL(result.blob);

    ui.player.src = recordingUrl;
    ui.player.hidden = false;
    ui.download.href = recordingUrl;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    ui.download.download = `voxlab-${selectedPresetId}-${stamp}.wav`;
    ui.download.hidden = false;

    ui.recStatus.textContent = 'Idle';
    ui.recStatus.dataset.state = 'idle';
    ui.record.disabled = !engine.isRunning;
    ui.stopRecord.disabled = true;
    ui.recTimer.textContent = `${result.durationSeconds.toFixed(1)}s`;

    const clipped = engine.lastRecordingClippedFrames;
    const sizeKb = (result.bytes / 1024).toFixed(0);
    const parts = [
      `${result.durationSeconds.toFixed(1)}s`,
      `${sizeKb} KB`,
      `${(result.sampleRate / 1000).toFixed(1)} kHz mono 16-bit`,
    ];
    if (clipped > 0) parts.push(`⚠ ${clipped} clipped sample(s) — lower the output level`);
    if (result.durationSeconds < 0.15) parts.push('⚠ very short — did the microphone have signal?');
    ui.recHint.textContent = `${parts.join(' · ')}. Play it back below, then download.`;
    toast('Recording ready. Play it back or download the WAV.');
  } catch (error) {
    toast(`Could not stop recording: ${(error as Error).message}`, true);
  }
}

/* --------------------------------------------------------------- wire */

function wire(): void {
  ui.start.addEventListener('click', () => void start());
  ui.stop.addEventListener('click', () => void stop());
  ui.record.addEventListener('click', () => void beginRecording());
  ui.stopRecord.addEventListener('click', () => void finishRecording());

  ui.resetPreset.addEventListener('click', () => {
    const target = selectedPresetId === 'custom' ? 'natural' : selectedPresetId;
    applyPreset(target);
    toast(`Reset to ${getPreset(target).name}.`);
  });

  for (const button of ui.latencyMode.querySelectorAll<HTMLButtonElement>('.seg')) {
    button.addEventListener('click', () => {
      void setLatencyMode(button.dataset.latencyMode as LatencyMode);
    });
  }

  ui.loopback.addEventListener('click', () => void runLoopback());

  ui.monitor.addEventListener('change', () => {
    engine?.setMonitor(ui.monitor.checked);
    if (ui.monitor.checked) {
      toast('Monitoring on. If you hear a howl, turn this off and put headphones on.', true);
    }
  });

  ui.device.addEventListener('change', () => {
    if (engine?.isRunning) void start();
  });

  navigator.mediaDevices?.addEventListener?.('devicechange', () => void refreshDevices());

  window.addEventListener('beforeunload', () => {
    if (recordingUrl) URL.revokeObjectURL(recordingUrl);
    void engine?.dispose();
  });

  // Space toggles recording, unless the user is typing in a control.
  window.addEventListener('keydown', (event) => {
    if (event.code !== 'Space' || event.repeat) return;
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'AUDIO'].includes(target.tagName)) return;
    if (!engine?.isRunning) return;
    event.preventDefault();
    if (engine.isRecording) void finishRecording();
    else void beginRecording();
  });
}

function checkSupport(): boolean {
  const problems: string[] = [];
  if (!window.isSecureContext) problems.push('This page must be served over HTTPS (or localhost).');
  if (!navigator.mediaDevices?.getUserMedia) problems.push('getUserMedia is unavailable in this browser.');
  if (typeof AudioWorkletNode === 'undefined') problems.push('AudioWorklet is unavailable — use Chrome or Edge on desktop.');
  if (typeof WebAssembly === 'undefined') problems.push('WebAssembly is unavailable.');
  if (problems.length > 0) {
    setStatus('Unsupported', 'error');
    ui.start.disabled = true;
    ui.deviceHint.textContent = problems.join(' ');
    toast(problems[0]!, true);
    return false;
  }
  return true;
}

function init(): void {
  renderPresets();
  renderSliders();
  renderProcessing();
  syncSliders();
  wire();
  ui.buildInfo.textContent = `build ${__BUILD_STAMP__}`;
  void refreshDevices();
  checkSupport();
}

init();
