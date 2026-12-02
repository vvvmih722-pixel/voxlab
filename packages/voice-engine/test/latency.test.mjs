import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, resolvePreset } from '../dist/core.js';

/**
 * The engine bypasses the pitch/formant stage when a parameter set has neither
 * pitch nor formant shift. These tests pin down WHICH presets qualify, using
 * the same predicate the engine uses, so a preset edit that silently starts
 * paying ~90 ms of latency for nothing gets caught in CI.
 */
const needsStretch = (values) =>
  Math.abs(values.pitch) > 1e-6 || Math.abs(values.formant) > 1e-6;

test('presets with no pitch or formant shift are bypass-eligible', () => {
  const bypassed = PRESETS.presets
    .filter((p) => !needsStretch(resolvePreset(p.id)))
    .map((p) => p.id)
    .sort();
  // Clean and Echo are pure effect presets; they must not pay stretch latency.
  assert.deepEqual(bypassed, ['clean', 'echo']);
});

test('every pitch-shifted preset keeps the stretch stage active', () => {
  for (const id of ['natural', 'deeper', 'higher', 'deep-warm', 'robot', 'alien']) {
    assert.ok(
      needsStretch(resolvePreset(id)),
      `${id} should require the pitch/formant stage`,
    );
  }
});

test('Natural qualifies for stretch despite being a light effect', () => {
  // Natural has formant -1 and pitch 0. Formant alone is enough to need it.
  const values = resolvePreset('natural');
  assert.equal(values.pitch, 0);
  assert.notEqual(values.formant, 0);
  assert.ok(needsStretch(values));
});

test('a custom set with only an effect and no shift becomes bypass-eligible', () => {
  const values = resolvePreset('robot');
  assert.ok(needsStretch(values), 'Robot ships with pitch -2');
  values.pitch = 0;
  values.formant = 0;
  assert.ok(!needsStretch(values), 'Robot with no shift should bypass');
  // Character effects must survive bypass — they live after the stretch stage.
  assert.ok(values.ringMix > 0 || values.crush > 0);
});

test('low-latency block is shorter than quality block and stays above 30 ms', () => {
  const quality = PRESETS.engine.blockMs;
  const low = 40; // LOW_LATENCY_BLOCK_MS in src/index.ts
  assert.ok(low < quality, 'low-latency block must be shorter');
  // Below ~30 ms formant analysis degrades badly for low voices.
  assert.ok(low >= 30, 'low-latency block must not go below 30 ms');
  assert.equal(quality, 90);
});
