import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRESETS,
  PARAM_KEYS,
  clampParam,
  defaultValues,
  getPreset,
  resolvePreset,
  validatePresetFile,
} from '../dist/core.js';

test('presets.json passes structural validation', () => {
  assert.deepEqual(validatePresetFile(), []);
});

test('every required preset exists', () => {
  const required = ['deeper', 'higher', 'deep-warm', 'robot', 'echo', 'alien', 'natural'];
  const ids = PRESETS.presets.map((p) => p.id);
  for (const id of required) {
    assert.ok(ids.includes(id), `missing preset: ${id}`);
  }
});

test('preset ids are unique', () => {
  const ids = PRESETS.presets.map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
});

test('resolvePreset fills every parameter and stays in range', () => {
  for (const preset of PRESETS.presets) {
    const values = resolvePreset(preset.id);
    assert.deepEqual(Object.keys(values).sort(), [...PARAM_KEYS].sort());
    for (const key of PARAM_KEYS) {
      const spec = PRESETS.params[key];
      assert.ok(
        values[key] >= spec.min && values[key] <= spec.max,
        `${preset.id}.${key} = ${values[key]} outside [${spec.min}, ${spec.max}]`,
      );
    }
  }
});

test('defaults resolve to the declared defaults', () => {
  const values = defaultValues();
  for (const key of PARAM_KEYS) {
    assert.equal(values[key], PRESETS.params[key].default);
  }
});

test('clampParam clamps to the declared range', () => {
  assert.equal(clampParam('pitch', 99), 12);
  assert.equal(clampParam('pitch', -99), -12);
  assert.equal(clampParam('amount', 5), 1);
  assert.equal(clampParam('amount', -5), 0);
});

test('clampParam snaps to the declared step without float drift', () => {
  assert.equal(clampParam('pitch', 3.3), 3.5);
  assert.equal(clampParam('amount', 0.333333), 0.33);
  assert.equal(clampParam('echoTime', 222), 220);
});

test('clampParam falls back to the default for non-finite input', () => {
  assert.equal(clampParam('pitch', NaN), PRESETS.params.pitch.default);
  assert.equal(clampParam('formant', Infinity), PRESETS.params.formant.default);
});

test('echo feedback can never reach unity', () => {
  assert.ok(PRESETS.params.echoFeedback.max < 1);
  for (const preset of PRESETS.presets) {
    const values = resolvePreset(preset.id);
    assert.ok(values.echoFeedback < 1, `${preset.id} allows runaway feedback`);
  }
});

test('unknown preset and unknown parameter both throw', () => {
  assert.throws(() => getPreset('does-not-exist'), /Unknown preset/);
  assert.throws(() => clampParam('nope', 1), /Unknown parameter/);
});

test('validation catches an out-of-range preset value', () => {
  const broken = structuredClone(PRESETS);
  broken.presets[0].values.pitch = 900;
  const errors = validatePresetFile(broken);
  assert.ok(errors.some((e) => e.includes('outside')));
});

test('validation catches unity feedback', () => {
  const broken = structuredClone(PRESETS);
  broken.params.echoFeedback.max = 1;
  const errors = validatePresetFile(broken);
  assert.ok(errors.some((e) => e.includes('runaway feedback')));
});

test('Natural preset is honest about not changing accent', () => {
  const natural = getPreset('natural');
  assert.match(natural.description, /accent/i);
  assert.match(natural.description, /NOT|does not/i);
});

test('Clean preset is a true bypass', () => {
  assert.equal(resolvePreset('clean').amount, 0);
});
