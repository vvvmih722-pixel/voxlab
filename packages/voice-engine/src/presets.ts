/**
 * Preset loading and validation. Pure module — no DOM, no Web Audio — so it
 * can be unit-tested in Node and reused by any shell.
 *
 * presets.json is the single source of truth. Shells must not hardcode values.
 */
import presetFile from '../presets.json';
import type { ParamKey, ParamValues, Preset, PresetFile } from './types.js';

export const PRESETS = presetFile as unknown as PresetFile;

export const PARAM_KEYS = Object.keys(PRESETS.params) as ParamKey[];

/** Clamps to the declared range and snaps to the declared step. */
export function clampParam(key: ParamKey, value: number): number {
  const spec = PRESETS.params[key];
  if (!spec) throw new Error(`Unknown parameter: ${key}`);
  if (!Number.isFinite(value)) return spec.default;
  const clamped = Math.min(spec.max, Math.max(spec.min, value));
  const steps = Math.round((clamped - spec.min) / spec.step);
  const snapped = spec.min + steps * spec.step;
  // Kill float drift from repeated snapping (e.g. 0.30000000000000004).
  const decimals = (String(spec.step).split('.')[1] ?? '').length;
  return Number(Math.min(spec.max, Math.max(spec.min, snapped)).toFixed(decimals));
}

/** All parameters at their declared defaults. */
export function defaultValues(): ParamValues {
  const out = {} as ParamValues;
  for (const key of PARAM_KEYS) out[key] = PRESETS.params[key].default;
  return out;
}

export function getPreset(id: string): Preset {
  const preset = PRESETS.presets.find((p) => p.id === id);
  if (!preset) throw new Error(`Unknown preset: ${id}`);
  return preset;
}

/** Defaults overlaid with a preset's sparse values, clamped and snapped. */
export function resolvePreset(id: string): ParamValues {
  const preset = getPreset(id);
  const values = defaultValues();
  for (const key of PARAM_KEYS) {
    const override = preset.values[key];
    if (override !== undefined) values[key] = clampParam(key, override);
  }
  return values;
}

/**
 * Structural validation of presets.json. Runs in CI so a bad edit fails the
 * build rather than producing silence at runtime.
 */
export function validatePresetFile(file: PresetFile = PRESETS): string[] {
  const errors: string[] = [];

  if (file.schemaVersion !== 1) {
    errors.push(`schemaVersion must be 1, got ${file.schemaVersion}`);
  }

  const ids = new Set<string>();
  for (const preset of file.presets) {
    if (ids.has(preset.id)) errors.push(`duplicate preset id: ${preset.id}`);
    ids.add(preset.id);
    if (!preset.name) errors.push(`preset ${preset.id}: missing name`);
    for (const [key, value] of Object.entries(preset.values)) {
      const spec = file.params[key as ParamKey];
      if (!spec) {
        errors.push(`preset ${preset.id}: unknown parameter "${key}"`);
        continue;
      }
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        errors.push(`preset ${preset.id}.${key}: not a finite number`);
      } else if (value < spec.min || value > spec.max) {
        errors.push(
          `preset ${preset.id}.${key}: ${value} outside [${spec.min}, ${spec.max}]`,
        );
      }
    }
  }

  for (const [key, spec] of Object.entries(file.params)) {
    if (spec.min >= spec.max) errors.push(`param ${key}: min must be < max`);
    if (spec.step <= 0) errors.push(`param ${key}: step must be > 0`);
    if (spec.default < spec.min || spec.default > spec.max) {
      errors.push(`param ${key}: default outside range`);
    }
  }

  // Feedback must stay below unity or the delay loop self-oscillates.
  const fb = file.params.echoFeedback;
  if (fb && fb.max >= 1) errors.push('echoFeedback.max must be < 1 (runaway feedback)');

  return errors;
}
