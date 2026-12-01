/**
 * DOM-free entry point: presets and WAV encoding only.
 *
 * Exists so unit tests (and any server-side tooling) can import the pure logic
 * without pulling in Web Audio, which does not exist in Node.
 */
export {
  PRESETS,
  PARAM_KEYS,
  clampParam,
  defaultValues,
  getPreset,
  resolvePreset,
  validatePresetFile,
} from './presets.js';
export { encodeWav, peakLevel } from './wav.js';
export type {
  ParamKey,
  ParamSpec,
  ParamValues,
  Preset,
  PresetFile,
  InputProcessing,
} from './types.js';
